import {tide} from './gotham-geography.js'

// Keep the original wave samples and diagonals. The grid is densest at
// the camera, so on a waterfront road much of it can be under dry land.
// Warp it once. Order patches by heading in two bands, split where
// medium waves fade out, so visible patches share long index runs.
export function waveGrid(max){
  const side=max?16:10,span=max?11:10,n=side*span,row=n+1
  const axis=new Float32Array(row)
  const positions=new Float32Array(row*row*3),indices=new Uint16Array(n*n*6)
  for(let i=0;i<row;i++){
    const t=i*2/n-1
    // Spend more of the same vertex budget at tyre and swash range.
    axis[i]=t*(42+166*t*t+1945*t**6)
  }
  for(let j=0,p=0;j<row;j++)for(let i=0;i<row;i++){
    positions[p++]=axis[i]
    positions[p++]=-axis[j]
    positions[p++]=0
  }
  const patches=[],groups=[{start:0,count:indices.length,materialIndex:0}],pool=[]
  let k=0
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const x=i*span,z=j*span
    const left=axis[x],right=axis[x+span],top=-axis[z+span],bottom=-axis[z]
    const reach=Math.hypot(Math.max(-left,right),Math.max(-top,bottom))
    const order=Math.atan2(top+bottom,left+right)+(reach>190?2*Math.PI:0)
    patches.push({left,right,top,bottom,reach,x,z,order})
  }
  patches.sort((a,b)=>a.order-b.order)
  for(const patch of patches){
    const {x,z}=patch
    patch.start=k
    for(let v=z;v<z+span;v++)for(let u=x;u<x+span;u++){
      const a=v*row+u,b=a+row
      indices[k++]=a;indices[k++]=b;indices[k++]=a+1
      indices[k++]=b;indices[k++]=b+1;indices[k++]=a+1
    }
  }
  // Leave room on every side for the horizontal particle orbits too.
  const min={x:0,y:tide-1,z:0},upper={x:0,y:tide+1,z:0},box={min,max:upper}
  const count=span*span*6
  function select(frustum,eye,view,dryRadius){
    let used=0,end=-Infinity,group
    for(const patch of patches){
      if(patch.reach+.8<dryRadius)continue
      min.x=eye.x+patch.left-.8;upper.x=eye.x+patch.right+.8
      min.z=eye.z+patch.top-.8;upper.z=eye.z+patch.bottom+.8
      if(!frustum.intersectsBox(box)||view.hidden(box))continue
      // Keep short gaps in the draw to avoid trading a few rejected
      // triangles for many WebGL calls. No index uploads on camera cuts.
      if(patch.start-end>=10*count){
        group=pool[used]??={start:0,count:0,materialIndex:0}
        group.start=patch.start
        groups[used++]=group
      }
      end=patch.start+count
      group.count=end-group.start
    }
    groups.length=used
  }
  return {positions,indices,groups,select}
}
