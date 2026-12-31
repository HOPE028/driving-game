// Lap progress is unwrapped in metres. Reversing over the timing line
// cannot score a lap. A reset repairs the car and starts a fresh run.
import { LapRecords } from './lap-records.js'
import { Pace } from './pace.js'
import { padRadius } from './drift-layout.js'
import { CrashDamage, damageStage } from './crash-damage.js'
import { hull, raceRecovery, settle, speedAfterImpact, syncGround, tripBarrier } from './impact-physics.js'

export const defaultLaps=3, maxLaps=99
export const validLaps=count=>Number.isInteger(count)&&count>=1&&count<=maxLaps
export const stepSize=1/120
export const cadence=12
const recordingTicks=900/stepSize
const wrongWayMetres=3
const multiplayerWrongWayMetres=25
const impactThreshold=1.75 // m/s into the contact
// Hand over on a straight with roughly a third of a kilometre left.
// Leave room for Tsukuba's turn-in and clear Eifelring's left-hander.
const runUpMetres={tsukuba:360,monaco:155,eifel:310,monza:330,bahrain:310}
const rollingSpeed=20, countdownSeconds=3

// A long vehicle can straddle several wall segments. Near a stage wall,
// check its corners against the actual bend, then resolve along the smooth
// normal at the car to keep scrapes stable over the joints.
function stageOverlap(track,car,road,overlap,nx,nz,sin,cos){
  for(let i=0;i<4;i++){
    const x=car.spec.width*(i&1 ? .5 : -.5), z=car.spec.length*(i&2 ? .5 : -.5)
    const corner=track.locate(car.x+cos*x+sin*z,car.z-sin*x+cos*z,road.index,true)
    const depth=Math.abs(corner.lateral)-corner.barrier
    if(depth<=0)continue
    const {wallNx,wallNz}=corner
    const across=Math.abs(corner.nx*wallNx+corner.nz*wallNz)
    overlap=Math.max(overlap,depth*across/(nx*wallNx+nz*wallNz))
  }
  return overlap
}

// Preserve room for the wheels when a car comes back upright. The
// projected body can also be wider than the tires partway through a roll.
function wallDepth(track,car,road,nx,nz,sin,cos){
  const shape=hull(car)
  if(shape!==car){
    shape.spec.width=Math.max(shape.spec.width,car.spec.width)
    shape.spec.length=Math.max(shape.spec.length,car.spec.length)
  }
  const scale=road.soil ? .5 : .48
  const extent=scale*(Math.abs(nx*cos-nz*sin)*shape.spec.width+Math.abs(nx*sin+nz*cos)*shape.spec.length)
  const side=road.lateral<0?-1:1
  const clearance=(road.barrier-Math.abs(road.lateral))*side*(road.nx*nx+road.nz*nz)
  const depth=extent-clearance
  return road.soil&&depth>-.2?stageOverlap(track,shape,road,depth,nx,nz,sin,cos):depth
}

function worldSurfaceLimit(track,patch,x,z,allowKerbs){
  const required=track.surface??'asphalt'
  if(required==='asphalt'){
    if(patch.surface==='kerb')return allowKerbs?null:'Kerb contact'
    return patch.surface==='asphalt'&&Math.abs(patch.lateral)<patch.barrier?null:'Off tarmac'
  }
  // Stage materials extend beyond the road in locate(). Check the actual
  // inside wall face drawn by stage-road.js. The interpolated normal used
  // for physics can underestimate lateral distance on a curve by a few mm.
  if(patch.surface!==required||!(Math.abs(patch.lateral)<patch.barrier))return 'Off stage'
  const line=track.centerline,a=line[patch.index],b=line[(patch.index+1)%line.length]
  const right=patch.lateral>=0
  const da=right?a.right:-a.left,db=right?b.right:-b.left
  const ax=a.x+da*a.nx,az=a.z+da*a.nz
  const dx=b.x+db*b.nx-ax,dz=b.z+db*b.nz-az
  const side=dx*(z-az)-dz*(x-ax)
  return (right?side<0:side>0)?null:'Off stage'
}

// Ghosts and the replay viewer use the same 10 Hz path. A finish or a
// pause can fall between samples, so the last interval may be shorter.
export function samplePath(frames,ticks,totalTicks,out,crashes){
  const i=Math.floor(ticks/cadence),a=3*i,b=Math.min(a+3,frames.length-3)
  if(a>=frames.length)return -1
  const length=Math.min(cadence,totalTicks-i*cadence)
  const t=length?(ticks-i*cadence)/length:0
  out.x=(frames[a]+(frames[b]-frames[a])*t)/100
  out.z=(frames[a+1]+(frames[b+1]-frames[a+1])*t)/100
  out.yaw=(frames[a+2]+(frames[b+2]-frames[a+2])*t)/1000
  // Saved ghosts have no telemetry. Recover their velocity from the
  // bracketing positions to reconstruct takeoff over a crest.
  // At the exact end of a clip, use the interval just completed.
  const prev = a === b ? a-3 : a
  if(prev>=0){
    const duration = (a === b ? cadence : length)*stepSize
    out.vx=(frames[b]-frames[prev])/(100*duration)
    out.vz=(frames[b+1]-frames[prev+1])/(100*duration)
  }
  if(crashes||out.body)sampleCrash(crashes,i+t,out)
  return i+t // Fractional index for matching wheel and gauge samples.
}

// Keep the x/z/yaw triples intact for pace, trackside shots and old
// saves. A sparse set of poses follows the same clock, including a short
// final interval. Ordinary stage jumps still come from Suspension.follow.
const upright=[0,0,0,0]
function sampleCrash(crashes,index,out){
  const i=Math.floor(index),t=index-i
  const a=crashes?.[i]??upright,b=crashes?.[i+1]??upright
  const ride=out.suspension
  if(a===upright&&(!t||b===upright)){
    if(!out.body)return
    out.body=null
    out.overturned=false
    if(ride){
      ride.crashPitch=ride.crashRoll=ride.clearance=0
      ride.airborne=false
    }
    return
  }
  // The live solver can retire a body at a multiple of 2π. Follow the
  // short arc back onto the wheels instead of replaying a turn backwards.
  const angle=k=>{
    const delta=b[k]-a[k]
    return a[k]+(delta-fullTurn*Math.round(delta/fullTurn))*t
  }
  const body=out.body??={}
  body.p=angle(0)
  body.r=angle(1)
  body.y=a[2]+(b[2]-a[2])*t
  const flags=(t<.5?a:b)[3]
  out.overturned=!!(flags&2)
  if(ride){
    ride.crashPitch=body.p
    ride.crashRoll=body.r
    ride.clearance=body.y
    ride.airborne=!!(flags&1)
    ride.gradeOffset=ride.vy=0
  }
}

// Keep wheel and gauge samples in memory for the current and previous
// solo laps, including skipped laps.
export const formulaTelemetry=['frontSpinOffset','rearSpinOffset','rpm','aeroOpen','frontTemp','rearTemp']

function appendSample(c,frames,telemetry,crashes){
  frames.push(Math.round(c.x*100),Math.round(c.z*100),Math.round(c.yaw*1000))
  if(c.body){
    const {crashPitch,crashRoll,clearance,airborne}=c.suspension
    crashes[telemetry.length]=[crashPitch,crashRoll,clearance,(airborne?1:0)|(c.overturned?2:0)]
  }
  const {speed,gear,throttle,brake,braking,steering,rearSteering,frontSpin,rearSpin}=c
  const sample={speed,gear,throttle,brake,braking,steering,rearSteering,frontSpin,rearSpin}
  if(c.spec.slicks)for(const key of formulaTelemetry)sample[key]=c[key]
  telemetry.push(sample)
}

export function bestRecording(records,wet){
  const {frames,times,crashes}=records.read(wet)
  const duration=times[0]?.time,ticks=Math.round(duration/stepSize)
  if(!(ticks>0&&ticks<=recordingTicks)||frames.length!==3*(1+Math.ceil(ticks/cadence))
    ||!frames.every(Number.isSafeInteger))return null
  return {duration,ticks,frames,crashes,wet}
}
export function lapTime(t) {
  if(!Number.isFinite(t))return '–:––.–––'
  return lapTimeMs(Math.floor(t*1000))
}
export function lapTimeMs(ms) {
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}

const gripRecoveryTicks=.6/stepSize, fullTurn=2*Math.PI

class DriftRun {
  chain=0
  best=0
  gripTicks=0
  donuts=0
  onPad=true
  previousHeading=null
  leftArc=0
  rightArc=0
  resetTurn(){
    this.previousHeading=null
    this.leftArc=this.rightArc=0
  }
  step(car,road,contact){
    this.onPad=Math.hypot(car.x,car.z)<=padRadius
    if(!this.chain&&!car.drifting)return

    // Slip angle crosses zero during a switch. Wait for sustained grip,
    // but don't let straight-line wheelspin keep a chain alive.
    const turning=Math.abs(car.driftAngle)>.06||Math.abs(car.yawRate)>.2
    const sliding=car.drifting||(car.rearSlip>.1&&turning)
    this.gripTicks=sliding?0:this.gripTicks+1
    const clean=!contact&&(road.surface==='asphalt'||road.surface==='kerb')
    if(!clean||car.speed===0||this.gripTicks>=gripRecoveryTicks){
      this.chain=this.gripTicks=0
      this.resetTurn()
      return
    }
    // A transition can preserve the chain without earning extra metres.
    if(car.drifting){
      this.chain+=car.speed*stepSize
      this.best=Math.max(this.best,this.chain)
    }
    if(!this.onPad)this.resetTurn()
    else if(sliding)this.trackTurn(car)
  }
  trackTurn(car){
    // Measure actual travel even when the car rotates past sideways.
    const heading=Math.atan2(-car.vx,-car.vz)
    if(this.previousHeading!==null){
      const delta=heading-this.previousHeading
      const turn=Math.atan2(Math.sin(delta),Math.cos(delta))
      // Each direction starts at its own turning point. A small correction
      // costs only its angle, and opposite half-circles can't add up.
      this.leftArc=Math.max(0,this.leftArc+turn)
      this.rightArc=Math.max(0,this.rightArc-turn)
      if(Math.max(this.leftArc,this.rightArc)>=fullTurn-1e-9){
        this.donuts++
        this.leftArc=Math.max(0,this.leftArc-fullTurn)
        this.rightArc=Math.max(0,this.rightArc-fullTurn)
      }
    }
    this.previousHeading=heading
  }
}

export class TimeTrial {
  damageEnabled=true
  setDamageEnabled(enabled){
    this.damageEnabled=enabled
    if(!enabled){
      this.car.damage=0
      this.car.parts=null
      this.track.tour?.clearDents?.()
    }
  }
  setCrashSimulator(enabled){
    enabled=!!enabled&&this.damageEnabled
    if(enabled===!!this.car.parts)return
    this.car.damage=0
    this.car.parts=enabled?new CrashDamage():null
  }
  constructor(car,track,hit,finish,raceLaps){
    this.car=car;this.track=track;this.hit=hit;this.finish=finish
    car.onVehicleContact=()=>this.markWorldContact('Vehicle contact')
    this.saves=new Map()
    this.setTrack(track,raceLaps)
  }
  setTrack(track,raceLaps){
    this.track=track
    const id=track.id??'tsukuba'
    this.touring=!!track.roads
    if(!this.touring&&!this.saves.has(id))this.saves.set(id,new LapRecords(this.car.spec.id,id))
    this.records=this.saves.get(id)
    this.reset(raceLaps!==undefined,raceLaps)
  }
  reset(duel=false,raceLaps=defaultLaps,multiplayer=false){
    this.resetTiming(duel,raceLaps,multiplayer)
    const spawn=this.track.spawn
    this.car.reset(spawn?.x,spawn?.z,spawn?.yaw)
    this.road=this.track.locate(this.car.x,this.car.z,spawn?.level)
    if(this.touring){
      this.running=true
      this.track.tour?.reset()
      this.sampleTires()
      // The first pose may be high on a mountain or bridge, before the
      // first physics tick has a chance to put the body on that deck.
      syncGround(this.car,this.road)
      return
    }
    this.record()
  }
  startFlyingLap(){
    this.resetTiming(false)
    const {car:c,track}=this
    const runUp=runUpMetres[track.id??'tsukuba']??330
    const p=track.sample(-runUp-rollingSpeed*countdownSeconds)
    c.reset(p.x,p.z,Math.atan2(-p.nz,p.nx))
    c.speed=c.forwardSpeed=rollingSpeed
    c.vx=p.nz*rollingSpeed;c.vz=-p.nx*rollingSpeed
    c.gear=2;c.rpm=c.roadRpm(c.gear)
    this.road=track.locate(c.x,c.z)
    this.sampleTires()
    this.distance=this.road.s-track.length
    this.approachTicks=0
    this.running=true
  }
  startPractice(attempt){
    this.resetTiming(false,undefined,false,attempt)
    attempt.launch(this)
  }
  resetTiming(duel,raceLaps,multiplayer=false,practice=null){
    if(duel&&!validLaps(raceLaps))
      throw new RangeError('Choose a race length of 1 to 99 laps.')
    this.practice=practice
    this.duel=duel
    this.multiplayer=duel&&multiplayer
    this.vehicleContacts=null
    this.water=null
    this.raceLaps=duel?raceLaps:Infinity
    this.completedTicks=0
    this.hadInvalidLap=false
    this.approachTicks=null
    this.drift=this.track.id==='drift'?new DriftRun():null
    // A side-by-side grid start uses a shared wall clock. Keep it out of
    // the solo leaderboard and avoid building a second ghost during a duel.
    const timed=!duel&&!this.drift&&!this.touring&&!practice
    const saved=timed?this.records.read(this.car.wetness):{times:[],frames:[]}
    this.best=saved.times[0]?.time??Infinity
    this.ghost=saved.frames
    this.ghostCrashes=saved.crashes
    this.pace=timed?new Pace(this.track,this.best,this.ghost,cadence*stepSize):null
    this.lap=1;this.running=false;this.elapsed=0;this.distance=0;this.ticks=0;this.lastLap=null
    this.lastRecording=null
    this.frames=[];this.telemetry=[];this.crashes={}
    this.invalid=false;this.wrong=false;this.backtrack=0
    this.worldInvalidReason=null
    this.tickContact=null
  }
  markWorldContact(reason){
    if(this.duel||this.drift||this.touring)return
    // Keep the crossing tick for the next lap as well. Earlier run-up
    // contacts have no bearing on the timed lap.
    this.tickContact??=reason
    if(this.approachTicks===null)this.worldInvalidReason??=reason
  }
  worldTrackLimit(allowKerbs=false){
    if(this.tickContact)return this.tickContact
    const {car,track,road}=this
    const center=worldSurfaceLimit(track,road,car.x,car.z,allowKerbs)
    if(center)return center
    const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
    for(let i=0;i<4;i++){
      const {across,along}=car.suspension.centers[i]
      const x=car.x+c*across-s*along,z=car.z-s*across-c*along
      // Suspension skips lookups on clear tarmac and shares a material
      // sample on stages. Always resolve those wheels, even during jumps.
      let patch=car.tireContacts[i]
      if(patch?.lateral===undefined)patch=track.locate(x,z,road.index,true)
      const reason=worldSurfaceLimit(track,patch,x,z,allowKerbs)
      if(reason)return reason
    }
    return null
  }
  startTimedLap(){
    // The shared crossing sample belongs to both laps. Ignore the run-up.
    this.worldInvalidReason=this.worldTrackLimit()
    this.onLapStart?.()
  }
  // Signed seconds to handoff on the simulation clock. Null once timed.
  get countdown(){
    if(this.approachTicks===null)return null
    if(this.practice)return this.practice.countdown(this)
    return countdownSeconds-this.approachTicks*stepSize
  }
  get raceFinished(){return this.lap>this.raceLaps||!!this.practice?.result}
  get canRepairRace(){
    return this.duel&&this.running&&!this.raceFinished&&damageStage(this.car.parts?.worst)>=2
  }
  get raceElapsed(){return (this.completedTicks+this.ticks)*stepSize}
  get raceDistance(){
    if(this.practice)return Math.min(this.distance,this.practice.lesson.drill.length)
    if(this.raceFinished)return this.raceLaps*this.track.length
    return (this.lap-1)*this.track.length+this.distance
  }
  get raceInvalid(){return this.duel&&(this.hadInvalidLap||this.invalid)}
  get invalidReason(){
    if(!this.invalid)return null
    if(this.practice)return this.practice.result?.reason
    return this.worldInvalidReason==='Recovery'?'Recovery':'Wrong way'
  }
  get wrongWayLimit(){return this.multiplayer?multiplayerWrongWayMetres:wrongWayMetres}
  record(){
    if(!this.duel&&this.ticks<=recordingTicks)appendSample(this.car,this.frames,this.telemetry,this.crashes)
  }
  get canReplay(){return !this.duel&&this.ticks>0&&this.ticks<=recordingTicks}
  recording(){
    if(!this.canReplay)return null
    const {ticks,lap,invalid,elapsed:duration}=this
    let {frames,telemetry,crashes}=this
    // A preview must never append an extra sample to a lap in progress.
    if(ticks%cadence){
      frames=frames.slice();telemetry=telemetry.slice();crashes={...crashes}
      appendSample(this.car,frames,telemetry,crashes)
    }
    return {duration,ticks,lap,invalid,frames,telemetry,crashes:Object.keys(crashes).length?crashes:undefined,wet:!!this.car.wetness}
  }
  replay(out,ticks=this.ticks){
    if(!this.running||this.approachTicks!==null||ticks*stepSize>this.best)return false
    return samplePath(this.ghost,ticks,Math.round(this.best/stepSize),out,this.ghostCrashes)>=0
  }
  sampleTires(dt=0){
    const car=this.car, suspension=car.suspension
    suspension.sample(this.track,car,this.road,dt)
    car.kerbLoad=suspension.kerbLoad
    car.surfaceGrip=suspension.grip
    const hit=suspension.kerbStrike
    if(hit){
      // A kerb compresses the tyres and takes a little speed out of a
      // square hit. Preserve motion along the kerb and bypass dent damage.
      const along=car.vx*hit.nx+car.vz*hit.nz
      const loss=Math.sign(along)*Math.min(Math.abs(along)*.12,hit.speed*.036)
      car.vx-=loss*hit.nx
      car.vz-=loss*hit.nz
      speedAfterImpact(car)
      this.onContact?.(hit.across,-hit.along,hit.speed,'kerb',0)
    }
  }
  impact(localX,localZ,speed,material,slide,contact){
    // Other solid objects can report an impact directly. The car and
    // barrier solvers also report silent corrections before damage checks.
    if(!contact?.wall)this.markWorldContact(material==='car'?'Vehicle contact':'Obstacle contact')
    // A light knock or scrape can be audible without denting a panel or
    // starting the damage cooldown for the next hit.
    this.onContact?.(localX,localZ,speed,material,slide)
    if(speed<=impactThreshold)return false
    const energy=Math.min(1,(speed-impactThreshold)/21)
    // Free roaming in Gotham gives scrapes a grace range. Preserve the
    // full impact for bodywork and camera shake, scale only mechanical wear.
    const wear=this.track.bay?Math.min(.52,Math.max(0,(speed-4)/48)):energy
    if(this.car.parts){
      if(wear)this.car.parts.hit(this.car.spec,localX,localZ,wear,contact)
      this.car.damage=this.car.parts.worst
    }else if(this.damageEnabled){
      // Keep dents bounded while wall damage climbs from 84% to 100%
      // between 25 and 45 m/s of closing speed.
      const extra=contact?.wall&&!this.track.bay ? .008*Math.max(0,speed-25) : 0
      const exposure=1-(this.car.spec.damageResistance??0)
      this.car.damage=Math.min(1,this.car.damage+(.84*wear**1.35+extra)*exposure)
    }
    // Keep the same camera impulse and pair cooldown with damage off.
    this.hit?.(localX,localZ,speed,energy,contact)
    return true
  }
  step(input){
    if(!this.beginStep(input))return
    this.track.tour?.step(stepSize,this,!!input?.horn)
    if(this.water)return
    this.vehicleContacts?.(this.raceElapsed+stepSize)
    this.finishStep()
  }
  // An offline field advances every car to the same tick before resolving
  // pairs. Only a car that moved on this tick should run finishStep.
  beginStep(input){
    if(this.raceFinished)return false
    if(this.water){
      this.water.step(stepSize)
      return false
    }
    this.tickContact=null
    const c=this.car,prev=this.road
    // Reuse the contact sample from the end of the previous fixed tick.
    // A grid reset or external reposition gives us a new road reference.
    if(c.suspension.road!==prev)this.sampleTires()
    const tour=this.track.tour
    if(tour?.cruise)input=tour.cruise.pedals(input,c,prev,tour.traffic,stepSize)
    if(!this.running && !(input.throttle||input.brake||c.rocketSpool||c.rocketBurn||c.parts?.disabled)){
      c.suspension.step(stepSize,c)
      return false
    }
    this.running=true
    if(this.practice&&this.approachTicks!==null)input=this.practice.roll(this)
    else if(this.countdown>0){
      // Follow the centreline using the same tires, drivetrain and suspension
      // as the driver. Held controls take effect on the first tick after GO.
      const aim=this.track.sample(prev.s+16)
      const error=Math.atan2(c.x-aim.x,c.z-aim.z)-c.yaw
      input={steer:Math.max(-1,Math.min(1,4*Math.sin(error))),
        throttle:Math.max(0,Math.min(1,.15+.46*(rollingSpeed-c.speed)))}
    }
    // Resolve the uphill tangent along the nose, including when reversing
    // or spun around. The grid and flat circuits take the original path.
    const grade=prev.grade ? prev.grade*(prev.nx*Math.cos(c.yaw)-prev.nz*Math.sin(c.yaw)) : 0
    c.stepPlanar(stepSize,input,c.surfaceGrip,grade)
    if(this.duel)syncGround(c,prev)
    return true
  }
  finishStep(){
    // Walls, tire samples and timing all see the contact-corrected pose.
    const c=this.car,prev=this.road,L=this.track.length
    let r=this.road=this.track.locate(c.x,c.z,prev.index)
    if(this.touring){
      // CityTour has already resolved the vehicle, building and rail
      // contacts together. A change of surface is not a collision.
      this.sampleTires(stepSize)
      c.suspension.step(stepSize,c)
      this.distance+=c.speed*stepSize
      if(r.shallow&&!prev.shallow&&c.speed>1.5)this.onContact?.(0,0,c.speed,'surf',0)
      if(r.water)this.water=this.track.bay.plunge(this)
      return
    }
    syncGround(c,r)
    const side=r.lateral<0?-1:1
    const contact=this.track.wallContact?.(hull(c))
    const wx=contact?.nx??r.wallNx??side*r.nx,wz=contact?.nz??r.wallNz??side*r.nz
    const norm=Math.hypot(wx,wz),nx=wx/norm,nz=wz/norm
    const s=Math.sin(c.yaw),k=Math.cos(c.yaw)
    const localX=nx*k-nz*s,localZ=nx*s+nz*k
    const overlap=this.track.wallContact?(contact?.depth??0):wallDepth(this.track,c,r,nx,nz,s,k)
    if(overlap>0){
      this.markWorldContact(contact?'Obstacle contact':'Wall contact')
      c.x-=nx*overlap;c.z-=nz*overlap
      const v=c.vx*nx+c.vz*nz
      if(v>0){
        const slide=c.vz*nx-c.vx*nz
        // Only speed into the wall drives the extra scrub and rotation.
        // A sustained brush can be fast along the wall without bouncing.
        const strike=Math.max(0,v-impactThreshold)
        const scrub=Math.min(.82,.013*v+.00022*strike**2)
        const turn=Math.min(4,.072*v+.0015*strike**2)
        // Resolve along and across the wall independently. Limit the
        // bounce so a head-on hit can't launch the car across the track.
        const rebound=strike>0?Math.min(7,.2*v):0
        const along=slide*(1-scrub)
        c.vx=-nx*rebound-nz*along;c.vz=-nz*rebound+nx*along
        c.yawRate=c.yawRate*Math.max(.69,1-v*.1)-localX*localZ*turn
        // As with car contact, start the slicks at the new ground speed.
        if(strike>0&&c.slicks)c.slicks.active=false
        const material=this.track.barrierMaterial?.(r.index,side)??'concrete'
        if(strike>0)tripBarrier(c,nx,nz,v+rebound,material)
        this.impact(localX*c.spec.width*.5,localZ*c.spec.length*.5,v,material,Math.abs(slide),
          {nx:localX,nz:localZ,slide,wall:true})
      }
      c.speed=Math.hypot(c.vx,c.vz)
      c.forwardSpeed=-c.vx*s-c.vz*k
      r=this.road=this.track.locate(c.x,c.z,r.index)
    }
    if(c.body){
      const grounded=settle(c,r,stepSize)
      if(this.duel)raceRecovery(c,r,grounded,stepSize)
      // Rotation itself can bring a corner through the barrier within this
      // tick. Correct only the position, without charging a second impact.
      if(!this.track.wallContact){
        const depth=wallDepth(this.track,c,r,nx,nz,Math.sin(c.yaw),Math.cos(c.yaw))
        if(depth>0){
          this.markWorldContact('Wall contact')
          c.x-=nx*depth;c.z-=nz*depth
          r=this.road=this.track.locate(c.x,c.z,r.index)
          syncGround(c,r)
        }
      }
    }
    // Keep the suspension, wheels, effects and next physics tick at the
    // corrected pose, including the first frame after touching a barrier.
    this.sampleTires(stepSize)
    c.suspension.step(stepSize,c)
    if(this.drift){
      this.drift.step(c,r,overlap>0||c.overturned)
      // Free practice has no finish line. Bound replay memory to two
      // consecutive clips, even if the driver never leaves the pad.
      this.ticks++
      this.elapsed=this.ticks*stepSize
      if(this.ticks%cadence===0)this.record()
      if(this.ticks===recordingTicks){
        this.lastRecording=this.recording()
        this.ticks=this.elapsed=0
        this.frames=[];this.telemetry=[];this.crashes={};this.record()
      }
      return
    }
    let ds=r.s-prev.s
    if(ds<-L*.5)ds+=L
    else if(ds>L*.5)ds-=L
    this.distance+=ds
    // Bound the total step across the line. Contact can push a fast car
    // over a metre in one tick, almost entirely on one side of the line.
    const crossed=r.s<prev.s&&ds>0&&ds<2
    // Measure actual travel against the track tangent, even in a forward
    // gear. Ignore a brief rollback or a sliding car facing the wrong way.
    const along=c.vx*r.nz-c.vz*r.nx
    this.wrong=c.speed>2&&along<-1.5
    // A drill can cross the lap line in either direction. Its own gates
    // are the only start and finish. Never notify the lap recorders.
    if(this.practice)return this.practice.advance(this,ds,along)
    if(this.approachTicks!==null){
      this.approachTicks++
      if(crossed&&this.distance>=-.001){
        // This crossing is the start sample of lap one, never a finish.
        // Keep the sub-metre overshoot and the entire live vehicle state.
        this.approachTicks=null
        this.distance=r.s
        this.record()
        this.startTimedLap()
      }
      return
    }
    // Online, give drivers room to back out of a pile-up. A shove can
    // send a car backwards even at full forward throttle. Count only
    // powered travel in the selected gear towards the wrong-way penalty.
    // All backwards travel still costs distance, including across the line.
    if(!this.multiplayer||along>=0||(c.throttle>.05&&c.forwardSpeed*c.gear>0))
      this.backtrack=Math.max(0,this.backtrack-along*stepSize)
    if(this.backtrack>=this.wrongWayLimit)this.invalid=true
    this.ticks++;this.elapsed=this.ticks*stepSize
    if(!this.invalid&&this.pace){
      this.pace.advance(this.distance,ds,this.elapsed,stepSize)
      this.pace.focus?.advance(this,ds)
    }
    if(this.ticks%cadence===0)this.record()
    // Check every simulation tick, independently of ghost sampling. A
    // missed world record must never discard an otherwise valid local best.
    if(!this.duel)this.worldInvalidReason??=this.invalid?'Wrong way':this.worldTrackLimit()
    if(this.distance>=L-.001&&crossed){
      // Count the crossing tick even for an invalid lap. Convert to seconds
      // once across the full race so intermediate laps cannot add rounding.
      this.completedTicks+=this.ticks
      this.hadInvalidLap||=this.invalid
      this.lastLap=this.invalid?null:this.elapsed
      let rank=null
      if(!this.duel){
        this.lastRecording=this.recording()
        if(!this.invalid){
          const result=this.records.add(c.wetness,this.elapsed,this.lastRecording?.frames??[],this.lastRecording?.crashes)
          this.best=result.best;this.ghost=result.ghost;this.ghostCrashes=result.crashes;rank=result.rank
        }
        this.finish?.(this.elapsed,rank===1,this.invalid,rank)
        this.onLapFinish?.()
      }
      this.pace?.finish(this.lap,this.lastLap,this.best,this.ghost)
      this.ticks=0;this.lap++;this.elapsed=0;this.distance-=L;this.invalid=false;this.backtrack=0
      this.frames=[];this.telemetry=[];this.crashes={};this.record()
      if(!this.duel)this.startTimedLap()
    }
  }
}
