import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {CityTour} from '../city-tour.js'
import {CrashRecovery,recoveryReason} from '../crash-recovery.js'
import {layoutFor} from '../layout.js'
import {Vehicle} from '../physics.js'
import {TimeTrial} from '../session.js'
import {tracks} from '../tracks.js'
import {contactOverlap} from '../vehicle-contact.js'

const spec=CARS.find(c=>c.id==='r35')

test('the wheel offers nearby recovery for a stranded solo car, including with damage off',()=>{
  const car=new Vehicle(spec),trial=new TimeTrial(car,layoutFor('tsukuba'))
  trial.setDamageEnabled(false)
  assert.equal(recoveryReason(trial),'')
  car.overturned=true
  assert.equal(recoveryReason(trial),'Overturned')
  assert.ok(new CrashRecovery(trial).recover(trial))
  assert.equal(recoveryReason(trial),'')
  trial.setDamageEnabled(true)
  trial.setCrashSimulator(true)
  car.parts.mirrors[0]=1
  car.parts.engine=.649
  assert.equal(recoveryReason(trial),'')
  car.parts.engine=.65
  assert.equal(recoveryReason(trial),'Critical damage')
  trial.water={ended:false}
  assert.equal(recoveryReason(trial),'')
  trial.water=null
  trial.practice={}
  assert.equal(recoveryReason(trial),'')
})

test('holding Gas without moving suggests recovery until the solo car moves or resets',()=>{
  const car=new Vehicle(spec),trial=new TimeTrial(car,layoutFor('tsukuba'))
  const recovery=new CrashRecovery(trial)
  const advance=(seconds,controls)=>{
    Object.assign(car,controls)
    for(let i=0;i<seconds*120;i++)recovery.capture(trial,1/120)
    return recoveryReason(trial,recovery)
  }
  assert.equal(advance(3,{throttle:0}),'')
  assert.equal(advance(3,{throttle:1,braking:true}),'')
  assert.equal(advance(1,{braking:false}),'')
  assert.equal(advance(1,{throttle:0}),'')
  assert.equal(advance(2.1,{throttle:1}),'Stuck?')
  assert.equal(advance(1,{throttle:0}),'Stuck?')
  assert.equal(advance(1,{speed:2}),'')
  assert.equal(advance(3,{speed:0,throttle:1}),'Stuck?')
  assert.ok(recovery.recover(trial))
  assert.equal(recoveryReason(trial,recovery),'')
})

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

function race(distance=60,online=true,model=spec){
  const track=layoutFor('tsukuba'),car=new Vehicle(model),trial=new TimeTrial(car,track)
  trial.reset(true,3,online)
  trial.setCrashSimulator(true)
  const p=track.sample(distance)
  car.reset(p.x,p.z,p.yaw)
  trial.road=track.locate(car.x,car.z)
  trial.distance=distance
  trial.running=true
  return trial
}

test('settings can reset a race car at any damage level without changing race rules',()=>{
  for(const online of [true,false])for(const simulator of [true,false])for(const damage of [0,.3,.65,1]){
    const trial=race(60,online),{car}=trial
    trial.setCrashSimulator(simulator)
    car.damage=damage
    if(simulator)car.parts.engine=damage
    trial.lap=2
    trial.ticks=480
    const {raceElapsed,raceDistance}=trial
    assert.equal(trial.canRepairRace,simulator&&damage>=.65)
    assert.ok(new CrashRecovery(trial).recover(trial))
    assert.equal(car.damage,0)
    assert.equal(!!car.parts,simulator)
    if(simulator)assert.equal(car.parts.worst,0)
    assert.equal(trial.raceElapsed,raceElapsed)
    assert.equal(trial.raceDistance,raceDistance-10)
    assert.equal(trial.lap,2)
  }
})

test('the race shortcut still needs critical damage and all resets stay between GO and the finish',()=>{
  for(const online of [true,false]){
    const trial=race(60,online),{car}=trial,reset=new CrashRecovery(trial)
    car.parts.engine=.649
    car.parts.mirrors[0]=1
    assert.equal(trial.canRepairRace,false)
    car.overturned=true
    assert.equal(recoveryReason(trial),'','Races automatically right overturned cars')
    car.parts.tires[1]=.65
    trial.running=false
    assert.equal(recoveryReason(trial),'')
    assert.equal(reset.recover(trial),false)
    trial.running=true
    assert.equal(recoveryReason(trial),'Critical damage')
    assert.ok(trial.canRepairRace&&reset.recover(trial))
    assert.equal(car.parts.worst,0)
    assert.equal(car.parts.mirrors[0],0)
    assert.ok(!trial.raceInvalid&&!trial.canRepairRace)
    car.parts.engine=1
    trial.lap=trial.raceLaps+1
    assert.equal(recoveryReason(trial),'')
    assert.equal(reset.recover(trial),false)
    assert.ok(car.parts.disabled)
  }
})

test('repair retains race timing, lap and wrong-way penalties and deducts distance',()=>{
  const trial=race(),{car}=trial
  Object.assign(trial,{lap:2,completedTicks:5200,ticks:240,elapsed:2,backtrack:27,invalid:true,hadInvalidLap:true})
  const {raceElapsed,raceDistance}=trial
  car.parts.engine=1
  car.speed=car.vx=12
  assert.ok(new CrashRecovery(trial).recover(trial))
  assert.equal(trial.raceDistance,raceDistance-10)
  assert.equal(trial.lap,2)
  assert.equal(trial.raceElapsed,raceElapsed)
  assert.equal(trial.backtrack,27)
  assert.ok(trial.invalid&&trial.hadInvalidLap&&trial.raceInvalid)
  assert.equal(car.speed,0)
  assert.equal(car.parts.worst,0)
  assert.equal(car.suspension.road,trial.road)
})

test('repair across the stripe or from a staggered grid cannot award a lap',()=>{
  for(const [start,lap] of [[-29.35,1],[0,1],[2,2]]){
    const trial=race(start),{car}=trial
    trial.lap=lap
    car.parts.rear=1
    assert.ok(new CrashRecovery(trial).recover(trial))
    assert.ok(Math.abs(trial.distance-start+10)<.01)
    for(let i=0;i<600&&trial.distance<1;i++)trial.step({throttle:1})
    assert.ok(trial.distance>=1&&trial.distance<2)
    assert.equal(trial.lap,lap)
    assert.equal(trial.raceInvalid,false)
  }
})

test('race repair waits for a gap in approaching traffic and avoids a stationary rival',()=>{
  const trial=race(),{car}=trial,reset=new CrashRecovery(trial)
  const pack=[-5,0,5].map(x=>({x,z:-20,vx:0,vz:-60,yaw:0,spec}))
  car.parts.engine=1
  assert.equal(reset.recover(trial,pack),false)
  assert.ok(car.parts.disabled&&trial.distance===60)
  pack[0].z=-50
  pack[0].vz=0
  pack.pop()
  assert.ok(reset.recover(trial,pack))
  assert.ok(car.x>2&&trial.distance===50)
  assert.ok(pack.every(other=>!contactOverlap(car,other)))
})

test('race repair cancels jet thrust without refilling it or clearing an existing cooldown',()=>{
  const trial=race(60,true,CARS.find(c=>c.rocket)),{car}=trial
  const reset=new CrashRecovery(trial),jet=car.spec.rocket
  assert.ok(car.fireRocket())
  car.advanceRocket(jet.spool)
  car.advanceRocket(jet.seconds/2)
  car.parts.engine=1
  assert.ok(reset.recover(trial))
  assert.equal(car.rocketBurn,0)
  assert.equal(car.rocketCooldown,jet.recharge/2)
  car.advanceRocket(1)
  car.parts.rear=1
  assert.ok(reset.recover(trial))
  assert.equal(car.rocketCooldown,jet.recharge/2-1)
  assert.equal(car.fireRocket(),false)
})
