import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'
import {layoutFor} from '../layout.js'
import {tracks} from '../tracks.js'
import {RenderPose} from '../motion.js'
import {syncGround,tripBarrier} from '../impact-physics.js'

const spec=CARS.find(c=>c.id==='r35')
function broadside(id,speed,online=false,model=spec){
  const track=layoutFor(id),car=new Vehicle(model),trial=new TimeTrial(car,track)
  if(online)trial.reset(true,3,true)
  const p=track.sample(id==='drift'?15:45)
  const side=p.right-model.width/2-.34
  car.reset(p.x+p.nx*side,p.z+p.nz*side,p.yaw)
  trial.road=track.locate(car.x,car.z)
  trial.distance=trial.road.s
  trial.running=true
  car.vx=speed*p.nx
  car.vz=speed*p.nz
  car.speed=speed
  return trial
}

for(const id of [...tracks.map(t=>t.id),'drift']){
  test(id+' barriers roll the car with damage off and solo reset restores traction',()=>{
    const trial=broadside(id,24),{car}=trial,ride=car.suspension
    trial.setDamageEnabled(false)
    if(trial.drift)trial.drift.chain=25
    let peak=0
    for(let i=0;i<4/stepSize;i++){
      trial.step({throttle:i>2/stepSize?1:0})
      peak=Math.max(peak,ride.clearance)
      if(ride.airborne)assert.ok(Number.isFinite(ride.frame.baseY))
    }
    assert.ok(peak>.8&&car.overturned&&Math.cos(ride.crashRoll)<-.98)
    assert.ok(ride.normal.every(load=>load===0)&&car.speed<.01)
    assert.equal(car.damage,0)
    if(trial.drift)assert.equal(trial.drift.chain,0)
    else assert.ok(trial.worldInvalidReason)
    trial.reset()
    assert.ok(!car.body&&!car.overturned&&!ride.airborne)
    assert.ok(ride.normal.every(load=>load>0))
    assert.equal(ride.crashRoll,0)
  })
}

test('a wall hit can roll the Batmobile while its jet keeps running',()=>{
  const bat=CARS.find(c=>c.id==='batmobile')
  for(const burning of [false,true]){
    const trial=broadside('monza',27,false,bat),{car}=trial
    assert.ok(car.fireRocket())
    if(burning)car.advanceRocket(bat.rocket.spool)
    let flipped=false
    for(let i=0;i<3/stepSize;i++){
      trial.step({})
      flipped ||= car.overturned
      assert.ok(car.rocketSpool||car.rocketBurn)
    }
    assert.ok(flipped&&car.damage>0)
    const elapsed=3-(burning?0:bat.rocket.spool)
    assert.ok(Math.abs(car.rocketBurn-(bat.rocket.seconds-elapsed))<1e-6)
    car.cancelRocket()
    assert.ok(car.rocketCooldown>0&&car.rocketCooldown<bat.rocket.recharge)
  }
})

test('a complete roll retires the crash pose without rendering a backwards turn',()=>{
  const trial=broadside('tsukuba',31),{car}=trial,pose=new RenderPose(car)
  let peak=0
  for(let i=0;i<5/stepSize;i++){
    pose.capture(car)
    trial.step({})
    pose.sample(car,car.suspension,.5)
    const tilt=car.suspension.crashRoll
    peak=Math.max(peak,Math.abs(tilt))
    assert.ok(Math.abs(pose.car.suspension.crashRoll-tilt)<.1)
  }
  assert.ok(peak>6&&!car.body&&!car.suspension.airborne)
})

test('online recovery waits for rest, keeping race time, progress and damage',()=>{
  const trial=broadside('tsukuba',24,true),{car}=trial
  let atRest
  for(let i=0;i<9/stepSize;i++){
    trial.step({})
    if(car.body?.rest&&!atRest)atRest={time:trial.raceElapsed,s:trial.raceDistance,damage:car.damage}
    if(atRest&&!car.overturned)break
  }
  assert.ok(atRest?.damage>0&&!car.body&&!car.suspension.airborne)
  assert.ok(Math.abs(trial.raceElapsed-atRest.time-3)<.02)
  assert.ok(Math.abs(trial.raceDistance-atRest.s)<.01)
  assert.equal(car.speed,0)
  assert.equal(car.damage,atRest.damage)
  assert.equal(trial.lap,1)
  assert.ok(!trial.raceFinished)
})

test('an impact over a Red Mesa crest continues the existing flight in world space',()=>{
  const car=new Vehicle(spec),trial=new TimeTrial(car,layoutFor('mesa'))
  const ride=car.suspension
  trial.startFlyingLap()
  for(let i=0;i<20/stepSize&&trial.approachTicks!==null;i++)trial.step({throttle:1})
  for(let i=0;i<8/stepSize&&ride.clearance<.6;i++)trial.step({throttle:1})
  assert.ok(ride.airborne&&ride.clearance>=.6)
  const y=ride.frame.baseY,vy=ride.vy
  syncGround(car,trial.road)
  tripBarrier(car,trial.road.nx,trial.road.nz,3,'rail')
  for(let i=1;i<=20;i++){
    trial.step({})
    const t=i*stepSize
    assert.ok(Math.abs(ride.frame.baseY-y-t*(vy-4.905*t))<1e-7)
  }
  for(let i=0;i<4/stepSize&&car.body;i++)trial.step({})
  assert.ok(!car.body&&!ride.airborne&&ride.clearance===0)
})
