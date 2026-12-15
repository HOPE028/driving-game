import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { stepSize as dt } from '../session.js'

function rolling(kph = 100) {
  const car = new Vehicle(CARS.find(spec => spec.id === 'r35'))
  car.gear = 3
  car.speed = car.forwardSpeed = kph / 3.6
  car.vz = -car.speed
  car.rpm = car.roadRpm(3)
  return car
}

test('a brake tap, sustained pressure and release give distinct deceleration', () => {
  const car = rolling()
  function sample(ticks, brake) {
    let before
    for (let tick = 0; tick < ticks; tick++) {
      before = car.speed
      car.step(dt, { brake })
    }
    return (before - car.speed) / (dt * 9.81)
  }
  // Use changes in actual speed, independently of the filtered camera motion.
  const bite = sample(3, 1), squeeze = sample(3, 1), full = sample(12, 1)
  assert.ok(bite > .4 && bite < .7)
  assert.ok(squeeze > bite + .2 && squeeze < 1)
  assert.ok(full > 1.19 && full < 1.35 && car.absActive)
  const release = sample(3, 0)
  assert.ok(release < full && release > .4)
  assert.ok(sample(27, 0) < .15 && !car.absActive)
  assert.equal(car.brake, 0)
})

test('partial pedal travel stays progressive and full pedal reaches the dry stop target', () => {
  const stops = [.25, .5, .75, 1].map(brake => {
    const car = rolling()
    for (let tick = 0; tick < 10 / dt && car.speed; tick++) car.step(dt, { brake })
    assert.equal(car.speed, 0)
    return -car.z
  })
  assert.ok(stops[0] > stops[1] * 1.5 && stops[1] > stops[2] * 1.3)
  assert.ok(stops[2] > stops[3] + 2 && stops[3] > 31 && stops[3] < 33)
})

// Give the tires different surfaces without changing mean grip. Contacts
// use the same FR, FL, RR, RL order as the track projections.
function driveOn(car, patches, input, ticks) {
  car.tireContacts = patches.map(grip => ({ grip }))
  const mean = patches.reduce((a, b) => a + b) / 4
  for (let i = 0; i < ticks; i++) car.step(dt, input, mean)
}

test('only the low-grip axle locks or calls for ABS at the same brake pressure', () => {
  for (const abs of [true, false]) for (const front of [true, false]) {
    const car = rolling()
    car.abs = abs
    const patches = front ? [.55,.55,1,1] : [1,1,.55,.55]
    driveOn(car, patches, { brake: .75 }, 60)
    assert.equal(car.frontABS, abs && front)
    assert.equal(car.rearABS, abs && !front)
    assert.equal(car.frontLock > .9, !abs && front)
    assert.equal(car.rearLock > .9, !abs && !front)
    const f = car.frontSpin, r = car.rearSpin
    driveOn(car, patches, { brake: .75 }, 6)
    const lowGripSpin = front ? car.frontSpin - f : car.rearSpin - r
    const roadSpin = front ? car.rearSpin - r : car.frontSpin - f
    assert.ok(roadSpin > 2)
    assert.ok(abs ? lowGripSpin > 2 : lowGripSpin < .01)
    car.reset()
    assert.equal(car.brake + car.frontUsage + car.rearUsage + car.slip, 0)
    assert.ok(!car.frontABS && !car.rearABS)
  }
})

function entry(steer, patches) {
  const car = rolling()
  for (let i = 0; i < 36; i++) car.step(dt, { steer })
  const initial = car.yaw
  driveOn(car, patches, { brake: .4, steer }, 90)
  const yaw = (car.yaw - initial) * Math.sign(steer)
  const slip = Math.abs(car.driftAngle)
  driveOn(car, [1,1,1,1], {}, 180)
  assert.ok(Math.abs(car.driftAngle) < .01 && Math.abs(car.yawRate) < .02)
  return { yaw, slip }
}

test('front grip loss pushes wide, rear grip loss rotates the car, and both recover', () => {
  for (const steer of [-.8, .8]) {
    const front = entry(steer, [.55,.55,1,1])
    const rear = entry(steer, [1,1,.55,.55])
    assert.ok(front.yaw < .12 && rear.yaw > front.yaw + .08)
    assert.ok(front.slip < .03 && rear.slip > .09)
  }
})

test('the loaded outside front tire contributes more cornering force', () => {
  for (const steer of [-.8, .8]) {
    const right = entry(steer, [.55,1,1,1])
    const left = entry(steer, [1,.55,1,1])
    assert.ok((left.yaw - right.yaw) * Math.sign(steer) > .04)
  }
})
