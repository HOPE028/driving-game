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

test('a held turn from 100 km/h settles without uncommanded opposite lock', () => {
  for (const spec of CARS) for (const steer of [-1, 1]) {
    const car = rolling(spec)
    for (let i = 0; i < 2 / dt; i++) {
      car.step(dt, { steer })
      assert.ok(car.steering * steer > 0, spec.id + ' reversed the wheel')
    }
    // Check the direction of travel as well as wheel angle.
    const course = Math.atan2(-car.vx, -car.vz) * steer
    assert.ok(course > 34 * degree && course < 54 * degree, spec.id)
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
