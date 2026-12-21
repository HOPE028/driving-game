import {contactOverlap} from './impact-physics.js'
import {circleRoom} from './city-junctions.js'

// The traffic controller can only take the wheel back when the car is
// upright, near its own lane and out of contact. Until then the impact
// solver owns the vehicle, including its velocity and wheel rotation.
export function leaveLane(car){
  const {lane,path,s,side}=car
  car.realign=null
  // Roundabouts have a continuous, one-way path past the yield line.
  // A signalled intersection needs a fresh right of way after an impact.
  const crossing=car.crossing&&!!lane?.pack
  car.recovery=lane&&!car.change&&(crossing||!car.crossing&&s<lane.length)?
    {lane,path,s,side,crossing,energy:0,ready:Infinity}:null
}

export function noteImpact(car,impact,now){
  const plan=car.recovery
  if(!plan)return
  // Normal speed and tangential scrubbing contribute separately. Count
  // each distinct blow in a pile-up, ignoring the resting contact noise.
  const severity=impact.closing**2+.045*impact.slide**2
  if(severity>.49){
    if(now-(plan.last??-Infinity)>.25)plan.peak=0
    plan.energy+=Math.max(0,severity-plan.peak)
    plan.peak=Math.max(plan.peak,severity)
    plan.last=now
  }
  if(plan.energy>=81){
    car.recovery=null
    return
  }
  if(plan.ready===Infinity||impact.closing>.6){
    const delay=(car.speed>5?.55:1.15)+.092*Math.sqrt(plan.energy)+.07*(car.index%5)
    plan.ready=now+delay
  }
}

// Project back onto the old route. Iteration lets the same code handle
// curved ramps, a right-hand expressway and straight downtown streets.
function project(car,plan,place){
  const sample={...car,...plan,change:null,prevYaw:car.yaw}
  const start=plan.crossing?plan.lane.length-car.spec.length/2-1.4:0
  const end=plan.lane.length+(plan.crossing?plan.path.length:0)
  let offset,forward
  for(let i=0;i<3;i++){
    place(sample,1)
    const x=car.x-sample.x,z=car.z-sample.z
    const c=Math.cos(sample.yaw),s=Math.sin(sample.yaw)
    forward=-x*s-z*c
    offset=z*s-x*c
    if(Math.abs(forward)<.001)break
    sample.s+=forward
    if(sample.s<start||sample.s>end)return null
  }
  const delta=car.yaw-sample.yaw
  const heading=Math.atan2(Math.sin(delta),Math.cos(delta))
  if(Math.abs(forward)>.01||Math.abs(offset)>1.28||Math.abs(heading)>.29||
      Math.abs(car.groundY-sample.groundY)>.21)return null
  const length=Math.min(end-sample.s,11+8*Math.abs(offset))
  if(length<2.5+Math.abs(offset)*6+Math.abs(heading)*9)return null
  return {x:sample.x,z:sample.z,yaw:sample.yaw,start:sample.s,offset,length,slope:Math.tan(heading)}
}

// Check the swept width through the return, not just the target centre.
// A nearby car directly behind can wait while this one pulls away.
function blocked(car,p,other){
  if(!other||car===other)return false
  const x=other.x-p.x,z=other.z-p.z
  if(Math.abs(x)>17||Math.abs(z)>17||Math.abs(car.groundY-other.groundY)>3.5)return false
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw)
  const ahead=-x*s-z*c,side=z*s-x*c
  const a=Math.abs(Math.sin(other.yaw-p.yaw)),b=Math.abs(Math.cos(other.yaw-p.yaw))
  const {length,width}=other.spec
  const w=(a*length+b*width+car.spec.width)*.5+.19
  if(side>Math.max(p.offset,0)+w||side<Math.min(p.offset,0)-w)return false
  const gap=Math.abs(ahead)-(a*width+b*length+car.spec.length)*.5
  const closing=(car.speed??0)+(other.vx??0)*s+(other.vz??0)*c
  if(ahead<0&&closing>=-.03&&a<.28)return gap<.31&&!!contactOverlap(car,other)
  return gap<(ahead<0?.07+.42*Math.max(0,-closing):.55+.55*Math.max(0,closing))
}

export function rejoin(traffic,car,player,place){
  const plan=car.recovery
  if(!plan)return
  if(car.overturned||traffic.time-car.struckAt>12){
    car.recovery=null
    return
  }
  if(traffic.time<plan.ready)return
  plan.ready=traffic.time+.24
  if(car.lift>.025||Math.abs(car.roll-car.groundRoll)>.06||
      Math.abs(car.pitch-car.groundPitch)>.06||Math.abs(car.yawRate)>.22)return
  const p=project(car,plan,place)
  if(!p||blocked(car,p,player))return
  // Reinsert by progress, not at the tail. Restore both links in the
  // queue before any follower computes this tick's stopping distance.
  const {lane,path,crossing}=plan
  if(crossing&&circleRoom({...car,lane,path,crossing},lane.length-p.start,player)<.1)return
  let behind=null,ahead=null
  for(const other of traffic.cars){
    if(blocked(car,p,other))return
    if(lane.pack||other.lane!==lane)continue
    if(other.s<p.start){
      if(!behind||other.s>behind.s)behind=other
    }else if(!ahead||other.s<ahead.s)ahead=other
  }
  if(!lane.pack){
    if(!ahead&&behind?.ahead?.lane===path.exit)ahead=behind.ahead
    if(behind)behind.ahead=car
    else lane.last=car
  }
  Object.assign(car,{lane,path,ahead,s:p.start,side:plan.side,crossing,loose:false,
    body:null,lift:0,roll:0,groundRoll:0,realign:p,recovery:null})
  if(crossing)lane.end.active.add(car)
  traffic.loose.delete(car)
  if(Math.abs(p.offset)>.25)traffic.changing.add(car)
}

// Cubic Hermite interpolation in travelled metres. Steering starts at
// the actual post-impact heading. Stopping at a light stops the blend.
export function steerBack(car,dt){
  const {start,length,offset,slope}=car.realign
  const t=Math.min(1,(car.s-start)/length)
  const left=(1-t)**2*((1+2*t)*offset+slope*length*t)
  const yaw=car.yaw
  car.x-=Math.cos(yaw)*left
  car.z+=Math.sin(yaw)*left
  car.yaw+=Math.atan((1-t)*(slope*(1-3*t)-6*t*offset/length))
  car.yawRate=(car.yaw-car.prevYaw)/dt
  car.vx=-Math.sin(car.yaw)*car.speed
  car.vz=-Math.cos(car.yaw)*car.speed
  car.steering=Math.atan(car.spec.wheelbase*car.yawRate/Math.max(1,car.speed))
  if(Math.abs(left)>.25)car.signal=-Math.sign(left)
  if(t===1)car.realign=null
}
