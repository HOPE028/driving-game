import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { stepSize as dt } from '../session.js'

const spec = CARS.find(s => s.id === 'r35')

function rolling(kph, gear, config = spec) {
  const car = new Vehicle(config)
  car.manual = true
  car.gear = gear
  car.forwardSpeed = kph / 3.6
  car.speed = Math.abs(car.forwardSpeed)
  car.vz = -car.forwardSpeed
  car.rpm = Math.max(config.idleRpm, car.roadRpm(gear))
  return car
}

test('each downshift increases lift-off deceleration without applying the brakes', () => {
  const speeds = [4, 3, 2].map(gear => {
    const car = rolling(130, 4)
    const start = car.speed
    for (let g = 4; g > gear; g--) assert.ok(car.shift(-1))
    assert.equal(car.speed, start)
    for (let i = 0; i < 2 / dt; i++) {
      const before = car.speed
      car.step(dt, {})
      assert.ok(car.speed < before && before - car.speed < .5 * 9.81 * dt)
      assert.ok(car.rearUsage > car.frontUsage && car.frontUsage > 0)
      assert.ok(!car.braking && !car.brake && !car.absActive && !car.tcActive)
    }
    if (gear === 2) assert.ok(car.limiterPhase >= 0 && car.roadRpm(2) > spec.redline)
    return car.speed * 3.6
  })
  assert.ok(speeds[0] > speeds[1] + 2 && speeds[1] > speeds[2] + 5)
})

test('lifting from full power gives a brief clutch tug, then sustained drag until power resumes', () => {
  const car = rolling(100, 3)
  car.throttle = 1
  car.shift(-1)
  const deceleration = ticks => {
    let before
    for (let i = 0; i < ticks; i++) {
      before = car.speed
      car.step(dt, {})
    }
    return (before - car.speed) / (dt * 9.81)
  }
  const handoff = deceleration(4), bite = deceleration(6), steady = deceleration(110)
  assert.ok(bite > handoff + .15 && bite > steady + .07 && steady > .15)
  const before = car.speed
  for (let i = 0; i < 60; i++) car.step(dt, { throttle: 1 })
  assert.ok(car.speed > before + 1)
  assert.equal(car.engineBrakeForce, 0)
})

test('a forced downshift can coast back under the limiter without a pedal or a speed cut', () => {
  const car = rolling(120, 3)
  car.shift(-1)
  assert.ok(car.roadRpm(2) > spec.redline)
  assert.equal(car.rpm, spec.redline)
  for (let i = 0; i < 2 / dt; i++) car.step(dt, {})
  assert.ok(car.rpm < spec.redline && Math.abs(car.rpm - car.roadRpm(2)) < 30)
  assert.ok(car.speed * 3.6 > 100 && car.gear === 2)
})

test('crank drag scales with the actual ratio at equal RPM and disengages below idle', () => {
  const third = rolling(100, 3)
  const shorter = { ...spec, finalDrive: spec.finalDrive * 1.25 }
  const short = rolling(80, 3, shorter)
  for (const car of [third, short]) car.step(dt, {})
  assert.ok(Math.abs(short.engineBrakeForce / third.engineBrakeForce - 1.25) < 1e-6)
  for (const gear of [1, -1]) {
    const car = rolling(5 * gear, gear)
    car.step(dt, {})
    assert.equal(car.engineBrakeForce, 0)
  }
})

test('overrun shares available grip with steering and the foot brake', () => {
  for (const brake of [0, 1]) {
    const car = rolling(100, 3)
    car.shift(-1)
    car.shift(-1)
    // Very slippery surface. Compare with the same car freewheeling to
    // separate tire-limited engine braking from rolling and air resistance.
    const free = rolling(100, 1, { ...spec, engineBrakeNm: 0 })
    const grip = .12
    const before = car.speed
    car.step(dt, { brake }, grip)
    free.step(dt, {}, grip)
    assert.ok(car.speed < free.speed && free.speed < before)
    assert.ok((free.speed - car.speed) / dt < 1.6)
    for (let i = 0; i < 60; i++) {
      car.step(dt, { brake, steer: .6 }, grip)
      assert.ok(car.rearUsage <= 1.000001 && car.frontUsage <= 1.000001)
      assert.ok(car.engineBrakeForce < spec.massKg * 1.6)
      assert.equal(car.absActive, Boolean(brake))
    }
    car.reset()
    assert.equal(car.engineBrakeForce + car.syncMomentum, 0)
  }
})
