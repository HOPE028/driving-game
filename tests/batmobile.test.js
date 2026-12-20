import test from 'node:test'
import assert from 'node:assert/strict'
import { MotorAudio } from '../audio.js'
import { CARS } from '../cars.js'
import { Vehicle, engineTorque } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import * as circuit from '../layout.js'

const bat = CARS.find(c => c.id === 'batmobile')
const advance = (car, seconds, input = {}) => {
  for (let i = 0; i < Math.round(seconds / stepSize); i++) car.step(stepSize, input)
}

test('one tap from rest spins for two seconds, fires for eight and cools for 25', () => {
  const car = new Vehicle(bat)
  const run = new TimeTrial(car, circuit)
  assert.ok(car.fireRocket())
  for (let i = 0; i < Math.round(2 / stepSize); i++) {
    assert.equal(car.rocketBurn, 0)
    assert.equal(car.fireRocket(), false)
    run.step({})
  }
  assert.equal(car.speed, 0)
  assert.equal(car.rocketBurn, 8)
  run.step({})
  assert.ok(car.speed > 0)
  assert.equal(car.fireRocket(), false)
  advance(car, 8 - stepSize)
  assert.equal(car.rocketBurn, 0)
  assert.equal(car.rocketCooldown, 25)
  advance(car, 25 - stepSize)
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

test('the four-speed V8 reaches 266 km/h and the jet takes it to 290', () => {
  const car = new Vehicle(bat), gas = { throttle: 1 }
  const gears = new Set()
  for (let i = 0; i < 60 / stepSize; i++) {
    car.step(stepSize, gas)
    gears.add(car.gear)
    assert.ok(car.speed * 3.6 < 266)
  }
  assert.deepEqual([...gears], [1, 2, 3, 4])
  assert.ok(car.speed * 3.6 > 265)
  assert.ok(car.fireRocket())
  advance(car, 2, gas)
  assert.ok(car.speed * 3.6 < 266)
  advance(car, 5, gas)
  const boosted = car.speed
  assert.ok(boosted * 3.6 > 289 && boosted * 3.6 <= 290)
  assert.equal(car.gear, 4)
  assert.equal(car.limiterPhase, -1)
  assert.ok(car.rpm > 6400 && car.rpm < bat.redline)
  car.cancelRocket()
  advance(car, .5)
  assert.ok(car.speed < boosted && car.speed * 3.6 > 275)
  assert.ok(car.rpm < 6400)
  advance(car, 15, gas)
  assert.ok(Math.abs(car.speed * 3.6 - 266) < 1)
})

test('Year Two launches with a rear bias and settles to 25 percent front', () => {
  assert.equal(bat.massKg, 2100)
  assert.equal(engineTorque(bat, 3500), 900)
  assert.ok(Math.abs(engineTorque(bat, 5800) * 5800 * Math.PI / 30 / 745.7 - 650) < 1)
  for (const wet of [0, 1]) {
    const car = new Vehicle(bat)
    car.wetness = wet
    car.reset()
    advance(car, .35, { throttle: 1 })
    assert.equal(car.frontShare, .4)
    advance(car, 3.75, { throttle: 1 })
    if (!wet) assert.ok(Math.abs(car.speed * 3.6 - 100) < 2)
    assert.equal(car.gear, 2)
    assert.equal(car.frontShare, .25)
    assert.ok(car.speed > 22)
  }
})

test('kickdown waits for sustained demand and reverse stays below 56 km/h', () => {
  const car = new Vehicle(bat)
  car.gear = 4
  car.vz = -36
  advance(car, .1, { throttle: 1 })
  assert.equal(car.gear, 4)
  advance(car, .08, { throttle: 1 })
  assert.equal(car.gear, 3)
  car.reset()
  advance(car, 10, { brake: 1 })
  assert.equal(car.gear, -1)
  assert.ok(car.speed * 3.6 > 55 && car.speed * 3.6 <= 56)
})

test('short burns use less charge, warm restart spools faster and reset refills the tank', () => {
  const car = new Vehicle(bat)
  car.fireRocket()
  car.advanceRocket(2)
  car.advanceRocket(1)
  car.cancelRocket()
  assert.equal(car.rocketReserve, 39)
  car.advanceRocket(car.rocketCooldown)
  assert.ok(car.fireRocket())
  assert.equal(car.rocketSpool, .4)
  for (let i = 0; i < 5; i++) {
    car.advanceRocket(car.rocketSpool)
    assert.equal(car.rocketBurn, i === 4 ? 7 : 8)
    car.advanceRocket(car.rocketBurn)
    car.advanceRocket(car.rocketCooldown)
    assert.equal(car.fireRocket(), i < 4)
  }
  assert.equal(car.rocketReserve, 0)
  car.reset()
  assert.equal(car.rocketReserve, 40)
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
