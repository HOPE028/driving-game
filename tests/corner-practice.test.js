import test from 'node:test'
import assert from 'node:assert/strict'
import {Attempt,Consistency,CornerSplit,PracticeRecords,drillsFor,prepareLesson,suggestedDrill,medal,timeAt,speedAt,advice} from '../corner-practice.js'
import {CARS} from '../cars.js'
import {tracks} from '../tracks.js'
import {Vehicle} from '../physics.js'
import {layoutFor} from '../layout.js'
import {TimeTrial,stepSize,cadence} from '../session.js'
import {lineControls} from '../line-driver.js'
import {planLine} from '../driving-line-plan.js'
import {OnlineLaps} from '../online-laps.js'

function storage(t){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),data=new Map()
  const local={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
  Object.defineProperty(globalThis,'localStorage',{value:local,configurable:true})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  })
  return data
}

function setup(){
  const track=layoutFor('monaco'),car=new Vehicle(CARS[8])
  const lesson=prepareLesson(track,car,false,drillsFor(track.id)[0])
  const trial=new TimeTrial(car,track)
  return {trial,lesson}
}

function drive(trial,lesson){
  const attempt=new Attempt(lesson)
  trial.startPractice(attempt)
  let input
  for(let n=0;n<12000&&!trial.raceFinished;n++){
    if(trial.ticks%4===0)input=lineControls(trial,lesson.plan.path)
    trial.step(input)
  }
  assert.ok(trial.raceFinished)
  return attempt
}

test('corner retries reproduce the run, never enter lap timing, and restore normal lap records',t=>{
  const data=storage(t)
  const {trial,lesson}=setup()
  trial.records.add(0,87,[100,200,0])
  let events=0
  trial.finish=trial.onLapStart=trial.onLapFinish=()=>events++
  const a=drive(trial,lesson)
  assert.deepEqual(a.result,lesson.coach)
  assert.equal(a.delta,0)
  assert.equal(trial.raceDistance,lesson.drill.length)
  assert.equal(trial.invalidReason,null)
  assert.equal(events,0)
  assert.equal(data.size,1)
  const {ticks}=trial
  trial.step({throttle:1})
  assert.equal(trial.ticks,ticks)
  trial.car.damage=.9
  trial.car.vx=57
  assert.deepEqual(drive(trial,lesson).result,a.result)
  assert.equal(trial.car.damage,0)
  assert.equal(events,0)
  trial.startFlyingLap()
  assert.equal(trial.practice,null)
  assert.ok(!trial.raceFinished)
  assert.equal(trial.best,87)
  assert.deepEqual(trial.ghost,[100,200,0])
  assert.equal(trial.records.read(0).count,1)
})

test('rolling start ignores early inputs and does not count the approach in the drill clock',()=>{
  const {trial,lesson}=setup()
  trial.startPractice(new Attempt(lesson))
  for(let i=0;i<lesson.rollTicks;i++){
    assert.equal(trial.ticks,0)
    assert.equal(trial.countdown>0,true)
    trial.step({throttle:1,brake:1,steer:1,handbrake:1})
  }
  assert.equal(trial.elapsed,0)
  assert.equal(trial.countdown,null)
  assert.ok(trial.distance>=0&&trial.distance<.5)
  assert.deepEqual(trial.frames,lesson.coach.frames.slice(0,3))
  assert.equal(trial.replay({},0),true)
  trial.step({throttle:1})
  assert.equal(trial.elapsed,stepSize)
})

test('a wall touch, leaving the course, a reversal and a timeout are never bests',t=>{
  const data=storage(t)
  const {trial,lesson}=setup()
  const book=new PracticeRecords()
  for(const reason of ['Wall contact','Off tarmac','Wrong way','Time limit']){
    const attempt=new Attempt(lesson)
    trial.startPractice(attempt)
    while(trial.countdown!==null)trial.step({})
    if(reason==='Wall contact')trial.markWorldContact('Wall contact')
    if(reason==='Off tarmac')trial.road.surface='gravel'
    if(reason==='Wrong way')trial.backtrack=4
    if(reason==='Time limit')trial.ticks=90/stepSize-1
    attempt.advance(trial,0,0)
    assert.equal(trial.invalidReason,reason)
    assert.equal(book.save(lesson,attempt.result),false)
    assert.equal(book.read(lesson),null)
  }
  assert.equal(data.size,0)
  trial.startPractice(new Attempt(lesson))
  trial.road.surface='kerb'
  assert.equal(trial.worldTrackLimit(),'Kerb contact')
  assert.equal(trial.worldTrackLimit(true),null)
})

test('coach and personal profiles use monotonic distances, including a short final interval',()=>{
  const p={metres:[0,30,30,100],kph:[94,61,44,76],ticks:2*cadence+5}
  assert.equal(speedAt(p,3),61)
  assert.equal(speedAt(p,6.5),60)
  assert.equal(speedAt(p,10),76)
  assert.equal(speedAt(p,10.1),null)
  assert.equal(timeAt(p,-1),0)
  assert.equal(timeAt(p,3),cadence*stepSize)
  assert.equal(timeAt(p,6.5),(2*cadence+2.5)*stepSize)
  assert.equal(timeAt(p,10),p.ticks*stepSize)
  assert.equal(timeAt(p,100),p.ticks*stepSize)
  assert.equal(medal([10,20,30],10),'Gold')
  assert.equal(medal([10,20,30],11),'Silver')
  assert.equal(medal([10,20,30],30),'Bronze')
  assert.equal(medal([10,20,30],31),null)
})

test('the debrief prioritizes measured exit loss when the apex speeds match',()=>{
  const drill={start:5,apex:15,end:25}
  const coach={metres:[0,100,200],ticks:2*cadence,apex:40,brake:1,exit:107}
  const run={...coach,metres:[0,100,140,170,200],ticks:4*cadence,brake:8,exit:92}
  const lesson={drill,coach}
  assert.match(advice(run,lesson),/0.200 s after the apex/)
  assert.match(advice({...run,metres:[0,22,76,100,200]},lesson),/7 m later/)
  assert.match(advice(coach,lesson),/Gold/)
  assert.match(advice({...run,reason:'Wall contact'},lesson),/Brake earlier/)
})

test('the last three consecutive clean finishes count, even at the half-second boundary',()=>{
  const streak=new Consistency()
  function run(ticks,key='dry',reason=null){
    streak.begin(key)
    return streak.finish({ticks,reason})
  }
  assert.equal(run(1600).count,1)
  assert.equal(run(1540).consistent,false)
  assert.deepEqual(run(1580),{count:3,spread:.5,consistent:true})
  assert.equal(run(1601).consistent,false)
  assert.equal(run(1580).consistent,true)
  assert.equal(run(1530,'wet').count,1)
  assert.equal(run(1280,'wet','Off tarmac').count,0)
  assert.equal(run(1525,'wet').count,1)
  streak.begin('wet')
  assert.equal(run(1525,'wet').count,1,'retrying mid-run resets the streak')
})

test('a lap split interpolates both gates and compares only this section of the full lap',()=>{
  const split=new CornerSplit({start:10,end:30})
  const trial={lap:1,distance:9.8,elapsed:1,completedTicks:0,pace:{reference:null}}
  split.advance(trial,.4)
  assert.equal(split.entry,null)
  const advance=(distance,elapsed,ds=.4)=>{
    Object.assign(trial,{distance,elapsed})
    split.advance(trial,ds)
  }
  advance(10.2,1.1)
  advance(9.9,1.3,-.3)
  advance(10.1,1.4)
  advance(30.1,3.1)
  assert.ok(Math.abs(split.latest.time-(2+.25*stepSize))<1e-8)
  assert.equal(split.latest.delta,null)
  trial.lap=2
  trial.completedTicks=2400
  trial.pace.reference=x=>5+x/8
  advance(.2,.01)
  assert.equal(split.entry,null)
  assert.equal(split.latest.lap,1)
  advance(10,2)
  advance(30,4)
  assert.deepEqual(split.latest,{time:2,delta:-.5,lap:2,until:29})
})

test('Full lap times the trained corner on the normal clock, leaving ordinary lap timing intact',()=>{
  const {trial,lesson}=setup()
  drive(trial,lesson)
  trial.startFlyingLap()
  assert.equal(trial.practice,null)
  assert.equal(trial.pace.focus,undefined)
  const split=trial.pace.focus=new CornerSplit(lesson.drill)
  let input
  for(let i=0;!split.latest&&i<7200;i++){
    if(i%4===0)input=lineControls(trial,lesson.plan.path)
    trial.step(input)
  }
  assert.ok(split.latest?.time>0)
  assert.ok(split.latest.time<trial.elapsed)
  assert.equal(split.latest.lap,1)
  assert.ok(!trial.invalid)
  trial.startFlyingLap()
  assert.equal(trial.pace.focus,undefined)
})

test('the coach keeps the Countach and Raptor inside both edges through Monaco at full lap speed',()=>{
  const track=layoutFor('monaco')
  for(const id of ['countach','raptor']){
    const spec=CARS.find(car=>car.id===id)
    const trial=new TimeTrial(new Vehicle(spec),track)
    const {path}=planLine(track,spec)
    let input,margin=Infinity
    trial.startFlyingLap()
    for(let i=0;trial.lap===1&&i<220/stepSize;i++){
      if(i%4===0)input=lineControls(trial,path)
      trial.step(input)
      if(trial.approachTicks!==null)continue
      for(const p of trial.car.tireContacts)if(p)margin=Math.min(margin,p.halfWidth-Math.abs(p.lateral))
    }
    assert.equal(trial.lap,2)
    assert.ok(Number.isFinite(margin)&&margin>0,id+' clearance '+margin)
  }
})

test('suggest practice where the driver lost time, excluding gaps inherited from earlier turns',()=>{
  const track={length:100,locate(x){return {s:x%100,lateral:0,barrier:3}}}
  const drills=[{start:10,end:30,index:0},{start:40,end:60,index:1},{start:70,end:90,index:2}]
  const pace={previousReference:s=>s/10}
  const clip={lap:4,frames:[],duration:10.5}
  const trial={track,pace,lastRecording:clip}
  // Lose two tenths on the first corner and three on the second.
  for(let s=0;s<=100;s++){
    clip.frames.push(s*100,0,0)
    for(let i=0;i<(s===20?2:s===50?3:0);i++)clip.frames.push(s*100,0,0)
  }
  const advice=suggestedDrill(trial,drills)
  assert.equal(advice.index,1)
  assert.equal(advice.lap,4)
  assert.ok(Math.abs(advice.lost-.3)<1e-7)
  assert.equal(suggestedDrill(trial,drills.slice(2)),null)
  assert.equal(suggestedDrill({...trial,pace:null},drills),null)
  clip.invalid=true
  assert.equal(suggestedDrill(trial,drills),null)
  clip.invalid=false
  clip.frames.pop()
  assert.equal(suggestedDrill(trial,drills),null)
})

test('practice bests are isolated, validated and usable when the storage quota is exhausted',t=>{
  const data=storage(t)
  const {trial,lesson}=setup()
  const book=new PracticeRecords()
  const {result}=drive(trial,lesson)
  assert.ok(book.save(lesson,result))
  assert.equal(JSON.stringify(new PracticeRecords().read(lesson)),JSON.stringify(result))
  assert.equal(book.save(lesson,result),false)
  assert.equal(new Attempt(lesson).reference.ticks,result.ticks)
  for(const [car,wet,i] of [[trial.car,true,0],[new Vehicle(CARS[0]),false,0],[trial.car,false,1]]){
    const other=prepareLesson(trial.track,car,wet,drillsFor(trial.track.id)[i])
    assert.equal(book.read(other),null)
  }
  assert.equal(data.size,1)
  for(const damaged of [{ticks:1},{metres:[0]}, {kph:[]},{frames:[1]}, {exit:9999}]){
    data.set(lesson.key,JSON.stringify({...result,...damaged}))
    assert.equal(book.read(lesson),null)
  }
  data.set(lesson.key,'not JSON')
  assert.equal(book.read(lesson),null)
  localStorage.setItem=()=>{throw Error('Full')}
  assert.ok(book.save(lesson,result))
  assert.equal(book.read(lesson),result)
  assert.ok(book.temporary.has(lesson.key))
})

test('practice cannot post a world lap even if a timing callback is invoked explicitly',async()=>{
  const {trial,lesson}=setup()
  let sent=0
  const online=new OnlineLaps(()=> 'Player',()=>false,()=>{},async()=>{sent++})
  online.attach(trial)
  trial.startPractice(new Attempt(lesson))
  online.begin(trial)
  assert.equal(online.run,null)
  await online.finish(trial)
  assert.equal(sent,0)
})

// A new car, road profile or grip change must still produce honest goals.
for(const {id} of tracks)test(id+' · every dry and wet practice target is a clean physics run',()=>{
  const track=layoutFor(id),drills=drillsFor(id)
  assert.equal(drills.length,4)
  for(const spec of CARS)for(const wet of [0,1]){
    const plan=planLine(track,spec,wet),car=new Vehicle(spec)
    for(const drill of drills){
      assert.ok(drill.start>=35&&drill.start<drill.apex&&drill.apex<drill.end&&drill.end<track.length)
      const {coach,goals,rollTicks,demo}=prepareLesson(track,car,wet,drill,plan)
      assert.ok(rollTicks*stepSize>=1&&rollTicks*stepSize<=3)
      assert.equal(coach.reason,null)
      assert.ok(coach.apex>0&&coach.exit>0)
      assert.equal(medal(goals,coach.ticks),'Gold')
      assert.equal(goals[1],coach.ticks+Math.ceil(coach.ticks/10))
      assert.equal(goals[2],coach.ticks+Math.ceil(coach.ticks/4))
      assert.equal(coach.metres.at(-1),10*drill.length)
      assert.equal(coach.frames.length,3*coach.metres.length)
      assert.equal(demo.telemetry.length,coach.metres.length)
      assert.equal(demo.duration,timeAt(coach,drill.length))
      assert.equal(demo.wet,!!wet)
    }
  }
})
