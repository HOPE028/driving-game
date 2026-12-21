import {city} from './city-layout.js'
import {decks,routeSurface} from './city-routes.js'
import {signalised,signalPhase,secondsToGreen,stopLine} from './city-traffic.js'

const approaches=new WeakMap()

// The triangles painted on roundabout approaches and Broadway give
// priority to crossing traffic. Measure to the teeth from the bumper.
export function yieldAhead(car,layout=city,road=layout===city?routeSurface(car.x,car.z):null){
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
    if(car.groundY>1.2)return null
    const sx=-Math.sin(car.yaw),sz=-Math.cos(car.yaw)
    let first=null
    for(const node of layout.junctions.signals.at(car.x,car.z)){
      const x=node.x-car.x,z=node.z-car.z
      const d=x*sx+z*sz-stopLine-car.spec.length/2
      if(d< -1||d>121||first&&first.metres<d||Math.abs(x*sz-z*sx)>8.7)continue
      const p=node.axis
      const axis=Math.abs(sx*p.nz-sz*p.nx)>.71?'x':'z'
      const phase=signalPhase(node,axis,time)
      const wait=phase==='red'&&d<42&&car.speed<1.5?secondsToGreen(node,axis,time):0
      first={node,metres:d,distance:Math.max(0,Math.round(d)),green:phase!=='red',amber:phase==='amber',wait}
    }
    return first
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
