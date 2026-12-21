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

// Between mouths, cars from different roads occupy the very same
// clockwise lane. Reserve a gap before entering and then follow the
// circulating traffic, even if it came from another arm of the circle.
export function circleRoom(car,remaining){
  if(remaining>34)return Infinity
  const {lane,path,spec,crossing}=car
  const stop=Math.max(0,remaining-spec.length/2-1.4)
  const station=path.station-(crossing?remaining:spec.length/2+1.4)
  const {perimeter}=path
  let room=Infinity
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

// Only cars still on a deck share its overtaking lanes. Build short
// ordered lists, with no artificial wrap from one end to the other.
export function orderDistrictTraffic(lanes,cars){
  for(const lane of lanes)if(lane.pack)lane.pack.length=0
  for(const car of cars)if(!car.loose&&car.lane?.pack)car.lane.pack.push(car)
  for(const {pack} of lanes){
    if(!pack)continue
    pack.sort((a,b)=>a.s-b.s)
    for(let i=0;i<pack.length;i++){
      pack[i].next=pack[i+1]
      pack[i].behind=pack[i-1]
    }
  }
}
