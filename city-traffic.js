import {city} from './city-layout.js'
import {coastLoop,exits} from './city-routes.js'

const degree=new Map(city.nodes.map(node=>[node.id,0]))
for(const {a,b} of city.roads){
  degree.set(a.id,degree.get(a.id)+1)
  degree.set(b.id,degree.get(b.id)+1)
}
for(const {x,z,dx,dz} of exits){
  const node=city.nodes.find(n=>n.x===x-dx*city.halfWidth&&n.z===z-dz*city.halfWidth)
  degree.set(node.id,degree.get(node.id)+1)
}
export const signalised=node=>degree.get(node.id)>2

// Seconds on the same simulation clock for the signal heads and the drivers.
// Offset adjacent crossings and leave both approaches red for two seconds.
export function green(node,axis,time){
  return !signalised(node)||(time+7*node.id+(axis==='x'?14:0))%28<12
}

// At each corner concentric arcs meet the four lanes at the same tangent.
// In left-hand traffic the tightest arc has a 3.5 m radius, leaving room
// for the inside of the body to clear a square curb.
const tangent=9.5
export const stopLine=13
function network(){
  const junctions=new Map(city.nodes.map(node=>[node,{node,exits:[],active:new Set()}]))
  const lanes=[]
  function add(from,to,offset){
    const dx=Math.sign(to.x-from.x),dz=Math.sign(to.z-from.z)
    const lane={
      x:from.x+tangent*dx+offset*dz,z:from.z+tangent*dz-offset*dx,
      dx,dz,offset,yaw:Math.atan2(-dx,-dz),axis:dx?'x':'z',
      end:junctions.get(to),length:Math.hypot(to.x-from.x,to.z-from.z)-2*tangent
    }
    junctions.get(from).exits.push(lane)
    lanes.push(lane)
  }
  for(const {a,b} of city.roads)for(const offset of [2,6]){
    add(a,b,offset)
    add(b,a,offset)
  }
  for(const lane of lanes){
    const {dx,dz,end,offset}=lane
    for(const exit of end.exits){
      if(exit.offset!==offset||exit.dx*dx+exit.dz*dz<0)continue
      const turn=dz*exit.dx-dx*exit.dz // +1 left, -1 right
      if(turn===0)lane.straight={exit,turn,length:2*tangent}
      else if(!signalised(end.node)||turn===(offset===6?1:-1)){
        const radius=tangent-turn*offset
        lane.bend={exit,turn,radius,length:Math.PI*radius/2}
      }
    }
  }
  return lanes
}

function place(car,dt){
  const {lane,path,s,speed}=car
  let along=s,across=0,angle=0
  if(path.turn&&s>lane.length){
    angle=path.turn*(s-lane.length)/path.radius
    along=lane.length+path.turn*path.radius*Math.sin(angle)
    across=path.turn*path.radius*(1-Math.cos(angle))
  }
  car.x=lane.x+lane.dx*along+lane.dz*across
  car.z=lane.z+lane.dz*along-lane.dx*across
  car.yaw=lane.yaw+angle
  if(car.yaw-car.prevYaw>Math.PI)car.prevYaw+=2*Math.PI
  if(car.yaw-car.prevYaw< -Math.PI)car.prevYaw-=2*Math.PI
  car.yawRate=(car.yaw-car.prevYaw)/dt
  car.vx=-Math.sin(car.yaw)*speed
  car.vz=-Math.cos(car.yaw)*speed
  const target=angle?Math.min(car.spec.steeringLock,Math.atan(car.spec.wheelbase/path.radius))*path.turn:0
  const steer=car.steering??0
  car.steering=steer+(target-steer)*(1-Math.exp(-14*dt))
}

function capture(car){
  car.prevX=car.x
  car.prevZ=car.z
  car.prevYaw=car.yaw
  car.prevGroundY=car.groundY
  car.prevWheelAngle=car.wheelAngle
  car.prevLift=car.lift
  car.prevRoll=car.roll
  car.prevPitch=car.pitch
}

// A driver who has crossed the stop line keeps priority until clear.
// Allow neighbours through together, yielding right turns across oncoming
// traffic, and keep the crossing clear if the destination lane is backed up.
function canEnter(car,time,distance){
  const {lane,path,spec}=car,{end,axis}=lane
  const arrival=Math.min(2,distance/Math.max(1,car.speed))
  if(!green(end.node,axis,time)||!green(end.node,axis,time+arrival))return false
  const back=path.exit.last
  if(back&&back.s<(back.spec.length+spec.length)/2+3)return false
  for(const other of end.active){
    if(other.lane===lane||other.path.exit===path.exit)return false
    if(other.lane.axis!==axis)return false
    if(other.lane.dx!==lane.dx||other.lane.dz!==lane.dz){
      if(path.turn<0||other.path.turn<0)return false
    }
  }
  return true
}

const brake=3.6
// Stop for the actual projected footprint, including cars spun across a
// lane. A struck vehicle loses its place in the lane queue immediately.
function clearance(car,other){
  const x=other.x-car.x,z=other.z-car.z
  if(Math.abs(x)>70||Math.abs(z)>70)return Infinity
  const u=Math.sin(car.yaw),v=Math.cos(car.yaw),along=-x*u-z*v
  if(along<=0)return Infinity
  const a=Math.abs(Math.sin(other.yaw-car.yaw)),b=Math.abs(Math.cos(other.yaw-car.yaw))
  const {length,width}=other.spec
  if(Math.abs(x*v-z*u)>(car.spec.width+a*length+b*width)/2+.35)return Infinity
  return Math.max(0,along-(car.spec.length+a*width+b*length)/2-2)
}

function advance(car,time,dt,player,loose){
  const {lane,path,spec,speed}=car
  const remaining=lane.length-car.s
  const stop=Math.max(0,remaining-(stopLine-tangent)-spec.length/2-.35)
  let target=car.cruise,room=Infinity
  if(path.turn){
    // Ease down to a comfortable lateral acceleration on the arc.
    target=Math.min(target,Math.sqrt(3*path.radius+2*brake*Math.max(0,remaining)))
  }
  if(!car.crossing&&stop<50&&!canEnter(car,time,stop))room=stop

  // Each lane is a FIFO queue. No sorting or all-pairs traffic scan is
  // needed as drivers stay in their lanes through the junction.
  const ahead=car.ahead
  if(ahead&&ahead.lane!==lane)car.ahead=null
  else if(ahead){
    const gap=ahead.s-car.s-(ahead.spec.length+spec.length)/2-2
    room=Math.min(room,Math.max(0,gap))
    // Leave at least a second of headway while rolling. Settle completely
    // behind a stationary leader instead of creeping for the whole phase.
    target=Math.min(target,gap<.1?0:gap)
  }
  if(player)room=Math.min(room,clearance(car,player))
  for(const other of loose)room=Math.min(room,clearance(car,other))
  target=Math.min(target,Math.sqrt(2*brake*room))
  car.speed=Math.min(room/dt,Math.max(speed-6*dt,Math.min(speed+car.accel*dt,target)))
  car.braking=car.speed<speed-.2*dt||car.speed<.1
  const travel=car.speed*dt
  if(!car.crossing&&travel>stop){
    car.crossing=true
    lane.end.active.add(car)
  }
  car.s+=travel
}

function initialize(car){
  car.roll=car.pitch=car.lift=car.groundY=car.groundPitch=car.groundRoll=car.wheelAngle=0
  car.body=null
  car.bottomY=0
  car.overturned=false
  car.yawRate=0
  capture(car)
}

function placeCoast(car,dt){
  const point=coastLoop.sample(car.s,2*car.direction)
  const yaw=point.yaw+(car.direction<0?Math.PI:0)
  const delta=Math.atan2(Math.sin(yaw-car.prevYaw),Math.cos(yaw-car.prevYaw))
  car.yaw=dt?car.prevYaw+delta:yaw
  car.yawRate=dt?delta/dt:0
  car.x=point.x
  car.z=point.z
  car.groundY=car.bottomY=point.y
  car.groundPitch=car.pitch=car.direction*point.pitch
  car.limit=point.speed
  car.vx=-Math.sin(yaw)*car.speed
  car.vz=-Math.cos(yaw)*car.speed
  car.steering=Math.atan(car.spec.wheelbase*car.yawRate/Math.max(.1,car.speed))
}

function advanceCoast(car,pack,player,loose,dt){
  const {length}=coastLoop
  let room=player?clearance(car,player):Infinity
  for(const other of loose)room=Math.min(room,clearance(car,other))
  for(const other of pack){
    if(other===car||other.loose||other.direction!==car.direction)continue
    const ahead=((other.s-car.s)*car.direction+length)%length
    room=Math.min(room,Math.max(0,ahead-9))
  }
  const target=Math.min(car.limit,Math.sqrt(2*5*room),room)
  const speed=car.speed
  car.speed=Math.min(room/dt,Math.max(speed-6*dt,Math.min(speed+2*dt,target)))
  car.braking=car.speed<speed-.2*dt||car.speed<.1
  car.s=(car.s+dt*car.speed*car.direction+length)%length
  placeCoast(car,dt)
}

export class CityTraffic{
  constructor(spec,coastal=false){
    const fleet=Array.isArray(spec)?spec:[spec]
    this.cars=[]
    this.loose=new Set()
    this.coast=[]
    this.lanes=network()
    this.time=0
    let seed=319
    this.random=()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      return seed/4294967296
    }
    for(const lane of this.lanes){
      // Show both directions immediately while keeping the spawn clear.
      const here=!lane.end.node.x&&lane.z*(lane.z+lane.length*lane.dz)<0
      if(!here&&this.random()>.68)continue
      const car={spec:fleet[this.cars.length%fleet.length],cruise:10+this.random()*4,
        accel:1.8+this.random()*.8,braking:false}
      this.enter(car,lane)
      const start=lane.dz>0?(lane.offset===2?-42:-20):(lane.offset===2?-35:30)
      car.s=here?(start-lane.z)/lane.dz:8+this.random()*(lane.length-50)
      car.speed=car.cruise
      place(car,1)
      initialize(car)
      car.index=this.cars.length
      this.cars.push(car)
    }
    if(coastal)for(const direction of [-1,1])for(let i=0;i<26;i++){
      const s=(i+this.random()*.45)*coastLoop.length/26
      const car={spec:fleet[this.cars.length%fleet.length],direction,s,speed:coastLoop.sample(s,2*direction).speed}
      initialize(car)
      placeCoast(car,0)
      capture(car)
      car.index=this.cars.length
      this.cars.push(car)
      this.coast.push(car)
    }
  }
  dislodge(car){
    if(car.loose)return
    const lane=car.lane
    if(lane){
      lane.end.active.delete(car)
      if(lane.last===car)lane.last=car.ahead?.lane===lane?car.ahead:null
      for(const behind of this.cars)if(behind.ahead===car)behind.ahead=car.ahead
      car.lane=car.ahead=null
    }
    car.loose=true
    car.braking=true
    car.struckAt=this.time
    this.loose.add(car)
  }
  // Replenish a stopped wreck only when both ends are out of sight.
  recycle(car,player){
    if(this.time-car.struckAt<12||car.speed>.5||Math.hypot(car.x-player.x,car.z-player.z)<360)return
    if(car.direction){
      const s=this.random()*coastLoop.length
      const pos=coastLoop.sample(s,2*car.direction)
      if(Math.hypot(pos.x-player.x,pos.z-player.z)<360||
        this.cars.some(o=>Math.hypot(pos.x-o.x,pos.z-o.z)<40))return
      car.s=s
      car.speed=7
      initialize(car)
      placeCoast(car,0)
    }else{
      const lane=this.lanes[Math.floor(this.random()*this.lanes.length)]
      if(lane.last||Math.hypot(lane.x-player.x,lane.z-player.z)<390||
        this.cars.some(o=>Math.hypot(lane.x+20*lane.dx-o.x,lane.z+20*lane.dz-o.z)<14))return
      this.enter(car,lane)
      car.s=20
      car.speed=5
      place(car,1)
      initialize(car)
    }
    car.loose=car.braking=false
    capture(car)
    this.loose.delete(car)
  }
  enter(car,lane){
    car.lane=lane
    car.ahead=lane.last
    lane.last=car
    car.crossing=false
    car.path=lane.bend&&(!lane.straight||this.random()<.35)?lane.bend:lane.straight
  }
  step(dt,player){
    this.time+=dt
    for(const car of this.cars){
      capture(car)
      if(car.loose)continue
      if(car.direction){
        advanceCoast(car,this.coast,player,this.loose,dt)
        car.wheelAngle-=car.speed*dt/car.spec.wheelRadius
        continue
      }
      advance(car,this.time,dt,player,this.loose)
      car.wheelAngle-=car.speed*dt/car.spec.wheelRadius
      const {lane,path}=car
      if(car.s>=lane.length+path.length){
        lane.end.active.delete(car)
        if(lane.last===car)lane.last=null
        car.s-=lane.length+path.length
        this.enter(car,path.exit)
      }
      place(car,dt)
    }
  }
}
