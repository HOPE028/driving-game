import {city} from './city-layout.js'
import {districtFor} from './city-starts.js'
import {planTrip} from './city-guide.js'

export const hikariLandmarks=[
  {name:'Hikari Tower',spawn:{x:0,z:-296}},
  {name:'Minato Bridge',spawn:{x:750,z:-1422}},
  {name:'Hinoki Tunnel',spawn:{x:-844,z:-146}}
]

// The stops are points on the actual driving network. In particular,
// the longer coastal drive comes home on the other side of the bay.
function drive(name,...stops){
  return {name,stops:stops.map(stop=>typeof stop==='string'?districtFor(stop):stop)}
}
const [tower,bridge,tunnel]=hikariLandmarks
const hikari=[
  drive('Old Town to the pier','oldtown','maple','hinoki',tunnel,'inari','hoshino','market','pier'),
  drive('Bay loop','oldtown','bay',bridge,'coast',tower,'central'),
  drive('Western express','nishi','hoshino','market','pier')
]
// Aim at a point on the ramp itself so navigation cannot send a driver
// through the intersection underneath the westbound carriageway.
const waterfront=districtFor('river')
const {bay,river}=waterfront.layout
const eastRamp=bay.ramps.find(r=>r.access?.name==='River Drive'&&!r.access.exit&&r.access.side<0)
const crossing=river.bridges.find(r=>r.a.cross==='51st St')
const gotham=[
  drive('Bridge and Broadway','narrows','east-tunnel','civic','broadway','gotham'),
  drive('Dockside lights','aparo','dixon','civic','gotham'),
  drive('River and Crosstown',
    {name:'River Drive north',spawn:{x:waterfront.spawn.x,z:279}},
    {name:'Crosstown East',spawn:eastRamp.sample(86)},
    'eastend','cross',
    {name:'51st Street Bridge',spawn:{x:(river.west+river.east)/2,z:crossing.a.z}},
    'gotham')
]
export const scenicDrives=(layout=city)=>layout.drives??(layout===city?hikari:gotham)

// Plan the following leg from the approach lane and heading we expect
// to arrive on. This matters at divided roads where a stop can be reached
// from either direction. Never join the two sides with a straight line.
function arrival(points,fallback){
  const p=points.at(-1),q=points.at(-2)
  return {x:p.x,z:p.z,yaw:q?Math.atan2(q.x-p.x,q.z-p.z):fallback}
}
function preview(plans,i,end){
  const lines=[],stops=[]
  let length=0,next
  for(let j=i+1;j<plans.length;j++){
    const leg=plans[j].route(end)
    next??=leg.cue
    lines.push(leg.points)
    stops.push(leg.points.at(-1))
    length+=leg.length
    end=arrival(leg.points,end.yaw)
  }
  return {length,lines,stops,next}
}

// A scenic drive has no clock. Follow a normal, reroutable waypoint,
// advance as it comes into reach, and leave the last stop in free roam.
export function planDrive(drive,layout=city){
  const plans=drive.stops.map(stop=>planTrip(stop.spawn,stop.name,layout))
  let i=0,tail,entry
  return {
    get target(){return plans[i].target},
    reset(){i=0;tail=entry=null},
    route(car){
      let leg=plans[i].route(car)
      while(leg.arrived&&i+1<plans.length){
        leg=plans[++i].route(car)
        tail=null
      }
      if(!leg.arrived){
        const end=arrival(leg.points,car.yaw??0)
        if(!tail||Math.hypot(end.x-entry.x,end.z-entry.z)>.1||Math.cos(end.yaw-entry.yaw)<.95){
          entry=end
          tail=preview(plans,i,end)
        }
        // On the approach, call out a nearby turn beyond the waypoint
        // in time for braking. The driver needn't stop or tap anything.
        if(leg.cue.action==='Ahead'&&tail.next&&tail.next.action!=='Ahead'&&leg.length+tail.next.metres<220){
          leg.cue={...tail.next,metres:leg.length+tail.next.metres}
        }
      }
      return {...leg,number:i+1,count:plans.length,future:tail,total:leg.length+(tail?.length??0)}
    }
  }
}
