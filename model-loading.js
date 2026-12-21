// All garage cars are binary glTF. The GLB header gives us the decoded size
// even for chunked LAN responses and servers that compress the transfer.
export async function downloadModel(url,onProgress){
  return fullModel(await fetch(url),onProgress)
}

async function fullModel(response,onProgress){
  if(!response.ok)throw new Error(`Model request failed (${response.status})`)

  const header=new Uint8Array(12)
  let loaded=0,total=0
  function count(chunk){
    if(loaded<header.length){
      header.set(chunk.subarray(0,header.length-loaded),loaded)
      if(loaded+chunk.length>=header.length){
        const view=new DataView(header.buffer)
        if(view.getUint32(0,true)!==0x46546c67)throw new Error('Invalid GLB header')
        total=view.getUint32(8,true)
      }
    }
    loaded+=chunk.length
    if(loaded<total)onProgress(Math.floor(100*loaded/total))
  }

  const data=await readBytes(response,count)
  if(!total||data.byteLength!==total)throw new Error('Incomplete GLB download')
  onProgress(100)
  return data
}

async function readBytes(response,count){
  let data
  if(response.body?.pipeThrough&&typeof TransformStream!=='undefined'){
    const stream=response.body.pipeThrough(new TransformStream({
      transform(chunk,controller){
        count(chunk)
        controller.enqueue(chunk)
      }
    }))
    data=await new Response(stream).arrayBuffer()
  }else{
    data=await response.arrayBuffer()
    count(new Uint8Array(data))
  }
  return data
}

// The supplied GLBs each have one JSON chunk followed by a BIN chunk.
function binaryStart(bytes){
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<28)return 0
  const header=new DataView(bytes)
  const base=header.getUint32(12,true)+28
  if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||
     base>bytes.byteLength||header.getUint32(16,true)!==0x4e4f534a||
     header.getUint32(base-4,true)!==0x004e4942)return 0
  return base
}

function metadata(bytes,base){
  return new TextDecoder().decode(new Uint8Array(bytes,20,base-28))
}

// Both supplied exports store all indices together and all positions and
// normals together. The rig adapters already omit the other views. Request
// just these original byte ranges, preserving the GLB on disk and all the
// accessors, meshes and transforms used by the game.
export const geometryRanges={
  'sketchfab-raptor':{size:35269724,indexEnd:3480404,start:24673284,end:31031148},
  'sketchfab-f1':{size:6883776,indexEnd:973632,start:2451168,end:6883776}
}

async function readGeometry(url,{size,indexEnd,start,end},progress){
  let loaded=0,previous=0
  const total=indexEnd+end-start
  function report(n){
    if(n>previous)progress(previous=n)
  }
  function count(chunk){
    loaded+=chunk.length
    if(loaded<total)report(Math.floor(100*loaded/total))
  }
  const get=(a,b)=>fetch(url,{headers:{Range:`bytes=${a}-${b-1}`}})
  async function part(response,a,b){
    if(response.status!==206||response.headers.get('Content-Range')!==`bytes ${a}-${b-1}/${size}`){
      await response.body?.cancel()
      throw new Error('Unexpected vehicle range')
    }
    const data=await readBytes(response,count)
    if(data.byteLength!==b-a)throw new Error('Incomplete vehicle range')
    return data
  }

  // A basic static server can ignore Range. Consume the full reply once.
  try{
    const first=await get(0,indexEnd)
    if(first.status===200)return fullModel(first,report)
    const prefix=await part(first,0,indexEnd)
    const base=binaryStart(prefix)
    if(!base||new DataView(prefix).getUint32(8,true)!==size)throw new Error('Unexpected vehicle header')
    const {bufferViews:views,textures,meshes,accessors}=JSON.parse(metadata(prefix,base))
    if(textures?.length||views[0].buffer!==0||views[2].buffer!==0||
       (views[0].byteOffset??0)!==0||base+views[0].byteLength!==indexEnd||
       base+views[2].byteOffset!==start||start+views[2].byteLength!==end)
      throw new Error('Unexpected vehicle buffers')
    for(const mesh of meshes)for(const {indices,attributes} of mesh.primitives){
      if(accessors[indices].bufferView!==0||accessors[attributes.POSITION].bufferView!==2||
         accessors[attributes.NORMAL].bufferView!==2)throw new Error('Unexpected vehicle geometry')
    }
    const second=await get(start,end)
    if(second.status===200)return fullModel(second,report)
    const vertices=await part(second,start,end)
    if(first.headers.get('ETag')!==second.headers.get('ETag'))throw new Error('Vehicle changed during download')
    report(100)
    return {prefix,ranges:[{start,bytes:vertices}]}
  }catch{
    // Retry normally if a server cannot return consistent ranges or the
    // export changes. The full loader still validates the complete file.
    return downloadModel(url,report)
  }
}

// Join overlapping requests for the same car. Release the shared
// download as soon as it settles, including when the server is offline.
const transfers=new WeakMap()
export function downloadVehicle(spec,onProgress){
  let active=transfers.get(spec)
  if(!active){
    const listeners=new Set()
    const notify=n=>{for(const fn of listeners)fn(n)}
    const spans=geometryRanges[spec.rig]
    const task=spans?readGeometry(spec.model,spans,notify):downloadModel(spec.model,notify)
    const ready=task.finally(()=>transfers.delete(spec))
    active={listeners,ready}
    transfers.set(spec,active)
  }
  if(onProgress)active.listeners.add(onProgress)
  return active.ready
}

// GLTFLoader normally copies the entire binary chunk, then copies each
// requested buffer view from it. Slice the requested views straight from
// the original download. Keep them writable and independent for each rig.
export async function parseModel(loader,data,path){
  const prefix=data.prefix??data
  const base=binaryStart(prefix)
  if(!base)return loader.parseAsync(data,path)
  const text=metadata(prefix,base)
  const plugin=({json})=>({name:'VehicleBuffers',loadBufferView(i){
    const view=json.bufferViews[i]
    if(view.buffer!==0)return null
    const offset=base+(view.byteOffset??0)
    const part=data.ranges?.find(r=>offset>=r.start&&offset<r.start+r.bytes.byteLength)
    const bytes=part?.bytes??prefix
    const from=offset-(part?.start??0)
    if(from+view.byteLength>bytes.byteLength)throw new Error('Incomplete vehicle buffer view '+i)
    return Promise.resolve(bytes.slice(from,from+view.byteLength))
  }})
  loader.register(plugin)
  try{return await loader.parseAsync(text,path)}
  finally{loader.unregister(plugin)}
}
