import {city} from './city-layout.js'
import {decks,circles,trafficRoad,trafficTurn} from './city-routes.js'

const limits={
  'Bay Expressway':26,'Nishi Expressway':28,'Hoshino Bridge':25,'Hinoki Pass':16,'Harbour Road':17
}

// Sample immutable road geometry once. Queues and reservations belong
// to one trip and must never be shared across a reset or between players.
let geometry
function routes(trim){
  const roads=[]
  for(const deck of decks)for(const sign of [1,-1]){
    roads.push(trafficRoad(deck,sign,limits[deck.name]??14,trim))
  }
  return roads
}

export function connectDistricts(junctions,tangent){
  const roads=geometry??=routes(tangent-city.halfWidth)
  const hubs=new Map(circles.map(node=>[node,{node,active:new Set(),waiting:new Set(),exits:[]}]))
  function junction(mouth){
    if(mouth.h)return hubs.get(mouth.h)
    return junctions.get(city.nodes.find(n=>n.x===mouth.x-mouth.dx*city.halfWidth&&
      n.z===mouth.z-mouth.dz*city.halfWidth))
  }
  const lanes=roads.map(road=>{
    const {from,to,length}=road
    const {x,z,yaw}=road.sample(0)
    const {dx,dz}=from
    const lane={road,length,x,z,yaw,dx,dz,sx:dx,sz:dz,axis:dx?'x':'z',offset:2,end:junction(to)}
    if(to.h)lane.pack=[]
    junction(from).exits.push(lane)
    return lane
  })
  for(const lane of lanes){
    if(!lane.pack)continue
    const from=lane.road.to
    let total=0
    lane.choices=lane.end.exits.map(exit=>{
      const to=exit.road.from
      // Most drivers continue along the through route. A few use a
      // circle to turn back. Signal on the approach and again at exit.
      const cross=from.dx*to.dz-from.dz*to.dx
      const turn=from===to?-1:cross
      // The ramps feed just one inner lane on a local street. Keep most
      // through traffic on the surrounding roads instead of funnelling
      // every second car into the same signal queue.
      const weight=from===to ? .06 : (!cross?1.6:1)*(exit.pack?1:.36)
      total+=weight
      return {...trafficTurn(from,to),exit,turn,threshold:total}
    })
    for(const path of lane.choices)path.threshold/=total
  }
  return lanes
}

// A circulating human driver isn't in the AI reservation set. Project
// them onto the same clockwise arc so a driver entering on the tangent
// can see them coming around a bend, even when they are off to the side.
function playerRoom(car,player,remaining,station,stop){
  const h=car.lane.end.node,x=player.x-h.x,z=player.z-h.z
  if(Math.abs(x)>h.outer||Math.abs(z)>h.outer||Math.abs(player.groundY-h.y)>3.5)return Infinity
  const radius=Math.hypot(x,z),r=car.path.perimeter/(2*Math.PI)
  if(Math.abs(radius-r)>6)return Infinity
  const speed=((player.vz??0)*x-(player.vx??0)*z)/radius
  if(speed<.62*player.speed||player.speed<.4&&Math.abs(radius-r)>3)return Infinity
  const {perimeter}=car.path
  const gap=(Math.atan2(z,x)*r-station+2*perimeter)%perimeter
  if(car.crossing){
    if(gap>40||remaining+car.path.length<gap+10)return Infinity
    return Math.max(0,gap-8)
  }
  // A fast car closes a much larger gap while we accelerate to ring
  // speed. Keep the warning local to the approaching side of the circle.
  const closing=Math.min(perimeter*.3,14+1.35*speed+2*Math.max(0,speed-7))
  return gap<10||perimeter-gap<closing?stop:Infinity
}

// Between mouths, cars from different roads occupy the very same
// clockwise lane. Reserve a gap before entering and then follow the
// circulating traffic, even if it came from another arm of the circle.
export function circleRoom(car,remaining,player){
  if(remaining>34)return Infinity
  const {lane,path,spec,crossing}=car
  const stop=Math.max(0,remaining-spec.length/2-1.4)
  const station=path.station-(crossing?remaining:spec.length/2+1.4)
  const {perimeter}=path
  let room=player?playerRoom(car,player,remaining,station,stop):Infinity
  for(const other of lane.end.active){
    if(other===car)continue
    const left=other.lane.length-other.s
    // The entry and exit bends at one mouth are on opposite sides of
    // the centreline. Counting both as circulating traffic causes the
    // two queues on a busy two-way road to block one another.
    if(remaining> -35&&left+other.path.length<35&&lane.road.to===other.path.exit.road.from)continue
    if(left> -35&&remaining+path.length<35&&other.lane.road.to===path.exit.road.from)continue
    const ahead=other.path.station-left-station
    const gap=(ahead+2*perimeter)%perimeter
    if(!crossing){
      if(gap<10||perimeter-gap<13)return stop
    }else room=Math.min(room,Math.max(0,gap-9))
  }
  const back=path.exit.last
  if(back){
    if(!crossing&&back.s<10&&back.speed<3)return stop
    room=Math.min(room,Math.max(0,remaining+path.length+back.s-9))
  }
  return room
}

// A driver waiting at the teeth can be the player. Use the direction of
// the mouth so a parked car on the shoulder or in the exit lane doesn't
// hold back circulating traffic.
function waitingAt(lane,driver,player){
  if(player&&player.speed<.4){
    const m=lane.road.to,x=player.x-m.x,z=player.z-m.z
    const ahead=x*m.dx+z*m.dz-player.spec.length*.5
    const side=z*m.dx-x*m.dz
    if(ahead>-.5&&ahead<9&&side>=0&&side<m.w&&
      Math.sin(player.yaw)*m.dx+Math.cos(player.yaw)*m.dz>.8)return player
  }
  if(!driver||driver.speed>.2||lane.length-driver.s>driver.spec.length*.5+1.6)return
  const back=driver.path.exit.last
  if(!back||back.s>=10||back.speed>=3)return driver
}

// In a long stream leave a gap by easing off for a few seconds upstream.
// Only slow a driver whose path continues across the blocked entrance.
// Usual priorities, braking distance and the full gap test still apply.
export function circlePace(car,remaining){
  if(!car.crossing||!car.lane.end.waiting.size)return car.limit
  const {path}=car
  const here=path.station-remaining
  for(const arm of car.lane.end.waiting){
    if(path.exit.road.from===arm.road.to)continue
    const target=arm.choices[0].station-arm.waiter.spec.length*.5-1.4
    const d=(target-here+2*path.perimeter)%path.perimeter
    if(d>14&&d<57&&remaining+path.length>d+11)return Math.min(car.limit,3.7)
  }
  return car.limit
}

// Only cars still on a deck share its overtaking lanes. Build short
// ordered lists, with no artificial wrap from one end to the other.
export function orderDistrictTraffic(lanes,cars,dt,player){
  for(const lane of lanes)if(lane.pack)lane.pack.length=0
  for(const car of cars)if(!car.loose&&car.lane?.pack)car.lane.pack.push(car)
  for(const lane of lanes){
    const {pack}=lane
    if(!pack)continue
    pack.sort((a,b)=>a.s-b.s)
    let front
    for(let i=0;i<pack.length;i++){
      pack[i].next=pack[i+1]
      pack[i].behind=pack[i-1]
      if(!pack[i].crossing)front=pack[i]
    }
    const first=waitingAt(lane,front,player)
    if(!first&&!lane.waiter)continue
    lane.waitTime=first===lane.waiter?lane.waitTime+dt:0
    lane.waiter=first
    // One invitation per stop. A parked player mustn't repeatedly
    // slow a whole roundabout, even if they wait here for minutes.
    const courtesy=lane.waitTime-5.5
    if(courtesy>=0&&courtesy<5)lane.end.waiting.add(lane)
    else lane.end.waiting.delete(lane)
  }
}
