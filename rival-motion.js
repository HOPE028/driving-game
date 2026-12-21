// Times are seconds since the shared start. Arrival times size the
// display buffer, never the spacing between positions.
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
const wrap=r=>Math.atan2(Math.sin(r),Math.cos(r))

// Send only deviations from the road frame. Ordinary driving keeps the
// old packet shape. A jump without an impact uses suspension flight data.
export function crashPose(car){
  const {body:b,suspension:ride}=car
  const lift=ride.clearance
  if(!lift&&!ride.crashPitch&&!ride.crashRoll&&!b?.wp&&!b?.wr&&!b?.vy)return
  const road=ride.road
  const vertical=b?.vy??ride.vy-(road?.grade?(car.vx*road.nz-car.vz*road.nx)*road.grade:0)
  return [clamp(lift,0,250),wrap(ride.crashPitch),wrap(ride.crashRoll),
    clamp(vertical,-80,80),clamp(b?.wp??0,-10,10),clamp(b?.wr??0,-17,17)]
}

// The same pose drives mirrors, detailed cars and pass-through silhouettes.
// Older clients without the pose still reconstruct normal jumps locally.
export function followRival(ride,track,pose,dt){
  const airborne=pose.lift>.01||Math.cos(pose.pitch)*Math.cos(pose.roll)<.86
  ride.crashPitch=pose.pitch
  ride.crashRoll=pose.roll
  ride.clearance=pose.lift
  ride.airborne=airborne
  ride.follow(track,pose,dt)
  const tilted=Math.abs(pose.pitch)+Math.abs(pose.roll)>.001
  if(track.jumps&&(pose.lift>.001||tilted)){
    ride.clearance=pose.lift
    ride.airborne=airborne
    if(tilted)ride.gradeOffset=0
  }
}

function unpack(state){
  const [lift=0,pitch=0,roll=0,vy=0,wp=0,wr=0]=state.crash??[]
  return {lift,pitch,roll,vy,wp,wr}
}

// Cubic Hermite through the measured poses, with endpoint derivatives in
// metres (or radians) per second. A burst of packets still describes a curve.
function curve(a,b,va,vb,span,u){
  return a+(b-a)*u*u*(3-2*u)+span*u*(1-u)*((1-u)*va-u*vb)
}

// A fast rollover can exceed half a turn between packets after a loss.
// Unwrap around the measured angular travel to keep rotating forward.
function spin(a,b,va,vb,span,u){
  const expected=a+span*(va+vb)*.5
  return curve(a,expected+wrap(b-expected),va,vb,span,u)
}

function interpolate(a,b,t,p){
  const span=b.elapsed-a.elapsed,u=clamp((t-a.elapsed)/span,0,1)
  p.x=curve(a.x,b.x,a.vx,b.vx,span,u)
  p.z=curve(a.z,b.z,a.vz,b.vz,span,u)
  p.yaw=curve(a.yaw,a.yaw+wrap(b.yaw-a.yaw),a.yawRate,b.yawRate,span,u)
  p.vx=a.vx+(b.vx-a.vx)*u
  p.vz=a.vz+(b.vz-a.vz)*u
  p.yawRate=a.yawRate+(b.yawRate-a.yawRate)*u
  p.lift=Math.max(0,curve(a.lift,b.lift,a.vy,b.vy,span,u))
  p.pitch=spin(a.pitch,b.pitch,a.wp,b.wp,span,u)
  p.roll=spin(a.roll,b.roll,a.wr,b.wr,span,u)
  p.vy=a.vy+(b.vy-a.vy)*u
  p.wp=a.wp+(b.wp-a.wp)*u
  p.wr=a.wr+(b.wr-a.wr)*u
  p.steering=a.steering+(b.steering-a.steering)*u
  p.braking=u<.5?a.braking:b.braking
  p.reversing=u<.5?a.reversing:b.reversing
}

// Turn the velocity vector independently of body yaw. A drifting car can
// keep sliding along the road even when its nose points into a corner.
export function predict(a,t,p){
  const age=a.finished?0:Math.max(0,t-a.elapsed)
  // Ease to a stop during prolonged silence instead of driving indefinitely.
  const fade=clamp((age-.3)/.2,0,1)
  const dt=Math.min(age,.3)+.2*fade*(1-.5*fade)
  const speed=Math.hypot(a.vx,a.vz)
  const duration=a.acceleration<0?Math.min(dt,-speed/a.acceleration):dt
  const turn=a.turn*duration
  const scale=speed>.05?duration*(1+.5*a.acceleration*duration/speed):0
  const c=Math.cos(turn*.5),s=Math.sin(turn*.5)
  p.x=a.x+(a.vx*c+a.vz*s)*scale
  p.z=a.z+(a.vz*c-a.vx*s)*scale
  p.yaw=a.yaw+a.yawRate*dt
  const rate=a.finished?0:1-fade
  const k=speed>.05?Math.max(0,1+a.acceleration*duration/speed)*rate:0
  p.vx=(a.vx*(c*c-s*s)+a.vz*2*c*s)*k
  p.vz=(a.vz*(c*c-s*s)-a.vx*2*c*s)*k
  p.yawRate=a.yawRate*rate
  p.lift=Math.max(0,a.lift+a.vy*dt)
  p.pitch=a.pitch+a.wp*dt
  p.roll=a.roll+a.wr*dt
  p.vy=a.vy*rate
  p.wp=a.wp*rate
  p.wr=a.wr*rate
  p.steering=a.steering
  p.braking=a.braking
  p.reversing=a.reversing
}

// Closed-form, critically damped decay of the *error* from the new path.
// Filtering the position itself would add lag even at a constant speed.
function reconcile(p,old,ref,pos,vel,dt,omega,decay){
  const deltaPos=old[pos]-ref[pos]
  const offset=pos==='yaw'||pos==='pitch'||pos==='roll'?wrap(deltaPos):deltaPos
  const dv=old[vel]-ref[vel]
  const delta=(dv+omega*offset)*dt
  p[pos]+=(offset+delta)*decay
  p[vel]+=(dv-omega*delta)*decay
}

export class RivalMotion {
  constructor(initial){
    this.last={vx:0,vz:0,yawRate:0,steering:0,braking:false,elapsed:0,
      distance:0,acceleration:0,turn:0,...initial,...unpack(initial)}
    this.samples=[this.last]
    this.pose={...this.last}
    this.next={}
    this.ref={}
    this.time=0
    this.delay=.045
    this.latency=.05
    this.jitter=0
  }
  receive(state,arrival){
    const prev=this.last,span=state.elapsed-prev.elapsed
    if(prev.finished || (!state.finished && span<=0))return false
    const age=clamp(arrival-state.elapsed,0,.45)
    this.jitter+=(Math.abs(age-this.latency)-this.jitter)*.1
    this.latency+=(age-this.latency)*.1
    const a={...state,...unpack(state),turn:0,acceleration:0,progressRate:0}
    const recent=span>.005&&span<.4
    // Older builds only send speed and heading. Prefer observed travel to
    // body heading in that case too, including when the car reverses.
    if(a.vx===undefined){
      const dx=a.x-prev.x,dz=a.z-prev.z,d=Math.hypot(dx,dz)
      a.vx=a.speed*(d>.001?dx/d:-Math.sin(a.yaw))
      a.vz=a.speed*(d>.001?dz/d:-Math.cos(a.yaw))
      a.yawRate=recent?clamp(wrap(a.yaw-prev.yaw)/span,-6,6):0
    }
    if(recent){
      a.acceleration=clamp((a.speed-prev.speed)/span,-20,15)
      a.progressRate=clamp((a.distance-prev.distance)/span,-110,110)
      if(a.speed>1 && prev.speed>1){
        const angle=Math.atan2(prev.vz*a.vx-prev.vx*a.vz,prev.vx*a.vx+prev.vz*a.vz)
        const limit=Math.min(3,18/a.speed)
        a.turn=clamp(angle/span,-limit,limit)
      }
    }
    if(state.finished && span<=0)this.samples.length=0
    this.samples.push(a)
    if(this.samples.length>12)this.samples.shift()
    this.last=a
    return true
  }
  target(t,p){
    const q=this.samples
    for(let i=1;i<q.length;i++){
      if(q[i].elapsed>t){
        const a=q[i-1],b=q[i]
        if(b.elapsed-a.elapsed<=.5)return interpolate(a,b,t,p)
        return predict(a,t,p)
      }
    }
    predict(this.last,t,p)
  }
  sample(now){
    const desired=clamp(.032+.22*this.latency+.65*this.jitter,.032,.105)
    // Ease small timing corrections over four 20 Hz updates. Snapping to
    // every new jitter estimate can flip between speeding up and slowing
    // down on consecutive frames, even for a car at constant speed.
    const span=Math.max(0,now-this.delay-this.time)
    const change=(desired-this.delay)*(1-Math.exp(-5*span))
    const step=span*.015 // Keep the existing 1.5% playback speed limit.
    this.delay+=clamp(change,-step,step)
    const t=Math.max(0,now-this.delay),dt=t-this.time
    if(dt<=0)return this.pose
    const p=this.next,old=this.pose,ref=this.ref
    this.target(t,p)
    this.target(this.time,ref)
    const error=Math.hypot(old.x-ref.x,old.z-ref.z)
    // Re-anchor after a suspended tab or teleport rather than sweeping
    // through the circuit at extreme speed.
    if(dt<.5 && error<18){
      const omega=error>1 ? 16 : 26,decay=Math.exp(-omega*dt)
      reconcile(p,old,ref,'x','vx',dt,omega,decay)
      reconcile(p,old,ref,'z','vz',dt,omega,decay)
      reconcile(p,old,ref,'yaw','yawRate',dt,omega,decay)
      if(Math.abs(old.lift-ref.lift)<1.5&&Math.abs(wrap(old.roll-ref.roll))<1&&Math.abs(wrap(old.pitch-ref.pitch))<1){
        reconcile(p,old,ref,'lift','vy',dt,omega,decay)
        reconcile(p,old,ref,'pitch','wp',dt,omega,decay)
        reconcile(p,old,ref,'roll','wr',dt,omega,decay)
        p.lift=Math.max(0,p.lift)
      }
    }
    p.speed=Math.hypot(p.vx,p.vz)
    this.time=t
    this.next=old
    this.pose=p
    return p
  }
}
