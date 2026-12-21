import {Batch} from './scenery.js'
import {gotham} from './gotham-layout.js'

const steel=0x3b4c59,iron=0x18232f,rust=0x986143,brass=0xd59452
const sides=[-1,1]

// One shared mesh per passing train. Keep all the glass, lit interiors,
// wheels and door seams in the same draw, including the side seen below.
function localTrain(root,b){
  const batch=new Batch('Gotham · elevated train')
  const p=b.frame(0,0,1,0)
  const box=(...args)=>p.box(...args,batch)
  for(let i=0;i<5;i++){
    const x=(i-2)*17.8
    box(x,1.91,0,17.26,2.88,3,0x647387)
    box(x,3.46,0,16.97,.22,2.6,0x5c6776)
    box(x,.38,0,16,.39,2.51,iron)
    box(x,3.69,0,8,.25,2,steel)
    if(i<4)box(x+8.9,1.8,0,.6,2.54,1.98,iron)
    for(const k of sides){
      box(x+5.42*k,.28,0,2.6,.61,2.92,iron)
      box(x,1.08,k*1.51,17.17,.28,.02,0xa1223b)
      box(x,2.28,k*1.51,17.13,1.35,.02,iron)
      for(let j=-5;j<=5;j++){
        const u=x+j*1.5
        const door=Math.abs(j)===3
        if(door)box(u,1.81,k*1.54,1.54,2.55,.041,0x455365)
        box(u,2.25,k*1.57,1.23,.94,.04,(i+j)%3?0xffe7b2:0xbed5e2)
        if(door)box(u,1.79,k*1.61,.081,2.62,.03,iron)
        else if(j%2===0)box(u-.34,1.91,k*1.61,.36,.29,.03,steel)
      }
      if(i===4||i===0){
        const end=x+(i===4?8.67:-8.67)
        box(end,2.31,k*.74,.13,1.16,1.12,0x142733)
        box(end,1.22,k*.94,.14,.21,.3,i===4?0xffffdc:0xff493f)
      }
    }
  }
  const train=batch.finish(root)
  train.matrixAutoUpdate=train.matrixWorldAutoUpdate=true
  return train
}

// Carry the tracks over the cross streets on long spans. Site both legs
// of each trestle on unobstructed pavement, including at diagonal corners.
export function elevatedLine(root,b,max){
  const z=gotham.nodes.find(n=>n.cross==='54th St').z
  const {river}=gotham
  const l=gotham.bounds.minX-6,r=river.north.r,w=r-l
  const p=b.frame((l+r)/2,z,1,0)
  const {at,box}=p
  const ironwork=(...args)=>box(...args,b.metal)
  ironwork(0,10.16,0,w,.53,10.4,iron)
  for(const k of sides){
    ironwork(0,10.13,5.26*k,w,1.54,.21,steel)
    for(const y of [9.31,10.91])ironwork(0,y,5.27*k,w,.13,.49,rust)
    for(const rail of [1.35,3.34])ironwork(0,10.57,rail*k,w,.24,.16,iron)
    if(max)ironwork(0,11.7,k*5.04,w,.08,.08,brass)
    // Set each end inside a station canopy at the edge of town.
    const x=k*(w/2-11)
    ironwork(x,15.09,0,22,.39,11.6,iron)
    for(const side of sides){
      ironwork(x,12.74,side*5.3,22,4.46,.24,steel)
      for(let n=-5;n<=5;n++)box(x+n*1.91,13,side*5.46,1.67,1.18,.11,0xe4ae77,b.lights)
    }
  }
  const count=Math.round(w/4.5)
  let last=-Infinity
  for(let i=0;i<count;i++){
    const u=w*((i+.5)/count-.5)
    ironwork(u,9.84,0,.28,.46,10.51,steel)
    for(const k of sides){
      ironwork(u,10.09,k*5.41,.18,1.54,.25,iron)
      if(max){
        ironwork(u,11.3,k*5.04,.09,.91,.08,steel)
        for(const y of [9.61,10.59])box(u,y,k*5.55,.08,.08,.05,brass,b.relief)
      }
      if(i%5===0){
        box(u,9.47,k*3.41,1.65,.16,.57,0xffd699,b.lights)
        b.halo(at(u,9.23,k*3.41),5.18,0xffaf5b,1.16)
        b.spill(at(u,0,k*3.41),13,0xffae56,.81)
      }
    }
    if(u-last<22)continue
    const x=at(u,0,0)[0]
    let free=true
    for(const k of sides){
      const v=z+k*9.53
      // A centre on paving is not enough. The entire flared footing
      // must clear the avenue, including the turn at the bridge end.
      for(const du of [-.75,.75])for(const dv of [-.75,.75])
        if(gotham.heightNear(x+du,v+dv)<.14)free=false
      b.solids.query(x-1.4,v-1.23,x+1.4,v+1.23,()=>{free=false})
    }
    if(!free)continue
    last=u
    ironwork(u,9.42,0,1.24,.85,20.55,steel)
    ironwork(u,9,0,1.47,.16,20.63,iron)
    for(const k of sides){
      const v=k*9.53
      b.solids.addBox(x,z-v,1.25,1.24,9.7)
      if(x>river.west&&x<river.east)ironwork(u,-1.49,v,2.22,3.64,2.64,iron)
      ironwork(u,4.66,v,1.04,9,1.02,steel)
      ironwork(u,1.1,v,1.32,1.92,1.29,iron)
      ironwork(u,1.74,v,1.36,.14,1.32,brass)
      for(const s of sides){
        ironwork(u+s*.51,5.5,v,.17,6.95,1.21,iron)
        const q=(h,d)=>at(u+s*.52,h,d*k)
        b.metal.quad(q(6.24,9.21),q(8.96,5.35),q(9.16,5.35),q(9.16,9.21),steel)
      }
    }
  }
  if(!max)return
  const east=localTrain(root,b),west=east.clone()
  west.rotation.y=Math.PI
  root.add(west)
  return time=>{
    // Wrap beyond the ends of the line, hidden by the station walls.
    const span=w+120
    east.position.set(l-60+(time*18+93)%span,10.71,z+2.34)
    west.position.set(r+60-(time*16+744)%span,10.71,z-2.34)
  }
}
