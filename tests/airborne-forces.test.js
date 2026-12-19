import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import { Suspension } from '../suspension.js'
import { RenderPose } from '../motion.js'
import { layoutFor } from '../layout.js'

const sand = layoutFor('mesa').locate(0, 0)

test('Red Mesa climbs throughout the lap, with four rounded takeoffs on straights', () => {
  const track = layoutFor('mesa')
  const heights = track.centerline.map(p => p.baseY)
  assert.ok(Math.max(...heights)-Math.min(...heights) >= 59)
  for (let s=0; s<track.length; s+=150) {
    const stretch = track.centerline.filter(p => p.s >= s && p.s < s+150)
    assert.ok(stretch.some(p => Math.abs(p.grade) > .09), s)
  }
  assert.equal(track.jumps.length,4)
  for (const {s,start,end,radius} of track.jumps) {
    const p = track.sample(s)
    assert.ok(Math.abs(p.grade)<1e-9 && Math.abs(p.curvatureY+1/radius)<1e-9)
    for (const [at,y,grade] of [start,end]) {
      assert.equal(p.yaw,track.sample(at).yaw)
      assert.equal(y,track.sample(at).baseY)
      assert.ok(Math.abs(track.sample(at).grade-grade/100)<1e-9)
    }
  }
})

test('low speeds follow each crest without losing traction', () => {
  const track = layoutFor('mesa')
  for (const {start,end} of track.jumps) {
    const car = new Vehicle(CARS[0]), run = new TimeTrial(car,track)
    const p = track.sample(start[0]-3)
    car.reset(p.x,p.z,p.yaw)
    car.vx=12*p.nz
    car.vz=-12*p.nx
    run.road=track.locate(car.x,car.z)
    for(let i=0; i<3/stepSize && run.road.s<end[0]+2; i++){
      run.step({throttle:.25})
      assert.equal(car.suspension.airborne,false)
      assert.equal(car.suspension.frame,run.road)
    }
    assert.ok(run.road.s>=end[0]+2)
  }
})

test('airtime interpolates between ticks, survives a ghost seek and clears on reset', () => {
  const track = layoutFor('mesa'), car = new Vehicle(CARS[0])
  const run = new TimeTrial(car,track), ride = car.suspension
  run.startFlyingLap()
  for(let i=0; i<20/stepSize && run.approachTicks!==null; i++)run.step({throttle:1})
  const pose = new RenderPose(car)
  for(let i=0; i<8/stepSize && ride.clearance<.6; i++)run.step({throttle:1})
  assert.ok(ride.airborne && ride.clearance>=.6)
  const y=ride.frame.baseY, v=ride.vy
  pose.capture(car)
  run.step({throttle:1})
  assert.ok(ride.vy < v && Math.abs(ride.frame.baseY-y-(ride.vy+v)*stepSize/2)<1e-8)
  pose.sample(car,ride,.5)
  assert.ok(Math.abs(pose.car.suspension.frame.baseY-(ride.frame.baseY+y)/2)<1e-8)
  const tick=run.ticks
  for(let i=0;i<15;i++)run.step({throttle:1})
  const ghost={}, follow=new Suspension(car.spec)
  run.ghost=run.recording().frames
  run.best=run.elapsed
  assert.ok(run.replay(ghost,tick))
  follow.follow(track,ghost,.1)
  assert.ok(follow.airborne && Math.abs(follow.frame.baseY-y)<.1)
  run.reset()
  assert.ok(!ride.airborne && ride.vy===0 && ride.clearance===0)
  assert.ok(ride.normal.every(load=>load>0))
})

test('in flight, only aerodynamic drag slows the car and steering cannot redirect it', () => {
  for (const spec of CARS) {
    const car = new Vehicle(spec)
    car.vx = 4
    car.vz = -40
    car.yawRate = .23
    car.steeringAssist = false
    car.gear = 4
    car.suspension.airborne = true
    car.suspension.normal.fill(0)
    // Even split surfaces, a steep slope and hard braking cannot turn the car.
    car.tireContacts[0] = sand
    for (let i = 0; i < 60; i++) {
      const inputs = i < 30 ? { throttle:1, steer:1 } : { brake:1, steer:-1, handbrake:1 }
      car.stepPlanar(stepSize, inputs, sand.grip, i < 30 ? .23 : -.23)
      assert.equal(car.yawRate, .23)
      assert.ok(Math.abs(10*car.vx + car.vz) < 1e-10, spec.id)
      assert.equal(car.frontUsage + car.rearUsage + car.slip + car.engineBrakeForce, 0)
      assert.ok(!car.absActive && !car.tcActive && !car.drifting)
      assert.ok(Number.isFinite(car.frontSpin + car.rearSpin + car.rpm))
    }
    assert.ok(Math.abs(car.yaw - .115) < 1e-10)
    assert.ok(car.speed < Math.hypot(4, 40) && car.speed > 39, spec.id)
  }
})

test('a free rear axle spins up under power, stops on the handbrake and regains grip on landing', () => {
  const car = new Vehicle(CARS.find(s => s.id === 's13'))
  car.gear = 4
  car.manual = true
  car.vz = -36
  car.tireContacts.fill(sand)
  car.stepPlanar(stepSize, {}, sand.grip)
  const loads = car.suspension.normal.slice()
  car.suspension.airborne = true
  car.suspension.normal.fill(0)
  const run = controls => {
    for (let i = 0; i < 30; i++) car.stepPlanar(stepSize, controls, sand.grip)
  }
  run({ throttle:1 })
  assert.ok(car.rearSpin > car.frontSpin && car.wheelspin > 0)
  run({ handbrake:1 })
  const { frontSpin, rearSpin, speed } = car
  run({ brake:1, handbrake:1 })
  assert.ok(car.frontSpin > frontSpin && car.rearSpin === rearSpin)
  assert.ok(car.speed > speed - .25)
  car.suspension.airborne = false
  car.suspension.normal.set(loads)
  run({ brake:1 })
  assert.ok(car.frontUsage > .8 && car.speed < speed - 1)
})
