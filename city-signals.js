import {city} from './city-layout.js'
import {decks,routeSurface} from './city-routes.js'
import {signalised,signalPhase,secondsToGreen,stopLine} from './city-traffic.js'

const approaches=new WeakMap()

// Match the numbered incoming carriageway, including curved approaches
// under an expressway. Measuring along the road keeps the HUD and cruise
// control on the same stop bar as the painted line and the traffic.
function countyApproach(layout,car){
  const patch=car.suspension?.road??layout.locate(car.x,car.z,car.level)
  const road=layout.network.lines[patch?.roadId]
  if(!road||road.level!==patch.index)return null
  const heading=-Math.sin(car.yaw)*patch.nz+Math.cos(car.yaw)*patch.nx
  if(Math.abs(heading)<.6)return null
  let target=null
  for(const a of road.controls??[]){
    if(a.dir*heading<0)continue
    const d=a.dir*(a.bar-patch.s)-car.spec.length/2
    if(d< -1||d>121||target&&target.metres<d)continue
    target={node:a.node,metres:d,distance:Math.max(0,Math.round(d)),axis:a.axis,yield:a.yield}
  }
  return target
}

// The triangles painted on roundabout approaches and Broadway give
// priority to crossing traffic. Measure to the teeth from the bumper.
export function yieldAhead(car,layout=city,road=layout===city?routeSurface(car.x,car.z):null){
  if(layout.county){
    const target=countyApproach(layout,car)
    return target?.yield?target:null
  }
  const sx=-Math.sin(car.yaw),sz=-Math.cos(car.yaw)
  function marker(node,remaining){
    const distance=remaining-car.spec.length/2
    if(distance< -1||distance>110)return null
    return {node,distance:Math.max(0,Math.round(distance)),yield:true}
  }
  const ramp=car.suspension?.road
  if(layout.river&&ramp?.yieldAt&&sx*ramp.nz-sz*ramp.nx>.75){
    return marker(ramp.yieldNode,ramp.yieldAt-ramp.s)
  }
  if(road&&layout===city){
    const deck=decks.find(d=>d.name===road.name&&d.width===road.halfWidth)
    if(!deck||Math.abs(road.lateral)>deck.width)return null
    const heading=sx*road.nz-sz*road.nx
    if(heading>.75&&deck.end.h)return marker(deck.end,deck.length-road.s-1.45)
    if(heading<-.75&&deck.start.h)return marker(deck.start,road.s-1.45)
  }
  const line=layout.broadway
  if(line)for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    if(car.z<a.z||car.z>b.z)continue
    const len=Math.hypot(b.x-a.x,b.z-a.z),dx=(b.x-a.x)/len,dz=(b.z-a.z)/len
    const x=car.x-a.x,z=car.z-a.z,along=x*dx+z*dz
    if(Math.abs(x*dz-z*dx)>layout.halfWidth||Math.abs(sx*dx+sz*dz)<.85)return null
    const forward=sx*dx+sz*dz>0
    return marker(forward?b:a,(forward?len-along:along)-13.61)
  }
  return null
}

// Only show the light for our actual approach. Looking along the axis at
// a T must never pick a light on the other side of a solid block.
export function nextLight(car,time,layout=city){
  if(layout.county){
    const target=countyApproach(layout,car)
    if(!target||target.yield)return null
    const {node,axis,metres}=target
    const phase=signalPhase(node,axis,time)
    const wait=phase==='red'&&metres<42&&car.speed<1.5?secondsToGreen(node,axis,time):0
    return {...target,green:phase!=='red',amber:phase==='amber',wait}
  }
  if(layout.river&&car.groundY>4)return null
  if(!approaches.has(layout))approaches.set(layout,[...layout.roads.filter(r=>!r.diagonal),...layout.ramps])
  const sx=-Math.sin(car.yaw),sz=-Math.cos(car.yaw)
  if(Math.max(Math.abs(sx),Math.abs(sz))<.85)return null
  const axis=Math.abs(sx)>Math.abs(sz)?'x':'z',across=axis==='x'?'z':'x'
  const forward=(axis==='x'?sx:sz)>0
  for(const {a,b,half} of approaches.get(layout)){
    if(a[axis]===b[axis]||Math.abs(car[across]-a[across])>(half??layout.halfWidth))continue
    if(car[axis]<a[axis]||car[axis]>b[axis])continue
    const node=forward?b:a
    const distance=Math.abs(car[axis]-node[axis])-stopLine-car.spec.length/2
    if(!signalised(node)||distance< -1||distance>125)return null
    const phase=signalPhase(node,axis,time)
    const wait=phase==='red'&&distance<42&&car.speed<1.5?secondsToGreen(node,axis,time):0
    return {node,metres:distance,distance:Math.max(0,Math.round(distance)),green:phase!=='red',amber:phase==='amber',wait}
  }
  return null
}
