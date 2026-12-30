import {initialize,capture} from './city-traffic.js'
import {clamp} from './gotham-network.js'
import {chaseRoute,chasePoint} from './gotham-chase-route.js'
import {vehicleHit} from './impact-physics.js'

const sq=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,(a.groundY??0)-(b.groundY??0))

// One moving scene, shared by the traffic simulation, pedestrians,
// helicopter, lights and audio. Everything runs on the vehicle clock.
export class StreetIncidents{
  constructor(layout,specs,mode='full',density='normal',random=Math.random){
    this.layout=layout
    this.random=random
    this.full=mode==='full'
    this.units=[]
    this.cues=[]
    this.interval=density==='rush'?32:density==='quiet'?71:46
    if(mode==='off'||density==='empty'||!specs.length)return
    const model=id=>specs.find(s=>s.id===id)??specs[0]
    this.fleet=[model('estate-car'),model('family-sedan'),model('suv')]
  }
  capacity(spec){
    return this.fleet?.filter(item=>spec===item).length??0
  }
  reset(traffic){
    if(this.traffic)this.clear()
    this.traffic=traffic
    traffic.incidents=this
    this.cues.length=0
    this.crash=null
    this.serial=this.voiceAt=this.witnessAt=0
    this.first=true
    this.attempts=0
    this.next=7+this.random()*6
  }
  clear(){
    const {cars,loose}=this.traffic
    for(const car of this.units){
      const i=cars.indexOf(car)
      if(i>=0)cars.splice(i,1)
      loose.delete(car)
    }
    this.units.length=0
    this.route=this.shot=null
  }
  cue(kind,x,y,z,power,voice){
    const cue={kind,x,y,z,power,voice,time:this.traffic.time,id:++this.serial}
    this.cues.push(cue)
    if(this.cues.length>12)this.cues.shift()
    return cue
  }
  cry(pose,y,voice,power,witness=false){
    if(!this.full)return
    const {time}=this.traffic
    // A bystander must never mask the reaction to a direct hit.
    if(time<(witness?this.witnessAt:this.voiceAt))return
    if(!witness)this.voiceAt=time+.22
    this.witnessAt=Math.max(this.witnessAt,time+(witness?3.2:.46))
    this.cue(witness?'alarm':power>.51?'scream':'hurt',pose.x,y,pose.z,power,voice)
  }
  impact(hit,y,object){
    const {time}=this.traffic
    if(hit.closing<8||time-this.crash?.time<.35)return
    if(object?.kind==='pylon'||object?.streetId&&!object.bolted&&!object.shards)return
    this.crash={x:hit.x,y:y+.6,z:hit.z,time,radius:Math.min(21,5+.62*hit.closing)}
  }
  warning(){
    const {time}=this.traffic
    if(time-this.shot?.time<.65)return this.shot
    if(time-this.crash?.time<.65)return this.crash
  }
  dispatch(player){
    const {traffic,random}=this
    const choices=['turn','cross','approach','pass']
    const style=this.attempts>1?choices[(this.attempts+1)%4]:
      this.first?(random()<.75?'approach':'turn'):choices[Math.floor(random()*4)]
    const route=chaseRoute(this.layout,player,style,random)
    this.next=traffic.time+.94+random()*1.2
    if(!route)return
    this.attempts++
    const speed=(route.deck?35:22.5)+random()*4.5
    const gap=speed*(.79+random()*.4)
    const start=gap*1.72
    // Never materialise a unit in a queue, on top of the driver, or
    // around a bend that brings the start back beside the camera.
    const convoy=[]
    let index=0
    for(const c of traffic.cars){
      index=Math.max(index,c.index+1)
      // An existing queue can straddle the middle of a junction.
      // Approach from another side until it clears. Stopped parallel
      // traffic either side of the emergency lane can still yield.
      if(c.speed>1)continue
      for(const p of route.path){
        if(p.s>route.focus)break
        if(sq(c,p)>4.1**2||Math.abs(c.groundY-p.y)>2.4)continue
        if(c.path?.progress||Math.abs(Math.sin(c.yaw)*p.dx+Math.cos(c.yaw)*p.dz)<.83)return
      }
    }
    for(let i=0;i<this.fleet.length;i++){
      const spec=this.fleet[i]
      const car={index:index+i,spec,response:i?'police':'suspect',unit:i,signal:0,
        s:i===0?start:i===1?gap*.72:0,speed,cruise:speed,steering:0,point:{}}
      initialize(car)
      pose(car,route,0)
      if(range(car,player)<(route.style==='pass'?48:92)||
        traffic.cars.some(c=>vehicleHit(car,c)))return
      car.speed=Math.min(speed,car.point.limit)
      pose(car,route,0)
      // Don't spawn a fast cruiser directly into crossing traffic.
      for(const c of traffic.cars){
        if(sq(c,car)>47**2||Math.abs(c.groundY-car.groundY)>2.8)continue
        const vx=car.vx-c.vx,vz=car.vz-c.vz
        const t=clamp(((c.x-car.x)*vx+(c.z-car.z)*vz)/(vx*vx+vz*vz+.01),0,.93)
        if(vehicleHit({...car,x:car.x+t*vx,z:car.z+t*vz},c))return
      }
      capture(car)
      convoy.push(car)
    }
    this.route=route
    this.attempts=0
    this.units.push(...convoy)
    traffic.cars.push(...convoy)
    this.start=this.think=traffic.time
    this.fireAt=traffic.time+1.1
    this.rounds=this.full&&(this.first||random()<.61)?1+Math.floor(random()*3):0
    this.fireRange=36+random()*19
    this.first=false
  }
  step(dt,player){
    if(!this.fleet)return
    const {traffic,units,route,random}=this
    const {time}=traffic
    if(!route){
      if(time>=this.next)this.dispatch(player)
      return
    }
    const age=time-this.start
    const suspect=units[0]
    if(time>=this.think){
      this.think=time+.1
      if(age>5&&units.every(c=>{
        const distance=sq(c,player)
        if(distance>356**2)return true
        // A shunt can leave a cruiser behind. Keep the wreck in
        // view until the driver passes it or looks away for a while.
        return age>27&&c.speed<.5&&time-(c.stopped??time)>4&&time-(c.seenAt??this.start)>5&&
          distance>(age>44?42:144)**2
      })){
        this.clear()
        this.next=time+this.interval*(.69+random()*.78)
        return
      }
      makeRoom(traffic,units,route,player)
    }
    let leader
    for(const car of units){
      if(!car.loose){
        let target=Math.min(car.cruise,car.point.limit,Math.sqrt(19*Math.max(0,(car.hold??Infinity)-car.s)))
        const end=route.length-car.s
        if(leader){
          const gap=leader.s-car.s
          target=Math.min(target,Math.max(0,leader.speed+(gap-7-leader.speed*.61)*.7),
            Math.sqrt(leader.speed**2+15*Math.max(0,gap-7)))
        }
        const speed=car.speed
        car.speed=Math.max(0,speed+clamp(target-speed,-dt*10,dt*4.3))
        car.braking=car.speed<speed-.3*dt||car.speed<.3
        car.s+=Math.min(end,car.speed*dt)
        pose(car,route,dt)
        leader=car
      }
      if(car.speed<1)car.stopped??=time
      else car.stopped=null
      if(car.unit){
        const fade=car.loose?time-car.struckAt:time-(car.stopped??time)
        car.siren=clamp(1-age/95)*clamp(1-fade/3)*clamp(age*2)
      }
    }
    if(this.rounds&&time>=this.fireAt&&!suspect.loose&&suspect.speed>8&&age<24&&range(player,suspect)<this.fireRange){
      const side=random()<.5?-1:1
      this.shot=this.cue('shot',suspect.x+Math.cos(suspect.yaw)*side,
        suspect.groundY+1.12,suspect.z-Math.sin(suspect.yaw)*side,.9+random()*.1)
      this.fireAt=time+.25+random()*.43
      this.rounds--
    }
  }
}

function pose(car,route,dt){
  const p=chasePoint(route,car.s,car.point)
  const yaw=Math.atan2(-p.dx,-p.dz)
  const delta=dt?Math.atan2(Math.sin(yaw-car.prevYaw),Math.cos(yaw-car.prevYaw)):0
  car.yaw=dt?car.prevYaw+delta:yaw
  car.yawRate=dt?delta/dt:0
  car.x=p.x
  car.z=p.z
  car.level=p.level
  car.groundY=car.bottomY=p.y
  car.pitch=car.groundPitch=Math.atan(p.grade)
  car.vx=p.dx*car.speed
  car.vz=p.dz*car.speed
  car.forwardSpeed=car.speed
  const target=Math.atan(car.spec.wheelbase*car.yawRate/Math.max(2,car.speed))
  car.steering+=((clamp(target,-.57,.57))-car.steering)*(1-Math.exp(-14*dt))
  car.roll+=(clamp(car.yawRate*car.speed*.006,-.072,.072)-car.roll)*(1-Math.exp(-6.8*dt))
  car.wheelAngle-=car.speed*dt/car.spec.wheelRadius
}

// Drivers already in an intersection finish crossing. Approaching
// traffic stops short of the corridor and adjacent lanes slow and
// move towards the kerb, then ease back after the last cruiser passes.
function makeRoom(traffic,units,route,player){
  for(const unit of units)unit.hold=Infinity
  const front=units.find(c=>!c.loose)
  if(!front)return
  const tail=units.findLast(c=>!c.loose)
  for(let i=-1;i<traffic.cars.length;i++){
    const car=i<0?player:traffic.cars[i]
    if(car.response||!car.spec||sq(front,car)>148**2)continue
    let near,best=53**2
    for(const p of route.path){
      if(p.s<tail.s-9)continue
      if(p.s>front.s+91)break
      const d=sq(p,car)
      if(d<best&&Math.abs(p.y-(car.groundY??0))<2.6){near=p;best=d}
    }
    if(!near)continue
    const dx=-Math.sin(car.yaw),dz=-Math.cos(car.yaw)
    const alignment=near.dx*dx+near.dz*dz
    const x=near.x-car.x,z=near.z-car.z
    const side=Math.abs(near.dx*z-near.dz*x)
    const skew=Math.sqrt(Math.max(0,1-alignment*alignment))
    const at=near.s-near.dx*x-near.dz*z
    const extent=.5*(car.spec.width*Math.abs(alignment)+car.spec.length*skew)
    if(car===player||car.loose){
      // The driver and a wreck have no yielding AI. Brake in advance
      // when their footprint occupies the corridor. A late swerve can
      // still result in a physical collision.
      if(side<extent+front.spec.width*.5+.04){
        const clearance=3.8+.5*(car.spec.length*Math.abs(alignment)+car.spec.width*skew)
        for(const unit of units)if(at>unit.s+2)unit.hold=Math.min(unit.hold,at-clearance)
      }
      continue
    }
    if(car.lane&&!car.lane.deck&&!car.crossing){
      const {end}=car.lane
      const offsetX=end.node.x-near.x,offsetZ=end.node.z-near.z
      if(Math.abs(near.dx*offsetZ-near.dz*offsetX)<9&&Math.hypot(offsetX,offsetZ)<47)
        end.yieldUntil=traffic.time+.57
    }
    // On a county avenue the turn can begin several car lengths
    // before the intersection. Look down the planned curve before
    // the driver leaves the parallel lane, while they can still stop.
    const path=car.path
    if(car.road&&path?.points&&path.length<55&&path.progress<1.75&&side>1.8&&
        (path.start-car.s)*car.direction<37&&Math.abs(alignment)>.85&&
        path.points.some(p=>Math.abs(near.dx*(p.z-near.z)-near.dz*(p.x-near.x))<2.16)){
      car.pull=0
      car.giveWay=0
      car.yieldUntil=traffic.time+.59
      continue
    }
    // A late turn or a vehicle angled across the centre line needs
    // more space than a parallel lane. Brake until its rear clears.
    if(side<1.04+extent&&(skew>.24||side<1.55)){
      for(const unit of units){
        if(at>unit.s+2)unit.hold=Math.min(unit.hold,at-6)
      }
      // A queued turn can already be straddling the centre line when
      // the siren arrives. Let that driver finish the turn while the
      // convoy is stopped, even if the light changed in the meantime.
      if(car.road&&skew>.24&&at>front.s+2&&at<front.s+14&&front.speed<2){
        car.clearUntil=traffic.time+.85
        // The last through driver may have stopped across the exit
        // of the turn. Allow that driver to ease forward as well.
        if(path?.progress)for(const other of car.nearby){
          if(other.loose||sq(car,other)>7**2)continue
          const offset=Math.abs(near.dx*(other.z-near.z)-near.dz*(other.x-near.x))
          if(offset>2.2&&Math.abs(near.dx*Math.sin(other.yaw)+near.dz*Math.cos(other.yaw))>.9)
            other.clearUntil=traffic.time+.85
        }
        continue
      }
    }
    if(Math.abs(alignment)<.83){
      const along=dx*x+dz*z
      const waiting=car.speed<.8&&side>extent+1.18&&along>0
      if(along>45||(!waiting&&along<5.5+car.speed**2/12))continue
      car.giveWay=0
      car.pull=0
    }else{
      if(best>6**2)continue
      if(skew>.25||car.signal||car.crossing)continue
      car.giveWay=route.deck?16:4.3
      car.pull=Math.sign(dz*x-dx*z)*(route.deck?.42:.59)
    }
    car.yieldUntil=traffic.time+.59
  }
}
