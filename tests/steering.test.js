import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { stepSize as dt } from '../session.js'

const gtr = CARS.find(spec => spec.id === 'r35')
const degree = Math.PI / 180

function rolling(spec, kph = 100, wetness = 0) {
  const car = new Vehicle(spec)
  car.wetness = wetness
  car.reset()
  car.speed = car.forwardSpeed = kph / 3.6
  car.vz = -car.speed
  while (car.gear < spec.gearRatios.length && car.roadRpm(car.gear) > .9 * spec.redline) car.gear++
  car.rpm = car.roadRpm(car.gear)
  return car
}

test('switching off countersteer removes both automatic steering corrections', () => {
  for (const steer of [-1, 1]) for (const powered of [false, true]) {
    const car = rolling(gtr, 80)
    assert.equal(car.steeringAssist, true)
    car.drifting = true
    car.powerSlide = +powered
    car.yawRate = steer
    // Keep the sliding chassis fixed while exercising only the steering rack.
    const hold = input => {
      for (let i = 0; i < .6 / dt; i++) car.steer(dt, input, 21, -9 * steer, 1, 0, 0)
    }
    hold(0)
    assert.ok(car.steering * steer < -.2)
    car.steeringAssist = false
    hold(0)
    assert.ok(Math.abs(car.steering) < .001)
    hold(steer)
    assert.ok(car.steering * steer > .9 * gtr.steeringLock)
    hold(-steer)
    assert.ok(car.steering * steer < -.9 * gtr.steeringLock)
    car.reset()
    assert.equal(car.steeringAssist, false)
    assert.ok(car.abs && car.tc)
  }
})

test('manual opposite lock catches a handbrake slide with either traction setting', () => {
  for (const spec of CARS) for (const tc of [true, false]) for (const wet of [0, 1]) {
    const car = new Vehicle(spec)
    car.tc = tc
    car.steeringAssist = false
    car.wetness = wet
    car.reset()
    const drive = (seconds, input) => {
      for (let i = 0; i < Math.round(seconds / dt); i++) car.step(dt, input)
    }
    drive(2.5, { throttle: 1 })
    drive(.3, { throttle: 1, steer: 1, handbrake: 1 })
    assert.ok(car.steering > .4)
    drive(.3, { throttle: 1, steer: -1 })
    assert.ok(car.steering < -.4 && car.drifting && car.driftAngle > 0, spec.id)
    const angle = car.driftAngle
    drive(.1, { throttle: 1, steer: -1 })
    assert.ok(car.driftAngle < angle && car.driftAngle > 0, spec.id)
    drive(1, {})
    assert.ok(car.forwardSpeed > 0 && Math.abs(car.driftAngle) < degree, spec.id)
  }
})

test('neutral steering leaves the wheel centered and the rear powered during an unassisted slide', () => {
  const car = new Vehicle(gtr)
  car.steeringAssist = false
  for (let i = 0; i < 2.5 / dt; i++) car.step(dt, { throttle: 1 })
  for (let i = 0; i < .4 / dt; i++) car.step(dt, { throttle: 1, steer: 1, handbrake: 1 })
  for (let i = 0; i < .3 / dt; i++) car.step(dt, { throttle: 1 })
  assert.ok(Math.abs(car.steering) < .1 * degree)
  assert.ok(car.drifting && car.driftAngle > 25 * degree && car.wheelspin > 3)
})

test('a held turn from 100 km/h settles without uncommanded opposite lock', () => {
  for (const spec of CARS) for (const steer of [-1, 1]) {
    const car = rolling(spec)
    for (let i = 0; i < 2 / dt; i++) {
      car.step(dt, { steer })
      assert.ok(car.steering * steer > 0, spec.id + ' reversed the wheel')
    }
    // Check the direction of travel as well as wheel angle.
    const course = Math.atan2(-car.vx, -car.vz) * steer
    // All-terrain tires have less lateral grip than the sports cars.
    if (spec.openWheel) assert.ok(course > 65 * degree && course < 80 * degree, spec.id)
    else assert.ok(course > 34 * Math.min(1, spec.tireMu) * degree && course < 54 * degree, spec.id)
  }
})

test('releasing a sustained turn avoids a second yaw impulse in dry and wet conditions', () => {
  for (const kph of [100, 180]) for (const wet of [0, 1]) for (const steer of [-1, 1]) {
    const car = rolling(gtr, kph, wet)
    for (let i = 0; i < 1 / dt; i++) car.step(dt, { steer })
    assert.ok(car.yawRate * steer > 5 * degree)
    for (let i = 0; i < 1 / dt; i++) {
      car.step(dt, {})
      assert.ok(car.yawRate * steer > -2 * degree, kph + ' km/h, wet=' + wet)
    }
    assert.ok(Math.abs(car.driftAngle) < degree)
  }
})

test('a 100 ms steering tap still gives a small, prompt course correction', () => {
  for (const steer of [-1, 1]) {
    const car = rolling(gtr)
    for (let i = 0; i < .1 / dt; i++) car.step(dt, { steer })
    assert.ok(car.yawRate * steer > 4 * degree)
    for (let i = 0; i < .9 / dt; i++) car.step(dt, {})
    assert.ok(-car.x * steer > .9 && -car.x * steer < 1.2)
    assert.ok(car.yaw * steer > 3 * degree && car.yaw * steer < 4 * degree)
  }
})

test('deliberate opposite input still reverses yaw after a turn or handbrake slide', () => {
  for (const handbrake of [0, 1]) for (const steer of [-1, 1]) {
    const car = rolling(gtr)
    for (let i = 0; i < .5 / dt; i++) car.step(dt, { steer, handbrake })
    if (handbrake) assert.ok(car.drifting && car.driftAngle * steer > 12 * degree)
    for (let i = 0; i < .25 / dt; i++) car.step(dt, { steer: -steer })
    assert.ok(car.steering * steer < 0 && car.yawRate * steer < -5 * degree)
  }
})

test('coasting into a tight turn at 50 km/h retains rotation without spinning out', () => {
  for (const wet of [0, 1]) {
    const car = rolling(gtr, 50, wet)
    for (let i = 0; i < 2 / dt; i++) {
      car.step(dt, { steer: 1 })
      assert.ok(car.steering > -3 * degree)
    }
    assert.ok(car.yaw > 80 * degree && car.yaw < 125 * degree)
  }
})

test('keyboard sensitivity softens taps at different speeds and preserves full input on holds', () => {
  for (const kph of [20, 100, 180]) for (const steer of [-1, 1]) {
    const tap = steerResponse => {
      const car = rolling(gtr, kph)
      for (let i = 0; i < 12; i++) car.step(dt, { steer, steerResponse })
      return car
    }
    const standard = tap(1), gentle = tap(.25), original = tap(undefined)
    assert.equal(standard.steering, original.steering)
    assert.equal(standard.yawRate, original.yawRate)
    assert.ok(0 < gentle.steering * steer && gentle.steering * steer < standard.steering * steer)
    assert.ok(Math.abs(gentle.stick * steer - (1 - Math.exp(-7.3 * .25 * .1))) < 1e-10)
    for (let i = 0; i < 360; i++) gentle.step(dt, { steer, steerResponse:.25 })
    assert.ok(gentle.stick * steer > .99)
  }
})

test('keyboard sensitivity retains the release rate in normal, assisted and manual slide steering', () => {
  for (const drifting of [false,true]) for (const assisted of [false,true]) {
    for (const steerResponse of [.25,.5,1]) {
      const car = rolling(gtr)
      car.drifting = drifting
      car.steeringAssist = assisted
      car.stick = .8
      // Hold the chassis state fixed to isolate the first tick after keyup.
      car.steer(dt,0,car.speed,0,1,0,0,steerResponse)
      const rate = drifting ? (assisted ? 3.2 : 30) : 12
      assert.ok(Math.abs(car.stick - .8 * Math.exp(-rate * dt)) < 1e-12)
    }
  }
})
