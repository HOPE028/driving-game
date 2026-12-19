import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import * as circuit from '../layout.js'

const spec = CARS.find(c => c.id === 'r35')
const gas = { throttle: 1 }

// Keep test laps independent of the host's local storage.
function useStorage(t) {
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
}

function advance(run, ticks, input) {
  for (let tick = 0; tick < ticks; tick++) run.step(input)
}

test('a handbrake slide follows the first right-hander through recovery', () => {
  const car = new Vehicle(spec)
  const run = new TimeTrial(car, circuit)
  // Hold the turn, then lift briefly to end the powered slide before
  // accelerating again. Holding both keys now sustains the drift.
  car.z = -212
  car.vz = -85 / 3.6
  car.gear = 2
  run.road = circuit.locate(0, car.z)
  run.distance = run.road.s
  for (let tick = 0; tick < 4 / stepSize; tick++) {
    const t = tick * stepSize
    run.step({ throttle: +(t < 1.6 || t >= 2), steer: -1, handbrake: +(t < 1.5) })
    assert.ok(Math.abs(run.road.lateral) + spec.width / 2 < run.road.halfWidth)
    if (tick === 1 / stepSize) assert.ok(car.drifting)
  }
  assert.ok(run.distance > 280 && car.vx > 19)
  assert.ok(!run.invalid && !car.drifting && car.damage === 0)
})

test('sustained throttle against either wall resolves the impact without tunnelling', () => {
  for (const side of [-1, 1]) {
    let hits = 0
    const car = new Vehicle(spec)
    const run = new TimeTrial(car, circuit, () => hits++)
    car.yaw = -side * Math.PI / 2
    car.vx = side * 40
    for (let tick = 0; tick < 10 / stepSize; tick++) {
      const before = hits
      run.step(gas)
      const road = circuit.locate(car.x, car.z, run.road.index)
      assert.ok(Math.abs(road.lateral) + spec.length / 2 <= road.barrier + 0.1)
      assert.ok(Math.abs(road.lateral - run.road.lateral) < 1e-6)
      assert.ok(Math.abs(car.speed - Math.hypot(car.vx, car.vz)) < 1e-6)
      assert.ok(Math.abs(car.forwardSpeed - side * car.vx) < 1e-6)
      if (hits > before) assert.ok(side * car.vx < 0)
    }
    assert.ok(hits >= 1 && car.damage > 0.5 && car.damage <= 1)
    run.reset()
    assert.equal(car.damage, 0)
    assert.equal(car.speed, 0)
  }
})

test('a glancing front impact turns the nose away from the struck barrier', () => {
  for (const side of [-1, 1]) {
    const car = new Vehicle(spec)
    const run = new TimeTrial(car, circuit)
    car.yaw = -side * 0.42
    car.vx = -40 * Math.sin(car.yaw)
    car.vz = -40 * Math.cos(car.yaw)
    for (let i = 0; i < 120 && !car.damage; i++) run.step(gas)
    assert.ok(car.damage > 0)
    assert.ok(side * car.yawRate > 0)
    assert.ok(side * car.vx < 0 && car.vz < 0)
  }
})

test('steering away from a sustained wall scrape releases the car on either side', () => {
  const p = circuit.sample(1300)
  for (const side of [-1, 1]) {
    let hits = 0
    const car = new Vehicle(spec)
    const run = new TimeTrial(car, circuit, () => hits++)
    car.reset(p.x + side * 7 * p.nx, p.z + side * 7 * p.nz, p.yaw - side * Math.PI / 3)
    run.road = circuit.locate(car.x, car.z)
    advance(run, 4 / stepSize, gas)
    assert.ok(hits > 0 && car.damage > 0)
    const damage = car.damage
    advance(run, 3 / stepSize, { ...gas, steer: side })
    assert.equal(car.damage, damage)
    assert.ok(car.forwardSpeed > 5)
    assert.ok(run.road.barrier - Math.abs(run.road.lateral) > spec.length / 2 + 1)
  }
})

test('a narrowing runoff deflects a car travelling parallel to the straight', () => {
  const p = circuit.sample(1300)
  const car = new Vehicle(spec)
  const run = new TimeTrial(car, circuit)
  car.reset(p.x + 10 * p.nx, p.z + 10 * p.nz, p.yaw)
  run.road = circuit.locate(car.x, car.z)
  car.gear = 3
  car.vx = p.nz * 120 / 3.6
  car.vz = -p.nx * 120 / 3.6
  advance(run, 2 / stepSize, gas)
  assert.ok(car.damage > 0 && car.damage < .1)
  assert.ok(car.vx * p.nx + car.vz * p.nz < -1)
  assert.ok(run.road.lateral < 8)
  assert.ok(car.speed * 3.6 > 120)
})

test('reversing past the grid and driving back over it cannot score a lap', t => {
  useStorage(t)
  const run = new TimeTrial(new Vehicle(spec), circuit)
  advance(run, 240, { brake: 1 })
  assert.ok(run.distance < -2 && run.wrong)
  assert.ok(run.road.s > circuit.length - 10)
  advance(run, 210, gas)
  assert.ok(run.distance > 0 && run.distance < 10 && !run.wrong)
  assert.equal(run.lap, 1)
  assert.equal(run.best, Infinity)
  assert.equal(run.ghost.length, 0)
})

// Repeat timing lines on a straight so replay can be compared against an
// uninterrupted trajectory. The full circuit is exercised in lap.test.js.
const strip = {
  length: 120,
  locate(x, z) {
    const s = ((-z % this.length) + this.length) % this.length
    return { s, lateral: x, halfWidth: 5, barrier: 11, nx: 1, nz: 0, grip: 1 }
  },
}

test('a saved ghost interpolates through the final partial sample and is weather-specific', t => {
  useStorage(t)
  // Place the line between samples even when drivetrain tuning changes
  // how far the car travels in a given number of ticks.
  const reference = new Vehicle(spec)
  const targetTick = 54 * 12 + 6
  for (let i = 0; i < targetTick; i++) reference.step(stepSize, gas)
  const course = { ...strip, length: -reference.z - reference.speed * stepSize / 2 }
  const run = new TimeTrial(new Vehicle(spec), course)
  const z = [0]
  for (let i = 0; i < 1200 && run.lap === 1; i++) {
    run.step(gas)
    z.push(run.car.z)
  }
  const finishTick = z.length - 1
  assert.equal(run.lap, 2)
  assert.equal(finishTick, targetTick)
  assert.notEqual(finishTick % 12, 0)
  const retry = new TimeTrial(new Vehicle(spec), course)
  assert.equal(retry.best, finishTick * stepSize)
  const ghost = {}
  assert.equal(retry.replay(ghost), false)
  for (let tick = 1; tick <= finishTick; tick++) {
    retry.step({ throttle: 0.2 })
    assert.equal(retry.replay(ghost), true)
    // Linear interpolation of samples at 10 Hz plus centimetre rounding.
    assert.ok(Math.abs(ghost.z - z[tick]) < 0.025)
  }
  assert.ok(Math.abs(ghost.z - z[finishTick]) < 0.006)
  retry.step(gas)
  assert.equal(retry.replay(ghost), false)
  retry.car.wetness = 1
  retry.reset()
  assert.equal(retry.best, Infinity)
  assert.equal(retry.ghost.length, 0)
})

function finishLap(run) {
  const lap = run.lap
  for (let i = 0; i < 1200 && run.lap === lap; i++) run.step(gas)
  assert.equal(run.lap, lap + 1)
}

test('a forward lap with all four tires off track saves its time and ghost through a reset', t => {
  useStorage(t)
  const run = new TimeTrial(new Vehicle(spec), strip)
  run.car.x = 7
  advance(run, 120, gas)
  assert.ok(run.car.tireContacts.every(p => p.lateral > p.halfWidth))
  assert.equal(run.invalid, false)
  run.car.x = 0
  finishLap(run)
  const { best, ghost } = run
  assert.ok(Number.isFinite(best) && ghost.length > 0)
  run.reset()
  assert.equal(run.best, best)
  assert.deepEqual(run.ghost, ghost)
  assert.equal(run.records.read(false).count, 1)
})

test('a brief rollback leaves the lap eligible', t => {
  useStorage(t)
  const run = new TimeTrial(new Vehicle(spec), strip)
  advance(run, 150, { brake: 1 })
  assert.ok(run.distance < 0 && run.distance > -3)
  finishLap(run)
  assert.ok(Number.isFinite(run.best))
})

test('backtracking three metres disqualifies only the current lap', t => {
  useStorage(t)
  const run = new TimeTrial(new Vehicle(spec), strip)
  advance(run, 240, { brake: 1 })
  assert.ok(run.distance < -3 && run.invalid)
  finishLap(run)
  assert.equal(run.invalid, false)
  assert.equal(run.best, Infinity)
  assert.equal(run.ghost.length, 0)
  assert.equal(run.records.read(false).count, 0)
  finishLap(run)
  assert.equal(run.records.read(false).count, 1)
  assert.ok(Number.isFinite(run.best) && run.ghost.length > 0)
})

test('driving the wrong way in a forward gear also disqualifies a lap', t => {
  useStorage(t)
  const run = new TimeTrial(new Vehicle(spec), strip)
  run.car.yaw = Math.PI
  advance(run, 120, gas)
  assert.ok(run.car.gear > 0 && run.distance < -3)
  assert.ok(run.wrong && run.invalid)
})

function placeOnStraight(model, s, offset, wetness = 0) {
  const car = new Vehicle(model), trial = new TimeTrial(car, circuit)
  const p = circuit.sample(s)
  car.wetness = wetness
  car.reset(p.x + offset * p.nx, p.z + offset * p.nz, p.yaw)
  trial.road = circuit.locate(car.x, car.z)
  trial.sampleTires()
  return { car, trial, p }
}

for (const model of CARS) test(model.id + ' turns more sharply on gravel than on grass and less sharply than on asphalt', () => {
  function turn(s, offset, surface) {
    const { car, trial, p } = placeOnStraight(model, s, offset)
    car.speed = car.forwardSpeed = 68 / 3.6
    car.vx = -car.speed * Math.sin(p.yaw)
    car.vz = -car.speed * Math.cos(p.yaw)
    car.gear = 2
    car.rpm = car.roadRpm(2)
    let spin = 0
    for (let i = 0; i < 102; i++) {
      trial.step({ ...gas, steer: -1 })
      assert.ok(car.tireContacts.every(t => (t?.surface ?? 'asphalt') === surface))
      spin = Math.max(spin, car.wheelspin)
    }
    const course = Math.atan2(car.vx * p.nx + car.vz * p.nz, car.vx * p.nz - car.vz * p.nx)
    return { angle: Math.abs(car.driftAngle), course, spin }
  }
  const road = turn(1400, -3.5, 'asphalt')
  const grass = turn(1400, -10.5, 'grass')
  // The long, high-grip single-seater reaches the kerb from -10.5 m.
  const sand = turn(1684, model.openWheel ? -11.25 : -10.5, 'gravel')
  assert.ok(sand.angle > road.angle + .01 && grass.angle > sand.angle + .02)
  assert.ok(sand.course > road.course * .60 && sand.course < road.course * .85)
  assert.ok(sand.course > grass.course * 1.3 && grass.course > 0)
  assert.ok(sand.spin > road.spin && grass.spin > sand.spin)
})

for (const model of CARS) test(model.id + ' can pull out of the Tsukuba gravel trap from rest', () => {
  for (const wetness of [0, 1]) for (const tc of [true, false]) {
    const { car, trial } = placeOnStraight(model, 1688, -10.5, wetness)
    car.tc = tc
    assert.ok(car.tireContacts.every(p => p?.surface === 'gravel'))
    // Hold a moderate right turn across the grass strip and onto the straight.
    const deadline = !wetness && tc ? 3 : 4.5
    for (let tick = 0; tick < deadline / stepSize && car.surfaceGrip < 1; tick++) {
      trial.step({ ...gas, steer: -.35 })
    }
    assert.equal(car.surfaceGrip, 1, `wetness=${wetness}, tc=${tc}`)
    assert.ok(car.forwardSpeed * 3.6 > 30 && Math.abs(car.driftAngle) < .15)
    assert.equal(car.damage, 0)
    assert.equal(trial.invalid, false)
  }
})

test('grip and kerb response follow the individual tire contacts at the edge', () => {
  const car = new Vehicle(spec), trial = new TimeTrial(car, circuit)
  const materials = () => car.tireContacts.map(p => p?.surface)
  function probe(s, lateral, angle = 0) {
    const p = circuit.sample(s)
    car.reset(p.x + lateral * p.nx, p.z + lateral * p.nz, p.yaw + angle)
    trial.road = circuit.locate(car.x, car.z)
    trial.step(gas)
  }
  probe(1400, 5)
  assert.equal(car.surfaceGrip, (1 + circuit.runoffGrip.grass) / 2)
  assert.equal(car.kerbLoad, 0)
  assert.deepEqual(materials(), ['grass', 'asphalt', 'grass', 'asphalt'])
  probe(879, -5.73, .035)
  assert.equal(car.kerbLoad, .25)
  assert.deepEqual(materials(), ['asphalt', 'kerb', 'asphalt', 'asphalt'])
  probe(263, 6.5)
  assert.equal(car.kerbLoad, .5)
  assert.deepEqual(materials(), ['kerb', 'asphalt', 'kerb', 'asphalt'])
  assert.notEqual(car.tireContacts[0].index, car.tireContacts[2].index)
  probe(263, -13)
  assert.equal(car.surfaceGrip, circuit.runoffGrip.gravel)
  assert.equal(car.kerbLoad, 0)
  assert.deepEqual(materials(), Array(4).fill('gravel'))
  probe(1690, -7.15)
  assert.deepEqual(materials(), ['grass', 'gravel', 'grass', 'gravel'])
  // Rejoin on the fast path without resetting the car or its contacts.
  const p = circuit.sample(1690)
  car.x = p.x
  car.z = p.z
  trial.road = circuit.locate(car.x, car.z)
  trial.step(gas)
  assert.equal(car.surfaceGrip, 1)
  assert.deepEqual(car.tireContacts, Array(4).fill(null))
  probe(263, 6.5)
  trial.reset()
  assert.deepEqual(car.tireContacts, Array(4).fill(null))
})
