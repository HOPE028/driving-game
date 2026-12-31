import {Vehicle} from './physics.js'
import {TimeTrial,stepSize,cadence} from './session.js'
import {planLine} from './driving-line-plan.js'
import {lineControls} from './line-driver.js'
import {paceReference} from './pace-reference.js'

// Start, first coaching point and finish in centreline metres. The clock
// includes the exit so a fast entry that spoils the next straight costs time.
const courses={
  tsukuba:[
    [42,254,412,'First corner','Brake on the left. Wait for the apex before opening the throttle.'],
    [435,616,742,'First hairpin','Start wide on the right. Let the car rotate before adding power.'],
    [1040,1169,1370,'Second hairpin','Aim for a late apex so you can accelerate down the back straight.'],
    [1440,1760,2015,'Final corner','Ease off before the long right. Hold one smooth arc through the exit.']
  ],
  monza:[
    [410,773,1040,'Rettifilo','Brake in a straight line. Leave room on the right to set up the left.'],
    [1600,1941,2190,'Roggia','Settle the car before the first kerb. Straighten the exit over the second.'],
    [3460,3805,4230,'Ascari','Keep the first left tight. Feed in power as you open the last left.'],
    [4560,5070,5500,'Parabolica','Stay left under braking. Let the radius open as you add throttle.']
  ],
  bahrain:[
    [390,736,1130,'First hairpin','Turn late into the right so the left and right that follow flow together.'],
    [1260,1530,2080,'The esses','Carry a settled car through the direction changes. Look two turns ahead.'],
    [2330,2546,2960,'Double left','Bleed off the brake as you turn. Save grip for the tighter second left.'],
    [4550,4942,5310,'Final turn','Finish braking before the right. Aim down the straight as you unwind.']
  ],
  eifel:[
    [108,379,622,'Ridge esses','Slow before the descent. Leave room to change direction under load.'],
    [2570,2886,3170,'The plunge','Set your speed before the valley. Keep the wheel quiet over the crest.'],
    [3580,3784,4250,'Valley switchback','Sacrifice the first right to open the long left that follows.'],
    [6210,6378,6820,'Summit hairpin','Set up the right early. Wait to see the uphill exit before going full power.']
  ],
  monaco:[
    [36,221,390,'Sainte Dévote','Stay left under braking. Clip the right apex and leave space at the exit wall.'],
    [986,1129,1505,'Hotel hairpin','Brake before Mirabeau. Slow again for the tight left and unwind for Portier.'],
    [1805,2104,2295,'Nouvelle Chicane','Brake as the tunnel opens. Finish the left early to clear the right.'],
    [2430,2545,2812,'Swimming Pool','Keep the first change smooth. Brake again before the tighter second pair.']
  ],
  mesa:[
    [119,370,675,'Canyon entry','Brake early on the loose surface. Set a shallow angle before the left.'],
    [1235,1342,1710,'Crest landing','Unwind the steering before takeoff. Wait for the tires to settle after landing.'],
    [1660,1823,2330,'Sand switchbacks','Ease off early and let the car rotate. Straighten between the bends.'],
    [2510,2821,3140,'Canyon exit','Start wide, slow before the right and use a little power to hold the arc.']
  ],
  kelo:[
    [75,384,735,'Snow esses','Brake earlier than on asphalt. Use small steering inputs to preserve grip.'],
    [682,878,1080,'Through the firs','Release the brake gradually as you turn left. Let the car run wide on exit.'],
    [1210,1464,1980,'Double left','Hold a little throttle between lefts and save room for the following right.'],
    [3240,3432,3790,'Last bend','Brake on the right. Wait for the nose to point down the straight before accelerating.']
  ]
}

export function drillsFor(trackId){
  return courses[trackId]?.map(([start,apex,end,name,tip],index)=>
    ({trackId,index,start,apex,end,name,tip,length:end-start}))??[]
}

// Compare section durations, not cumulative gaps. An earlier mistake
// must not make every corner after it look slow. Ignore tiny differences
// in the interpolated crossings of the 10 Hz replay.
export function suggestedDrill({lastRecording:clip,pace,track},drills){
  const best=pace?.previousReference
  if(!best||!clip||clip.invalid)return null
  const lap=paceReference(track,clip.frames,clip.duration,cadence*stepSize)
  if(!lap)return null
  let suggestion=null
  for(const {index,start,end} of drills){
    const lost=(lap(end)-lap(start))-(best(end)-best(start))
    if(lost>(suggestion?.lost??.075))suggestion={index,lost,lap:clip.lap}
  }
  return suggestion
}

// Profile distances are stored in decimetres alongside the 10 Hz pose.
// Only the finish sample can have a shorter interval.
function sampleIndex({metres},distance){
  if(distance<=0)return 0
  const x=10*distance
  let lo=0,hi=metres.length-1
  if(x>=metres[hi])return hi
  while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(metres[mid]<x)lo=mid
    else hi=mid
  }
  return lo+(x-metres[lo])/(metres[hi]-metres[lo])
}

export function timeAt(profile,distance){
  const i=sampleIndex(profile,distance),start=Math.floor(i)*cadence
  return Math.min(profile.ticks,start+(i%1)*Math.min(cadence,profile.ticks-start))*stepSize
}

export function speedAt(profile,distance){
  if(distance*10>profile.metres.at(-1)||!profile.kph.length)return null
  const i=sampleIndex(profile,distance),lo=Math.floor(i)
  const a=profile.kph[lo],b=profile.kph[Math.ceil(i)]
  return Math.round(a+(b-a)*(i-lo))
}

export function advice(run,{drill,coach}){
  if(run.reason==='Wrong way')return 'Follow the highlighted section toward the checkered boards.'
  if(run.reason==='Time limit')return 'Each attempt lasts up to 90 seconds. Try the section again.'
  const early=coach.brake!==null&&run.brake!==null?coach.brake-run.brake:0
  if(run.reason){
    if(coach.brake!==null&&(run.brake===null||early< -6)&&run.metres.at(-1)>10*coach.brake)
      return 'Brake earlier. The coach starts slowing '+coach.brake+' m from the start, at the amber stripes.'
    return drill.tip
  }
  const gap=(run.ticks-coach.ticks)*stepSize
  if(gap<=0)return 'Gold pace. Try matching that time again or take on the next corner.'
  const apex=drill.apex-drill.start
  const after=gap-(timeAt(run,apex)-timeAt(coach,apex))
  if(after>Math.max(.1,gap/2)&&run.exit<coach.exit-4)
    return 'You lost '+after.toFixed(3)+' s after the apex. Try feeding in power sooner as you unwind the steering.'
  if(early< -6&&run.exit<coach.exit)return 'You braked '+(-early)+' m later than the coach. Try the amber marks and aim for a faster exit.'
  if(early>6&&run.apex<coach.apex-3)return 'You braked '+early+' m before the coach. Try moving your braking point a few metres later.'
  if(run.exit<coach.exit-4)return 'The coach carried '+(coach.exit-run.exit)+' km/h more through the exit. Try unwinding the wheel sooner as you accelerate.'
  if(run.apex<coach.apex-4)return 'You were '+(coach.apex-run.apex)+' km/h slower at the apex. Try releasing the brake a little earlier.'
  return drill.tip
}

const timeout=90/stepSize
const speed=car=>Math.round(3.6*car.speed)
export const awards=['Gold','Silver','Bronze']
export function medal(goals,ticks){
  return awards[goals.findIndex(t=>ticks<=t)]??null
}

// Consecutive completed runs only. Restarting mid-corner breaks the streak
// just like an invalid finish, without affecting the saved personal best.
export class Consistency {
  times=[]
  begin(key){
    if(this.key!==key||this.pending)this.times.length=0
    this.key=key
    this.pending=true
  }
  finish({reason,ticks}){
    if(this.pending){
      this.pending=false
      if(reason)this.times.length=0
      else this.times.push(ticks)
      if(this.times.length>3)this.times.shift()
    }
    const count=this.times.length
    const spread=count?(Math.max(...this.times)-Math.min(...this.times))*stepSize:0
    return {count,spread,consistent:count===3&&spread<=.5}
  }
}

// On a full lap the approach speed can be very different from a drill.
// Time the first forward crossings on this lap and compare only against
// the same section of the current full-lap best, never the rolling start.
export class CornerSplit {
  constructor(drill){this.drill=drill}
  advance(trial,ds){
    const {distance,lap,elapsed,pace}=trial
    if(this.lap!==lap){
      this.lap=lap
      this.entry=null
      this.complete=false
    }
    if(this.complete||ds<=0)return
    const {start,end}=this.drill
    if(this.entry===null){
      if(distance<start||distance-ds>=start)return
      this.entry=elapsed-stepSize*(distance-start)/ds
    }
    if(distance<end)return
    this.complete=true
    const time=elapsed-stepSize*(distance-end)/ds-this.entry
    const best=pace.reference
    const delta=best?time-(best(end)-best(start)):null
    // Carry the readout over the start line for drills near the finish.
    this.latest={time,delta,lap,until:trial.completedTicks*stepSize+elapsed+5}
  }
}

export class Attempt {
  constructor(lesson){
    this.lesson=lesson
    this.personal=!!lesson.best
    this.reference=lesson.best??lesson.coach
    this.metres=[]
    this.kph=[]
    this.brake=null
    this.apex=null
    this.result=null
    this.delta=null
  }
  launch(trial){
    const {drill,plan}=this.lesson,{car,track}=trial
    // Begin on the planned line so a short approach also works on a bend.
    const i=track.centerline.findIndex(p=>p.s>=drill.start-35)
    const a=plan.path[i],b=plan.path[i+1]
    const yaw=Math.atan2(a.x-b.x,a.z-b.z)
    car.reset(a.x,a.z,yaw)
    const v=Math.min(21,.94*Math.sqrt(a.limit))
    car.speed=car.forwardSpeed=v
    car.vx=-Math.sin(yaw)*v
    car.vz=-Math.cos(yaw)*v
    car.gear=2
    car.rpm=car.roadRpm(2)
    trial.road=track.locate(car.x,car.z,i)
    trial.sampleTires()
    trial.distance=trial.road.s-drill.start
    trial.running=true
    trial.approachTicks=0
    if(this.reference){
      trial.ghost=this.reference.frames
      trial.best=this.reference.ticks*stepSize
    }
  }
  roll(trial){
    const input=lineControls(trial,this.lesson.plan.path)
    input.throttle=Math.min(input.throttle,Math.max(0,.15+.46*(21-trial.car.speed)))
    return input
  }
  countdown(trial){
    return Math.max(.01,((this.lesson.rollTicks??240)-trial.approachTicks)*stepSize)
  }
  sample(trial){
    const d=Math.min(this.lesson.drill.length,Math.max(0,trial.distance))
    this.metres.push(Math.max(this.metres.at(-1)??0,Math.round(d*10)))
    this.kph.push(speed(trial.car))
    if(trial.ticks%cadence===0)trial.record()
  }
  advance(trial,ds,along){
    const {car,distance}=trial,{drill}=this.lesson
    if(trial.approachTicks!==null){
      trial.approachTicks++
      if(trial.approachTicks>6/stepSize)return this.finish(trial,'Approach blocked')
      if(distance<0)return
      this.rollTicks=trial.approachTicks
      trial.approachTicks=null
      this.sample(trial)
      this.metres[0]=0
      return
    }
    trial.elapsed=++trial.ticks*stepSize
    if(trial.ticks%cadence===0)this.sample(trial)
    trial.backtrack=Math.max(0,trial.backtrack-along*stepSize)
    const reason=trial.backtrack>=trial.wrongWayLimit?'Wrong way':
      trial.ticks>=timeout?'Time limit':ds>2?'Left the course':trial.worldInvalidReason??trial.worldTrackLimit(true)
    if(reason)return this.finish(trial,reason)
    if(this.brake===null&&car.brake>.08&&this.apex===null)this.brake=Math.max(0,Math.round(distance))
    if(this.apex===null&&distance>=drill.apex-drill.start)this.apex=speed(car)
    if(this.reference)this.delta=trial.elapsed-timeAt(this.reference,distance)
    if(distance>=drill.length)this.finish(trial)
  }
  finish(trial,reason=null){
    const {ticks,car}=trial
    trial.invalid=!!reason
    // TimeTrial.recording supplies the final fractional pose exactly once.
    if(ticks%cadence)this.sample(trial)
    const frames=trial.recording()?.frames??[]
    this.result={reason,ticks,frames,kph:this.kph,metres:this.metres,brake:this.brake,apex:this.apex,exit:speed(car)}
  }
}

export function practiceKey(drill,car,wet){
  return ['velocity.practice.1',drill.trackId,car.spec.id,wet?'wet':'dry',drill.start,drill.end].join('.')
}

// The gold time is an actual, clean run using this car's wheel locations,
// surface, tire physics and wetness. No wall clock or player lap is read
// to score it. Planning is shared by all four drills on the same course.
export function prepareLesson(track,car,wet,drill,plan){
  plan??=planLine(track,car.spec,+wet)
  const lesson={drill,plan}
  const coach=new Vehicle(car.spec,car.suspension.centers)
  coach.wetness=+wet
  const trial=new TimeTrial(coach,track)
  const attempt=new Attempt(lesson)
  trial.startPractice(attempt)
  let input
  while(!trial.raceFinished){
    if(trial.ticks%4===0)input=lineControls(trial,plan.path)
    trial.step(input)
  }
  const {result,rollTicks}=attempt
  if(result.reason)throw Error(drill.name+' at '+Math.round(trial.road.s)+' m · '+result.reason)
  lesson.rollTicks=rollTicks
  lesson.coach=result
  lesson.demo={...trial.recording(),name:'Coach · '+drill.name}
  lesson.goals=[result.ticks,Math.ceil(11*result.ticks/10),Math.ceil(5*result.ticks/4)]
  lesson.key=practiceKey(drill,car,wet)
  return lesson
}

// A malformed local save must never supply poses or timing data to the HUD.
function validBest(p,drill){
  if(!p||p.reason||!Number.isInteger(p.ticks)||p.ticks<drill.length/(180*stepSize)||p.ticks>=timeout)return false
  const count=1+Math.ceil(p.ticks/cadence)
  if(!Array.isArray(p.frames)||p.frames.length!==count*3||
    !p.frames.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=2000000))return false
  const {metres,brake}=p
  return Array.isArray(p.kph)&&p.kph.length===count&&p.kph.every(n=>Number.isInteger(n)&&n>=0&&n<=650)&&
    Array.isArray(metres)&&metres.length===count&&metres[0]===0&&metres.at(-1)===10*drill.length&&
    metres.every((n,i)=>Number.isInteger(n)&&(!i||n>=metres[i-1]))&&
    (brake===null||Number.isInteger(brake)&&brake>=0&&brake<=drill.length)&&
    [p.apex,p.exit].every(n=>Number.isInteger(n)&&n>=0&&n<=650)
}

export class PracticeRecords {
  temporary=new Map()
  read({key,drill}){
    if(this.temporary.has(key))return this.temporary.get(key)
    try{
      const raw=localStorage.getItem(key)
      if(raw&&raw.length<64000){
        const saved=JSON.parse(raw)
        if(validBest(saved,drill))return saved
      }
    }catch{}
    return null
  }
  save(lesson,result){
    const previous=this.read(lesson)
    if(!validBest(result,lesson.drill)||previous&&previous.ticks<=result.ticks){
      lesson.best=previous
      return false
    }
    lesson.best=result
    try{
      localStorage.setItem(lesson.key,JSON.stringify(result))
      this.temporary.delete(lesson.key)
    }catch{
      this.temporary.set(lesson.key,result)
    }
    return true
  }
}
