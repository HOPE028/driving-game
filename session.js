// Lap progress is unwrapped in metres. Reversing over the timing line
// cannot score a lap. A reset repairs the car and starts a fresh run.
import { LapRecords } from './lap-records.js'
import { Pace } from './pace.js'

export const defaultLaps=3, maxLaps=99
export const validLaps=count=>Number.isInteger(count)&&count>=1&&count<=maxLaps
export const stepSize=1/120
const cadence=12
const wrongWayMetres=3
export function lapTime(t) {
  if(!Number.isFinite(t))return '–:––.–––'
  return lapTimeMs(Math.floor(t*1000))
}
export function lapTimeMs(ms) {
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}
export class TimeTrial {
  constructor(car,track,hit,finish){
    this.car=car;this.track=track;this.hit=hit;this.finish=finish
    this.saves=new Map()
    this.setTrack(track)
  }
  setTrack(track){
    this.track=track
    const id=track.id??'tsukuba'
    if(!this.saves.has(id))this.saves.set(id,new LapRecords(this.car.spec.id,id))
    this.records=this.saves.get(id)
    this.reset()
  }
  reset(duel=false,raceLaps=defaultLaps){
    if(duel&&!validLaps(raceLaps))
      throw new RangeError('Choose a race length of 1 to 99 laps.')
    this.duel=duel
    this.raceLaps=duel?raceLaps:Infinity
    this.completedTicks=0
    this.hadInvalidLap=false
    this.car.reset()
    this.road=this.track.locate(0,0)
    // A side-by-side grid start uses a shared wall clock. Keep it out of
    // the solo leaderboard and avoid building a second ghost during a duel.
    const saved=duel?{times:[],frames:[]}:this.records.read(this.car.wetness)
    this.best=saved.times[0]?.time??Infinity
    this.ghost=saved.frames
    this.pace=duel?null:new Pace(this.track,this.best,this.ghost,cadence*stepSize)
    this.lap=1;this.running=false;this.elapsed=0;this.distance=0;this.ticks=0;this.lastLap=null
    this.frames=[];this.record()
    this.invalid=false;this.wrong=false;this.backtrack=0
  }
  get raceFinished(){return this.lap>this.raceLaps}
  get raceElapsed(){return (this.completedTicks+this.ticks)*stepSize}
  get raceDistance(){
    if(this.raceFinished)return this.raceLaps*this.track.length
    return (this.lap-1)*this.track.length+this.distance
  }
  get raceInvalid(){return this.duel&&(this.hadInvalidLap||this.invalid)}
  record(){
    if(this.duel)return
    const c=this.car
    this.frames.push(Math.round(c.x*100),Math.round(c.z*100),Math.round(c.yaw*1000))
  }
  replay(out){
    const f=this.ghost
    if(!this.running||!f.length||this.elapsed>this.best)return false
    const i=this.ticks/cadence|0, a=3*i, b=Math.min(a+3,f.length-3)
    if(a>=f.length)return false
    const length=Math.min(cadence,Math.round(this.best/stepSize)-i*cadence)
    const t=length?(this.ticks-i*cadence)/length:0
    out.x=(f[a]+(f[b]-f[a])*t)/100;out.z=(f[a+1]+(f[b+1]-f[a+1])*t)/100
    out.yaw=(f[a+2]+(f[b+2]-f[a+2])*t)/1000
    return true
  }
  sampleTires(){
    const car=this.car, suspension=car.suspension
    suspension.sample(this.track,car,this.road)
    car.kerbLoad=suspension.kerbLoad
    car.surfaceGrip=suspension.grip
  }
  step(input){
    if(this.raceFinished)return
    const c=this.car,prev=this.road,L=this.track.length
    // Reuse the contact sample from the end of the previous fixed tick.
    // A grid reset or external reposition gives us a new road reference.
    if(c.suspension.road!==prev)this.sampleTires()
    if(!this.running && !(input.throttle||input.brake)){
      c.suspension.step(stepSize)
      return
    }
    this.running=true
    c.step(stepSize,input,c.surfaceGrip)
    let r=this.road=this.track.locate(c.x,c.z,prev.index)
    const side=r.lateral<0?-1:1
    const wx=r.wallNx??side*r.nx,wz=r.wallNz??side*r.nz
    const norm=Math.hypot(wx,wz),nx=wx/norm,nz=wz/norm
    const s=Math.sin(c.yaw),k=Math.cos(c.yaw)
    const localX=nx*k-nz*s,localZ=nx*s+nz*k
    const extent=Math.abs(localX)*c.spec.width*.48+Math.abs(localZ)*c.spec.length*.48
    const clearance=(r.barrier-Math.abs(r.lateral))*side*(r.nx*nx+r.nz*nz)
    const overlap=extent-clearance
    if(overlap>0){
      c.x-=nx*overlap;c.z-=nz*overlap
      const v=c.vx*nx+c.vz*nz
      if(v>0){
        // Sustained contact cancels inward speed without bouncing. Scale
        // yaw damping by the impulse so scraping still lets the driver turn.
        const rebound=v>1.75?1.18:1
        const drag=Math.max(.66,1-v*.013)
        c.vx=(c.vx-rebound*nx*v)*drag;c.vz=(c.vz-rebound*nz*v)*drag
        c.yawRate=c.yawRate*Math.max(.69,1-v*.1)-localX*localZ*Math.min(v*.072,1.26)
        if(v>1.75){
          const energy=Math.min(1,(v-1.75)/21)
          c.damage=Math.min(1,c.damage+.84*energy**1.35)
          this.hit?.(localX*c.spec.width*.5,localZ*c.spec.length*.5,v,energy)
        }
      }
      c.speed=Math.hypot(c.vx,c.vz)
      c.forwardSpeed=-c.vx*s-c.vz*k
      r=this.road=this.track.locate(c.x,c.z,r.index)
    }
    // Keep the suspension, wheels, effects and next physics tick at the
    // corrected pose, including the first frame after touching a barrier.
    this.sampleTires()
    c.suspension.step(stepSize)
    let ds=r.s-prev.s
    if(ds<-L*.5)ds+=L
    if(ds>L*.5)ds-=L
    this.distance+=ds
    // Measure actual travel against the track tangent, even in a forward
    // gear. Ignore a brief rollback or a sliding car facing the wrong way.
    const along=c.vx*r.nz-c.vz*r.nx
    this.wrong=c.speed>2&&along<-1.5
    this.backtrack=Math.max(0,this.backtrack-along*stepSize)
    if(this.backtrack>=wrongWayMetres)this.invalid=true
    this.ticks++;this.elapsed=this.ticks*stepSize
    if(!this.invalid)this.pace?.advance(this.distance,ds,this.elapsed,stepSize)
    if(this.ticks%cadence===0&&this.ticks<=120*900)this.record()
    if(this.distance>=L-.001&&prev.s>L-.99&&r.s<1){
      // Count the crossing tick even for an invalid lap. Convert to seconds
      // once across the full race so intermediate laps cannot add rounding.
      this.completedTicks+=this.ticks
      this.hadInvalidLap||=this.invalid
      this.lastLap=this.invalid?null:this.elapsed
      let rank=null
      if(!this.invalid&&!this.duel){
        if(this.ticks%cadence)this.record()
        const result=this.records.add(c.wetness,this.elapsed,this.frames)
        this.best=result.best;this.ghost=result.ghost;rank=result.rank
      }
      this.pace?.finish(this.lap,this.lastLap,this.best,this.ghost)
      if(!this.duel)this.finish?.(this.elapsed,rank===1,this.invalid,rank)
      this.ticks=0;this.lap++;this.elapsed=0;this.distance-=L;this.invalid=false;this.backtrack=0;this.frames=[];this.record()
    }
  }
}
