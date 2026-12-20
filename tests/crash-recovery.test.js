import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {CityTour} from '../city-tour.js'
import {CrashRecovery} from '../crash-recovery.js'
import {layoutFor} from '../layout.js'
import {Vehicle} from '../physics.js'
import {TimeTrial} from '../session.js'
import {tracks} from '../tracks.js'
import {contactOverlap} from '../vehicle-contact.js'

const spec=CARS.find(c=>c.id==='r35')

test('recovery places a repaired car facing forward near the impact on every timed course',()=>{
  for(const {id} of tracks){
    const track=layoutFor(id),car=new Vehicle(spec),trial=new TimeTrial(car,track)
    const p=track.sample(track.length*.65)
    car.reset(p.x+p.nx*(p.right-2),p.z+p.nz*(p.right-2),p.yaw+1)
    trial.road=track.locate(car.x,car.z)
    const before=trial.distance=trial.road.s
    car.speed=car.vx=18
    car.damage=.9
    car.wetness=1
    car.manual=true
    assert.ok(new CrashRecovery(trial).recover(trial))
    assert.ok(Math.abs(before-trial.distance-10)<.01,id)
    assert.ok(Math.abs(trial.road.lateral)<.04,id)
    assert.ok(Math.cos(car.yaw)*trial.road.nx-Math.sin(car.yaw)*trial.road.nz>.99,id)
    assert.equal(car.suspension.road,trial.road)
    assert.equal(car.speed,0)
    assert.equal(car.vx,0)
    assert.equal(car.damage,0)
    assert.ok(car.manual&&car.wetness===1)
    assert.ok(trial.invalid)
    assert.equal(trial.worldInvalidReason,'Recovery')
  }
})

test('a recovered lap never posts a record or ghost and the next clean lap counts',()=>{
  const track=layoutFor('tsukuba'),trial=new TimeTrial(new Vehicle(spec),track)
  const reset=new CrashRecovery(trial)
  for(let i=0;i<120;i++)trial.step({throttle:1})
  assert.ok(trial.distance>0&&trial.distance<10)
  reset.recover(trial)
  assert.equal(trial.distance,0)
  assert.equal(trial.ticks,120)
  function finish(){
    // Walk the centreline at one metre per tick through the timing line.
    for(let s=1;s<=track.length;s++){
      const {x,z,yaw}=track.sample(s)
      Object.assign(trial.car,{x,z,yaw})
      trial.beginStep({})
      trial.finishStep()
    }
  }
  finish()
  assert.equal(trial.lap,2)
  assert.equal(trial.invalid,false)
  assert.equal(trial.worldInvalidReason,null)
  assert.equal(trial.best,Infinity)
  assert.equal(trial.ghost.length,0)
  finish()
  assert.equal(trial.lap,3)
  assert.ok(Number.isFinite(trial.best)&&trial.ghost.length>0)
})

test('recovery is blocked on the grid and during countdown, then preserves the run-up',()=>{
  const trial=new TimeTrial(new Vehicle(spec),layoutFor('monaco'))
  trial.reset(true)
  assert.equal(new CrashRecovery(trial).recover(trial),false)
  trial.startFlyingLap()
  const reset=new CrashRecovery(trial)
  assert.equal(reset.recover(trial),false)
  while(trial.countdown>0)trial.step({})
  assert.ok(reset.recover(trial))
  assert.ok(trial.distance<0&&!trial.invalid)
  for(let i=0;i<1500&&trial.countdown!==null;i++)trial.step({throttle:1})
  assert.equal(trial.countdown,null)
  assert.ok(!trial.invalid&&trial.distance>=0&&trial.distance<1)
})

test('drift recovery follows a sideways approach, ending the chain and keeping practice scores',()=>{
  const trial=new TimeTrial(new Vehicle(spec),layoutFor('drift'))
  const reset=new CrashRecovery(trial),{car,drift}=trial
  for(let x=1;x<87;x++){
    car.x=x
    car.yaw=-Math.PI/2
    trial.road=trial.track.locate(x,0)
    reset.capture(trial)
  }
  Object.assign(drift,{chain:7,best:51,donuts:2,leftArc:4})
  for(let i=0;i<600;i++)reset.capture(trial)
  assert.ok(reset.recover(trial))
  assert.equal(car.x,76)
  assert.equal(car.yaw,-Math.PI/2)
  assert.ok(drift.onPad&&!trial.invalid)
  assert.equal(drift.chain,0)
  assert.equal(drift.leftArc,0)
  assert.equal(drift.best,51)
  assert.equal(drift.donuts,2)
})

test('city recovery rechecks occupied spots without resetting traffic or trip distance',()=>{
  const track={...layoutFor('city'),tour:new CityTour([spec])}
  const trial=new TimeTrial(new Vehicle(spec),track)
  const reset=new CrashRecovery(trial),{car}=trial,{traffic}=track.tour
  for(let i=0;i<240;i++){
    trial.step({throttle:1})
    reset.capture(trial)
  }
  const {time}=traffic,{distance}=trial,{x,z}=car
  // Box in the original lane and force the fallback to an adjacent lane.
  const others=traffic.cars
  for(let i=0;i<4;i++)Object.assign(others[i],{x,z:z+2+6*i,yaw:0})
  assert.ok(reset.recover(trial))
  assert.ok(car.x!==x&&Math.hypot(car.x-x,car.z-z)<20)
  assert.equal(track.wallContact(car),null)
  assert.ok(others.every(other=>!contactOverlap(car,other)))
  assert.equal(track.tour.traffic,traffic)
  assert.equal(traffic.time,time)
  assert.equal(trial.distance,distance)
})
