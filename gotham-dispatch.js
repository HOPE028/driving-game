import {capture,initialize} from './city-traffic.js'
import {chasePoint,chaseRoute,edgeAround,extendRoute,pathIndex} from './gotham-chase-route.js'
import {clamp} from './gotham-network.js'
import {vehicleHit} from './impact-physics.js'

const sq=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2

// Two sirens can share a junction, but a response truck and a pursuit
// cannot pass head-on in the same narrow corridor. Check the upcoming
// stretch once at dispatch. Parallel decks have distinct heights.
function opposing(route,car,other,unit){
  // A treatment stop is temporary. Reserve the departure path as
  // well or another crew can drive head-on into a returning unit.
  const end=car.s+600,stop=unit.s+600
  const width=(car.spec.width+unit.spec.width)*.5+.31
  const start=pathIndex(other.path,unit.s)
  for(let i=pathIndex(route.path,car.s);i<route.path.length;i++){
    const a=route.path[i]
    if(a.s>end)break
    for(let j=start;j<other.path.length;j++){
      const b=other.path[j]
      if(b.s>stop)break
      const x=a.x-b.x,z=a.z-b.z
      if(Math.abs(x)>5||Math.abs(z)>5||Math.abs(a.y-b.y)>2.7)continue
      if(a.dx*b.dx+a.dz*b.dz<-.89&&Math.abs(x*a.dz-z*a.dx)<width)return true
    }
  }
  return false
}

// Check both the initial footprint and the closest approach during
// the first second. A clear lane can still have cross traffic entering it.
export function safeEntry(car,player,traffic,route=car.route){
  if(sq(car,player)<54**2)return false
  for(const c of traffic.cars){
    if(route&&!car.unit&&c.response&&!c.loose){
      const run=c.route??traffic.incidents?.route
      if(run&&opposing(route,car,run,c))return false
    }
    if(sq(c,car)>61**2||Math.abs(c.groundY-car.groundY)>2.8)continue
    if(vehicleHit(car,c))return false
    const vx=car.vx-c.vx,vz=car.vz-c.vz
    const t=clamp(((c.x-car.x)*vx+(c.z-car.z)*vz)/(vx*vx+vz*vz+.01),0,car.spec.service?1.88:.93)
    if(vehicleHit({...car,x:car.x+t*vx,z:car.z+t*vz},c))return false
  }
  return true
}

export function pose(car,route,dt){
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
export function makeRoom(traffic,units,route,player){
  for(const unit of units)unit.hold=Infinity
  const front=units.find(c=>!c.loose)
  if(!front)return
  const tail=units.findLast(c=>!c.loose)
  const pathPoints=route.path
  // Include approaching vehicles from behind when the responders
  // are stationary. A following truck also needs time to pull out.
  const deck=route.deck&&front.s<(route.streetAt??Infinity)
  const parked=front.attending!=null||traffic.time-(front.stopped??traffic.time)>2.4
  const behind=deck?58:22
  const start=pathIndex(pathPoints,tail.s-behind)
  for(let i=-1;i<traffic.cars.length;i++){
    const car=i<0?player:traffic.cars[i]
    if(!car.spec||sq(front,car)>148**2||car.response&&units.includes(car))continue
    let near,best=53**2
    for(let j=start;j<pathPoints.length;j++){
      const p=pathPoints[j]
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
    const width=front.spec.width*.5+extent
    // A unit across the median must not countermand the pull-over
    // request from the ambulance behind this driver.
    if(deck&&alignment<-.83&&side>width+.32)continue
    // Look across the junction before a second emergency run or a
    // through driver reaches the white line. A truck needs more lead
    // than a patrol car, particularly when a whole convoy is passing.
    if(front.spec.service&&skew>.55&&car.speed>.4&&at>front.s){
      const along=dx*x+dz*z
      const eta=along/car.speed
      if(along>0&&eta<3.7&&Math.abs(eta-(at-front.s)/Math.max(3,front.speed))<1.52){
        front.hold=Math.min(front.hold,at-front.spec.length*.5-3.6)
      }
    }
    if(car===player||car.loose||car.response){
      // The driver and a wreck have no yielding AI. Brake in advance
      // when their footprint occupies the corridor. A late swerve can
      // still result in a physical collision.
      if(side<width+.09){
        // Ease around a parked bumper where the avenue or divided
        // highway is wide enough. Never detour onto a ramp shoulder.
        const wide=traffic.layout?.county&&route.exit?.road.kind==='highway'
        if(car===player&&(!deck||wide)&&car.speed<1&&skew<.12&&side>1.62&&
            (alignment<0||traffic.layout?.county&&car.speed<.1)){
          edgeAround(route,front,at,near,Math.sign(near.dx*z-near.dz*x)*(width+.22-side))
        }
        const clearance=1.4+front.spec.length*.5+.5*(car.spec.length*Math.abs(alignment)+car.spec.width*skew)
        for(const unit of units)if(at>unit.s+2)unit.hold=Math.min(unit.hold,at-clearance)
      }
      continue
    }
    // A crew waiting at a scene only needs room beside its vehicles.
    // Release the rest of the intersection, including the next light.
    // Keep checking for obstacles before pulling away.
    const local=!parked||at>=tail.s-9&&at<=front.s+11
    if(car.lane&&!car.lane.deck&&!car.crossing){
      const {end}=car.lane
      const offsetX=end.node.x-near.x,offsetZ=end.node.z-near.z
      // All approaches share the signal. A siren trapped behind the
      // player must let the queue at the next green light discharge.
      const station=near.s+near.dx*offsetX+near.dz*offsetZ
      if(traffic.time-(front.stopped??traffic.time)<2.4&&
          station-front.s<19+front.speed*2.35&&station>tail.s-19&&
          Math.abs(near.dx*offsetZ-near.dz*offsetX)<9&&Math.hypot(offsetX,offsetZ)<47)
        end.yieldUntil=traffic.time+.57
    }
    // On a county avenue the turn can begin several car lengths
    // before the intersection. Look down the planned curve before
    // the driver leaves the parallel lane, while they can still stop.
    const path=car.path
    // The convoy can also be the one turning. Drivers in both
    // directions must brake before drawing level with that turn.
    if(!deck&&local&&car.road&&Math.abs(alignment)>.85&&side>width+.35&&side<8&&at>tail.s-19){
      const reach=13+car.speed*car.speed/10
      let crossing=false
      for(let j=pathIndex(pathPoints,Math.max(tail.s-4,alignment>0?at:at-reach-10));j<pathPoints.length;j++){
        const p=pathPoints[j]
        if(p.s>Math.min(front.s+48,at+reach+10))break
        const u=p.x-car.x,v=p.z-car.z,along=u*dx+v*dz
        if(along>2&&along<reach&&Math.abs(u*dz-v*dx)<width+.46&&
            Math.abs(dx*p.dz-dz*p.dx)>.4){crossing=true;break}
      }
      if(crossing){
        car.pull=0
        car.giveWay=0
        car.yieldUntil=traffic.time+.59
        continue
      }
    }
    if(local&&car.road&&path?.points&&path.length<55&&path.progress<1.75&&side>1.8&&
        (path.start-car.s)*car.direction<37&&Math.abs(alignment)>.85&&
        path.points.some(p=>Math.abs(near.dx*(p.z-near.z)-near.dz*(p.x-near.x))<2.16)){
      // A driver just starting the turn may already have a front
      // corner over the centre line. Keep space for the lead vehicle
      // and its followers even while holding the turn.
      const gap=side-Math.abs(car.shoulder??0)
      car.pull=Math.sign(dz*x-dx*z)*clamp(width+.47-gap,0,.92)
      if(side<width+.14&&at>front.s+2)front.hold=Math.min(front.hold,at-6)
      car.giveWay=0
      car.yieldUntil=traffic.time+.59
      continue
    }
    // A late turn or a vehicle angled across the centre line needs
    // more space than a parallel lane. Brake until its rear clears.
    const margin=front.spec.service?.26:.12
    if(side<width+margin){
      for(const unit of units){
        const approach=unit.spec.service?Math.max(0,-alignment*car.speed)*.48:0
        const space=.5*(car.spec.length+unit.spec.length)+1+approach
        // An oncoming car partway through a turn still has to swing
        // its rear clear. Do not accelerate into the space it needs
        // when both drivers start rolling again.
        if(alignment<-.58&&path?.progress>0&&path.road!==car.road&&at>unit.s+2&&at<unit.s+19){
          unit.hold=Math.min(unit.hold,unit.s)
        }
        if(at>unit.s+2)unit.hold=Math.min(unit.hold,at-Math.max(6,space))
      }
      // A queued turn can already be straddling the centre line when
      // the siren arrives. Let that driver finish the turn while the
      // convoy is stopped, even if the light changed in the meantime.
      if(car.road&&skew>.24&&at>front.s+2&&
          (at<front.s+14&&front.speed<2||car.speed>2&&at<front.s+front.speed*3.4)){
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
    if(!local)continue
    if(Math.abs(alignment)<.83){
      const along=dx*x+dz*z
      // A slip can bend away before the emergency lane. Check the
      // whole planned turn before stopping traffic on a parallel road.
      if(!deck&&path?.points&&path.road!==car.road&&path.length<55&&along>width+1&&
          (path.start-car.s)*car.direction<along){
        const sign=Math.sign(near.dx*z-near.dz*x)
        if(path.points.every(p=>sign*(near.dx*(near.z-p.z)-near.dz*(near.x-p.x))>width+.7))continue
      }
      const waiting=car.speed<.8&&side>extent+1.18&&along>0
      if(along>45||(!waiting&&along<5.5+car.speed**2/12))continue
      car.giveWay=0
      car.pull=0
    }else{
      if(best>6**2)continue
      // A through driver still has to clear a long fire engine on
      // the far side of a junction. Avoid shifting a turning car.
      if(skew>.25||car.path?.progress||car.crossing&&car.speed>1&&car.path?.turn)continue
      car.giveWay=deck?16:4.3
      const laneDistance=side-Math.abs(car.shoulder??0)
      // A long apparatus sweeps a wider corner even with its wheels
      // stopped. Leave space for the rear overhang on curved decks.
      const wide=front.spec.service
      const shoulder=wide&&deck&&car.lane?.deck&&Math.abs(car.lane.offset)===6
      const maxPull=shoulder?1.37:.92
      car.pull=Math.sign(dz*x-dx*z)*clamp(width+(wide?.63:.27)-laneDistance,deck?.42:.59,maxPull)
      if(wide&&deck&&alignment>.83&&front.speed<10&&at<front.s&&width+.18>laneDistance+maxPull){
        const gap=front.s-at-(car.spec.length+front.spec.length)*.5-4
        car.giveWay=Math.min(car.giveWay,Math.sqrt(9*Math.max(0,gap)))
      }
    }
    car.yieldUntil=traffic.time+.59
  }
}

// Ambulances and fire engines have their own calls and routes. They
// continue serving a crash even when the pursuit that caused it ends.
export class RescueDispatch{
  constructor(events,services){
    this.events=events
    this.services=services
    this.units=[]
    this.calls=new Map()
  }
  reset(){
    this.calls.clear()
    this.units.length=0
    this.turn=Math.floor(this.events.random()*this.services.length)
    this.next=this.events.next+(this.events.chaos?6:10)+this.events.random()*4
    this.check=0
    this.attempt=0
  }
  request(kind,point){
    if(this.calls.has(kind)||this.units.some(c=>c.response===kind))return
    const spec=this.services.find(s=>s.service===kind)
    if(!spec)return
    const {time}=this.events.traffic
    this.calls.set(kind,{spec,x:point.x,z:point.z,groundY:point.y,yaw:point.yaw,time})
  }
  launch(player,call){
    const {events}=this,{traffic,random,layout}=events
    const spec=call?.spec??this.services[this.turn]
    if(this.units.some(c=>c.spec===spec))return
    const direction=call?.yaw??player.yaw
    const target=call?{...call,yaw:direction+(this.attempt%3===2?Math.PI*.5:0)}:player
    const backup=call&&this.units.some(c=>Number.isFinite(c.at)&&!c.loose)
    const style=backup&&!this.attempt?'cross':call?(this.attempt%2?'approach':'pass'):['cross','away','pass','turn'][this.attempt%4]
    const route=chaseRoute(layout,target,style,random,{lead:0,stations:[0],observer:player,inView:events.inView})
    if(!route)return
    let at=Infinity
    if(call){
      let nearest=28**2
      for(const p of route.path){
        const d=sq(p,call)
        if(d>=nearest||Math.abs(p.y-call.groundY)>3)continue
        nearest=d
        at=p.s-9-spec.length*.5
      }
      if(!Number.isFinite(at)||at<60)return
    }
    let index=0
    for(const other of traffic.cars)index=Math.max(index,other.index+1)
    const cruise=(route.deck?28:17.8)*(spec.service==='medic'?1.12:.97)
    const unit={index,spec,response:spec.service,s:0,signal:0,speed:Math.min(route.path[0].limit,cruise),
      steering:0,point:{},cruise,route,at,started:traffic.time,think:0}
    initialize(unit)
    pose(unit,route,0)
    if(!safeEntry(unit,player,traffic))return
    capture(unit)
    traffic.cars.push(unit)
    this.units.push(unit)
    this.calls.delete(unit.response)
    if(call)this.check=traffic.time+3.8
    this.turn=(this.services.indexOf(spec)+1)%this.services.length
    this.attempt=0
    this.next=traffic.time+(events.chaos?12:22)+random()*(events.chaos?7:13)
    return true
  }
  step(dt,player){
    const {events,units}=this,{traffic}=events,{time}=traffic
    if(time>=this.check&&units.length<this.services.length){
      this.check=time+.92
      for(const [kind,call] of this.calls)if(time-call.time>19||sq(player,call)>350**2)this.calls.delete(kind)
      const call=this.calls.values().next().value
      if(call||time>=this.next){
        if(!this.launch(player,call))this.attempt++
      }
    }
    for(let i=units.length-1;i>=0;i--){
      const car=units[i],{route}=car
      const age=time-car.started
      if(time>=car.think){
        car.think=time+.14
        const distance=sq(car,player),unseen=time-(car.seenAt??car.started)
        if(unseen>1.3&&age>6&&distance>448**2||
            unseen>6&&age>30&&car.speed<.4&&distance>52**2){
          traffic.loose.delete(car)
          const index=traffic.cars.indexOf(car)
          if(index>=0)traffic.cars.splice(index,1)
          units.splice(i,1)
          continue
        }
        if(!car.loose){
          if(!Number.isFinite(car.at))extendRoute(events.layout,route,car)
          makeRoom(traffic,[car],route,player)
        }
      }
      if(!car.loose){
        // Stop short of the wreck, keep the beacons on while attending,
        // then depart under power when traffic clears.
        if(car.speed<.65&&(car.s>=car.at-.36||
            car.s>=car.at-12&&car.stopped!=null&&time-car.stopped>1.5))car.attending??=time
        if(car.attending!=null&&time-car.attending>12){
          car.at=Infinity
          car.attending=null
          car.returning=true
        }
        const remaining=Math.min(car.hold,car.at,route.length)-car.s
        const goal=Math.min(car.cruise*(car.returning?.72:1),car.point.limit,
          Math.sqrt(12*Math.max(0,remaining)))
        const speed=car.speed
        car.speed=Math.max(0,speed+clamp(goal-speed,-dt*9.2,dt*3.35))
        if(remaining<.05&&car.speed<1)car.speed=0
        car.braking=car.speed<.3||car.speed<speed-.2*dt
        car.s+=Math.min(route.length-car.s,car.speed*dt)
        pose(car,route,dt)
      }
      if(car.speed<1)car.stopped??=time
      else car.stopped=null
      const fade=time-(car.loose?car.struckAt:car.stopped??time)
      car.siren=car.returning?0:clamp(age*.94)*clamp(1-fade/2.4)
    }
  }
}
