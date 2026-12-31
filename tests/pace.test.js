import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { TimeTrial } from '../session.js'

// Keep the real drivetrain and clock, with a timing line every 120 metres.
const strip = {
  length: 120,
  locate(x, z) {
    const s = (-z % this.length + this.length) % this.length
    return { s, lateral: x, halfWidth: 5, barrier: 11, nx: 1, nz: 0, grip: 1 }
  },
}

function trial(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  return new TimeTrial(new Vehicle(CARS[0]), strip)
}

function drive(run, metres = strip.length) {
  const goal = (run.lap - 1) * strip.length + metres
  for (let i = 0; i < 1800 && run.raceDistance < goal; i++) run.step({ throttle: 1 })
  assert.ok(run.raceDistance >= goal)
}

test('sector times add up to the displayed lap and a flying lap beats the standing reference', t => {
  const run = trial(t), p = run.pace
  drive(run, 40)
  assert.deepEqual(p.current, [p.split.ms])
  assert.equal(p.split.sector, 1)
  assert.equal(p.split.delta, null)
  assert.equal(p.gap(run.distance, run.elapsed), null)
  drive(run, 80)
  assert.equal(p.current.length, 2)
  const firstTwo = [...p.current]
  drive(run)
  assert.equal(p.split.sector, 3)
  assert.deepEqual(p.current, [])
  assert.deepEqual(p.history[0].sectors, [...firstTwo, p.split.ms])
  assert.deepEqual(p.optimal, p.history[0].sectors)
  assert.equal(p.optimal.reduce((a,b) => a+b), Math.floor(run.lastLap * 1000))
  drive(run, 40)
  assert.ok(p.split.delta < 0)
  assert.ok(p.gap(run.distance, run.elapsed) < 0)
  drive(run)
  // A new best must still compare S3 with the outgoing reference.
  const [flying, standing] = p.history.map(row => row.sectors)
  assert.ok(Math.abs(p.previousReference(strip.length) - standing.reduce((a,b)=>a+b)/1000) < .002)
  assert.notEqual(p.reference,p.previousReference)
  assert.ok(Math.abs(p.split.delta - (flying[2] - standing[2]) / 1000) < .015)
  assert.deepEqual(p.optimal, flying.map((ms, i) => Math.min(ms, standing[i])))
  for (let i = 0; i < 4; i++) drive(run)
  assert.deepEqual(p.history.map(row => row.lap), [6, 5, 4, 3, 2])
})

test('restart clears splits and history while keeping only the matching solo reference', t => {
  const run = trial(t)
  drive(run)
  const first = run.pace.history[0].sectors[0] / 1000
  run.reset()
  assert.deepEqual(run.pace.history, [])
  assert.deepEqual(run.pace.optimal, [])
  assert.equal(run.pace.split, null)
  assert.equal(run.pace.gap(4, 1), null)
  assert.ok(Math.abs(run.pace.gap(40, first + 1) - 1) < .015)
  run.car.wetness = 1
  run.reset()
  assert.equal(run.pace.gap(40, first), null)
  run.car.wetness = 0
  run.reset(true, 1)
  drive(run)
  assert.equal(run.pace, null)
  run.reset()
  assert.ok(run.pace.gap(40, first + 1) > .98)
})

test('a wrong-way lap leaves no sector bests or reference for the next lap', t => {
  const run = trial(t)
  for (let i = 0; i < 240; i++) run.step({ brake: 1 })
  assert.ok(run.invalid)
  drive(run)
  assert.equal(run.pace.history[0].sectors, null)
  assert.equal(run.pace.previousReference, null)
  assert.deepEqual(run.pace.optimal, [])
  assert.deepEqual(run.pace.current, [])
  assert.equal(run.pace.gap(40, 2), null)
  drive(run)
  assert.equal(run.pace.history[0].lap, 2)
  assert.deepEqual(run.pace.optimal, run.pace.history[0].sectors)
})
