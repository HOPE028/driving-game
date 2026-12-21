import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {CARS} from '../cars.js'
import {downloadModel,downloadVehicle,parseModel} from '../model-loading.js'

function response(chunks, headers) {
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk)
      controller.close()
    }
  }), {headers})
}

for (const {id, model} of CARS) {
  test(id + ' reports decoded model bytes across a split GLB header', async t => {
    const file = readFileSync(new URL('../' + model, import.meta.url))
    const quarter = file.length / 4
    // LAN streams omit Content-Length. A compressed transfer can report a
    // smaller length than the decoded chunks delivered by fetch.
    const headers = id === 'r35' ? {'Content-Length': String(quarter)} : {}
    t.mock.method(globalThis, 'fetch', async url => {
      assert.equal(url, model)
      return response([
        file.subarray(0, 3), file.subarray(3, 10), file.subarray(10, quarter),
        file.subarray(quarter, quarter * 2), file.subarray(quarter * 2, -1), file.subarray(-1)
      ], headers)
    })
    const values = []
    const data = await downloadModel(model, value => values.push(value))
    assert.deepEqual(values, [25, 50, 99, 100])
    assert.ok(file.equals(new Uint8Array(data)))
  })
}

test('failed or inconsistent downloads never report completion', async t => {
  const header = Buffer.alloc(12)
  header.write('glTF')
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(16, 8)
  const cases = {
    missing: new Response(null, {status: 404}),
    invalid: response([new Uint8Array(12)]),
    shortHeader: response([header.subarray(0, 10)]),
    truncated: response([header, new Uint8Array(3)]),
    overrun: response([header, new Uint8Array(4), new Uint8Array(1)])
  }
  t.mock.method(globalThis, 'fetch', async url => cases[url])
  for (const url of Object.keys(cases)) {
    const values = []
    await assert.rejects(downloadModel(url, value => values.push(value)), url)
    assert.ok(!values.includes(100), url)
  }
})

test('without streaming, progress reports only the verified download', async t => {
  const {model} = CARS[1]
  const file = readFileSync(new URL('../' + model, import.meta.url))
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, arrayBuffer: () => file.buffer
  }))
  const values = []
  const data = await downloadModel(model, value => values.push(value))
  assert.deepEqual(values, [100])
  assert.ok(file.equals(new Uint8Array(data)))
})

// Simulate a range-capable origin using the original public files.
function serveRanges(t,file,tag=()=>'current'){
  return t.mock.method(globalThis,'fetch',async(_,options)=>{
    if(!options)return new Response(file)
    const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(options.headers.Range)
    const bytes=file.subarray(+a,+b+1)
    return new Response(bytes,{status:206,headers:{
      'Content-Range':`bytes ${a}-${b}/${file.length}`,ETag:tag(+a)
    }})
  })
}

for(const [id,transferred] of [['raptor',9838268],['f1',5406240]]){
  const spec=CARS.find(c=>c.id===id)
  test(id+' keeps the original indices, normals and positions for every driver',async t=>{
    const file=readFileSync(new URL('../'+spec.model,import.meta.url))
    const request=serveRanges(t,file)
    const a=[],b=[]
    const [first,second]=await Promise.all([downloadVehicle(spec,n=>a.push(n)),downloadVehicle(spec,n=>b.push(n))])
    assert.equal(first,second)
    assert.equal(request.mock.callCount(),2)
    assert.equal(first.prefix.byteLength+first.vertices.byteLength,transferred)
    assert.deepEqual(a,b)
    assert.deepEqual(a,[...new Set(a)].sort((x,y)=>x-y))
    assert.equal(a.at(-1),100)
    const offset=file.readUInt32LE(12)+28
    const document=JSON.parse(file.toString('utf8',20,offset-8))
    const {json,view}=await parseBuffers(first)
    assert.deepEqual(json,document)
    const used=new Set()
    for(const mesh of json.meshes)for(const {indices,attributes} of mesh.primitives){
      for(const i of [indices,attributes.POSITION,attributes.NORMAL])used.add(json.accessors[i].bufferView)
    }
    assert.deepEqual([...used].sort(),[0,2])
    for(const i of used){
      const shape=json.bufferViews[i],start=offset+(shape.byteOffset??0)
      const source=file.subarray(start,start+shape.byteLength)
      const loaded=new Uint8Array(await view(i))
      assert.ok(source.equals(loaded))
      loaded[0]^=255
      assert.ok(source.equals(new Uint8Array(await view(i))),'Separate writable views per driver')
    }
    assert.throws(()=>view(1),/Incomplete vehicle/)
    await downloadVehicle(spec)
    assert.equal(request.mock.callCount(),4,'Completed transfers are released')
  })
}

async function parseBuffers(source){
  let plugin
  const loader={
    register(fn){plugin=fn},
    async parseAsync(text){
      const json=JSON.parse(text)
      return {json,view:plugin({json}).loadBufferView}
    },
    unregister(fn){assert.equal(fn,plugin);plugin=null}
  }
  const data=await parseModel(loader,source,'')
  assert.equal(plugin,null)
  return data
}

test('complete garage and cockpit downloads expose the same bytes in every original view',async()=>{
  for(const spec of CARS){
    for(const file of [spec.model,spec.cabin].filter(Boolean)){
      const source=readFileSync(new URL('../'+file,import.meta.url))
      const bytes=source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength)
      const {json,view}=await parseBuffers(bytes)
      const base=source.readUInt32LE(12)+28
      for(const [i,def] of json.bufferViews.entries()){
        const start=base+(def.byteOffset??0)
        assert.ok(source.subarray(start,start+def.byteLength).equals(new Uint8Array(await view(i))),file+' view '+i)
      }
    }
  }
})

test('simple servers deliver the whole vehicle once',async t=>{
  const spec=CARS.find(c=>c.id==='f1')
  const file=readFileSync(new URL('../'+spec.model,import.meta.url))
  const request=t.mock.method(globalThis,'fetch',async()=>new Response(file))
  const bytes=await downloadVehicle(spec)
  assert.equal(request.mock.callCount(),1)
  assert.ok(file.equals(new Uint8Array(bytes)))
})

test('a model change between requests retries the full file',async t=>{
  const spec=CARS.find(c=>c.id==='f1')
  const file=readFileSync(new URL('../'+spec.model,import.meta.url))
  const request=serveRanges(t,file,a=>a?'new':'old')
  const progress=[]
  const bytes=await downloadVehicle(spec,n=>progress.push(n))
  assert.equal(request.mock.callCount(),3)
  assert.ok(file.equals(new Uint8Array(bytes)))
  assert.equal(progress.at(-1),100)
  assert.ok(progress.slice(0,-1).every(n=>n<100))
})
test('opponents share a complete download and release failed requests for retry',async t=>{
  const spec=CARS.find(c=>c.id==='r35')
  const file=readFileSync(new URL('../'+spec.model,import.meta.url))
  let offline=true
  const request=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,spec.model)
    assert.equal(options,undefined)
    if(offline)throw Error('Offline')
    return new Response(file)
  })
  await assert.rejects(downloadVehicle(spec),/Offline/)
  offline=false
  const [a,b]=await Promise.all([downloadVehicle(spec),downloadVehicle(spec)])
  assert.equal(request.mock.callCount(),2)
  assert.equal(a,b)
  assert.ok(file.equals(new Uint8Array(a)))
})

for(const issue of ['truncation','wrong offset','new layout']){
  test('a partial response with '+issue+' falls back to one full download',async t=>{
    const spec=CARS.find(c=>c.id==='f1')
    const file=readFileSync(new URL('../'+spec.model,import.meta.url))
    const request=t.mock.method(globalThis,'fetch',async(_,options)=>{
      if(!options)return new Response(file)
      const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(options.headers.Range)
      const bytes=Buffer.from(file.subarray(+a,+b+(issue==='truncation'?0:1)))
      if(issue==='new layout'){
        const marker=bytes.indexOf('"bufferView":2')
        assert.ok(marker>0)
        bytes[marker+13]=49 // A retained accessor now points to view 1.
      }
      const start=issue==='wrong offset'?1:a
      return new Response(bytes,{status:206,headers:{'Content-Range':`bytes ${start}-${b}/${file.length}`}})
    })
    const progress=[]
    const data=await downloadVehicle(spec,n=>progress.push(n))
    assert.equal(request.mock.callCount(),2)
    assert.ok(file.equals(new Uint8Array(data)))
    assert.equal(progress.at(-1),100)
    assert.ok(progress.slice(0,-1).every(n=>n<100))
  })
}
