// A rebuilt batch replaces every row the next draw can read. Discard
// earlier edits to its unused capacity, including while off camera.
export function replacePrefix(buffer,count){
  buffer.clearUpdateRanges()
  if(!count)return
  buffer.addUpdateRange(0,count*(buffer.stride??buffer.itemSize))
  buffer.needsUpdate=true
}

// Queue vertex/instance rows until Three uploads the attribute. A mesh
// can be outside every camera for several frames while its data changes.
// Interleaved normals share their update list and stride with the other
// components of the backing buffer.
export function changed(attribute,first,count){
  const buffer=attribute.isInterleavedBufferAttribute?attribute.data:attribute
  const size=buffer.stride??attribute.itemSize
  let start=first*size,end=(first+count)*size
  buffer.needsUpdate=true
  // A later edit can bridge two pending ranges, including a full repair.
  const ranges=buffer.updateRanges
  let merged
  for(let i=ranges.length-1;i>=0;i--){
    const r=ranges[i]
    if(r.start>end||r.start+r.count<start)continue
    end=Math.max(end,r.start+r.count)
    start=Math.min(start,r.start)
    if(merged)ranges.splice(i,1)
    else merged=r
  }
  if(merged){
    merged.start=start
    merged.count=end-start
  }else buffer.addUpdateRange(start,end-start)
}
