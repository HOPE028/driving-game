// All garage cars are binary glTF. The GLB header gives us the decoded size
// even for chunked LAN responses and servers that compress the transfer.
export async function downloadModel(url,onProgress){
  const response=await fetch(url)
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
  if(!total||data.byteLength!==total)throw new Error('Incomplete GLB download')
  onProgress(100)
  return data
}
