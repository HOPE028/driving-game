import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { stepSize as dt } from '../session.js'

const spec = CARS.find(car => car.id === 'f1')

function rolling(kph, wet = 0) {
  const car = new Vehicle(spec)
  car.wetness = wet
  car.reset()
  car.speed = car.forwardSpeed = kph / 3.6
  car.vz = -car.speed
  while (car.gear < spec.gearRatios.length && car.roadRpm(car.gear) > spec.redline) car.gear++
  car.rpm = Math.max(spec.idleRpm, car.roadRpm(car.gear))
  return car
}

function drive(car, seconds, input) {
  for (let i = 0; i < Math.round(seconds / dt); i++) car.step(dt, input)
  return car
}

test('F1 builds lateral grip at speed and loses it on wet pavement', () => {
  const slow = drive(rolling(100), 1, { steer: 1 })
  const fast = drive(rolling(300), 1, { steer: 1 })
  const wet = drive(rolling(300, 1), 1, { steer: 1 })
  assert.ok(fast.ay > 3.6 * 9.81 && fast.ay > 2 * slow.ay)
  assert.ok(wet.ay > 0 && wet.ay < .8 * fast.ay)
  assert.ok(fast.steering < slow.steering)
})

test('F1 distinguishes a brief keyboard correction from a sustained turn at 300 km/h', () => {
  const tap = drive(rolling(300), .1, { steer: 1 })
  drive(tap, .9, {})
  const held = drive(rolling(300), 1, { steer: 1 })
  assert.ok(-tap.x > .5 && -tap.x < 3)
  assert.ok(Math.abs(tap.yawRate) < .02)
  assert.ok(held.yaw > 5 * tap.yaw && held.yawRate > .3)
})

test('F1 direct wheel input sets the rack angle immediately at any speed', () => {
  for (const kph of [30, 300]) {
    const car = rolling(kph)
    for (const steer of [.25, -.25, 0]) {
      car.step(dt, { steer, directWheel: true })
      assert.equal(car.steering, steer * spec.steeringLock)
    }
  }
})

test('F1 traction control limits rear wheelspin on launch', () => {
  const assisted = drive(rolling(0), 1, { throttle: 1 })
  const free = rolling(0)
  free.tc = false
  drive(free, 1, { throttle: 1 })
  assert.ok(assisted.tcActive && assisted.wheelspin < 1)
  assert.ok(!free.tcActive && free.rearTread > free.speed + 10)
  assert.ok(Math.abs(free.frontTread - free.speed) < 1)
  assert.ok(free.speed < assisted.speed && free.rearTemp > assisted.rearTemp)
})

test('trail braking can lock only the inside front wheel until pressure is released', () => {
  for (const steer of [-1, 1]) for (const abs of [true, false]) {
    const car = rolling(200)
    car.abs = abs
    drive(car, .15, { brake: .6 })
    drive(car, .65, { brake: .5, steer })
    const inside = steer > 0 ? 1 : 0 // Front right, front left
    const { tread, slip } = car.slicks
    assert.equal(car.frontABS, abs)
    assert.ok(tread[1 - inside] > .7 * car.speed)
    if (abs) assert.ok(tread[inside] > .8 * car.speed)
    else {
      assert.ok(tread[inside] < .1 * car.speed && slip[inside] > .9)
      assert.ok(car.frontSpinOffset * steer > 1)
    }
    drive(car, .3, {})
    assert.ok(tread[inside] > .9 * car.speed)
  }
})

test('F1 allows mechanical over-rev on manual downshifts while automatic shifts stay safe', () => {
  const car = rolling(300)
  assert.ok(car.roadRpm(car.gear - 1) > spec.redline)
  assert.equal(car.shift(-1, true), false)
  assert.equal(car.shift(-1), true)
  drive(car, .1, {})
  assert.ok(car.manual && car.limiterCut && car.rpm > spec.redline)
  assert.ok(Math.abs(car.rpm - car.roadRpm(car.gear)) < 50)
  assert.ok(car.shift(-1) && car.shift(-1))
  drive(car, .1, { throttle: 1 })
  assert.equal(car.rpm, spec.overrunRpm)
  assert.ok(car.limiterCut && car.engineBrakeForce > 0)
  drive(car, 1, { brake: 1 })
  assert.ok(car.rpm < spec.redline && !car.limiterCut)

  const auto = rolling(300)
  auto.onDownshift = rpm => assert.ok(rpm <= spec.redline)
  drive(auto, 1.5, { brake: 1 })
  assert.ok(auto.gear <= 3)
})

test('F1 rear flap unloads the rear axle on dry straights and closes under braking', () => {
  const dry = drive(rolling(220), 1, { throttle: 1 })
  const wet = drive(rolling(220, 1), 1, { throttle: 1 })
  assert.ok(dry.aeroOpen > .9 && wet.aeroOpen < .1)
  // At similar speeds, compare the actual tire loads on the same side.
  const [front, , rear] = dry.suspension.normal
  const [closedFront, , closedRear] = wet.suspension.normal
  assert.ok(Math.abs(front / closedFront - 1) < .05)
  assert.ok(rear < .85 * closedRear)
  drive(dry, .15, { brake: 1 })
  assert.ok(dry.aeroOpen < .1)
})
