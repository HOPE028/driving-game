import {predict} from './rival-motion.js'
import {applyContactDamage,resolveContact} from './vehicle-contact.js'
import {setImpactPose,settle,vehicleHit} from './impact-physics.js'

const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle))

// Project a passable car onto the driver's axes, including a sideways
// slide. Use the full model beyond arm's reach and retain a visible shell
// at zero separation. A small margin avoids flickering at the transition.
export function ghostOpacity(car,rival,spec,wasGhost){
  const dx=rival.x-car.x,dz=rival.z-car.z
  if(dx*dx+dz*dz>9**2)return 0
  const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
  const u=Math.abs(Math.cos(rival.yaw-car.yaw)),v=Math.abs(Math.sin(rival.yaw-car.yaw))
  const side=Math.abs(dx*c-dz*s)-(car.spec.width+u*spec.width+v*spec.length)/2
  const end=Math.abs(dx*s+dz*c)-(car.spec.length+u*spec.length+v*spec.width)/2
  const rise=(rival.lift??0)-(car.suspension?.clearance??0)
  const gap=Math.max(side,end,rise-car.spec.height,-rise-spec.height)
  if(gap>=(wasGhost?1.4:1.2))return 0
  const t=Math.min(1,Math.max(0,(gap+1)/2.2))
  return .24+.32*t*t*(3-2*t)
}

// Each driver owns their car. Solve against a private copy of the other
// car at the same race tick, never the delayed drawing or a network sample.
// Only the owner's normal motion updates go back over the wire.
export class RivalContact {
  constructor(spec,motion){
    this.motion=motion
    this.body={spec}
    this.previous={}
    this.target={}
    this.active=false
    this.nextHit=0
  }

  step(trial,time){
    const {car}=trial,{body:b,target:p,motion}=this
    // A frame may run several ticks. Don't let a newer (possibly already
    // post-impact) snapshot change the outcome of an earlier tick.
    const q=motion.samples
    let i=q.length-1
    while(i>=0 && q[i].elapsed>=time-1e-6)i--
    const sample=q[i]
    if(!sample || !sample.elapsed || motion.last.finished || time-sample.elapsed>.25 ||
        sample.speed>125 || Math.abs(sample.yawRate)>10){
      this.active=false
      return
    }

    const dt=time-this.time
    this.time=time
    if(this.active && dt>0 && dt<.02){
      Object.assign(this.previous,b)
      b.x+=b.vx*dt
      b.z+=b.vz*dt
      b.yaw+=b.yawRate*dt
    }else this.active=false

    // Carry both halves of the impulse until an update from after the
    // collision arrives. Reusing the incoming velocity on every tick
    // would hit the same bumper repeatedly between 20 Hz packets.
    if(!this.active || sample.elapsed>=this.waitUntil){
      this.waitUntil=0
      predict(sample,time,p)
      const dx=p.x-b.x,dz=p.z-b.z
      if((p.x-car.x)**2+(p.z-car.z)**2>30**2){
        this.active=false
        return
      }
      // A resumed stream or a reset (including righting a flipped car
      // in place) must first clear the local car before contact re-arms.
      const reset=!this.active||dx*dx+dz*dz>1.5**2||Math.abs(p.lift-b.lift)>1.5||
        Math.abs(wrap(p.roll-b.roll))>1||Math.abs(wrap(p.pitch-b.pitch))>1||Math.abs(wrap(p.yaw-b.yaw))>1
      // Ease small prediction errors out over a few ticks. Never convert
      // a network position correction into impact velocity.
      Object.assign(b,p)
      if(!reset){ b.x-=dx*.7; b.z-=dz*.7 }
      this.road=trial.track.locate(b.x,b.z,this.road?.index)
      setImpactPose(b,this.road,p.lift,p.pitch,p.roll,p.vy,p.wp,p.wr)
      if(reset){
        Object.assign(this.previous,b)
        this.active=!vehicleHit(car,b)
        return
      }
    }else{
      this.road=trial.track.locate(b.x,b.z,this.road?.index)
      settle(b,this.road,dt)
      // settle also computes world angles. The draw buffer needs tilt
      // relative to the road so it can sample the grade at the render pose.
      b.pitch=b.body?.p??0
      b.roll=b.body?.r??0
    }

    const {vx,vz}=car
    const hit=resolveContact(car,b)
    if(!hit)return
    this.waitUntil ||= time
    if(time>=this.nextHit && applyContactDamage(trial,hit,vx,vz))this.nextHit=time+.25
  }

  // Blend out the display buffer as cars approach. At the bumper the
  // visible body and the one used for contact must be in the same place.
  display(p,car,fraction){
    const {previous:a,body:b}=this
    // Use the same fraction of the last contact tick as the player's
    // camera, including on frames where physics hasn't advanced.
    const x=a.x+(b.x-a.x)*fraction,z=a.z+(b.z-a.z)*fraction
    const amount=Math.min(1,(24-Math.hypot(x-car.x,z-car.z))/16)
    if(amount<=0)return p
    const yaw=a.yaw+wrap(b.yaw-a.yaw)*fraction
    const lift=a.lift+(b.lift-a.lift)*fraction
    const pitch=a.pitch+wrap(b.pitch-a.pitch)*fraction
    const roll=a.roll+wrap(b.roll-a.roll)*fraction
    const vx=p.vx+(b.vx-p.vx)*amount,vz=p.vz+(b.vz-p.vz)*amount
    return {x:p.x+(x-p.x)*amount,z:p.z+(z-p.z)*amount,
      yaw:p.yaw+wrap(yaw-p.yaw)*amount,
      lift:(p.lift??0)*(1-amount)+lift*amount,
      pitch:(p.pitch??0)+wrap(pitch-(p.pitch??0))*amount,
      roll:(p.roll??0)+wrap(roll-(p.roll??0))*amount,
      vx,vz,speed:Math.hypot(vx,vz),braking:b.braking,reversing:b.reversing,steering:b.steering}
  }
}
