import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from '../vendor/three.module.min.js'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize,bestRecording} from '../session.js'
import {layoutFor} from '../layout.js'
import {Replay} from '../replay.js'
import {drivingCamera} from '../cameras.js'

const track=layoutFor('tsukuba')
const gas={throttle:1}
const advance=(run,n,input=gas)=>{for(let i=0;i<n;i++)run.step(input)}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b)

for(const spec of CARS)test(spec.id+' can switch views, seek and replay without touching the live car',()=>{
  const car=new Vehicle(spec),run=new TimeTrial(car,track)
  assert.equal(run.recording(),null)
  advance(run,400)
  advance(run,59,{brake:1,steer:.4})
  const before=JSON.stringify({car,frames:run.frames,telemetry:run.telemetry})
  const clip=run.recording(),replay=new Replay(clip,spec,car.suspension.centers,track)
  const camera=new PerspectiveCamera(57,16/9,.12,1150)
  const game={world:{camera,track},pose(p){assert.notEqual(p,car)}}
  assert.equal(clip.frames.length,run.frames.length+3)
  assert.equal(clip.telemetry.length,clip.frames.length/3)
  replay.step(game,'trackside',1.2)
  assert.ok(replay.pose.speed>0)
  replay.toggle()
  for(const angle of ['trackside','chase','high','hood']){
    replay.step(game,angle,.1)
    camera.updateMatrixWorld()
    assert.ok([...camera.matrixWorld.elements,...camera.projectionMatrix.elements].every(Number.isFinite))
    close(replay.time,1.2)
    if(angle==='hood')assert.ok(camera.position.z<replay.pose.z)
    else{
      const target=new Vector3(replay.pose.x,.6,replay.pose.z).project(camera)
      assert.ok(Math.abs(target.x)<1&&Math.abs(target.y)<1&&Math.abs(target.z)<1)
    }
  }
  drivingCamera(camera,'cockpit',car,replay.ride,.2)
  close(camera.position.y,(spec.eye??[0,1.157])[1])
  replay.seek(clip.duration-stepSize)
  replay.toggle()
  replay.step(game,'chase',1)
  assert.equal(replay.time,clip.duration)
  assert.equal(replay.playing,false)
  for(const field of ['frontSpin','rearSpin','brake','speed','gear','steering'])close(replay.pose[field],car[field])
  assert.ok(Math.abs(replay.pose.z-car.z)<=.0051)
  replay.toggle()
  assert.equal(replay.time,0)
  assert.equal(replay.playing,true)
  assert.equal(JSON.stringify({car,frames:run.frames,telemetry:run.telemetry}),before)
  advance(run,21)
  assert.equal(run.frames.length,41*3)
  assert.equal(run.telemetry.length,41)
})

test('last, current and saved paths stay separate, even on skipped laps and restarts',()=>{
  const strip={length:120,locate(x,z){
    return {s:(-z%120+120)%120,lateral:x,halfWidth:5,barrier:11,nx:1,nz:0,grip:1}
  }}
  const run=new TimeTrial(new Vehicle(CARS[0]),strip)
  let saved
  run.records.add=(wet,time,frames)=>{
    saved={times:[{time}],frames}
    return {best:time,ghost:frames,rank:1}
  }
  const finish=()=>{
    const lap=run.lap
    for(let i=0;i<1800&&run.lap===lap;i++)run.step(gas)
    assert.equal(run.lap,lap+1)
  }
  finish()
  const last=run.lastRecording
  assert.equal(last.duration,run.lastLap)
  assert.equal(last.lap,1)
  assert.equal(last.invalid,false)
  assert.equal(saved.frames,last.frames)
  assert.equal(run.recording(),null)
  advance(run,24)
  assert.equal(run.recording().lap,2)
  assert.notEqual(last.frames,run.frames)
  run.invalid=true
  finish()
  assert.equal(run.lastRecording.invalid,true)
  assert.equal(run.lastRecording.lap,2)
  assert.equal(saved.frames,last.frames)
  run.reset(true)
  advance(run,60)
  assert.equal(run.lastRecording,null)
  assert.equal(run.recording(),null)
  assert.equal(run.telemetry.length,0)
  run.reset()
  assert.equal(run.lastRecording,null)
  run.ticks=900/stepSize+1
  assert.equal(run.recording(),null)
})

test('a saved best requires a complete path, supports the short final interval and tracks reverse travel',()=>{
  const frames=[0,0,0,0,100,0,0,150,0]
  const make=(time,path)=>bestRecording({read:()=>({times:[{time}],frames:path})},true)
  const clip=make(.15,frames)
  assert.equal(clip.telemetry,undefined)
  const player=new Replay(clip,CARS[0],undefined,track)
  player.seek(.125)
  close(player.pose.z,1.25)
  close(player.pose.speed,10)
  close(player.pose.rearSpin,-1.25/CARS[0].wheelRadius)
  assert.equal(player.pose.wetness,1)
  player.seek(.15-Number.EPSILON)
  assert.equal(player.time,.15)
  player.seek(10)
  close(player.pose.z,1.5)
  player.seek(-1)
  close(player.pose.z,0)
  for(const path of [[],frames.slice(0,6),[null,...frames.slice(1)]]){
    assert.equal(make(.15,path),null)
  }
  assert.equal(make(901,frames),null)
})
