// Only the visible dash, cage, steering, mirrors, door cards and footwell.
export const cabinNodes=[21,22,23,24,25,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,43,45,53,54,62,64,65,67,89,91,92,94]
export const retrimmed=[23,25,27,29,33,34]

// Half-open file offsets in the original 180sx.glb. Group nearby accessors
// so each geometry buffer takes one request. Tests check every cabin slice.
const fileSize=24279308
const ranges=[
  [0,108056], // GLB, JSON and BIN headers
  [1174184,2877596], [5767868,6534508], [9086844,11386764], // indices, UVs, vertices
  [14138628,14138725], [14955095,15741980], [16278677,16906190], [21843808,21886055] // images
]

export async function downloadSilviaCabin(url,onProgress){
  const bytes=new Uint8Array(fileSize)
  const requests=new AbortController()
  let total=ranges.reduce((sum,[start,end])=>sum+end-start,0),loaded=0,progress=0
  onProgress(0)
  async function load([start,end]){
    const range=`${start}-${end-1}`
    const response=await fetch(url,{headers:{Range:'bytes='+range},signal:requests.signal})
    if(start===0&&response.status===200){
      end=total=fileSize // simple file servers ignore Range
    }else if(response.status!==206||response.headers.get('Content-Range')!==`bytes ${range}/${fileSize}`){
      throw new Error(`Invalid 180SX range response (${response.status})`)
    }
    const reader=response.body?.getReader()
    let offset=start
    while(true){
      const {done,value}=reader?await reader.read():{value:new Uint8Array(await response.arrayBuffer())}
      if(done)break
      if(offset+value.length>end)throw new Error('Oversized 180SX response')
      bytes.set(value,offset)
      offset+=value.length
      loaded+=value.length
      const percent=Math.floor(100*loaded/total)
      if(percent>progress&&percent<100)onProgress(progress=percent)
      if(!reader)break
    }
    if(offset!==end)throw new Error('Incomplete 180SX download')
  }

  await load(ranges[0])
  const header=new DataView(bytes.buffer)
  if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||
     header.getUint32(8,true)!==fileSize||header.getUint32(12,true)+28!==ranges[0][1])
    throw new Error('Unexpected 180SX GLB header')
  if(total!==fileSize){
    try{await Promise.all(ranges.slice(1).map(load))}
    catch(error){requests.abort();throw error}
  }
  onProgress(100)
  return bytes.buffer
}
