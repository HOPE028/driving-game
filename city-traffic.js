import {city} from './city-layout.js'

const degree=new Map(city.nodes.map(node=>[node.id,0]))
for(const {a,b} of city.roads){
  degree.set(a.id,degree.get(a.id)+1)
  degree.set(b.id,degree.get(b.id)+1)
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
  car.steering=angle?Math.atan(car.spec.wheelbase/path.radius)*path.turn:0
}

function capture(car){
  car.prevX=car.x
  car.prevZ=car.z
  car.prevYaw=car.yaw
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
function advance(car,time,dt,player){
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
  if(player){
    const x=player.x-car.x,z=player.z-car.z
    if(Math.abs(x)<50&&Math.abs(z)<50){
      const u=Math.sin(car.yaw),v=Math.cos(car.yaw)
      const along=-x*u-z*v
      if(along>0){
        // Include the full footprint of a player parked across a lane.
        const a=Math.abs(Math.sin(player.yaw-car.yaw)),b=Math.abs(Math.cos(player.yaw-car.yaw))
        const {length,width}=player.spec
        if(Math.abs(x*v-z*u)<(spec.width+a*length+b*width)/2+.35){
          const gap=along-(spec.length+a*width+b*length)/2-2
          room=Math.min(room,Math.max(0,gap))
        }
      }
    }
  }
  if(time<car.hold)room=0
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

export class CityTraffic{
  constructor(spec){
    const fleet=Array.isArray(spec)?spec:[spec]
    this.cars=[]
    this.time=0
    let seed=319
    this.random=()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      return seed/4294967296
    }
    for(const lane of network()){
      // Show both directions immediately while keeping the spawn clear.
      const here=!lane.end.node.x&&lane.z*(lane.z+lane.length*lane.dz)<0
      if(!here&&this.random()>.68)continue
      const car={spec:fleet[this.cars.length%fleet.length],cruise:10+this.random()*4,
        accel:1.8+this.random()*.8,hold:0,braking:false}
      this.enter(car,lane)
      const start=lane.dz>0?(lane.offset===2?-42:-20):(lane.offset===2?-35:30)
      car.s=here?(start-lane.z)/lane.dz:8+this.random()*(lane.length-50)
      car.speed=car.cruise
      place(car,1)
      capture(car)
      car.yawRate=0
      this.cars.push(car)
    }
  }
  enter(car,lane){
    car.lane=lane
    car.ahead=lane.last
    lane.last=car
    car.crossing=false
    car.path=lane.bend&&(!lane.straight||this.random()<.35)?lane.bend:lane.straight
  }
  stop(car){
    car.hold=this.time+1.5
    car.speed=car.vx=car.vz=car.yawRate=0
    car.braking=true
  }
  step(dt,player){
    this.time+=dt
    for(const car of this.cars){
      capture(car)
      advance(car,this.time,dt,player)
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
