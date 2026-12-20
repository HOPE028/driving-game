import test from 'node:test'
import assert from 'node:assert/strict'
import { MotorAudio } from '../audio.js'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import * as circuit from '../layout.js'

const bat = CARS.find(c => c.id === 'batmobile')
const advance = (car, seconds, input = {}) => {
  for (let i = 0; i < Math.round(seconds / stepSize); i++) car.step(stepSize, input)
}

test('one tap from rest spins for two seconds, fires for four and recharges for eight', () => {
  const car = new Vehicle(bat)
  const run = new TimeTrial(car, circuit)
  assert.ok(car.fireRocket())
  for (let i = 0; i < Math.round(2 / stepSize); i++) {
    assert.equal(car.rocketBurn, 0)
    assert.equal(car.fireRocket(), false)
    run.step({})
  }
  assert.equal(car.speed, 0)
  assert.equal(car.rocketBurn, 4)
  run.step({})
  assert.ok(car.speed > 0)
  assert.equal(car.fireRocket(), false)
  advance(car, 4 - stepSize)
  assert.equal(car.rocketBurn, 0)
  assert.equal(car.rocketCooldown, 8)
  advance(car, 8 - stepSize)
  assert.equal(car.fireRocket(), false)
  advance(car, stepSize)
  assert.ok(car.fireRocket())
})

test('brakes, manual cutoff and reset cannot leave a pending ignition', () => {
  for (const seconds of [1, 3]) {
    for (const stop of [
      car => car.step(stepSize, { brake: 1 }),
      car => car.step(stepSize, { handbrake: 1 }),
      car => car.cancelRocket(),
      car => car.reset(),
    ]) {
      const car = new Vehicle(bat)
      assert.ok(car.fireRocket())
      advance(car, seconds)
      stop(car)
      advance(car, 2)
      assert.equal(car.rocketSpool, 0)
      assert.equal(car.rocketBurn, 0)
    }
  }
  for (const state of [{ gear: -1 }, { braking: true }, { overturned: true }, { parts: { disabled: true } }]) {
    assert.equal(Object.assign(new Vehicle(bat), state).fireRocket(), false)
  }
  for (const spec of CARS) if (spec !== bat) assert.equal(new Vehicle(spec).fireRocket(), false)
})

test('the four-speed V8 reaches 250 km/h and the jet alone takes it to 400', () => {
  const car = new Vehicle(bat), gas = { throttle: 1 }
  const gears = new Set()
  for (let i = 0; i < 20 / stepSize; i++) {
    car.step(stepSize, gas)
    gears.add(car.gear)
    assert.ok(car.speed * 3.6 < 251)
  }
  assert.deepEqual([...gears], [1, 2, 3, 4])
  assert.ok(car.speed * 3.6 > 249)
  assert.ok(car.fireRocket())
  advance(car, 2, gas)
  assert.ok(car.speed * 3.6 < 251)
  advance(car, 3, gas)
  const boosted = car.speed
  assert.ok(boosted * 3.6 > 399 && boosted * 3.6 <= 400)
  assert.equal(car.gear, 4)
  assert.equal(car.limiterPhase, -1)
  assert.ok(Math.abs(car.rpm - bat.powerRpm) < 1)
  car.cancelRocket()
  advance(car, .5)
  assert.ok(car.speed < boosted && car.speed * 3.6 > 370)
  assert.ok(car.rpm < bat.powerRpm / 2)
  advance(car, 15, gas)
  assert.ok(Math.abs(car.speed * 3.6 - 250) < 1)
})

test('turbine pitch rises before ignition, roar follows thrust and fades on cutoff', () => {
  const audio = new MotorAudio(), car = new Vehicle(bat)
  const param = () => ({ value: 0, setTargetAtTime(v) { this.value = v } })
  const voice = () => ({ gain: param(), source: { frequency: param() }, tone: { frequency: param() } })
  const ignition = []
  audio.burst = (...args) => ignition.push(args)
  audio.createJet = () => ({
    turbine: voice(), blades: voice(), rumble: voice(), roar: voice(), air: voice(), bass: voice(),
  })
  car.fireRocket()
  audio.updateJet(car, 0, 1)
  const { turbine, roar } = audio.jet
  const initial = turbine.source.frequency.value
  assert.ok(turbine.gain.value > 0)
  advance(car, 1.9)
  audio.updateJet(car, 1.9, 1)
  assert.ok(turbine.source.frequency.value > initial)
  assert.equal(roar.gain.value, 0)
  assert.equal(ignition.length, 0)
  advance(car, .1)
  audio.updateJet(car, 2, 1)
  assert.ok(roar.gain.value > 0)
  audio.updateJet(car, 2.01, 1)
  assert.equal(ignition.length, 2)
  car.cancelRocket()
  audio.updateJet(car, 2.1, 1)
  for (const v of Object.values(audio.jet)) assert.equal(v.gain.value, 0)
})
