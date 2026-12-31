import {city} from './city-layout.js'
import {exits} from './city-routes.js'
import {circlePace,circleRoom,connectDistricts,orderDistrictTraffic} from './city-junctions.js'
import {leaveLane,rejoin,steerBack} from './city-rejoin.js'

const degree=new Map(city.nodes.map(node=>[node.id,0]))
for(const {a,b} of city.roads){
  degree.set(a.id,degree.get(a.id)+1)
  degree.set(b.id,degree.get(b.id)+1)
}
for(const {x,z,dx,dz} of exits){
  const node=city.nodes.find(n=>n.x===x-dx*city.halfWidth&&n.z===z-dz*city.halfWidth)
  degree.set(node.id,degree.get(node.id)+1)
}
export const signalised=node=>node.signalised??degree.get(node.id)>2

// Seconds on the same simulation clock for the signal heads and the drivers.
// Each map can coordinate its own signals. Leave two seconds all red.
const cycle=28
const period=node=>node.phaseCount?14*node.phaseCount:cycle
function phaseTime(node,axis,time){
  const length=period(node)
  const shift=typeof axis==='number'?length-14*axis:axis==='x'?14:0
  return (time+(node.signalOffset??7*node.id)+shift)%length
}
export function green(node,axis,time){
  return !signalised(node)||phaseTime(node,axis,time)<12
}
export function signalPhase(node,axis,time){
  return !green(node,axis,time)?'red':green(node,axis,time+2)?'green':'amber'
}
export function secondsToGreen(node,axis,time){
  return green(node,axis,time)?0:Math.ceil(period(node)-phaseTime(node,axis,time))
}

// At each corner concentric arcs meet the four lanes at the same tangent.
// In left-hand traffic the tightest arc has a 3.5 m radius, leaving room
// for the inside of the body to clear a square curb.
const tangent=9.5
export const stopLine=13

// Density affects the population, never signal timing, reaction speed
// or collision rules. Successive resets reproduce the chosen drive.
const levels={
  empty:{lanes:0,coast:0},
  quiet:{lanes:.34,coast:18},
  normal:{lanes:1.12,coast:49},
  rush:{lanes:1.94,coast:84}
}
// The original Midtown simulation runs the whole grid, including the
// two long deck routes. Keep the former Normal layout as Light.
const midtown={empty:0,quiet:levels.normal.lanes,normal:2.04,rush:3.12}

// The driver starts stationary and may immediately change lanes. Allow
// for that merge on either side and a comfortable approach at 2.3 m/s².
export function openingSpeed(speed,spot,spawn){
  const x=spot.x-spawn.x,z=spot.z-spawn.z
  const c=Math.cos(spawn.yaw),s=Math.sin(spawn.yaw)
  const behind=x*s+z*c
  if(behind<=0||behind>170||Math.abs(x*c-z*s)>9+behind*.06)return speed
  return Math.min(speed,Math.sqrt(4.6*Math.max(0,behind-18)))
}
const street={sti:32,s13:25,r35:17,raptor:14,gt3rs:6,countach:2,aventador:2,laferrari:2}
const highway={sti:19,s13:21,r35:23,raptor:10,gt3rs:11,countach:5,aventador:7,laferrari:4}

// A launch can place several cars in the same field of view. Favour a
// different body style to the leader and the nearby cars in the next
// lane. Keep a small chance of repeats and work with any loaded subset.
export function chooseTraffic(fleet,sample,lane,s){
  if(fleet.length===1)return fleet[0]
  const weights=lane.road?.limit>20||lane.deck?highway:street
  const lead=lane.last
  let beside=lane.adjacent?.last
  while(beside&&beside.s<s-62)beside=beside.ahead
  function weight(spec){
    if(spec.freight&&lane.deck&&Math.abs(lane.offset)<4)return 0
    const n=(weights===highway?spec.highwayWeight:spec.streetWeight)??weights[spec.id]??1
    if(lead&&lead.spec===spec&&lead.s-s<104)return n*.1
    for(let other=beside;other&&other.s<s+62;other=other.ahead)
      if(other.spec===spec)return n*(.1+.005*Math.abs(s-other.s))
    return n
  }
  const total=fleet.reduce((n,c)=>n+weight(c),0)
  let pick=total*sample
  for(const spec of fleet)if((pick-=weight(spec))<0)return spec
  return fleet.at(-1)
}

function network(layout,coastal){
  const junctions=new Map(layout.nodes.map(node=>[node,{node,exits:[],active:new Set(),waiting:new Set()}]))
  const hand=layout.rightHand?-1:1
  const lanes=[]
  function add(from,to,offset,deck){
    const dx=Math.sign(to.x-from.x),dz=Math.sign(to.z-from.z)
    const reverse=deck&&from===deck.b
    const begin=deck?.line.at(reverse?-1:0),end=deck?.line.at(reverse?0:-1)
    const sign=reverse?-1:1
    const sx=deck?sign*begin.nz:dx,sz=deck?-sign*begin.nx:dz
    const ex=deck?sign*end.nz:dx,ez=deck?-sign*end.nx:dz
    const lane={
      x:from.x+tangent*sx+offset*sz,z:from.z+tangent*sz-offset*sx,
      dx:ex,dz:ez,sx,sz,offset,yaw:Math.atan2(-ex,-ez),axis:ex?'x':'z',
      end:junctions.get(to),deck,reverse,
      length:deck?deck.length-2*(tangent-layout.halfWidth):Math.hypot(to.x-from.x,to.z-from.z)-2*tangent
    }
    junctions.get(from).exits.push(lane)
    lanes.push(lane)
    return lane
  }
  // Each direction has two traffic lanes. Link the pairs as they are
  // built instead of searching the entire street graph once per lane.
  function connect(a,b,deck){
    const out=add(a,b,2*hand,deck),back=add(b,a,2*hand,deck)
    out.adjacent=add(a,b,6*hand,deck)
    back.adjacent=add(b,a,6*hand,deck)
    out.adjacent.adjacent=out
    back.adjacent.adjacent=back
  }
  for(const {a,b,diagonal} of layout.roads)if(!diagonal)connect(a,b)
  // Keep the third lane clear for merging at the waterfront exits.
  if(layout.highway)for(const deck of [layout.highway,layout.bay.artery])connect(deck.a,deck.b,deck)
  const districts=coastal?connectDistricts(junctions,tangent):[]
  for(const lane of [...lanes,...districts]){
    if(lane.pack)continue
    const {dx,dz,end,offset}=lane
    // Straight sections use the same yaw as place(), including signed zero.
    lane.forwardX=-Math.sin(lane.yaw+0)
    lane.forwardZ=-Math.cos(lane.yaw+0)
    for(const exit of end.exits){
      if(exit.offset!==offset||exit.sx*dx+exit.sz*dz<0)continue
      const turn=dz*exit.sx-dx*exit.sz // +1 left, -1 right
      if(turn===0)lane.straight={exit,turn,length:2*tangent}
      else if(!signalised(end.node)||turn===(Math.abs(offset)===6?hand:-hand)){
        const radius=tangent-turn*offset
        lane.bend={exit,turn,radius,length:Math.PI*radius/2}
      }
    }
  }
  if(layout.highway)for(const start of lanes)if(start.deck)commute(start)
  return {lanes,districts}
}

// Trace legal turns from the highway exit back to its entrance. Use the
// same signal queues as local traffic. Drivers in different lanes can
// take different routes, since only an outside lane can turn right.
function commute(start){
  const back=new Map()
  const queue=[start]
  for(const lane of queue){
    for(const path of [lane.straight,lane.bend]){
      if(!path)continue
      const next=path.exit
      if(next===start){
        lane.returnPath=path
        for(let at=lane;at!==start;){
          const {prior,turn}=back.get(at)
          prior.returnPath=turn
          at=prior
        }
        return
      }
      if(next.deck||back.has(next))continue
      back.set(next,{prior:lane,turn:path})
      queue.push(next)
    }
  }
}

function place(car,dt){
  const {lane,path,s,speed}=car
  let along=s,across=0,angle=0
  if(path.turn&&s>lane.length){
    angle=path.turn*(s-lane.length)/path.radius
    along=lane.length+path.turn*path.radius*Math.sin(angle)
    across=path.turn*path.radius*(1-Math.cos(angle))
  }
  if(car.change){
    const {start,width,length}=car.change
    const t=Math.min(1,(s-start)/length)
    across=width*(t*t*(3-2*t)-1)
    angle=Math.atan(6*t*(1-t)*width/length)
    if(t>=1)car.change=null
  }
  if(lane.deck){
    const dir=lane.reverse?-1:1,d=(lane.deck.length-lane.length)/2+Math.min(s,lane.length)
    const p=lane.deck.sample(lane.reverse?lane.deck.length-d:d)
    const side=dir*(lane.offset+across),ahead=dir*Math.max(0,along-lane.length)
    car.x=p.x-side*p.nx+ahead*p.nz
    car.z=p.z-side*p.nz-ahead*p.nx
    car.yaw=Math.atan2(-dir*p.nz,dir*p.nx)+angle
    car.groundY=car.bottomY=p.y
    car.groundPitch=car.pitch=dir*Math.atan(p.grade)
  }else{
    car.x=lane.x+lane.dx*along+lane.dz*across
    car.z=lane.z+lane.dz*along-lane.dx*across
    const ramp=lane.road&&s<=lane.length?lane.road.sample(s):null
    car.groundY=car.bottomY=ramp?.y??0
    car.groundPitch=car.pitch=ramp?.pitch??0
    car.yaw=lane.yaw+angle
  }
  // A car coming back from a roundabout can have completed several
  // full revolutions since it last used the grid's canonical headings.
  if(Math.abs(car.yaw-car.prevYaw)>Math.PI)
    car.prevYaw+=Math.round((car.yaw-car.prevYaw)/(2*Math.PI))*2*Math.PI
  car.yawRate=(car.yaw-car.prevYaw)/dt
  if(Object.is(angle,0)&&!lane.deck){
    car.vx=lane.forwardX*speed
    car.vz=lane.forwardZ*speed
  }else{
    car.vx=-Math.sin(car.yaw)*speed
    car.vz=-Math.cos(car.yaw)*speed
  }
  const target=car.change?Math.atan(car.spec.wheelbase*car.yawRate/Math.max(1,speed)):
    angle?Math.min(car.spec.steeringLock,Math.atan(car.spec.wheelbase/path.radius))*path.turn:0
  const steer=car.steering??0
  car.steering=steer+(target-steer)*(1-Math.exp(-14*dt))
  car.signal=car.change?Math.sign(car.change.width):lane.length-s<32?path.turn:0
}

export function capture(car){
  car.prevX=car.x
  car.prevZ=car.z
  car.prevYaw=car.yaw
  car.prevGroundY=car.groundY
  car.prevWheelAngle=car.wheelAngle
  car.prevLift=car.lift
  car.prevRoll=car.roll
  car.prevPitch=car.pitch
}

// Apply the offset after lane placement so the lane and its queue
// keep the same station, even when the lights change during a pursuit.
export function pullOver(car,time,dt){
  const target=time<car.yieldUntil?car.pull:0
  car.shoulder=(car.shoulder??0)+(target-(car.shoulder??0))*(1-Math.exp(-3.2*dt))
  car.x+=Math.cos(car.yaw)*car.shoulder
  car.z-=Math.sin(car.yaw)*car.shoulder
  // Cross traffic has a zero lateral offset for the whole stop.
  // Preserve its braking order until the tail of the convoy clears.
  if(time>=car.yieldUntil&&Math.abs(car.shoulder)<.001)car.shoulder=car.yieldUntil=0
}

// Facing drivers only cut across one another when one goes straight
// and the other takes the long turn. The short turn and the oncoming
// long turn exit in separate lanes four metres apart.
function conflict(a,b){
  return !a.path.turn&&b.path.turn*b.lane.offset<0||!b.path.turn&&a.path.turn*a.lane.offset<0
}

// A queue reaching the previous intersection blocks both approaches.
// Choose the other legal exit before signalling. Only switch again if
// the queue has backed up right to the stop line while waiting at red.
function avoidQueue(car){
  const {lane,path}=car
  const back=path.exit.last
  if(!back||back.s>47||back.speed>5||car.commute&&lane.returnPath)return
  const other=path===lane.straight?lane.bend:lane.straight
  if(!other)return
  const tail=other.exit.last
  if(!tail||tail.s>back.s+26)car.path=other
}

// Drivers on the grid reserve the crossing through waiting/active sets.
// A human driver is in neither set. Check for them before committing to
// a turn across the oncoming lane, while there's still room to wait.
function oncomingPlayer(lane,player,time){
  const {dx,dz,end}=lane
  const x=player.x-end.node.x,z=player.z-end.node.z
  const d=x*dx+z*dz
  if(d< -10||d>145||Math.abs(x*dz-z*dx)>9)return false
  if(Math.abs((player.groundY??0)-(end.node.y??0))>3.5+.08*Math.abs(d))return false
  const closing=-player.vx*dx-player.vz*dz
  // Give a driver waiting at the opposite line time to pull away
  // on green. Once moving, protect the gap even at walking speed.
  // A parked car behind the line only holds the start of this phase.
  if(d<=stopLine+9&&closing>=-.4&&signalised(end.node)&&
      phaseTime(end.node,lane.axis,time)<2.5&&Math.sin(player.yaw)*dx+Math.cos(player.yaw)*dz>.75)return true
  if(closing<.4)return d<=11&&closing>=-.4
  return closing>.72*player.speed&&d<Math.max(21,11+4*closing)
}

// A driver who has crossed the stop line keeps priority until clear.
// Allow neighbours through together, yielding turns across oncoming
// traffic, and keep the crossing clear if the destination lane is backed up.
function canEnter(car,time,distance,player){
  const {lane,path,spec}=car,{end,axis}=lane
  if(time<end.yieldUntil)return false
  const arrival=Math.min(2,distance/Math.max(1,car.speed))
  if(!green(end.node,axis,time)||!green(end.node,axis,time+arrival))return false
  if(player&&path.turn*lane.offset<0&&oncomingPlayer(lane,player,time))return false
  const back=path.exit.last
  if(back&&back.s<(back.spec.length+spec.length)/2+3)return false
  // Give a driver who missed a gap a turn before the next uninterrupted
  // platoon. Opposing crossing turns can pass each other on their inside.
  for(const other of end.waiting){
    if(other.lane.axis!==axis||other.lane.dx===lane.dx&&other.lane.dz===lane.dz)continue
    if(!conflict(car,other))continue
    const back=other.path.exit.last
    const turning=phaseTime(end.node,axis,time)>=5
    if(turning===(other.path.turn*lane.offset<0)&&(!back||back.s>10))return false
  }
  for(const other of end.active){
    // A queue following one path already tracks its leader through the
    // junction. Let it roll as soon as the leader opens a normal gap.
    if(other.lane===lane&&other.s-car.s>(other.spec.length+spec.length)/2+
      (other.path===path?2:3.5)&&(!back||back.s>12))continue
    if(other.lane===lane||other.path.exit===path.exit)return false
    if(other.lane.axis!==axis)return false
    if(other.lane.dx!==lane.dx||other.lane.dz!==lane.dz){
      if(conflict(car,other))return false
    }
  }
  return true
}

const brake=3.6
// Stop for the actual projected footprint, including cars spun across a
// lane. A struck vehicle loses its place in the lane queue immediately.
function clearance(car,other,shift=0){
  const x=other.x-car.x,z=other.z-car.z
  const reach=shift?100:70
  if(Math.abs(x)>reach||Math.abs(z)>reach)return Infinity
  const u=Math.sin(car.yaw),v=Math.cos(car.yaw)
  let along=-x*u-z*v,side=x*v-z*u+shift,yaw=car.yaw
  if(shift&&car.lane.pack){
    // On a sweeping bend a straight look over the shoulder misses the
    // actual lane. Project onto the deck at the other driver's station.
    const s=Math.max(0,Math.min(car.lane.length,car.s+along))
    const p=car.lane.road.sample(s,car.side+shift/4)
    yaw=p.yaw
    const dx=other.x-p.x,dz=other.z-p.z
    along=s-car.s-dx*Math.sin(yaw)-dz*Math.cos(yaw)
    side=dx*Math.cos(yaw)-dz*Math.sin(yaw)
  }
  if(along<=0){
    if(!shift)return Infinity
    // When changing lanes the rear quarter matters too. Leave a
    // following interval for a car we just overtook, plus the ground
    // a faster driver can close while our car is moving sideways.
    const pace=Math.max(0,(other.speed??0)*Math.cos(other.yaw-yaw))
    const gap=(car.spec.length+other.spec.length)/2+2+.82*pace
    if(-along>gap+2.4*Math.max(0,pace-car.speed))return Infinity
  }
  // A vehicle on the viaduct mustn't brake for one directly underneath.
  // Allow for grade. Keep treating a position without a height as local.
  if(other.groundY!=null&&Math.abs(car.groundY-other.groundY)>3.5+.08*Math.abs(along))return Infinity
  const a=Math.abs(Math.sin(other.yaw-yaw)),b=Math.abs(Math.cos(other.yaw-yaw))
  const {length,width}=other.spec
  const margin=Math.abs(side)-(car.spec.width+a*length+b*width)/2
  if(margin>.35)return Infinity
  // At a turn across traffic a stopped truck's nose may come very close
  // to the through lane. Ease past only when its entire footprint is clear.
  if(!shift&&car.crossing&&!car.path.turn&&other.speed<.5&&margin>.13&&Math.cos(other.yaw-yaw)<-.8)
    return Math.max(1.4,along-8)
  return Math.max(0,along-(car.spec.length+a*width+b*length)/2-2)
}

// Leave enough road to clear a stationary obstruction before the next
// crossing. Reserve a gap in the target lane for the entire manoeuvre.
function pass(car,traffic,room,player){
  // The overtaking lane may be across the corridor the driver is
  // making space for. Stay on this side until the last unit passes.
  if(car.yieldUntil>traffic.time)return false
  const {lane,s}=car,target=lane.adjacent
  if(!target||s<18||lane.length-s<52||car.change||car.realign||room<29||room>58||car.speed<5)return false
  if(car.ahead?.lane===lane&&car.ahead.s-s<33)return false
  const shift=target.offset-lane.offset
  if(player&&clearance(car,player,shift)<48)return false
  for(const other of traffic.loose)if(clearance(car,other,shift)<48)return false
  let behind=null,ahead=target.last
  while(ahead&&ahead.lane===target&&ahead.s<s){behind=ahead;ahead=ahead.ahead}
  if(ahead?.lane!==target)ahead=null
  if(ahead&&ahead.s-s<33||behind&&s-behind.s<26)return false
  for(const other of traffic.changing)if(other.lane===lane||other.lane===target)return false
  traffic.unlink(car)
  car.lane=target
  car.ahead=ahead
  if(behind)behind.ahead=car
  else target.last=car
  car.path=car.commute&&target.returnPath?target.returnPath:target.straight??target.bend
  car.change={start:s,width:shift,length:26}
  traffic.changing.add(car)
  return true
}

function advance(car,traffic,dt,player){
  const {time,loose,changing}=traffic
  let obstruction=player?clearance(car,player):Infinity
  for(const other of loose)obstruction=Math.min(obstruction,clearance(car,other))
  if(obstruction<59&&(loose.size||!player?.speed||player.speed<3))pass(car,traffic,obstruction,player)
  const {lane,spec,speed}=car
  const remaining=lane.length-car.s
  const stop=Math.max(0,remaining-(stopLine-tangent)-spec.length/2-.35)
  if(!car.crossing&&remaining<43){
    if(!car.decided){
      car.decided=true
      avoidQueue(car)
    }else if(stop<.5&&car.path.exit.last?.s<9&&secondsToGreen(lane.end.node,lane.axis,time)>2){
      avoidQueue(car)
    }
  }
  const {path}=car
  let target=car.cruise,room=Infinity
  if(lane.deck)target=Math.min(car.cruise*2.25,Math.sqrt(car.cruise**2+2*brake*Math.max(0,remaining-75)))
  if(!car.crossing&&stop<.5)lane.end.waiting.add(car)
  if(path.turn){
    // Ease down to a comfortable lateral acceleration on the arc.
    target=Math.min(target,Math.sqrt(3*path.radius+2*brake*Math.max(0,remaining)))
  }
  if(!car.crossing&&stop<50&&!canEnter(car,time,stop,player))room=stop

  // Each lane is a FIFO queue. No sorting or all-pairs traffic scan is
  // needed as drivers stay in their lanes through the junction.
  const ahead=car.ahead
  const entered=ahead&&ahead.lane===path.exit
  if(ahead&&ahead.lane!==lane&&!entered)car.ahead=null
  else if(ahead){
    // Maintain the gap as a platoon crosses the lane boundary. A tail
    // still in the intersection must see its leader on the next road.
    const gap=ahead.s+(entered?lane.length+path.length:0)-car.s-(ahead.spec.length+spec.length)/2-2
    room=Math.min(room,Math.max(0,gap))
    // Leave at least a second of headway while rolling. Settle completely
    // behind a stationary leader instead of creeping for the whole phase.
    target=Math.min(target,gap<.1?0:gap)
  }
  room=Math.min(room,obstruction)
  for(const other of changing)if(car!==other)room=Math.min(room,clearance(car,other))
  target=Math.min(target,Math.sqrt(2*brake*room))
  if(time<car.yieldUntil)target=Math.min(target,car.giveWay)
  car.speed=Math.min(room/dt,Math.max(speed-6*dt,Math.min(speed+car.accel*dt,target)))
  car.braking=car.speed<speed-.2*dt||car.speed<.1
  const travel=car.speed*dt
  if(!car.crossing&&travel>stop){
    car.crossing=true
    lane.end.waiting.delete(car)
    lane.end.active.add(car)
  }
  car.s+=travel
}

export function initialize(car){
  // Midtown reuses the same truck. The county pool can already have
  // assigned a different vehicle to this slot on its next road.
  if(car.wreck){
    if(car.spec===car.wreck.chassis)car.spec=car.wreck.loaded
    car.wreck=null
  }
  car.roll=car.pitch=car.lift=car.groundY=car.groundPitch=car.groundRoll=car.wheelAngle=0
  car.body=null
  car.bottomY=0
  car.overturned=false
  car.yawRate=0
  car.change=null
  car.detour=0
  capture(car)
}

function placeDistrict(car,dt){
  const {lane,path,s}=car
  const remaining=lane.length-s
  const t=car.change?.phase??1
  const side=car.change?car.side-car.change.sign*(1-t*t*(3-2*t)):car.side
  const point=remaining<0?path.sample(-remaining):lane.road.sample(s,side)
  const angle=car.change?Math.atan(24*t*(1-t)*car.change.sign/car.change.length):0
  const yaw=point.yaw+angle
  const delta=Math.atan2(Math.sin(yaw-car.prevYaw),Math.cos(yaw-car.prevYaw))
  car.yaw=dt?car.prevYaw+delta:yaw
  car.yawRate=dt?delta/dt:0
  car.x=point.x
  car.z=point.z
  car.groundY=car.bottomY=point.y
  car.groundPitch=car.pitch=point.pitch
  car.entry=point.speed>20?s:-1
  car.merge=point.speed>20?remaining:-1
  const approach=lane.road.from.h?s:s+26
  car.limit=Math.min(point.speed>17?point.speed*car.pace:point.speed,
    Math.sqrt(49+4*Math.max(0,Math.min(approach,remaining))))
  const turn=remaining+path.length<35?1:remaining<32?path.turn:0
  car.signal=car.change?.sign??(car.side&&car.merge<300?-1:turn)
  car.vx=-Math.sin(yaw)*car.speed
  car.vz=-Math.cos(yaw)*car.speed
  car.steering=Math.atan(car.spec.wheelbase*car.yawRate/Math.max(.1,car.speed))
}

function advanceDistrict(car,player,loose,dt,time){
  const remaining=car.lane.length-car.s
  let room=player?clearance(car,player):Infinity
  for(const other of loose)room=Math.min(room,clearance(car,other))
  room=Math.min(room,circleRoom(car,remaining,player))
  let obstacle=Math.sqrt(10*room)
  const divided=car.entry>55&&car.merge>310
  const joining=car.merge>0&&car.merge<=310
  const pass=divided&&room>36&&room<64
  let desired=divided&&car.slow?1:0
  if(divided&&car.detour>0)desired=car.side
  if(pass)desired=1-car.side
  let change=desired!==car.side&&!car.change&&!car.realign
  if(change){
    const shift=(desired-car.side)*4
    if(player&&clearance(car,player,shift)<65)change=false
    for(const other of loose)if(clearance(car,other,shift)<65)change=false
  }
  let following=Infinity
  // Search only as far as a full braking distance on this road.
  if(change&&car.behind&&car.behind!==car){
    const back=car.behind,d=car.s-back.s
    if(d<(joining?8:Math.max(22,back.speed*1.5)))change=false
  }
  for(let other=car.next;other&&other.lane===car.lane;other=other.next){
    const d=other.s-car.s
    if(d>135)break
    if(d<(joining?8:Math.max(25,car.speed*1.8)))change=false
    // In the taper, cars in both lanes start following one another
    // before steering across. Waiting for a full passing gap while the
    // inside lane queues can otherwise strand the entire outside lane.
    if(car.side!==other.side&&!other.change&&!car.change){
      if(!joining)continue
      following=Math.min(following,Math.max(0,other.speed+(d-12)*.55))
      continue
    }
    const gap=Math.max(0,d-9)
    room=Math.min(room,gap)
    following=Math.min(following,Math.sqrt(other.speed**2+9*gap),gap)
    break
  }
  if(change){
    car.change={phase:0,length:joining?Math.min(49,21+1.3*car.speed):49,sign:desired-car.side}
    car.side=desired
    if(pass)car.detour=124
  }
  if(car.side&&!divided&&!car.change){
    room=Math.min(room,Math.max(0,car.merge-65))
    obstacle=Math.min(obstacle,Math.sqrt(10*room))
  }
  const target=Math.min(circlePace(car,remaining),obstacle,following,room,time<car.yieldUntil?car.giveWay:Infinity)
  const speed=car.speed
  car.speed=Math.min(room/dt,Math.max(speed-6*dt,Math.min(speed+2*dt,target)))
  if(car.detour>0)car.detour-=car.speed*dt
  car.braking=car.speed<speed-.2*dt||car.speed<.1
  if(car.change&&(car.change.phase+=dt*car.speed/car.change.length)>=1)car.change=null
  const travel=dt*car.speed
  if(!car.crossing&&travel>Math.max(0,remaining-car.spec.length/2-1.4)){
    car.crossing=true
    car.lane.end.active.add(car)
  }
  car.s+=travel
}

// The roads share one traffic loop. Keep the commonly read values in
// the same order when a driver moves between a grid lane and a district.
function trafficState(spec,s,random){
  return {
    spec,s,cruise:spec.freight?8.4+random()*2.1:9.5+random()*4.5,accel:(spec.freight?1.14:1.8)+random()*.8,speed:0,braking:false,
    x:0,z:0,yaw:0,vx:0,vz:0,steering:0,signal:0,
    prevX:0,prevZ:0,prevYaw:0,prevGroundY:0,prevWheelAngle:0,prevLift:0,prevRoll:0,prevPitch:0,
    wheelAngle:0,groundRoll:0,groundPitch:0,groundY:0,lift:0,pitch:0,roll:0,bottomY:0,yawRate:0,
    lane:null,path:null,side:0,entry:-1,merge:-1,detour:0,
    realign:null,recovery:null,body:null,change:null,overturned:false,decided:false,crossing:false,
    response:null,loose:false,shoulder:0,pull:0,yieldUntil:0,giveWay:0,dents:null,nextBurst:0,
    commute:undefined,ahead:undefined,direction:undefined,limit:undefined,
    slow:undefined,pace:undefined,next:undefined,behind:undefined
  }
}

// At busy starts, put a passing car in the next lane even if a short
// block would round down to zero drivers. Project the opening onto the
// actual road so a deck overhead never counts as the street beside us.
function passingStart(lane,spawn,y){
  const c=Math.cos(spawn.yaw),s=Math.sin(spawn.yaw)
  const ahead=lane.offset===-6?21:lane.deck?26:23
  const x=spawn.x-s*ahead,z=spawn.z-c*ahead
  if(lane.deck){
    const {deck,reverse}=lane
    if(spawn.level==null)return
    const dir=reverse?-1:1
    for(const p of deck.line){
      const dx=x-p.x,dz=z-p.z
      if(Math.abs(dx)>28||Math.abs(dz)>28)continue
      const lateral=dx*p.nx+dz*p.nz+dir*lane.offset
      if(Math.abs(lateral)<3.4||Math.abs(lateral)>10)continue
      if(Math.abs(p.nx*c-p.nz*s)<.93||Math.abs(p.y-y)>4)continue
      const at=p.s+dx*p.nz-dz*p.nx
      const station=(reverse?deck.length-at:at)-(deck.length-lane.length)/2
      if(station<=12||station>=lane.length-15)continue
      // On a bend the projected station can be well away from the
      // sample used to find it. Test the actual spawn-relative position.
      const q=deck.sample(at)
      const u=q.x-q.nx*dir*lane.offset-spawn.x,v=q.z-q.nz*dir*lane.offset-spawn.z
      if(-u*s-v*c>=19&&Math.abs(u*c-v*s)>3.4)return station
    }
    return
  }
  if(y>3||Math.abs(lane.dx*s+lane.dz*c)<.96)return
  const dx=x-lane.x,dz=z-lane.z
  const side=Math.abs(dx*lane.dz-dz*lane.dx)
  const station=dx*lane.dx+dz*lane.dz
  if(side>=3.45&&side<10&&station>7&&station<lane.length-9)return station
}

// Fill short blocks along the main avenue without increasing the load
// of every distant side street. Include traffic arriving from behind
// so the lane keeps moving after the first group passes the driver.
function avenueBudget(lane,spawn,rush){
  if(lane.deck||lane.length<43)return 0
  const x=lane.x+lane.dx*lane.length*.5,z=lane.z+lane.dz*lane.length*.5
  const u=x-spawn.x,v=z-spawn.z
  if(Math.abs(u*lane.dz-v*lane.dx)<15&&Math.abs(u*lane.dx+v*lane.dz)<207&&
    Math.abs(lane.dx*Math.sin(spawn.yaw)+lane.dz*Math.cos(spawn.yaw))>.94){
    return Math.min(2,lane.length/(rush?42:68))
  }
  if(Math.abs(x)<110&&z> -172&&z<424)return Math.min(2,lane.length/(rush?79:135))
  return 0
}

export class CityTraffic{
  constructor(spec,coastal=false,density='normal',spawn=city.spawn,layout=city){
    const fleet=Array.isArray(spec)?spec:[spec]
    this.cars=[]
    this.loose=new Set()
    this.changing=new Set()
    this.coast=[]
    this.valley=[]
    const {lanes,districts}=network(layout,coastal&&layout===city&&density!=='empty')
    this.lanes=lanes
    this.decks=lanes.filter(lane=>lane.deck)
    this.districts=districts
    this.time=0
    let seed=319
    this.random=()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      return seed/4294967296
    }
    const level=levels[density]??levels.normal
    const rate=layout.id==='gotham'?midtown[density]??midtown.normal:level.lanes
    if(!rate)return
    // Density is a city-wide budget with closer highway spacing.
    const spacing=lane=>lane.deck?278:layout.highway?510:130
    const slots=layout.river?lanes.reduce((total,lane)=>total+lane.length/spacing(lane),0):0
    const densityScale=slots>360?360/slots:1
    const busy=layout.id==='gotham'&&rate>levels.normal.lanes
    const elevation=busy?layout.locate(spawn.x,spawn.z,spawn.level).baseY:0
    for(const lane of this.lanes){
      // Show both directions immediately while keeping the spawn clear.
      const here=spawn===city.spawn&&!lane.end.node.x&&lane.z*(lane.z+lane.length*lane.dz)<0
      const square=layout.rightHand&&spawn===layout.spawn&&lane.dz&&lane.z>spawn.z-220&&
        lane.z<spawn.z-32&&(lane.x===-2||lane.x===6)
      const budget=Math.max(densityScale*rate*lane.length/spacing(lane),busy?avenueBudget(lane,spawn,density==='rush'):0)
      const pass=busy?passingStart(lane,spawn,elevation):null
      const count=here||square&&!busy?1:Math.max(square||pass!=null?1:0,Math.floor(budget+this.random()))
      const slot=pass==null?-1:Math.min(count-1,Math.max(0,Math.floor((pass-8)*count/(lane.length-22))))
      for(let i=count-1;i>=0;i--){
        const start=lane.dz>0?(lane.offset===2?-42:-20):(lane.offset===2?-35:30)
        const s=i===slot?pass:here?(start-lane.z)/lane.dz:8+(i+.27+this.random()*.46)*(lane.length-22)/count
        if(lane.deck){
          const d=s+(busy?(lane.deck.length-lane.length)/2:0)
          const p=lane.deck.sample(lane.reverse?lane.deck.length-d:d)
          const offset=busy?(lane.reverse?-1:1)*lane.offset:0
          const u=p.x-p.nx*offset-spawn.x,v=p.z-p.nz*offset-spawn.z
          if(Math.hypot(u,v)<(i===slot?19:31))continue
          if(busy&&Math.abs(u*Math.cos(spawn.yaw)-v*Math.sin(spawn.yaw))<3.4&&Math.hypot(u,v)<42)continue
        }else if(!here){
          const u=lane.x+s*lane.dx-spawn.x,v=lane.z+s*lane.dz-spawn.z
          if(Math.hypot(u,v)<(i===slot?19:layout.highway?23:15))continue
          if(busy&&Math.abs(u*Math.cos(spawn.yaw)-v*Math.sin(spawn.yaw))<3.4&&Math.hypot(u,v)<42)continue
        }
        if(busy&&pass!=null&&i!==slot&&Math.abs(s-pass)<12)continue
        const car=trafficState(chooseTraffic(fleet,this.random(),lane,s),s,this.random)
        car.commute=lane.deck?!!car.spec.freight||i%3!==0:!!lane.returnPath
        this.enter(car,lane)
        car.speed=Math.min(car.cruise*(lane.deck?1.9:1),Math.sqrt(2*brake*(lane.length-s-7)))
        initialize(car)
        place(car,1)
        if(busy&&Math.abs(car.groundY-elevation)<5&&Math.cos(car.yaw-spawn.yaw)>.67){
          car.speed=openingSpeed(car.speed,car,spawn)
          car.vx=-Math.sin(car.yaw)*car.speed
          car.vz=-Math.cos(car.yaw)*car.speed
        }
        car.yawRate=0
        capture(car)
        car.index=this.cars.length
        this.cars.push(car)
      }
    }
    for(const lane of districts){
      const {road,length}=lane
      const count=Math.max(1,Math.round(length*level.coast/5000))
      const list=road.name==='Bay Expressway'||road.name==='Shrine Coast'?this.coast:this.valley
      for(let i=count-1;i>=0;i--){
        const s=12+(i+.14+this.random()*.72)*(length-24)/count
        const pos=road.sample(s)
        if(Math.hypot(pos.x-spawn.x,pos.z-spawn.z)<24)continue
        const spec=chooseTraffic(fleet,this.random(),lane,s)
        const car=trafficState(spec,s,this.random)
        initialize(car)
        this.enter(car,lane)
        if(lane.pack){
          car.side=car.slow&&road.limit>20&&s>75&&length-s>310?1:0
          car.speed=Math.min(road.limit>17?road.limit*car.pace:road.limit,
            Math.sqrt(49+4*Math.min(s,length-s)))
          placeDistrict(car,0)
        }else{
          car.speed=Math.min(car.cruise,Math.sqrt(2*brake*(length-s-7)))
          place(car,1)
          car.yawRate=0
        }
        capture(car)
        car.index=this.cars.length
        this.cars.push(car)
        list.push(car)
      }
    }
  }
  unlink(car){
    const lane=car.lane
    if(lane){
      lane.end.active.delete(car)
      lane.end.waiting.delete(car)
      if(lane.waiter===car){
        lane.end.waiting.delete(lane)
        lane.waiter=null
      }
      if(lane.last===car)lane.last=car.ahead?.lane===lane?car.ahead:null
      for(const behind of this.cars)if(behind.ahead===car)behind.ahead=car.ahead
      car.lane=car.ahead=null
    }
  }
  dislodge(car){
    if(car.loose)return
    leaveLane(car)
    this.unlink(car)
    this.changing.delete(car)
    car.change=null
    car.signal=0
    car.loose=true
    car.braking=true
    car.struckAt=this.time
    this.loose.add(car)
  }
  // Replenish a stopped wreck only when both ends are out of sight.
  recycle(car,player){
    if(this.time-car.struckAt<12||car.speed>.5||Math.hypot(car.x-player.x,car.z-player.z)<360)return
    const lanes=car.spec.freight?this.decks:this.lanes
    const lane=lanes[Math.floor(this.random()*lanes.length)]
    if(!lane||lane.last&&(!car.spec.freight||lane.last.s<50)||Math.hypot(lane.x-player.x,lane.z-player.z)<390||
      this.cars.some(o=>Math.hypot(lane.x+20*lane.sx-o.x,lane.z+20*lane.sz-o.z)<14))return
    this.enter(car,lane)
    car.s=20
    car.speed=5
    initialize(car)
    car.dents=car.nextBurst=undefined
    this.incidents?.burned?.delete(car)
    place(car,1)
    car.yawRate=0
    car.loose=car.braking=false
    capture(car)
    this.loose.delete(car)
  }
  enter(car,lane){
    car.recovery=car.realign=null
    car.decided=false
    car.lane=lane
    car.ahead=lane.last
    lane.last=car
    car.crossing=false
    car.direction=lane.road?.sign
    car.side=car.detour=0
    car.entry=car.merge=-1
    if(lane.pack){
      if(car.pace==null){
        // Always consume one pace sample, even for a slower pickup.
        car.slow=this.random()<.57||car.spec.id==='raptor'
        car.pace=(car.slow?.74:.99)+this.random()*.14
      }
      const roll=this.random()
      car.path=lane.choices.find(t=>roll<t.threshold)
    }else{
      const turn=lane.bend?.exit.road?.sign===1 ? .55 : lane.straight?.exit.road?.sign===1 ? .19 : .35
      const local=lane.bend&&(!lane.straight||this.random()<turn)?lane.bend:lane.straight
      car.path=car.commute&&lane.returnPath?lane.returnPath:local
    }
  }
  step(dt,player){
    this.time+=dt
    for(const car of this.loose)rejoin(this,car,player,car.recovery?.lane.pack?placeDistrict:place)
    if(this.districts.length)orderDistrictTraffic(this.districts,this.cars,dt,player)
    for(let i=0;i<this.cars.length;i++){
      const car=this.cars[i]
      capture(car)
      if(car.loose||car.response)continue
      if(car.lane.pack)advanceDistrict(car,player,this.loose,dt,this.time)
      else advance(car,this,dt,player)
      car.wheelAngle-=car.speed*dt/car.spec.wheelRadius
      const {lane,path}=car
      if(car.s>=lane.length+path.length){
        lane.end.active.delete(car)
        if(lane.last===car)lane.last=null
        car.s-=lane.length+path.length
        this.enter(car,path.exit)
      }
      if(car.lane.pack)placeDistrict(car,dt)
      else place(car,dt)
      if(car.realign)steerBack(car,dt)
      if(car.yieldUntil)pullOver(car,this.time,dt)
      if(!car.change&&!car.realign&&this.changing.size)this.changing.delete(car)
    }
  }
}
