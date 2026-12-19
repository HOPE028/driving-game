import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { tracks } from '../tracks.js'
import { layoutFor } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import { controls } from './lap-driver.js'

const gas = { throttle: 1 }
const countdownTicks = 3 / stepSize
function advance(trial, ticks, input) {
  for (let i = 0; i < ticks; i++) trial.step(input)
}

for (const {id} of tracks) test(id + ' hands over on the approach and starts lap one at speed', () => {
  const track = layoutFor(id)
  for (const spec of CARS) for (const wet of [false, true]) {
    const car = new Vehicle(spec)
    car.wetness = +wet
    const trial = new TimeTrial(car, track, null, () => assert.fail('Early finish'))
    trial.startFlyingLap()
    const start = trial.distance
    assert.ok(car.speed > 0 && start < 0)
    assert.equal(car.gear, 2)
    assert.equal(car.suspension.road, trial.road)
    for (let n = 3; n > 0; n--) {
      assert.equal(trial.countdown, n)
      // Even held brake and steering must not disturb the automatic approach.
      advance(trial, 1 / stepSize, { brake: 1, steer: 1, handbrake: 1 })
    }
    assert.equal(trial.countdown, 0)
    assert.ok(Math.abs(trial.distance - start - 60) < 1)
    // Monaco hands over on the boulevard beyond the final hairpin.
    if (id === 'monaco') assert.ok(Math.abs(trial.distance + 155) < 1)
    else assert.ok(trial.distance < -300 && trial.distance > -370)
    assert.ok(Math.abs(trial.road.lateral) < .3)
    assert.ok(car.gear > 0 && Math.abs(car.speed - 20) < .5)
    assert.equal(car.brake, 0)
    assert.equal(car.handbrake, 0)

    let input, before
    for (let i = 0; trial.approachTicks !== null && i < 20 / stepSize; i++) {
      assert.equal(trial.elapsed, 0)
      assert.equal(trial.frames.length, 0)
      if (i % 12 === 0) input = controls(track, car.x, car.z, car.yaw, car.speed, trial.road.s, wet)
      before = car.speed
      trial.step(input)
    }
    assert.equal(trial.approachTicks, null)
    assert.equal(trial.lap, 1)
    assert.equal(trial.lastLap, null)
    assert.equal(trial.completedTicks, 0)
    assert.equal(trial.ticks, 0)
    assert.equal(trial.distance, trial.road.s)
    assert.ok(trial.distance >= 0 && trial.distance < 1)
    assert.ok(car.speed > 30 && Math.abs(car.speed - before) < .2)
    assert.equal(car.damage, 0)
    assert.equal(trial.frames.length, 3)
    assert.equal(trial.telemetry[0].speed, car.speed)
    assert.equal(trial.telemetry[0].gear, car.gear)
    assert.deepEqual(trial.pace.current, [])
    assert.deepEqual(trial.pace.history, [])
    const speed = car.speed
    trial.step(gas)
    assert.equal(trial.elapsed, stepSize)
    assert.equal(trial.recording().telemetry[0].speed, speed)
  }
})

test('braking, reversing and restarting before the line leave timing and recordings untouched', () => {
  const trial = new TimeTrial(new Vehicle(CARS[0]), layoutFor('monza'))
  trial.car.manual = true
  trial.startFlyingLap()
  const start = trial.distance
  advance(trial, countdownTicks, {})
  const handoff = trial.distance
  advance(trial, 8 / stepSize, { brake: 1 })
  assert.ok(trial.wrong && trial.distance < handoff)
  assert.equal(trial.invalid, false)
  assert.equal(trial.recording(), null)
  assert.equal(trial.elapsed, 0)
  trial.startFlyingLap()
  assert.equal(trial.distance, start)
  assert.equal(trial.countdown, 3)
  assert.equal(trial.car.manual, true)
  assert.equal(trial.wrong, false)
  trial.reset(true, 1)
  assert.equal(trial.countdown, null)
  assert.equal(trial.car.speed, 0)
  assert.equal(trial.distance, 0)
  trial.step(gas)
  assert.equal(trial.raceElapsed, stepSize)
})

test('a flying lap saves only line-to-line time and starts the next lap without a countdown', () => {
  const track = layoutFor('tsukuba'), car = new Vehicle(CARS[0])
  const trial = new TimeTrial(car, track)
  trial.startFlyingLap()
  let input, startTick, finishTick, entry
  for (let tick = 1; tick < 120 / stepSize; tick++) {
    if (tick % 12 === 1) input = controls(track, car.x, car.z, car.yaw, car.speed, trial.road.s, false)
    const previous = trial.road.s
    trial.step(input)
    if (previous > track.length - 1 && trial.road.s < 1) {
      if (startTick) {
        finishTick = tick
        break
      }
      startTick = tick
      entry = [Math.round(car.x * 100), Math.round(car.z * 100), Math.round(car.yaw * 1000)]
    }
  }
  assert.ok(finishTick > startTick && startTick > countdownTicks)
  assert.equal(trial.lastLap, (finishTick - startTick) * stepSize)
  assert.equal(trial.lap, 2)
  assert.equal(trial.countdown, null)
  assert.equal(trial.records.read(false).count, 1)
  assert.deepEqual(trial.ghost.slice(0, 3), entry)
  assert.equal(trial.lastRecording.duration, trial.lastLap)
  assert.equal(trial.pace.history[0].sectors.reduce((a,b) => a+b), Math.floor(trial.lastLap*1000))
  assert.ok(trial.pace.reference)
  trial.step(gas)
  assert.equal(trial.elapsed, stepSize)
  trial.startFlyingLap()
  assert.equal(trial.lastRecording, null)
  assert.equal(trial.replay({}), false)
  assert.equal(trial.canReplay, false)
  assert.ok(trial.ghost.length)
})
