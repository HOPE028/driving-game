import {landAt,parkAt,beachAt,metre,reserved} from './gotham-geography.js'
import {project,offset} from './gotham-network.js'

import {hash,neighborhood,design,businessAt} from './gotham-design.js'

function vacantLot(network,lot,near){
  const {x,z,width,depth,rx,rz}=lot
  const half=Math.hypot(width,depth)/2
  if(!landAt(x,z)||parkAt(x,z)||beachAt(x,z)||reserved(x,z,half))return false
  if(network.docks)for(const pad of network.docks.plots.at(x,z))if(overlaps(lot,pad))return false
  for(const u of [-width/2,width/2])for(const d of [-depth/2,depth/2]){
    const X=x+u*rx+d*rz,Z=z+u*rz-d*rx
    if(!landAt(X,Z)||parkAt(X,Z)||beachAt(X,Z))return false
  }
  // Inflate the actual rotated footprint by each road width and the
  // sidewalk. Check both ends of the projection on a bend.
  const radius=half+25
  near??=network.segments.around(x,z,half+18)
  for(const seg of near){
    const {road,a,b,dx,dz}=seg
    if(Math.abs(x-seg.mid.x)>radius+seg.ds/2||Math.abs(z-seg.mid.z)>radius+seg.ds/2)continue
    const t=project(a,b,x,z),u=x-a.x-dx*t,v=z-a.z-dz*t
    const reach=Math.abs((u*rx+v*rz)*width)+Math.abs((u*rz-v*rx)*depth)
    const d=Math.hypot(u,v)
    if(d<.01||d<seg.span+(road.service?1.29:3.2)+reach/(2*d))return false
  }
  return true
}

export function overlaps(a,b){
  const x=a.x-b.x,z=a.z-b.z
  if(x*x+z*z>10000)return false
  const c=Math.abs(a.rx*b.rx+a.rz*b.rz),s=Math.abs(a.rx*b.rz-a.rz*b.rx)
  return Math.abs(x*a.rx+z*a.rz)*2<a.width+c*b.width+s*b.depth&&
    Math.abs(x*a.rz-z*a.rx)*2<a.depth+c*b.depth+s*b.width&&
    Math.abs(x*b.rx+z*b.rz)*2<b.width+c*a.width+s*a.depth&&
    Math.abs(x*b.rz-z*b.rx)*2<b.depth+c*a.depth+s*a.width
}

// Break a block into asymmetric bays. The same boundaries are used
// whether the query covers one tile or several neighbouring tiles.
const maxDepth=37,shopSize=10
function address(road,s,sign,k,spacing,district,token){
  const seed=hash(token,sign*(k+1))
  if((district==='estate'||district==='suburb')&&seed%4!==0)return
  const p=road.sample(s)
  const width=Math.min(spacing,74)-.44-(seed%9)*.093
  const depth=Math.min(maxDepth,11+width*.34+(seed>>>8)%8)
  const setback=road.service?1.65:district==='estate'?8.6:5.3
  const q=offset(p,sign*(road.width+setback+depth/2))
  return {x:q.x,z:q.z,rx:-p.nz*sign,rz:p.nx*sign,width,depth,seed,street:road.name,
    address:token+':'+sign+':'+k,service:!!road.service,district}
}

function decorate(lot){
  design(lot,lot.district)
  if(lot.service){lot.use='yard';lot.billboard=false}
  if(lot.use==='store'||lot.use==='cafe'){
    const X=lot.x-lot.rz*lot.depth/2,Z=lot.z+lot.rx*lot.depth/2
    lot.brand=businessAt(X,Z)
    lot.shopCell=Math.floor(X/shopSize)+65536*Math.floor(Z/shopSize)
  }
}

function row(candidates,road,i,step,sign,district,x,z,range){
  const id=road.parcelId??road.id
  const n=hash(id+17,sign*(i+1))%10
  const broad=district==='industrial'||district==='harbor'||district==='central'||district==='civic'
  const fine=district==='village'||district==='night'||district==='garden'
  const parts=Math.min(Math.max(1,Math.floor(step/9)),broad?(n<5?1:n<9?2:3):fine?2+n%4:1+n%3)
  let u=0
  for(let j=0;j<parts;j++){
    const stop=j+1===parts?step:step*(j+.82+(hash(i+id,j)%36)/100)/parts
    const lot=address(road,i*step+(u+stop)*.5,sign,i*8+j,stop-u,district,id+1)
    if(lot&&Math.abs(lot.x-x)<=range&&Math.abs(lot.z-z)<=range)candidates.push(lot)
    u=stop
  }
}

export const courtPitch=51
export function parcels(network,x,z,size,vicinity){
  const pad=96,range=size/2+pad
  const nearby=network.segments.around(x,z,range+80)
  const seen=new Set(),candidates=[]
  for(const {a,b,road} of nearby){
    if(road.level)continue
    const count=Math.max(1,Math.round(road.length/56)),step=road.length/count
    if(step<16||step>84)continue
    for(let i=Math.max(0,Math.ceil(a.s/step-.5));i<count&&(i+.5)*step<=b.s+.001;i++){
      const key=road.id*65536+i
      if(seen.has(key))continue
      seen.add(key)
      const mid=road.sample(i*step+step*.5)
      // Include half a row, the road half-width, the largest setback
      // (8.6 m) and half the largest building depth (18.5 m).
      const reach=range+step*.5+road.width+9+maxDepth/2
      if(Math.abs(mid.x-x)>reach||Math.abs(mid.z-z)>reach)continue
      const district=road.service?road.zone:neighborhood(mid.x,mid.z,road.name)
      row(candidates,road,i,step,-1,district,x,z,range)
      if(!road.quay)row(candidates,road,i,step,1,district,x,z,range)
    }
  }
  // Distant blocks need just the lots that can affect this tile.
  // Cache each footprint check in case several addresses overlap it.
  const checked=new Array(candidates.length)
  function viable(i){
    if(checked[i]!==undefined)return checked[i]
    const lot=candidates[i]
    const valid=vacantLot(network,lot)
    if(valid)decorate(lot)
    checked[i]=valid
    return valid
  }
  const result=[]
  // Secondary lots face the nearest avenue across a service court.
  // The southwest piers and the airport retain their low silhouettes.
  const pitch=courtPitch,extent=size/2+(vicinity?44:0)
  for(let i=Math.ceil((x-extent)/pitch);i*pitch<x+extent;i++){
    for(let j=Math.ceil((z-extent)/pitch);j*pitch<z+extent;j++){
      const X=i*pitch,Z=j*pitch,u=X/metre+350,v=Z/metre+470
      if(u<183||u>552||v<185||v>696)continue
      const seed=hash(i,j)
      if(seed%7===0)continue
      const near=network.segments.around(X,Z,53)
      const lot={x:X,z:Z,rx:1,rz:0,seed,width:29+seed%9,depth:25+(seed>>>9)%9}
      let d=Infinity,street
      for(const {a,b,dx,dz,ds,road} of near){
        const t=project(a,b,X,Z),q=(X-a.x-t*dx)**2+(Z-a.z-t*dz)**2
        if(q<d){street=road.name;lot.rx=dx/ds;lot.rz=dz/ds;d=q}
      }
      if(d<38**2||!vacantLot(network,lot,near)||candidates.some((other,i)=>overlaps(lot,other)&&viable(i)))continue
      lot.address='court:'+i+':'+j
      lot.inner=true
      vicinity?.push(lot)
      if(X>=x-size/2&&X<x+size/2&&Z>=z-size/2&&Z<z+size/2){
        result.push(design(lot,neighborhood(X,Z,street)))
      }
    }
  }
  // Include even the rejected frontages in the safety margin. Otherwise
  // a higher priority lot in an adjacent tile can change a courtyard.
  if(vicinity)for(let i=0;i<candidates.length;i++){
    if(viable(i))vicinity.push(candidates[i])
  }
  for(let i=0;i<candidates.length;i++){
    const lot=candidates[i]
    if(lot.x<x-size/2||lot.x>=x+size/2||lot.z<z-size/2||lot.z>=z+size/2)continue
    if(!viable(i)||candidates.some((other,j)=>other.seed>lot.seed&&overlaps(lot,other)&&viable(j)))continue
    // Two storefronts sharing a 10 m cell can be at most two half
    // depths (18.5 m each) plus one cell apart on either axis.
    if(lot.brand!=null&&candidates.some((other,j)=>other.seed>lot.seed&&
      Math.abs(lot.x-other.x)<=maxDepth+shopSize&&Math.abs(lot.z-other.z)<=maxDepth+shopSize&&
      viable(j)&&other.shopCell===lot.shopCell)){
      delete lot.brand
      lot.use='porch'
    }
    result.push(lot)
  }
  return result
}
