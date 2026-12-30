// The road and its paint can have different diagonals, even when both
// follow the same cross-sections. Index the actual triangles in XZ. Keep
// broad infield tiles in a coarser grid to bound the number of references.
export function createShadowGround(batches){
  const grids=[new Map(),new Map()],sizes=[5,64]
  const deckTolerance=.13
  const sources=[batches.road,batches.paint,batches.grit,batches.grass].filter(Boolean)
  const capacity=sources.reduce((sum,b)=>sum+b.idx.length/3,0)
  const data=new Float32Array(capacity*9)
  let triangles=0,references=0,broadTop=-Infinity
  const key=(x,z)=>x+z*65536
  for(const {pos,idx} of sources){
    for(let i=0;i<idx.length;i+=3){
      const j=triangles*9
      for(let k=0;k<3;k++){
        const from=3*idx[i+k],to=j+3*k
        data[to]=pos[from];data[to+1]=pos[from+1];data[to+2]=pos[from+2]
      }
      const ax=data[j],az=data[j+2],bx=data[j+3],bz=data[j+5],cx=data[j+6],cz=data[j+8]
      if(Math.abs((bx-ax)*(cz-az)-(bz-az)*(cx-ax))<1e-8)continue
      const left=Math.min(ax,bx,cx),right=Math.max(ax,bx,cx)
      const top=Math.min(az,bz,cz),bottom=Math.max(az,bz,cz)
      const level=Math.max(right-left,bottom-top)>40?1:0
      if(level===1){
        // The large infield tiles are usually level and below the road.
        // For a sloped tile keep the full interpolation and edge tolerance.
        const y=data[j+1]
        broadTop=y===data[j+4]&&y===data[j+7]?Math.max(broadTop,y):Infinity
      }
      const size=sizes[level],grid=grids[level]
      const x0=Math.floor(left/size),x1=Math.floor(right/size)
      const z0=Math.floor(top/size),z1=Math.floor(bottom/size)
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
        const id=key(x,z)
        let cell=grid.get(id)
        if(!cell)grid.set(id,cell=[])
        cell.push(triangles);references++
      }
      triangles++
    }
  }
  // Pack the lists contiguously so no batch arrays or per-cell arrays
  // survive construction. The first word is the end of the list.
  const cells=grids[0].size+grids[1].size
  const index=new Uint32Array(references+cells)
  let cursor=0
  for(const grid of grids)for(const [key,list] of grid){
    grid.set(key,cursor)
    index[cursor]=cursor+list.length+1
    index.set(list,cursor+1)
    cursor+=list.length+1
  }
  const seen=new Uint32Array(triangles)
  let generation=0
  // Hand off a read-only view of the nine XYZ components by offset.
  // A full grid of cars can visit hundreds of triangles in one frame.
  function visit(minX,minZ,maxX,maxZ,cb){
    if(++generation>0xffffffff){seen.fill(0);generation=1}
    for(let level=0;level<2;level++){
      const s=sizes[level],grid=grids[level]
      const x1=Math.floor(maxX/s),z1=Math.floor(maxZ/s)
      for(let z=Math.floor(minZ/s);z<=z1;z++)for(let x=Math.floor(minX/s);x<=x1;x++){
        const start=grid.get(key(x,z))
        if(start===undefined)continue
        for(let k=start+1;k<index[start];k++){
          const id=index[k]
          if(seen[id]===generation)continue
          seen[id]=generation
          const j=id*9,ax=data[j],az=data[j+2],bx=data[j+3],bz=data[j+5],cx=data[j+6],cz=data[j+8]
          if(Math.min(ax,bx,cx)>maxX||Math.max(ax,bx,cx)<minX||
             Math.min(az,bz,cz)>maxZ||Math.max(az,bz,cz)<minZ)continue
          cb(data,j)
        }
      }
    }
  }
  // Projects XYZ triples in place. Y starts as the expected deck height.
  // Neighbouring contact vertices often use the same fine-grid cell. Only
  // reuse its triangle list, since two queries may hit different decks.
  function heights(points,maxGap=Infinity){
    let previous=-Infinity,cell
    for(let i=0;i<points.length;i+=3){
      const x=points[i],nearY=points[i+1],z=points[i+2]
      let best=nearY,bestGap=Infinity
      for(let level=0;level<2;level++){
        // Within this deck only a higher surface can replace the fine hit.
        if(level===1&&(broadTop===-Infinity||bestGap<=deckTolerance&&best>=broadTop))break
        const s=sizes[level],id=key(Math.floor(x/s),Math.floor(z/s))
        let start
        if(level===1)start=grids[1].get(id)
        else{
          if(previous!==id){previous=id;cell=grids[0].get(id)}
          start=cell
        }
        if(start===undefined)continue
        for(let k=start+1;k<index[start];k++){
          const j=index[k]*9,ax=data[j],az=data[j+2],dx=x-ax,dz=z-az
          const bx=data[j+3]-ax,bz=data[j+5]-az,cx=data[j+6]-ax,cz=data[j+8]-az
          const det=bx*cz-bz*cx,u=(dx*cz-dz*cx)/det
          if(u<-.00001||u>1.00001)continue
          const v=(bx*dz-bz*dx)/det
          if(v<-.00001||u+v>1.00001)continue
          const a=data[j+1],y=a+u*(data[j+4]-a)+v*(data[j+7]-a),gap=Math.abs(y-nearY)
          if(gap>maxGap)continue
          // Prefer the uppermost paint or kerb on the current deck.
          if(gap<bestGap-deckTolerance||gap<bestGap+deckTolerance&&y>best){
            best=y;bestGap=gap
          }
        }
      }
      points[i+1]=best
    }
  }
  const single=new Float64Array(3)
  function height(x,z,nearY=0){
    single[0]=x;single[1]=nearY;single[2]=z
    heights(single)
    return single[1]
  }
  return {height,heights,visit,stats:{triangles,cells,references,bytes:data.byteLength+index.byteLength+seen.byteLength+single.byteLength}}
}
