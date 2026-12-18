import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { layoutFor } from '../layout.js'
import { TimeTrial, stepSize as dt } from '../session.js'

const practice = layoutFor('drift')
const gas = { throttle: 1 }
const degrees = radians => radians * 180 / Math.PI
function drive(sim, seconds, input) {
  for (let i = 0; i < Math.round(seconds / dt); i++) sim.step(input)
}

for (const spec of CARS) test(spec.id + ' spins up from rest and holds first-gear donuts on throttle alone', () => {
  for (const wet of [0, 1]) for (const tc of [true, false]) for (const steer of [-1, 1]) {
    const car = new Vehicle(spec)
    car.tc = tc
    car.wetness = wet
    const run = new TimeTrial(car, practice)
    const input = { ...gas, steer }
    let cut, entry
    for (let tick = 1; tick <= 60 / dt; tick++) {
      run.step(input)
      if (!cut && car.limiterCut) {
        cut = tick * dt
        assert.ok(car.roadRpm(1) < spec.redline * .4)
        assert.ok(car.wheelspin > 8 && car.rearSlip > .9)
      }
      if (car.drifting) entry ??= tick * dt
      if (tick * dt > 3) {
        const angle = degrees(car.driftAngle) * steer
        assert.ok(car.drifting && angle > 18 && angle < 32, 'slide angle ' + angle)
        assert.ok(car.rpm > .85 * spec.redline && car.rpm <= spec.redline)
      }
      assert.ok(run.drift.onPad && car.gear === 1 && car.handbrake === 0)
    }
    assert.ok(cut < .75 && entry < 1.6)
    assert.ok(run.drift.donuts >= 3 && car.damage === 0)
    drive(run, 2, {})
    assert.ok(!car.drifting && Math.abs(car.driftAngle) < .035)
  }
})

test('tight unassisted donuts count full circles even at low forward speed', () => {
  for (const spec of CARS) for (const steer of [-1, 1]) for (const wet of [0, 1]) {
    const car = new Vehicle(spec)
    car.steeringAssist = false
    car.wetness = wet
    const run = new TimeTrial(car, practice)
    drive(run, 12, { ...gas, steer })
    assert.ok(run.drift.donuts >= 1 && run.drift.donuts <= 4, spec.id)
    assert.ok(car.steering * steer > .45 && car.forwardSpeed < 4 && car.drifting, spec.id)
    assert.ok(run.drift.onPad && car.damage === 0)
    run.reset()
    drive(run, 5, { steer, throttle: .1 })
    assert.equal(run.drift.best, 0)
  }
})

test('a steering correction during a donut keeps the arc in either direction', () => {
  for (const steer of [-1, 1]) {
    const run = new TimeTrial(new Vehicle(CARS[0]), practice)
    const turn = { ...gas, steer }
    drive(run, 5, turn)
    drive(run, .25, gas)
    drive(run, .9, turn)
    assert.ok(!run.car.drifting && run.car.rearSlip > .7)
    const distance = run.drift.chain
    drive(run, .1, turn)
    assert.equal(run.drift.chain, distance)
    assert.equal(run.drift.donuts, 0)
    drive(run, 3.75, turn)
    assert.equal(run.drift.donuts, 1)
  }
})

test('a full donut after switching sides counts from the turn, without unwinding the first arc', () => {
  const run = new TimeTrial(new Vehicle(CARS[0]), practice)
  drive(run, 5, { ...gas, steer: 1 })
  const reverse = { ...gas, steer: -1 }
  drive(run, 5, reverse)
  assert.equal(run.drift.donuts, 0)
  drive(run, 3.5, reverse)
  assert.equal(run.drift.donuts, 1)
})

test('a slow change of direction under power keeps one chain across the fleet', () => {
  for (const spec of CARS) {
    const run = new TimeTrial(new Vehicle(spec), practice)
    drive(run, 5, { ...gas, steer: 1 })
    const before = run.drift.chain
    assert.ok(before > 20, spec.id)
    drive(run, 2, { ...gas, steer: -.5 })
    assert.ok(run.drift.chain >= before, spec.id)
    drive(run, 3, { ...gas, steer: -1 })
    assert.ok(run.car.drifting && run.car.driftAngle < 0, spec.id)
    assert.ok(run.drift.chain > before + 15, spec.id)
    assert.equal(run.drift.best, run.drift.chain)
  }
})

test('manual countersteering in the wet keeps the chain through a low-speed switch', () => {
  const car = new Vehicle(CARS[0])
  car.wetness = 1
  car.steeringAssist = false
  const run = new TimeTrial(car, practice)
  drive(run, 4, { ...gas, steer: 1 })
  const before = run.drift.chain
  drive(run, .5, gas)
  drive(run, 1.5, { ...gas, steer: -1 })
  assert.ok(car.drifting && car.driftAngle < 0)
  assert.ok(before > 5 && run.drift.chain > before)
})

test('stopping ends a drift on the very tick the car comes to rest', () => {
  const run = new TimeTrial(new Vehicle(CARS[0]), practice)
  drive(run, 4, { ...gas, steer: 1 })
  for (let i = 0; i < 3 / dt && run.car.speed; i++) run.step({ brake: 1 })
  assert.equal(run.car.speed, 0)
  assert.equal(run.drift.chain, 0)
  assert.ok(run.drift.best > 20)
})

test('recovering grip while still moving starts the next slide from zero', () => {
  const run = new TimeTrial(new Vehicle(CARS[0]), practice)
  drive(run, 5, { ...gas, steer: 1 })
  drive(run, 1.5, {})
  const best = run.drift.best
  assert.ok(best > 25 && run.car.speed > 5)
  assert.equal(run.drift.chain, 0)
  drive(run, .3, { ...gas, steer: -1, handbrake: 1 })
  drive(run, 1.25, { ...gas, steer: -1 })
  assert.ok(run.drift.chain > 0 && run.drift.chain < best)
  assert.equal(run.drift.best, best)
})

test('barrier contact and grass break the chain, leaving the pad only clears the arc', () => {
  const turn = { ...gas, steer: 1 }
  for (const interruption of ['contact', 'grass', 'course']) {
    const run = new TimeTrial(new Vehicle(CARS[0]), practice)
    drive(run, 7, turn)
    const { car, drift } = run
    const before = drift.chain
    const surface = interruption === 'grass' ? 'grass' : 'asphalt'
    const x = interruption === 'course' ? 100 : car.x
    drift.step({ ...car, x }, { surface }, interruption === 'contact')
    if (interruption === 'course') assert.ok(drift.chain > before)
    else assert.equal(drift.chain, 0)
    drive(run, 4, turn)
    assert.equal(drift.donuts, 0)
    assert.ok(drift.best >= before)
  }
})

test('a delayed turn can break traction in manual first without changing ordinary starts and exits', () => {
  for (const spec of CARS) {
    const car = new Vehicle(spec)
    car.manual = true
    const advance = (seconds, input) => {
      for (let i = 0; i < Math.round(seconds / dt); i++) car.step(dt, input)
    }
    advance(.5, gas)
    advance(.1, { ...gas, steer: 1 })
    advance(.4, gas)
    assert.equal(car.powerSlide, 0)
    advance(3, { ...gas, steer: -.8 })
    assert.ok(car.drifting && car.driftAngle < -.25 && car.gear === 1, spec.id)

    car.reset()
    advance(1, { throttle: .6, steer: 1 })
    assert.equal(car.powerSlide, 0)
    car.reset()
    advance(1, gas)
    advance(.3, { brake: .25, steer: 1 })
    advance(.6, { ...gas, steer: 1 })
    assert.equal(car.powerSlide, 0)
  }
})

for (const spec of CARS) test(spec.id + ' can hold repeated donuts in both directions on dry and wet asphalt', () => {
  for (const wet of [0, 1]) for (const steer of [-1, 1]) {
    const car = new Vehicle(spec)
    car.wetness = wet
    const run = new TimeTrial(car, practice, null, () => assert.fail('Practice scored a lap'))
    assert.equal(run.countdown, null)
    assert.equal(run.pace, null)
    assert.equal(run.car.speed, 0)
    const turn = { ...gas, steer }
    drive(run, 1.5, gas)
    drive(run, .4, { ...turn, handbrake: 1 })
    drive(run, 2, turn)
    const start = car.yaw - car.driftAngle
    let min = 90, max = 0
    for (let i = 0; i < 34 / dt; i++) {
      run.step(turn)
      assert.ok(car.drifting && car.forwardSpeed > 0 && car.handbrake < .001)
      assert.ok(!run.wrong && !run.invalid && run.drift.onPad)
      const angle = degrees(car.driftAngle) * steer
      min = Math.min(min, angle)
      max = Math.max(max, angle)
    }
    assert.ok(min > 18 && max < 37 && max - min < 9, 'slide angle ' + min + ' to ' + max)
    assert.ok((car.yaw - car.driftAngle - start) * steer > 4 * Math.PI)
    assert.ok(run.drift.donuts >= 2 && run.drift.chain > 290)
    assert.equal(run.lap, 1)
    assert.equal(run.ghost.length, 0)
    assert.equal(car.damage, 0)
    assert.ok(car.rearTemp > car.frontTemp)
  }
})

// Give the two Nissans different run-ups to reach the same pair of bends.
const runUps = [['r35', 3.6], ['s13', 4.9]]
for (const [id, seconds] of runUps) test(id + ' links both uphill bends with one handbrake tap', () => {
  const run = new TimeTrial(new Vehicle(CARS.find(spec => spec.id === id)), practice)
  let entry, right = 0, left = 0
  for (let tick = 0; tick < 25 / dt && run.road.s < 380; tick++) {
    if (run.road.s >= 146) entry ??= tick
    if (entry == null) run.step({ throttle: +(tick < seconds / dt) })
    else run.step({ ...gas, steer: run.road.s < 250 ? -1 : 1, handbrake: +(tick - entry < .4 / dt) })
    assert.ok(Math.abs(run.road.lateral) < 10)
    right = Math.min(right, degrees(run.car.driftAngle))
    left = Math.max(left, degrees(run.car.driftAngle))
  }
  assert.ok(run.road.s >= 380 && run.road.baseY > 15)
  assert.ok(right < -24 && left > 24 && run.drift.chain > 200)
  assert.equal(run.drift.donuts, 0)
  assert.equal(run.car.damage, 0)
  drive(run, 3, {})
  assert.equal(run.drift.chain, 0)
  assert.ok(run.drift.best > 200 && run.recording().duration > 15)
  run.reset()
  assert.equal(run.car.powerSlide, 0)
  assert.equal(run.drift.best, 0)
  assert.equal(run.recording(), null)
  run.setTrack(layoutFor('monza'))
  run.startFlyingLap()
  assert.equal(run.drift, null)
  assert.equal(run.countdown, 3)
  assert.ok(run.pace)
})

test('a short flick sustains a slide with either TC setting and ABS can stop it', () => {
  for (const spec of CARS) for (const tc of [true, false]) {
    const car = new Vehicle(spec)
    car.tc = tc
    const turn = { ...gas, steer: 1 }
    const advance = (seconds, input) => {
      for (let i = 0; i < Math.round(seconds / dt); i++) car.step(dt, input)
    }
    advance(2.5, gas)
    advance(.16, { ...turn, handbrake: 1 })
    advance(4, turn)
    assert.ok(car.drifting && degrees(car.driftAngle) > 18 && car.wheelspin > 0, spec.id)
    assert.ok(car.frontShare <= spec.frontDriveRange[1])
    advance(2, { ...gas, steer: -1 })
    assert.ok(car.drifting && degrees(car.driftAngle) < -15, spec.id)
    for (let i = 0; i < 4 / dt && car.speed; i++) {
      car.step(dt, { brake: 1 })
      assert.ok(Math.abs(degrees(car.driftAngle)) < 42 && car.forwardSpeed > -.1, spec.id)
    }
    assert.equal(car.speed, 0)
    assert.equal(car.tc, tc)
  }
})

test('a straight pull or ordinary corner cannot engage powered drift steering', () => {
  const car = new Vehicle(CARS[0])
  for (let i = 0; i < 3 / dt; i++) car.step(dt, gas)
  for (let i = 0; i < .25 / dt; i++) car.step(dt, { handbrake: 1 })
  for (let i = 0; i < 3 / dt; i++) car.step(dt, { ...gas, steer: 1 })
  assert.equal(car.powerSlide, 0)
  assert.ok(!car.drifting && car.speed > 30)
})

test('a brief throttle lift softens the drift, a longer lift lets the car straighten', () => {
  const car = new Vehicle(CARS[0])
  const run = new TimeTrial(car, practice)
  const turn = { ...gas, steer: -1 }
  drive(run, 1.4, gas)
  drive(run, .3, { ...turn, handbrake: 1 })
  drive(run, 3, turn)
  const before = run.drift.chain
  drive(run, .15, { steer: -1 })
  drive(run, 2, turn)
  assert.ok(car.drifting && run.drift.chain > before + 12)
  drive(run, 3, {})
  assert.ok(!car.drifting && Math.abs(car.driftAngle) < .035)
  assert.equal(run.drift.chain, 0)
  assert.ok(run.drift.best > before)
})

test('long practice rolls over the replay without scoring or interrupting the run', () => {
  const run = new TimeTrial(new Vehicle(CARS[0]), practice)
  drive(run, 1, gas)
  drive(run, 899, { handbrake: 1 })
  const clip = run.lastRecording
  assert.equal(clip.duration, 900)
  assert.equal(clip.frames.length, 3 * 9001)
  assert.equal(run.ticks, 0)
  assert.equal(run.lap, 1)
  assert.ok(!run.wrong && !run.invalid && run.running)
  drive(run, .25, gas)
  assert.deepEqual(run.recording().frames.slice(0, 3), clip.frames.slice(-3))
  assert.equal(run.recording().duration, .25)
  assert.equal(run.lastRecording, clip)
  assert.equal(run.best, Infinity)
})
