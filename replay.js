import {samplePath,stepSize,cadence,formulaTelemetry} from './session.js'
import {Suspension} from './suspension.js'
import {RideMotion} from './motion.js'
import {chaseDistance,drivingCamera} from './cameras.js'
import {tracksideCamera} from './trackside.js'

// Saved ghosts contain no wheel or control data. Integrate the signed
// displacement once so the wheels roll consistently even after a seek.
function pathMotion({frames,ticks}){
  const samples=[{travel:0}]
  for(let i=1;i<frames.length/3;i++){
    const j=i*3,dx=(frames[j]-frames[j-3])/100,dz=(frames[j+1]-frames[j-2])/100
    const yaw=(frames[j+2]+frames[j-1])/2000
    const travel=samples[i-1].travel-dx*Math.sin(yaw)-dz*Math.cos(yaw)
    const speed=Math.hypot(dx,dz)/(stepSize*Math.min(cadence,ticks-(i-1)*cadence))
    samples.push({travel,speed})
  }
  samples[0].speed=samples[1].speed
  return samples
}

export class Replay {
  constructor(clip,spec,centers,track){
    this.clip=clip
    this.samples=clip.telemetry??pathMotion(clip)
    this.trackside=tracksideCamera(track,clip.frames,clip.duration)
    const suspension=new Suspension(spec,centers)
    this.pose={spec,suspension,tireContacts:suspension.contacts,wetness:+clip.wet,
      driftAngle:0,steering:0,braking:false,rpm:0}
    this.playing=true
    this.seek(0)
  }
  seek(time){
    // A range input may round a fractional final tick down by a few ulps.
    this.time=time>=this.clip.duration-1e-6?this.clip.duration:Math.max(0,time)
    this.pose.suspension.reset()
    this.ride=new RideMotion()
    this.sample()
    this.ride.followYaw=this.pose.yaw
    if(this.time===this.clip.duration)this.playing=false
  }
  toggle(){
    if(this.time===this.clip.duration)this.seek(0)
    this.playing=!this.playing
  }
  sample(){
    const {clip,pose:p,samples}=this
    const ticks=this.time===clip.duration?clip.ticks:this.time/stepSize
    const index=samplePath(clip.frames,ticks,clip.ticks,p,clip.crashes)
    const i=Math.floor(index),t=index-i
    const a=samples[i],b=samples[i+1]??a
    const mix=key=>a[key]+(b[key]-a[key])*t
    p.speed=mix('speed')
    if(clip.telemetry){
      for(const key of ['frontSpin','rearSpin','steering','rearSteering','throttle','brake'])p[key]=mix(key)
      if(p.spec.slicks)for(const key of formulaTelemetry){
        if(a[key]!=null&&b[key]!=null)p[key]=mix(key)
      }
      p.gear=a.gear;p.braking=a.braking
    }else{
      const travel=mix('travel')
      // A saved best has no gear data. Use the same direction as its wheels.
      p.reversing=b===a?a.travel<samples[i-1].travel:b.travel<a.travel
      p.frontSpin=travel/(p.spec.frontWheelRadius??p.spec.wheelRadius)
      p.rearSpin=travel/p.spec.wheelRadius
    }
  }
  step(game,angle,dt){
    const {track,camera}=game.world,{pose:p,ride}=this
    const elapsed=this.playing?Math.min(dt,this.clip.duration-this.time):0
    if(elapsed){
      this.time+=elapsed
      this.sample()
      if(this.time>=this.clip.duration)this.playing=false
    }
    // Never feed the replay into Vehicle.step, TimeTrial or live effects.
    const jump=!p.suspension.road
    p.suspension.follow(track,p,jump?.1:elapsed)
    p.surfaceGrip=p.suspension.grip;p.kerbLoad=p.suspension.kerbLoad
    ride.step(p,p.suspension.road,track,chaseDistance,jump?.1:elapsed,game.cameraFeel==='fun')
    game.drawPose(p,ride,elapsed,false)
    if(angle==='trackside')this.trackside(camera,p,this.time)
    else{
      drivingCamera(camera,angle,p,ride,game.view.root)
      // Center the car above the playback controls on short screens.
      if(angle!=='hood')camera.lookAt(p.x,(p.suspension.frame.baseY??0)+.65,p.z)
    }
    camera.updateProjectionMatrix()
  }
}
