import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { damageStage } from '../crash-damage.js'
import { layoutFor } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'

const track = layoutFor('tsukuba')
const nissan = CARS.find(s => s.id === 'r35')
const formula = CARS.find(s => s.id === 'f1')
const gas = { throttle: 1 }

function experiment(spec = nissan) {
  const trial = new TimeTrial(new Vehicle(spec), track)
  trial.setCrashSimulator(true)
  return trial
}

// Compare the fleet at equal mechanical wear. The Batmobile takes ten
// strikes per ordinary hit, even though each collision has the same impulse.
function equivalentImpact(trial, ...args) {
  const hits = trial.car.spec.id === 'batmobile' ? 10 : 1
  for (let i = 0; i < hits; i++) {
    if (!trial.impact(...args)) return false
  }
  return true
}

// Strike the specified bumper, side or wheel at 50 km/h.
function testImpact(trial, x, z) {
  const { spec } = trial.car
  const along = x ? spec.wheelbase : spec.length
  return equivalentImpact(trial, x * spec.width / 2, z * along / 2, 50 / 3.6, 'concrete', 0,
    { nx: x, nz: x ? 0 : z, wall: false, slide: 0 })
}

function drive(car, seconds, input = gas, grade = 0) {
  for (let i = 0; i < seconds / stepSize; i++) car.step(stepSize, input, 1, grade)
}

function condition({ parts, damage }) {
  return [damage, parts.engine, parts.rear, ...parts.tires, ...parts.sides, ...parts.mirrors]
}

test('nose damage advances from warning through limp power to failure only on subsequent impacts', () => {
  assert.deepEqual([0, .249, .25, .649, .65, .999, 1].map(damageStage), [0, 0, 1, 1, 2, 2, 3])
  const trial = experiment(), { car } = trial
  assert.ok(testImpact(trial, 0, -1))
  assert.equal(damageStage(car.parts.engine), 1)
  const warning = condition(car)
  drive(car, 10, {})
  assert.deepEqual(condition(car), warning)
  assert.ok(testImpact(trial, 0, -1))
  assert.equal(damageStage(car.parts.engine), 2)
  assert.equal(car.damage, car.parts.engine)
  const critical = condition(car)
  drive(car, 120)
  assert.deepEqual(condition(car), critical)
  assert.ok(car.speed > 1 && car.speed < 9 && car.z < -100)
  assert.ok(testImpact(trial, 0, -1))
  assert.equal(car.parts.engine, 1)
  drive(car, 5)
  assert.equal(car.rpm, 0)
  assert.equal(car.speed, 0)
  assert.ok(car.parts.disabled)
})

test('repeated hard frontal impacts defeat reverse and hybrid drive across the fleet', () => {
  for (const spec of CARS) {
    const trial = experiment(spec), { car } = trial
    const frontal = () => equivalentImpact(trial, 0, -spec.length / 2, 45, 'concrete', 0,
      { wall: true, nx: 0, nz: -1 })
    assert.ok(frontal())
    assert.ok(Math.abs(car.parts.engine - .8) < 1e-6, spec.id)
    assert.equal(damageStage(car.parts.engine), 2)
    drive(car, 2)
    assert.ok(car.speed > .1 && car.speed < 4, spec.id)
    assert.ok(frontal())
    drive(car, 10)
    assert.ok(car.parts.disabled && car.speed === 0, spec.id)
    assert.equal(car.shift(1), false)
    car.abs = car.tc = car.steeringAssist = false
    drive(car, 2, { brake: 1, steer: 1 }, .14)
    drive(car, 2, gas, -.14)
    assert.equal(car.speed, 0)
    assert.equal(car.motorForce, 0)
    car.reset()
    assert.equal(car.parts.worst, 0)
    assert.equal(car.parts.disabled, false)
    const healthy = new Vehicle(spec)
    healthy.abs = healthy.tc = healthy.steeringAssist = false
    drive(car, 2)
    drive(healthy, 2)
    assert.equal(car.speed, healthy.speed)
  }
})

test('a glancing scrape snaps only the exposed mirror and cannot disable the car', () => {
  for (const x of [-1, 1]) {
    const trial = experiment(), { car: { parts } } = trial
    const strike = speed => trial.impact(x * nissan.width / 2, 0, speed, 'rail', 30,
      { wall: true, nx: x, nz: 0, slide: 30 })
    assert.equal(strike(1.75), false)
    assert.equal(parts.worst, 0)
    assert.ok(strike(6))
    assert.deepEqual(parts.mirrors, x > 0 ? [0, 1] : [1, 0])
    assert.ok(Math.max(...parts.sides) < .25)
    assert.equal(parts.engine, 0)
    assert.equal(parts.rear, 0)
    assert.equal(parts.disabled, false)
  }
})

test('broadside damage pulls toward the affected tires and remains stable over distance', () => {
  for (const spec of [nissan, formula]) for (const x of [-1, 1]) {
    const trial = experiment(spec), { car } = trial, { parts } = car
    const wheel = x > 0 ? 0 : 1, side = 1 - wheel
    testImpact(trial, x, 0)
    const panel = parts.sides[side], tire = parts.tires[wheel]
    assert.equal(damageStage(panel), 1)
    assert.equal(damageStage(tire), 1)
    const initial = condition(car)
    drive(car, 3)
    assert.ok(car.x * x > .2 && car.yaw * x < 0)
    assert.ok(car.tireGrip(wheel, 1) < car.tireGrip(1 - wheel, 1))
    drive(car, 20)
    assert.deepEqual(condition(car), initial)
  }
})

test('each wheel well advances through three independent impact stages', () => {
  for (const spec of CARS) for (let i = 0; i < 4; i++) {
    const trial = experiment(spec), { parts } = trial.car
    for (let stage = 1; stage <= 3; stage++) {
      testImpact(trial, i % 2 ? -1 : 1, i < 2 ? -1 : 1)
      assert.equal(damageStage(parts.tires[i]), stage)
      assert.equal(parts.tires.filter(t => t > 0).length, 1)
      assert.equal(parts.engine, 0)
      assert.equal(parts.rear, 0)
      assert.equal(parts.disabled, false)
    }
  }
})

test('all cars can drive on any two flats without automatically losing the side panels', () => {
  for (const spec of CARS) for (const pair of [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]]) {
    const trial = experiment(spec), { car } = trial, { parts } = car
    for (const i of pair) for (let n = 0; n < 3; n++) {
      assert.ok(testImpact(trial, i % 2 ? -1 : 1, i < 2 ? -1 : 1))
    }
    assert.equal(parts.tires.filter(t => t === 1).length, 2)
    assert.ok(parts.sides.every(side => side < 1))
    assert.equal(parts.disabled, false)
    const before = condition(car)
    drive(car, 6)
    assert.ok(car.speed > 2 && car.speed < 14 && car.z < -5, spec.id + ' on ' + pair)
    assert.deepEqual(condition(car), before)
  }
})

test('crushing both sides does not shut off the engine', () => {
  const trial = experiment(), { car } = trial
  for (const x of [-1, 1]) for (let i = 0; i < 3; i++) assert.ok(testImpact(trial, x, 0))
  assert.deepEqual(car.parts.sides, [1, 1])
  assert.equal(car.parts.disabled, false)
  drive(car, 6)
  assert.ok(car.speed > 1)
})

test('a wreck rolling downhill keeps its momentum, then settles even with four blown tires', () => {
  const { car } = experiment(CARS.find(s => s.id === 'raptor'))
  car.parts.sides.fill(1)
  car.parts.tires.fill(1)
  car.parts.engine = 1
  car.abs = false
  car.vz = -12
  car.step(stepSize, gas, .6, -.18)
  assert.ok(car.speed > 11 && car.speed < 12)
  for (let i = 0; i < 12 / stepSize; i++) car.step(stepSize, gas, .6, -.18)
  assert.equal(car.speed, 0)
})

test('rear strikes damage the driveline and any rear or mid-mounted engine', () => {
  for (const spec of CARS) {
    const trial = experiment(spec), { parts } = trial.car
    testImpact(trial, 0, 1)
    assert.equal(parts.engine > 0, ['laferrari', 'aventador', 'countach', 'gt3rs', 'f1'].includes(spec.id))
    assert.equal(damageStage(parts.rear), 1)
    testImpact(trial, 0, 1)
    assert.equal(damageStage(parts.rear), 2)
    const critical = condition(trial.car)
    drive(trial.car, 20)
    assert.deepEqual(condition(trial.car), critical)
    assert.ok(trial.car.speed > .5)
    testImpact(trial, 0, 1)
    assert.ok(parts.disabled)
  }
})

test('solo and race trials share the selected damage rules and reset repairs all faults', () => {
  const trial = experiment(), { car } = trial
  testImpact(trial, 0, -1)
  trial.setCrashSimulator(false)
  assert.equal(car.damage, 0)
  assert.equal(car.parts, null)
  trial.setDamageEnabled(false)
  trial.setCrashSimulator(true)
  assert.equal(car.parts, null)
  trial.setDamageEnabled(true)
  for (const online of [true, false]) {
    trial.reset(true, 1, online)
    trial.setCrashSimulator(true)
    assert.equal(car.parts.worst, 0)
    trial.running = true
    trial.impact(0, -nissan.length / 2, 23, 'concrete', 0, { wall: true, nx: 0, nz: -1 })
    assert.equal(damageStage(car.parts.engine), 2)
    assert.equal(car.damage, car.parts.worst)
    assert.equal(trial.raceInvalid, false)
    trial.reset(true, 1, online)
    assert.equal(car.parts.worst, 0)
    trial.setCrashSimulator(false)
    assert.equal(car.parts, null)
  }
})

test('the wall solver damages the side or nose actually facing the rail', () => {
  const { x, z, right } = track.sample(60)
  for (const [yaw, side] of [[0, 1], [Math.PI, 0], [-Math.PI / 2, null]]) {
    const trial = experiment(), { car } = trial
    car.reset(x + right - .7, z, yaw)
    trial.road = track.locate(car.x, car.z)
    car.vx = 22
    trial.finishStep()
    assert.ok(car.vx < 0 && !trial.invalid)
    const { engine, mirrors, sides } = car.parts
    if (side === null) {
      assert.equal(damageStage(engine), 2)
      assert.equal(Math.max(...sides, ...mirrors), 0)
    } else {
      assert.equal(engine, 0)
      assert.equal(mirrors[side], 1)
      assert.equal(damageStage(sides[side]), 2)
      assert.equal(sides[1-side], 0)
    }
  }
})

test('holding the throttle against a wall after a crash does not count as another hit', () => {
  const { x, z, right } = track.sample(60)
  const trial = experiment(), { car } = trial
  car.reset(x + right - .7, z, -Math.PI / 2)
  trial.road = track.locate(car.x, car.z)
  car.vx = 20
  trial.finishStep()
  const initial = condition(car)
  assert.equal(damageStage(car.parts.engine), 2)
  // Start in sustained contact. A rebound followed by driving back
  // into the rail at speed would be a separate impact.
  car.vx = 0
  for (let i = 0; i < 10 / stepSize; i++) trial.step(gas)
  assert.deepEqual(condition(car), initial)
})
