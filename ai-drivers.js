import {Vehicle} from './physics.js'
import {tireGrip} from './stage-surfaces.js'
import {TimeTrial,stepSize} from './session.js'
import {resolveContact,applyContactDamage} from './vehicle-contact.js'
import {CrashRecovery} from './crash-recovery.js'

const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x))
const mix=(x,y,f)=>x+(y-x)*f

// Metres, seconds and m/s². Skill governs how much grip the driver uses,
// the racing line, consistency, reaction time and willingness to run alongside.
const levels={
  easy:   {corner:5.1,brake:4.5,gas:.73,line:.51,error:.65,reaction:.51,gap:.58,attack:.6},
  normal: {corner:7,brake:6.4,gas:.93,line:.78,error:.36,reaction:.31,gap:.4,attack:1},
  hard:   {corner:8.5,brake:8.2,gas:1,line:1,error:.16,reaction:.19,gap:.26,attack:1.45},
  pro:    {corner:9.6,brake:8.95,gas:1,line:1,error:0,reaction:.085,gap:.22,attack:1.6}
}

// Faster qualifiers don't always have the best launches or braking technique.
const drivers=[
  // Name, paint, cornering, braking, passing, reaction
  ['Sato','#ffbf25',.98,.94,.91,1.24],
  ['Silva','#14c7ba',1.02,1.02,1.15,.81],
  ['Keller','#e95629',.91,.96,.85,.94],
  ['Costa','#aa78ff',.96,1.04,1.22,1.12],
  ['Park','#e7f1ff',1.04,.99,1.06,.73],
  ['Roy','#52b3ff',.94,.91,.78,1.31]
]

// Sample once on a uniform arc-length grid. Drive towards the inside of
// bends, setting up wide before turn-in and opening out again on exit.
function course(track,spec){
  const n=Math.ceil(track.length/2),ds=track.length/n
  const points=Array.from({length:n},(_,i)=>track.sample(i*ds))
  for(let i=0;i<n;i++){
    const a=points[(i+n-1)%n],b=points[(i+1)%n]
    points[i].curve=Math.sin(a.yaw-b.yaw)/(2*ds)
  }
  for(let i=0;i<n;i++){
    const p=points[i]
    let line=0
    for(let j=-40;j<=40;j++){
      const bend=clamp(points[(i+j+n)%n].curve*85,-1,1)
      const d=Math.abs(j*ds)
      const apex=Math.max(0,1-d/33)
      const outside=Math.max(0,1-Math.abs(d-48)/31)
      line+=bend*(apex-.61*outside)
    }
    p.line=clamp(line*ds/33,-1,1)*(p.halfWidth-2)
  }
  // Each course has one surface on the racing line. Plan for the tires
  // fitted to the field, leaving the actual wheel contacts to physics.
  const surfaceGrip=tireGrip(spec,track.locate(0,0))
  return {points,n,ds,surfaceGrip}
}

// Integrate the braking envelope backwards around the loop. The second
// pass includes turns reached by braking before the start/finish line.
function speedPlan({n,ds,points,surfaceGrip},car,skill,corner,brake){
  const plan=new Float32Array(n)
  const pro=skill===levels.pro
  // Keep each Pro driver's strengths, with much less variation in pace.
  if(pro){
    corner=mix(1,corner,.2)
    brake=mix(1,brake,.2)
  }
  const grip=surfaceGrip*(car.wetness ? .68 : 1)
  const lateral=skill.corner*corner*grip*(car.spec.tireMu/1.08)**.72
  const decel=skill.brake*brake*grip*car.spec.brakeMu/1.25
  let v2=(car.spec.topSpeedKph/3.6)**2
  for(let i=2*n-1;i>=0;i--){
    const k=i%n
    // Gravity lengthens downhill braking and crests unload the tires.
    // Reserve the extra grip in compressions for steering corrections.
    const p=points[k]
    const load=clamp(1+Math.min(0,p.curvatureY||0)*v2/9.81,.68,1)
    const downhill=9.81*Math.max(0,-(p.grade??0))
    const bend=Math.abs(p.curve)
    // Pro budgets braking and turning together even on flat circuits
    // and leaves room to correct the line through fast sweepers.
    const cornering=Math.max(.8*lateral*load,lateral*load-.75*downhill)
    const reserve=pro ? .085*clamp((.012-bend)*120) : 0
    const turning=pro||p.grade!=null ? clamp(v2*bend/(lateral*load)) : 0
    const braking=decel*load*Math.sqrt(1-.8*turning*turning)-downhill
    v2=Math.min(v2+2*braking*ds,cornering*(1-reserve)/Math.max(.001,bend))
    plan[k]=Math.sqrt(v2)
  }
  return plan
}

// Match the alternating 8 m painted grid boxes. Start progress behind
// zero so crossing the timing stripe on launch never awards a lap.
const lane=seat=>seat%2?-3.42:3.42
function grid(trial,seat){
  const distance=-5.35-8*seat
  trial.car.reset(lane(seat),-distance)
  trial.road=trial.track.locate(trial.car.x,trial.car.z)
  trial.distance=distance
}

class Driver{
  constructor(player,seat,route,skill,[name,color,corner,brake,passing,reaction]){
    this.name=name
    this.color=color
    this.seat=seat
    this.skill=skill
    this.pro=skill===levels.pro
    this.interval=this.pro?2:4 // 60 or 30 decisions per second at 120 Hz
    this.attack=skill.attack*passing
    this.passSpeed=(this.pro?1.5:.65)/this.attack
    this.release=Math.round(skill.reaction*reaction/stepSize)
    const car=this.car=new Vehicle(player.car.spec,player.car.suspension.centers)
    car.wetness=player.car.wetness
    const trial=this.trial=new TimeTrial(car,player.track,null,null,player.raceLaps)
    trial.setDamageEnabled(player.damageEnabled)
    trial.setCrashSimulator(!!player.car.parts)
    grid(trial,seat)
    trial.running=true
    this.repairAt=0
    this.input={throttle:0,steer:0,brake:0,analogSteer:true}
    this.plan=speedPlan(route,car,skill,corner,brake)
    this.finish=null
    this.side=0
    this.passing=null
    this.target=trial.road.lateral
    this.cooldown=0
  }

  // Normal stage jumps keep the driver's planned inputs. During a crash
  // the tires can't steer the car or hold a lane for another driver.
  get tumbling(){
    return this.car.overturned||!!this.car.body&&this.car.suspension.airborne
  }
  cancelPass(){
    const partner=this.passing
    if(partner)partner.passing=this.passing=null
  }

  // Reserve opposite sides through a bend. A third driver queues until
  // a lane opens. Only the initiating driver decides when to tuck back in.
  traffic(entries,limit,time,canPass){
    const {road,track}=this.trial,{speed,spec}=this.car
    const cushion=6+this.skill.gap*speed
    let free=Infinity,ahead=null,nearest=Infinity,low=-limit,high=limit
    for(const other of entries){
      if(other===this||other.finish||other.trial.raceFinished)continue
      const r=other.trial.road
      // Use actual road positions, including lapped traffic across the line.
      let gap=r.s-road.s
      if(gap>track.length/2)gap-=track.length
      if(gap<-track.length/2)gap+=track.length
      // Give players and tumbling cars room without relying on them to
      // cooperate in a pass. Move over earlier at high closing speeds.
      // On loose ground the car takes longer to settle in the next lane.
      const obstacle=other.me||other.tumbling||other.repairAt
      const preview=obstacle&&road.soil ? 1.5*Math.max(0,speed-other.car.speed) : 0
      if(other!==this.passing&&(gap< -12||gap>Math.max(40,speed*2)+preview))continue
      const pace=other.car.vx*r.nz-other.car.vz*r.nx
      const closing=speed-pace
      const offset=road.lateral-r.lateral
      if(other===this.passing&&this.attacking){
        const clear=gap< -9||gap>Math.max(14,cushion)&&closing<0
        const missed=time>this.until&&gap>8
        if(clear||missed){
          other.passing=this.passing=null
          this.cooldown=other.cooldown=time+1.5
        }
      }
      if(obstacle){
        if(gap< -8||gap>17+Math.max(0,closing)*1.7+speed*.34+preview)continue
        if(Math.abs(r.lateral)>limit+spec.width)continue
        const room=spec.width+1.35
        const roomBothSides=Math.abs(r.lateral)+room<=limit
        const side=Math.abs(offset)>1||roomBothSides ? Math.sign(offset)||1 : -Math.sign(r.lateral)
        if(side>0)low=Math.min(limit,r.lateral+room)
        else high=Math.max(-limit,r.lateral-room)
        if(gap>0&&Math.abs(offset)<spec.width+.5)
          free=Math.min(free,Math.max(4,pace+(gap-6)*1.25))
        continue
      }
      if(gap>0&&gap<nearest){
        nearest=gap
        ahead=other
      }
    }
    if(ahead){
      const closing=speed-ahead.car.speed
      const offset=road.lateral-ahead.trial.road.lateral
      if(canPass&&!this.passing&&!ahead.passing&&time>Math.max(this.cooldown,ahead.cooldown)&&nearest<cushion+Math.max(4,closing*1.6)
        &&(closing>this.passSpeed||nearest<8.5&&Math.abs(offset)>2)){
        this.passing=ahead
        ahead.passing=this
        this.attacking=true
        ahead.attacking=false
        this.side=Math.abs(offset)>.7?Math.sign(offset):this.target>0?-1:1
        ahead.side=-this.side
        this.until=time+5*this.attack
      }
      if(ahead!==this.passing||Math.abs(offset)<spec.width+.5){
        const wanted=ahead===this.passing?7:cushion
        free=Math.min(free,ahead.car.speed+(nearest-wanted)*.56)
      }
    }
    if(this.passing){
      if(this.passing.finish)this.passing=null
      else this.target=this.side*2+.18*this.target
    }
    this.pace=Math.max(0,free)
    this.target=clamp(this.target,low,high)
  }

  drive(route,entries,time){
    const {car,trial,input,plan,skill,pro}=this,{speed,spec}=car
    const {points,n,ds}=route,s=trial.road.s
    const look=3.8+speed*(pro ? .68 : .61)
    const aim=(s+look)/ds,index=Math.floor(aim),f=aim-index
    const here=points[Math.floor(s/ds)%n]
    const a=points[index%n],b=points[(index+1)%n]
    const phase=time*.59+this.seat*2.37
    const margin=Math.min(a.halfWidth,trial.road.halfWidth)-1.65
    const setup=clamp((trial.raceDistance-4)/60)
    const prior=this.target
    const line=pro?mix(a.line,b.line,f):a.line
    this.target=mix(lane(this.seat),skill.line*line+skill.error*Math.sin(phase),setup)
    // Check grip here, at turn-in and another 0.8 seconds into the pass.
    // Loose surfaces leave less lateral force available for a lane change.
    let canPass=true
    if(route.surfaceGrip<1||pro&&car.wetness){
      const ahead=points[Math.floor(aim+speed*.8/ds)%n]
      const bend=Math.max(Math.abs(here.curve),Math.abs(a.curve),Math.abs(ahead.curve))
      canPass=bend*speed*speed<4*route.surfaceGrip
    }
    this.traffic(entries,margin,time,canPass&&!this.repairAt)
    const shift=(speed>40?1.65:3.1)*this.interval*stepSize
    this.target=clamp(this.target,prior-shift,prior+shift)
    const dx=car.x-mix(a.x,b.x,f)-a.nx*this.target
    const dz=car.z-mix(a.z,b.z,f)-a.nz*this.target
    const slip=pro ? .12*clamp(car.driftAngle,-.12,.12)*clamp((speed-8)/16) : 0
    // Settle lane changes before takeoff. Aim using the heading 120 ms
    // ahead on the jump straight, while the tires can still correct yaw.
    const approach=!here.curve&&trial.track.jumps?.some(({start})=>s<start[0]&&s+2.5*speed>start[0])
    const error=Math.atan2(dx,dz)-car.yaw+slip-(approach ? .12*car.yawRate : 0)
    // Pure pursuit, compensating for the speed-sensitive steering lock.
    const grip=car.wetness ? .74 : 1
    const lock=Math.min(spec.steeringLock,Math.atan(12*grip*spec.wheelbase/(speed*speed+36))+.053)
    const curve=2*Math.sin(error)/look
    const understeer=pro ? .003 : .002
    input.steer=clamp(curve*(spec.wheelbase+understeer*speed*speed/grip)/lock,-1,1)

    const start=s/ds,end=(s+4+speed*.26)/ds
    let target=Infinity
    for(let j=Math.floor(start);j<=end;j++)target=Math.min(target,plan[j%n])
    // The same tires must last the entire race. Begin braking earlier
    // and back off through bends as the hotter axle loses grip.
    const heat=clamp((Math.max(car.frontTemp,car.rearTemp)-93)/50)
    const reserve=1-(pro ? .16 : .18)*heat-.06*skill.error*(1+Math.sin(phase*.61))
    target=Math.min(this.pace,target*reserve)
    if(this.repairAt)target=Math.min(target,5)
    // Leave some of the tire budget for steering. On a fast sweeper,
    // continuing to accelerate at full lock can carry the car into runoff.
    const demand=clamp((Math.abs(input.steer)-.36)*2)*clamp((speed-18)/12)
    const edge=clamp((Math.abs(trial.road.lateral)-margin+.8)/1.6)
    if(edge&&speed>16){
      // Keep side force available for the steering correction. Stamping
      // on the brakes here can send a car wide through a downhill curve.
      const correction=pro ? .85 : trial.road.grade==null?0:.65
      target=Math.min(target,speed-1.9*edge*(1-correction*Math.abs(input.steer)))
    }
    const delta=target-speed
    input.throttle=skill.gas*clamp(.17+delta*.46)*(1-.87*demand)
    input.brake=clamp((-delta-.35)*.34)
  }
}

export class AIField{
  constructor(player,difficulty,contact=false){
    grid(player,3)
    this.route=course(player.track,player.car.spec)
    this.bots=drivers.map((profile,i)=>new Driver(player,i<3?i:i+1,this.route,levels[difficulty],profile))
    this.local={me:true,seat:3,name:'You',car:player.car,trial:player}
    this.entries=[...this.bots]
    this.entries.splice(3,0,this.local)
    this.contact=contact
    // Solve each pair once, in grid order regardless of current standings.
    if(contact)this.pairs=this.entries.flatMap((a,i)=>this.entries.slice(i+1).map(b=>({a,b,nextHit:0})))
    this.ticks=0
  }
  rivals(driver=this.local){
    return this.entries.filter(other=>other!==driver&&!other.trial.raceFinished).map(other=>other.car)
  }
  repair(bot){
    // Slow down before requesting the same nearby recovery as the
    // player. While the road is occupied the race clock keeps running.
    if(!bot.repairAt){
      bot.cancelPass()
      bot.repairAt=this.ticks+2/stepSize
    }
    if(this.ticks<bot.repairAt||bot.car.suspension.airborne)return
    bot.recovery??=new CrashRecovery(bot.trial)
    if(!bot.recovery.recover(bot.trial,this.rivals(bot))){
      bot.repairAt=this.ticks+.25/stepSize
      return
    }
    bot.repairAt=0
    bot.repairedAt=this.ticks
    bot.target=bot.trial.road.lateral
    bot.input.throttle=bot.input.steer=bot.input.brake=0
  }
  resolveContacts(){
    for(const pair of this.pairs){
      const {a,b}=pair
      if(a.trial.raceFinished||b.trial.raceFinished)continue
      const {vx:ax,vz:az}=a.car,{vx:bx,vz:bz}=b.car
      const hit=resolveContact(a.car,b.car)
      if(!hit||this.ticks<pair.nextHit)continue
      const hitA=applyContactDamage(a.trial,hit,ax,az)
      const hitB=applyContactDamage(b.trial,hit,bx,bz)
      if(hitA||hitB)pair.nextHit=this.ticks+.25/stepSize
    }
  }
  step(input){
    // Stagger decisions across ticks. Physics and timing always run at 120 Hz.
    for(const bot of this.bots){
      if(bot.finish||bot.tumbling)continue
      if(bot.trial.canRepairRace)this.repair(bot)
      else bot.repairAt=0
      const age=this.ticks-bot.release
      if(age>=0&&age%bot.interval===0)bot.drive(this.route,this.entries,this.ticks*stepSize)
    }
    const player=this.local.trial
    const racing=player.beginStep(input)
    for(const bot of this.bots)if(!bot.finish)bot.trial.beginStep(bot.input)
    if(this.contact)this.resolveContacts()
    if(racing)player.finishStep()
    for(const bot of this.bots){
      if(bot.finish)continue
      bot.trial.finishStep()
      if(bot.tumbling){
        bot.input.throttle=bot.input.steer=bot.input.brake=0
        bot.cancelPass()
      }
      if(bot.trial.raceFinished)bot.finish={elapsed:bot.trial.raceElapsed,invalid:bot.trial.raceInvalid}
    }
    this.ticks++
  }
}
