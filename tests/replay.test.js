import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,PerspectiveCamera,Vector3} from '../vendor/three.module.min.js'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize,bestRecording} from '../session.js'
import {layoutFor} from '../layout.js'
import {Replay} from '../replay.js'
import {replayControls} from '../replay-controls.js'
import {drivingCamera} from '../cameras.js'
import {RenderPose,wheelSpin} from '../motion.js'
import {setImpactPose,settle} from '../impact-physics.js'
import {Suspension} from '../suspension.js'

const track=layoutFor('tsukuba')
const gas={throttle:1}
const advance=(run,n,input=gas)=>{for(let i=0;i<n;i++)run.step(input)}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b)

function scene(track,camera,live){
  const root=new Object3D()
  return {world:{camera,track},view:{root},drawPose(p){
    assert.notEqual(p,live)
    const road=p.suspension.road
    root.position.set(p.x,(road.baseY??0)+.003,p.z)
    root.rotation.set(Math.atan(road.grade??0),p.yaw,0,'YXZ')
  }}
}

for(const spec of CARS)test(spec.id+' can switch views, seek and replay without touching the live car',()=>{
  const car=new Vehicle(spec),run=new TimeTrial(car,track)
  assert.equal(run.recording(),null)
  advance(run,400)
  advance(run,59,{brake:1,steer:.4})
  const before=JSON.stringify({car,frames:run.frames,telemetry:run.telemetry})
  const clip=run.recording(),replay=new Replay(clip,spec,car.suspension.centers,track)
  const camera=new PerspectiveCamera(57,16/9,.12,1150)
  const game=scene(track,camera,car)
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
  const {pose,ride}=replay,[ex,ey,ez]=spec.eye??[.354,1.157,.173]
  drivingCamera(camera,'cockpit',pose,ride,game.view.root)
  close(camera.position.y,ey+ride.jolt+ride.heave-ex*ride.roll+ez*ride.pitch)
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

test('F1 replays retain the four wheel rotations and live dash through a partial final sample',()=>{
  const spec=CARS.find(s=>s.id==='f1'),car=new Vehicle(spec),run=new TimeTrial(car,track)
  advance(run,480)
  const corner={brake:.3,steer:.8}
  advance(run,36,corner)
  const pose=new RenderPose(car)
  const start=run.telemetry.at(-1)
  advance(run,9,corner)
  const clip=run.recording(),player=new Replay(clip,spec,undefined,track)
  player.seek(clip.duration-4.5*stepSize)
  pose.sample(car,car.suspension,.5)
  for(const key of ['frontSpinOffset','rearSpinOffset','rpm','aeroOpen','frontTemp','rearTemp']){
    close(player.pose[key],(start[key]+car[key])/2)
  }
  assert.ok(car.frontSpinOffset>0 && car.rearSpinOffset>0)
  for(let i=0;i<4;i++)close(wheelSpin(player.pose,i),wheelSpin(pose.car,i))
  player.seek(clip.duration)
  close(wheelSpin(player.pose,0),car.frontSpin+car.frontSpinOffset)
  close(wheelSpin(player.pose,1),car.frontSpin-car.frontSpinOffset)
  close(wheelSpin(player.pose,2),car.rearSpin+car.rearSpinOffset)
  close(wheelSpin(player.pose,3),car.rearSpin-car.rearSpinOffset)

  const saved=new Replay({...clip,telemetry:undefined},spec,undefined,track)
  saved.seek(clip.duration)
  for(let i=0;i<4;i++)close(wheelSpin(saved.pose,i),saved.pose.frontSpin)
})

test('seeking a saved Eifelring ghost places every camera above the road at crests and dips',()=>{
  const track=layoutFor('eifel'),camera=new PerspectiveCamera(57,16/9,.12,1150)
  const game=scene(track,camera)
  for(const s of [4600,2770,4030,6720]){
    const frames=[]
    for(const station of [s-3,s,s+3]){
      const p=track.sample(station)
      frames.push(Math.round(p.x*100),Math.round(p.z*100),Math.round(p.yaw*1000))
    }
    const replay=new Replay({duration:.2,ticks:24,frames,wet:false},CARS[0],undefined,track)
    replay.seek(.1)
    replay.playing=false
    for(const angle of ['trackside','chase','high','hood','cockpit']){
      if(angle==='cockpit')drivingCamera(camera,angle,replay.pose,replay.ride,game.view.root)
      else replay.step(game,angle,0)
      const {x,y,z}=camera.position,road=track.locate(x,z)
      assert.ok(y>road.baseY+.5&&y<road.baseY+5,angle+' off the road at '+s)
      if(angle==='hood'||angle==='cockpit'){
        const direction=camera.getWorldDirection(new Vector3())
        assert.ok(Math.abs(direction.y-(road.grade-.105))<.02)
      }
    }
  }
})

test('ground and drone shots aim at an airborne car after seeking on Red Mesa',()=>{
  const track=layoutFor('mesa'),camera=new PerspectiveCamera(57,16/9,.12,1150)
  const game=scene(track,camera)
  for(const time of [2,15]){
    const frames=[]
    for(let i=0;i<=300;i++){
      const p=track.sample(track.jumps[1].s+4+48*(i/10-time))
      frames.push(Math.round(p.x*100),Math.round(p.z*100),Math.round(p.yaw*1000))
    }
    const replay=new Replay({duration:30,ticks:3600,frames,wet:false},CARS[0],undefined,track)
    replay.seek(time)
    replay.step(game,'trackside',0)
    camera.updateMatrixWorld()
    const {x,z,suspension}=replay.pose
    assert.ok(suspension.airborne)
    const y=suspension.frame.baseY+.65
    assert.equal(camera.position.y-y>20,time===15)
    const target=new Vector3(x,y,z).project(camera)
    close(target.x,0)
    close(target.y,0)
  }
})

test('a crash in a partial sample survives a seek on flat roads and jump stages',()=>{
  for(const track of [layoutFor('tsukuba'),layoutFor('mesa')]){
    const spec=CARS[0],car=new Vehicle(spec),run=new TimeTrial(car,track)
    advance(run,18)
    assert.equal(run.recording().crashes,undefined)
    setImpactPose(car,run.road,2,.2,Math.PI-.1)
    settle(car,run.road,0)
    const clip=run.recording()
    assert.deepEqual(Object.keys(clip.crashes),['2'])
    assert.deepEqual(run.crashes,{})
    const replay=new Replay(clip,spec,undefined,track)
    const camera=new PerspectiveCamera(57,16/9,.12,1150)
    const game=scene(track,camera,car)
    replay.seek(15*stepSize)
    replay.step(game,'chase',0)
    const ride=replay.pose.suspension
    close(ride.crashPitch,.1)
    close(ride.crashRoll,(Math.PI-.1)/2)
    close(ride.frame.baseY,(ride.road.baseY??0)+1)
    replay.seek(clip.duration)
    replay.step(game,'trackside',0)
    close(ride.clearance,2)
    assert.ok(ride.airborne&&replay.pose.overturned)
    camera.updateMatrixWorld()
    assert.ok(camera.matrixWorld.elements.every(Number.isFinite))
    replay.seek(0)
    replay.step(game,'chase',0)
    assert.ok(!ride.airborne&&!replay.pose.body&&!replay.pose.overturned)
    close(ride.crashPitch,0)
    close(ride.crashRoll,0)
    close(ride.clearance,0)
  }
})

test('a saved solo ghost follows the short arc onto its wheels and clears its lift',()=>{
  const spec=CARS[0],run=new TimeTrial(new Vehicle(spec),track)
  const frames=[0,0,0,0,-100,0,0,-200,0]
  run.records.add(false,.2,frames,{1:[.1,2*Math.PI-.2,.25,1]})
  run.reset()
  run.running=true
  const ride=new Suspension(spec),ghost={suspension:ride}
  const player=new Replay(bestRecording(run.records,false),spec,undefined,track)
  for(const ticks of [12,18,24,0]){
    assert.ok(run.replay(ghost,ticks))
    ride.follow(track,ghost,.05)
    player.seek(ticks*stepSize)
    close(ride.crashRoll,player.pose.suspension.crashRoll)
    close(ride.crashPitch,player.pose.suspension.crashPitch)
    close(ride.clearance,player.pose.suspension.clearance)
    if(ticks===18)close(ride.crashRoll,2*Math.PI-.1)
    if(ticks===24)assert.ok(!ghost.body&&!ride.airborne&&!ride.clearance&&!ride.crashRoll)
  }
})

test('opening a replay hides broken parts and restores the same damage before the live redraw',t=>{
  const elements={}
  elements.replayLap={selectedIndex:0,replaceChildren(){},add(option){this.selectedOptions=[option]}}
  const doc=globalThis.document,option=globalThis.Option
  globalThis.document={getElementById:id=>elements[id]??={}}
  globalThis.Option=class{constructor(text){this.text=text}}
  t.after(()=>{
    if(doc)globalThis.document=doc;else delete globalThis.document
    if(option)globalThis.Option=option;else delete globalThis.Option
  })
  const car=new Vehicle(CARS[0]),trial=new TimeTrial(car,track)
  trial.setCrashSimulator(true)
  advance(trial,24)
  const clip=trial.recording()
  trial.impact(car.spec.width/2,0,14,'concrete',0,{wall:true,nx:1,nz:0})
  const before=car.parts.tires[0]
  assert.ok(before>0)
  const lighting=[]
  let shown=car.parts
  const game={
    car,trial,pose:{car},ghost:{group:{}},shadow:{material:{}},
    view:{driving(){},cockpit(){},showDamage(parts){shown=parts}},
    world:{scene:{add(){}},tires:{visible(){}},rear:{invalidate(){}},track},
    setLighting(wet,{night,headlights}){lighting.push([wet,night,headlights])},
    drawPose(){assert.equal(shown,car.parts)},liveCamera(){}
  }
  const viewer=replayControls(()=>{})
  viewer.open(game,[{...clip,wet:true}],{night:true,headlights:'off'})
  assert.equal(shown,null)
  assert.equal(car.parts.tires[0],before)
  viewer.close()
  assert.deepEqual(lighting,[[true,true,'off'],[false,true,'off']])
  assert.equal(car.parts.tires[0],before)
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
  assert.ok(player.pose.reversing)
  assert.equal(player.pose.wetness,1)
  player.seek(.15-Number.EPSILON)
  assert.equal(player.time,.15)
  player.seek(10)
  close(player.pose.z,1.5)
  assert.ok(player.pose.reversing)
  player.seek(-1)
  close(player.pose.z,0)
  for(const path of [[],frames.slice(0,6),[null,...frames.slice(1)]]){
    assert.equal(make(.15,path),null)
  }
  assert.equal(make(901,frames),null)
})
