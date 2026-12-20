import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import { resolveContact } from '../vehicle-contact.js'
import { layoutFor } from '../layout.js'
import { tracks } from '../tracks.js'

// A repeating timing line keeps the real car and suspension in the loop.
const strip = {
  length: 120,
  locate(x, z) {
    const s = ((-z % this.length) + this.length) % this.length
    return { s, lateral: x, halfWidth: 5, barrier: 11, nx: 1, nz: 0, grip: 1 }
  },
}
const gas = { throttle: 1 }
const trial = () => new TimeTrial(new Vehicle(CARS[0]), strip)

beforeEach(t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
})

function crossLine(run) {
  const lap = run.lap
  let ticks = 0
  while (ticks < 1800 && run.lap === lap) {
    run.step(gas)
    ticks++
  }
  assert.equal(run.lap, lap + 1)
  return ticks
}

test('a three-lap race includes each crossing tick and freezes on the final line', () => {
  const run = trial()
  run.reset(true)
  // The race clock starts at lights out, even if the driver waits.
  run.running = true
  run.step({})
  let ticks = 1
  for (let lap = 1; lap <= 3; lap++) {
    const priorTicks = run.ticks
    const steps = crossLine(run)
    ticks += steps
    assert.equal(run.lastLap, (priorTicks + steps) * stepSize)
    assert.equal(run.ticks, 0)
    assert.equal(run.elapsed, 0)
    assert.equal(run.raceElapsed, ticks * stepSize)
    assert.equal(run.raceFinished, lap === 3)
    if (!run.raceFinished) {
      run.step(gas)
      ticks++
      assert.equal(run.raceElapsed, ticks * stepSize)
      assert.ok(Math.abs(run.raceDistance + run.car.z) < 1e-6)
      assert.ok(run.distance > 0 && run.distance < 2)
    }
  }
  const z = run.car.z
  run.step(gas)
  assert.equal(run.car.z, z)
  assert.equal(run.lap, 4)
  assert.equal(run.raceDistance, 3 * strip.length)
  assert.equal(run.raceElapsed, ticks * stepSize)
  assert.equal(run.raceInvalid, false)
})

test('a wrong-way first lap invalidates the race but leaves the next lap and rematch clean', () => {
  const run = trial()
  run.reset(true, 2)
  for (let i = 0; i < 240; i++) run.step({ brake: 1 })
  assert.ok(run.raceDistance < -3 && run.raceInvalid)
  const first = 240 + crossLine(run)
  assert.equal(run.lastLap, null)
  assert.equal(run.invalid, false)
  assert.equal(run.raceInvalid, true)
  const second = crossLine(run)
  assert.equal(run.lastLap, second * stepSize)
  assert.equal(run.raceElapsed, (first + second) * stepSize)
  assert.ok(run.raceFinished && run.raceInvalid)

  run.reset(true, 1)
  assert.equal(run.raceDistance, 0)
  assert.equal(run.raceElapsed, 0)
  assert.equal(run.raceInvalid, false)
  assert.equal(run.raceFinished, false)
  crossLine(run)
  assert.equal(run.raceFinished, true)
  assert.equal(run.raceDistance, strip.length)
})

test('multiplayer drivers can reverse out of trouble without gaining a lap or losing the race', () => {
  const run = trial()
  run.reset(true, 1, true)
  for (let i = 0; i < 300; i++) run.step({ brake: 1 })
  assert.ok(run.wrong && run.distance < -3 && !run.raceInvalid)
  crossLine(run)
  assert.ok(-run.car.z >= strip.length && !run.raceInvalid)
  assert.equal(run.raceElapsed, run.lastLap)
})

test('a rival pushing a driver back across the line does not invalidate the next lap or score it twice', () => {
  const run = trial()
  run.reset(true, 2, true)
  crossLine(run)
  const { car } = run
  const rival = new Vehicle(CARS.find(c => c.id === 'raptor'))
  car.reset(0, car.z)
  rival.reset(0, car.z - (car.spec.length + rival.spec.length) / 2 + .05, Math.PI)
  rival.vz = 36
  run.vehicleContacts = () => {
    assert.ok(resolveContact(car, rival))
    run.vehicleContacts = null
  }
  for (let i = 0; i < 240; i++) run.step(gas)
  assert.ok(run.distance < -25 && run.wrong && !run.raceInvalid)
  assert.equal(run.lap, 2)
  crossLine(run)
  assert.ok(-car.z >= 2 * strip.length && !run.raceInvalid)
})

test('coasting after a spin warns without counting the slide as powered wrong-way driving', () => {
  const run = trial()
  run.reset(true, 1, true)
  run.running = true
  run.car.yaw = Math.PI
  run.car.vz = run.car.speed = run.car.forwardSpeed = 30
  for (let i = 0; i < 120; i++) run.step({})
  assert.ok(run.distance < -25 && run.wrong && !run.raceInvalid)
})

test('sustained powered wrong-way travel still invalidates multiplayer in either gear', () => {
  const run = trial()
  for (const reverse of [true, false]) {
    run.reset(true, 1, true)
    if (!reverse) run.car.yaw = Math.PI
    const input = reverse ? { brake: 1 } : gas
    for (let i = 0; i < 900 && !run.raceInvalid; i++) run.step(input)
    assert.ok(run.wrong && run.raceInvalid)
    assert.ok(run.distance <= -25 && run.distance > -26)
  }
  run.reset(true)
  for (let i = 0; i < 240; i++) run.step({ brake: 1 })
  assert.ok(run.raceInvalid, 'offline rules restored')
})

test('a contact-corrected crossing beyond one metre counts on every multiplayer track', () => {
  for (const { id } of tracks) {
    const track = layoutFor(id)
    const run = new TimeTrial(new Vehicle(CARS.find(c => c.id === 'f1')), track)
    run.reset(true, 1, true)
    const { car } = run
    car.reset(1.65, 1)
    car.speed = car.forwardSpeed = 105
    car.vz = -105
    run.road = track.locate(car.x, car.z)
    run.distance = run.road.s
    const rival = new Vehicle(CARS.find(c => c.id === 'raptor'))
    run.vehicleContacts = () => {
      rival.reset(car.x, car.z + (car.spec.length + rival.spec.length) / 2 - .5)
      rival.vz = -110
      assert.ok(resolveContact(car, rival))
    }
    run.step(gas)
    assert.ok(car.z < 0 && run.raceFinished && !run.raceInvalid, id)
    assert.equal(run.raceDistance, track.length)
  }
})

test('duels accept 1–99 laps and leave solo ghosts and continuous timing intact', () => {
  const run = trial()
  crossLine(run)
  const { best, ghost } = run
  assert.ok(Number.isFinite(best) && ghost.length)
  for (const laps of [0, 1.5, 100]) assert.throws(() => run.reset(true, laps), RangeError)
  run.reset(true, 99)
  for (let i = 0; i < 99; i++) crossLine(run)
  assert.ok(run.raceFinished)
  assert.equal(run.raceDistance, 99 * strip.length)
  assert.deepEqual(run.frames, [])
  assert.deepEqual(run.ghost, [])
  run.reset(false, 0)
  assert.equal(run.best, best)
  assert.deepEqual(run.ghost, ghost)
  assert.equal(run.records.read(false).count, 1)
  for (let i = 0; i < 4; i++) crossLine(run)
  assert.equal(run.raceFinished, false)
  assert.equal(run.records.read(false).count, 5)
})
