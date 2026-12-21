import {landAt,parkAt,beachAt,metre,reserved} from './gotham-geography.js'
import {project,offset} from './gotham-network.js'

// Stable street addresses keep plots identical across tile boundaries
// and after a return trip, without a county-sized list of houses.
function hash(x,z){
  let v=Math.imul(x,0x1f123bb5)^Math.imul(z,0x5f356495)
  v=Math.imul(v^v>>>16,0x7feb352d)
  return (v^v>>>15)>>>0
}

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
    if(d<.01||d<road.width+3.2+reach/(2*d))return false
  }
  return true
}

function overlaps(a,b){
  const x=a.x-b.x,z=a.z-b.z
  if(x*x+z*z>3200)return false
  const c=Math.abs(a.rx*b.rx+a.rz*b.rz),s=Math.abs(a.rx*b.rz-a.rz*b.rx)
  return Math.abs(x*a.rx+z*a.rz)*2<a.width+c*b.width+s*b.depth&&
    Math.abs(x*a.rz-z*a.rx)*2<a.depth+c*b.depth+s*b.width&&
    Math.abs(x*b.rx+z*b.rz)*2<b.width+c*a.width+s*a.depth&&
    Math.abs(x*b.rz-z*b.rx)*2<b.depth+c*a.depth+s*a.width
}

function address(network,road,s,sign,k,spacing,x,z,range){
  const p=road.sample(s),seed=hash(road.id+1,sign*(k+1))
  const width=spacing-1-(seed%29)*.09,depth=17+(seed>>>8)%9
  const q=offset(p,sign*(road.width+5.3+depth/2))
  if(Math.abs(q.x-x)>range||Math.abs(q.z-z)>range)return
  const lot={x:q.x,z:q.z,rx:-p.nz*sign,rz:p.nx*sign,width,depth,seed}
  const u=q.x/metre+350,v=q.z/metre+470
  const outskirts=u<180||v<140||u>583
  if(outskirts&&seed%5!==0)return
  if(outskirts&&u<111&&v<111)return
  const plot=network.segments.around(q.x,q.z,38)
  if(!vacantLot(lot,plot))return
  const diamond=((u-374)/79)**2+((v-601)/65)**2
  const uptown=((u-424)/72)**2+((v-307)/53)**2
  const centre=Math.max(0,1-Math.min(diamond,uptown))
  const docks=(v>570&&u<256)||v>684||u>484&&v>511
  const floors=outskirts||docks?2+seed%5:5+seed%11+Math.floor(centre*(9+(seed>>>11)%47))
  lot.crown=floors>28&&(seed>>4)%3===0
  lot.height=floors*3.36+4.85
  lot.kind=outskirts||docks?1:centre>.21?3+(seed>>>13)%3:[0,1,2,3,6,7][(seed>>>9)%6]
  lot.billboard=diamond<.43||v<218&&u>359
  lot.docks=docks
  return lot
}

export function parcels(network,x,z,size){
  const pad=55,range=size/2+pad
  const nearby=network.segments.around(x,z,range+45)
  const seen=new Set(),candidates=[]
  for(const {a,b,road} of nearby){
    if(road.level)continue
    const count=Math.max(1,Math.floor(road.length/29)),step=road.length/count
    if(step<16||step>49)continue
    for(let i=Math.max(0,Math.ceil(a.s/step-.5));i<count&&(i+.5)*step<=b.s+.001;i++){
      const key=road.id*65536+i
      if(seen.has(key))continue
      seen.add(key)
      for(const dir of [-1,1]){
        if(road.quay&&dir>0)continue
        const lot=address(network,road,(i+.5)*step,dir,i,step,x,z,range)
        if(lot)candidates.push(lot)
      }
    }
  }
  const result=[]
  // Secondary lots face the nearest avenue across a service court.
  // The southwest piers and the airport retain their low silhouettes.
  const pitch=51
  for(let i=Math.ceil((x-size/2)/pitch);i*pitch<x+size/2;i++){
    for(let j=Math.ceil((z-size/2)/pitch);j*pitch<z+size/2;j++){
      const X=i*pitch,Z=j*pitch,u=X/metre+350,v=Z/metre+470
      if(u<183||u>552||v<185||v>696)continue
      const seed=hash(i,j)
      if(seed%7===0)continue
      const near=network.segments.around(X,Z,53)
      const lot={x:X,z:Z,rx:1,rz:0,seed,width:29+seed%9,depth:25+(seed>>>9)%9}
      let d=Infinity
      for(const {a,b,dx,dz,ds} of near){
        const t=project(a,b,X,Z),q=(X-a.x-t*dx)**2+(Z-a.z-t*dz)**2
        if(q<d){lot.rx=dx/ds;lot.rz=dz/ds;d=q}
      }
      if(d<38**2||!vacantLot(lot,near)||candidates.some(other=>overlaps(lot,other)))continue
      const central=Math.hypot(u-381,v-603)<57||Math.hypot(u-418,v-306)<44
      lot.height=central?54+seed%151:15+seed%46
      lot.crown=central&&seed%3===0
      lot.kind=central?3+seed%3:seed%8
      lot.inner=true
      result.push(lot)
    }
  }
  for(const lot of candidates){
    if(lot.x<x-size/2||lot.x>=x+size/2||lot.z<z-size/2||lot.z>=z+size/2)continue
    if(candidates.some(other=>other.seed>lot.seed&&overlaps(lot,other)))continue
    result.push(lot)
  }
  return result
}
