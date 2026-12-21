import {landAt,parkAt,beachAt,metre,reserved} from './gotham-geography.js'
import {project,offset} from './gotham-network.js'

import {hash,neighborhood,design,businessAt} from './gotham-design.js'

function vacantLot(lot,near){
  const {x,z,width,depth,rx,rz}=lot
  if(!landAt(x,z)||parkAt(x,z)||beachAt(x,z)||reserved(x,z,Math.hypot(width,depth)/2))return false
  for(const u of [-width/2,width/2])for(const d of [-depth/2,depth/2]){
    const X=x+u*rx+d*rz,Z=z+u*rz-d*rx
    if(!landAt(X,Z)||parkAt(X,Z)||beachAt(X,Z))return false
  }
  // Inflate the actual rotated footprint by each road width and the
  // sidewalk. Check both ends of the projection on a bend.
  const radius=Math.hypot(width,depth)/2+19
  for(const seg of near){
    const {road,a,b,dx,dz}=seg
    if(Math.abs(x-seg.mid.x)>radius+seg.ds/2||Math.abs(z-seg.mid.z)>radius+seg.ds/2)continue
    const t=project(a,b,x,z),u=x-a.x-dx*t,v=z-a.z-dz*t
    const reach=Math.abs((u*rx+v*rz)*width)+Math.abs((u*rz-v*rx)*depth)
    const d=Math.hypot(u,v)
    if(d<.01||d<road.width+(road.service?1.29:3.2)+reach/(2*d))return false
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
function address(network,road,s,sign,k,spacing,x,z,range,district,token){
  const p=road.sample(s),seed=hash(token,sign*(k+1))
  const width=Math.min(spacing,74)-.44-(seed%9)*.093
  const depth=Math.min(37,11+width*.34+(seed>>>8)%8)
  const setback=road.service?1.65:district==='estate'?8.6:5.3
  const q=offset(p,sign*(road.width+setback+depth/2))
  if(Math.abs(q.x-x)>range||Math.abs(q.z-z)>range)return
  const lot={x:q.x,z:q.z,rx:-p.nz*sign,rz:p.nx*sign,width,depth,seed,street:road.name,
    address:token+':'+sign+':'+k,service:!!road.service}
  if((district==='estate'||district==='suburb')&&seed%4!==0)return
  const near=network.segments.around(q.x,q.z,Math.hypot(width,depth)/2+18)
  if(!vacantLot(lot,near))return
  design(lot,district)
  if(road.service){lot.use='yard';lot.billboard=false}
  if(lot.use==='store'||lot.use==='cafe'){
    const X=q.x-lot.rz*depth/2,Z=q.z+lot.rx*depth/2
    lot.brand=businessAt(X,Z)
    lot.shopCell=Math.floor(X/10)+65536*Math.floor(Z/10)
  }
  return lot
}

function row(network,candidates,road,i,step,sign,x,z,range){
  const start=i*step,mid=road.sample(start+step*.5)
  const district=road.service?road.zone:neighborhood(mid.x,mid.z,road.name)
  const n=hash(road.id+17,sign*(i+1))%10
  const broad=district==='industrial'||district==='harbor'||district==='central'||district==='civic'
  const fine=district==='village'||district==='night'||district==='garden'
  const parts=Math.min(Math.max(1,Math.floor(step/9)),broad?(n<5?1:n<9?2:3):fine?2+n%4:1+n%3)
  let u=0
  for(let j=0;j<parts;j++){
    const stop=j+1===parts?step:step*(j+.82+(hash(i+road.id,j)%36)/100)/parts
    const lot=address(network,road,start+(u+stop)*.5,sign,i*8+j,stop-u,x,z,range,district,road.id+1)
    if(lot)candidates.push(lot)
    u=stop
  }
}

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
      for(const dir of [-1,1]){
        if(road.quay&&dir>0)continue
        row(network,candidates,road,i,step,dir,x,z,range)
      }
    }
  }
  const result=[]
  // Secondary lots face the nearest avenue across a service court.
  // The southwest piers and the airport retain their low silhouettes.
  const pitch=51,extent=size/2+(vicinity?44:0)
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
      if(d<38**2||!vacantLot(lot,near)||candidates.some(other=>overlaps(lot,other)))continue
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
  if(vicinity)for(const lot of candidates)vicinity.push(lot)
  for(const lot of candidates){
    if(lot.x<x-size/2||lot.x>=x+size/2||lot.z<z-size/2||lot.z>=z+size/2)continue
    if(candidates.some(other=>other.seed>lot.seed&&overlaps(lot,other)))continue
    if(lot.brand!=null&&candidates.some(other=>other.shopCell===lot.shopCell&&other.seed>lot.seed)){
      delete lot.brand
      lot.use='porch'
    }
    result.push(lot)
  }
  return result
}
