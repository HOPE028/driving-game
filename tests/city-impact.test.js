import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'
import {city} from '../city-layout.js'
import {CityTour} from '../city-tour.js'
import {CityProps} from '../city-props.js'
import {CrashRecovery} from '../crash-recovery.js'
import {collide,settle,vehicleHit} from '../impact-physics.js'

const spec=CARS.find(s=>s.id==='r35'),sti=CARS.find(s=>s.id==='sti')
const flat=city.locate(0,0)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)
function drive(x,z,yaw=0){
  const trial=new TimeTrial(new Vehicle(spec),{...city,tour:new CityTour([spec])})
  trial.track.tour.traffic.cars.length=0
  trial.car.reset(x,z,yaw)
  trial.road=city.locate(x,z)
  trial.sampleTires()
  return trial
}

test('offset shunts conserve linear momentum, lose energy and spin both vehicles',()=>{
  const a=new Vehicle(spec),b=new Vehicle(sti)
  b.reset(.95,-(spec.length+sti.length)/2+.05)
  a.vx=1
  a.vz=-22
  b.vz=-4
  const momentum=axis=>spec.massKg*a[axis]+sti.massKg*b[axis]
  const energy=({spec,body,vx,vz,yawRate})=>.5*(spec.massKg*(vx*vx+vz*vz+(body?.vy??0)**2)
    +spec.yawInertia*yawRate*yawRate+(body?body.wp**2/body.pitch+body.wr**2/body.roll:0))
  const start=energy(a)+energy(b),px=momentum('vx'),pz=momentum('vz')
  const hit=collide(a,b,vehicleHit(a,b))
  near(hit.closing,18)
  near(momentum('vx'),px)
  near(momentum('vz'),pz)
  assert.ok(energy(a)+energy(b)<start)
  assert.ok(Math.abs(a.yawRate)>.1&&Math.abs(b.yawRate)>.1)
  assert.ok(b.vz< -5&&a.vz> -21)
  assert.equal(vehicleHit(a,b),null)
})

test('a high-speed broadside can lift and tip the struck car, a parking nudge settles upright',()=>{
  for(const speed of [3,45]){
    const a=new Vehicle(spec),b=new Vehicle(sti)
    a.z=(a.spec.length+b.spec.width)/2-.05
    a.vz=-speed
    b.yaw=Math.PI/2
    collide(a,b,vehicleHit(a,b))
    assert.ok(b.speed>speed*.4)
    let peak=0,angle=0
    for(let i=0;i<5/stepSize;i++){
      settle(b,flat,stepSize)
      peak=Math.max(peak,b.lift)
      angle=Math.max(angle,Math.abs(b.roll))
      assert.ok(b.bottomY>=0)
      near(b.pitch,0) // the bumper pushes straight through the axle midpoint
    }
    if(speed<4){
      assert.ok(peak<.1&&angle<.1)
      near(b.lift,0)
      near(b.roll,0)
    }else{
      assert.ok(peak>.8&&angle>Math.PI/2&&b.overturned)
    }
  }
})

test('clearance in height separates vehicles even at the same map position',()=>{
  const a=new Vehicle(spec),b=new Vehicle(sti)
  a.groundY=a.bottomY=10
  assert.equal(vehicleHit(a,b),null)
  b.groundY=b.bottomY=10
  assert.ok(vehicleHit(a,b))
  a.bottomY=12
  assert.equal(vehicleHit(a,b),null)
})

test('a bridge rail rollover disables drive on the roof and reset restores the tires',()=>{
  const t=drive(380,-1416,-Math.PI/2),{car}=t
  car.speed=car.vz=30
  let peak=0
  for(let i=0;i<5/stepSize;i++){
    t.step({})
    peak=Math.max(peak,car.lift)
    assert.ok(car.groundY>=23.9)
  }
  assert.ok(peak>1&&car.overturned&&car.damage>0)
  near(Math.abs(car.suspension.crashRoll),Math.PI)
  const {x,z}=car
  for(let i=0;i<120;i++)t.step({steer:1,throttle:1})
  near(x,car.x)
  near(z,car.z)
  assert.ok(car.suspension.normal.every(n=>!n))
  t.reset()
  assert.ok(!car.overturned&&!car.body&&!car.suspension.airborne)
  near(car.suspension.clearance,0)
  near(car.suspension.crashRoll,0)
  assert.equal(car.roll,0)
  assert.ok(car.suspension.normal.every(n=>n>0))
})

test('a rear impact travels down a queue and wheel rotation follows each loose car',()=>{
  const trial=drive(0,0),{car,track:{tour:{traffic}}}=trial
  car.speed=car.forwardSpeed=23
  car.vz=-23
  for(const index of [0,1]){
    const other=new Vehicle(spec)
    other.reset(0,-(index+1)*spec.length+.01)
    other.index=index
    other.wheelAngle=0
    traffic.cars.push(other)
    traffic.dislodge(other)
  }
  trial.step({})
  for(const other of traffic.cars)assert.ok(other.vz< -3)
  for(let i=0;i<60;i++)trial.step({})
  for(const other of traffic.cars)assert.ok(other.wheelAngle< -2)
})

test('a tire pair climbs a curb before the rear tires and the car keeps driving on the path',()=>{
  const trial=drive(4,0,-Math.PI/2),{car}=trial
  car.speed=car.forwardSpeed=car.vx=7
  let split=false,bump=0
  for(let i=0;i<140;i++){
    trial.step({throttle:.2})
    const suspension=car.suspension
    if(suspension.roadInput[0]>.14&&suspension.roadInput[2]<.01)split=true
    bump=Math.max(bump,Math.abs(suspension.pitch))
  }
  assert.ok(split&&bump>.03)
  assert.ok(car.x>10&&car.speed>4)
  assert.equal(car.damage,0)
  assert.equal(trial.road.surface,'paving')
  assert.ok(car.suspension.heave>.13)
})

test('optional nearby repair checks buildings and works on a divided elevated bridge',()=>{
  for(const [x,z,yaw] of [[10,0,0],[433,-1412,-Math.PI/2],[965,432,0]]){
    const trial=drive(x,z,yaw),{track,car}=trial
    trial.setCrashSimulator(true)
    const props=track.tour.props=new CityProps()
    const recovery=new CrashRecovery(trial)
    props.addBox(x,z,3,4,6)
    car.overturned=true
    car.suspension.crashRoll=Math.PI
    trial.impact(0,-2,23,'concrete',0,{wall:true,nx:0,nz:-1,slide:0})
    assert.ok(car.damage>0&&car.parts.worst>0)
    trial.distance=912
    assert.ok(recovery.recover(trial))
    assert.ok(!car.overturned&&!car.suspension.crashRoll&&!car.parts.worst)
    assert.equal(trial.distance,912)
    assert.equal(props.contact(car),null)
    assert.equal(track.wallContact(car),null)
    assert.ok(Math.hypot(car.x-x,car.z-z)<36)
    if(z< -1400){
      near(trial.road.baseY,24)
      assert.ok(car.z< -1420&&Math.sin(car.yaw)<0)
    }
  }
})
