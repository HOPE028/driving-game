import test from 'node:test'
import assert from 'node:assert/strict'
import { MotorAudio } from '../audio.js'
import { JetScore } from '../jet-score.js'
import { CARS } from '../cars.js'
import { Vehicle, engineTorque } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import * as circuit from '../layout.js'

const bat = CARS.find(c => c.id === 'batmobile')
const advance = (car, seconds, input = {}) => {
  for (let i = 0; i < Math.round(seconds / stepSize); i++) car.step(stepSize, input)
}

test('one tap from rest spins for two seconds, fires for fifteen and cools for ten', () => {
  const car = new Vehicle(bat)
  const run = new TimeTrial(car, circuit)
  assert.ok(car.fireRocket())
  for (let i = 0; i < Math.round(2 / stepSize); i++) {
    assert.equal(car.rocketBurn, 0)
    assert.equal(car.fireRocket(), false)
    run.step({})
  }
  assert.equal(car.speed, 0)
  assert.equal(car.rocketBurn, 15)
  run.step({})
  assert.ok(car.speed > 0)
  assert.equal(car.fireRocket(), false)
  advance(car, 15 - 2 * stepSize)
  assert.ok(car.rocketBurn > 0)
  advance(car, stepSize)
  assert.equal(car.rocketBurn, 0)
  assert.equal(car.rocketCooldown, 10)
  advance(car, 10 - stepSize)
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

test('the supercharged V8 delivers its torque as soon as the throttle opens', () => {
  assert.equal(bat.engine, '6.2L supercharged V8')
  const car = new Vehicle(bat)
  car.manual = true
  car.gear = 3
  car.rpm = 3500
  car.speed = car.forwardSpeed = car.rpm / car.rpmPerMps(car.gear)
  car.throttle = 1
  const gearing = bat.gearRatios[car.gear - 1] * bat.finalDrive / bat.wheelRadius
  const force = engineTorque(bat, car.rpm) * bat.drivetrainEfficiency * gearing
  assert.ok(Math.abs(car.drivetrain(stepSize, 1, 0, 0) - force) < .01)
})

test('Year Two launches with a rear bias and settles to 25 percent front', () => {
  assert.equal(bat.massKg, 2100)
  assert.equal(engineTorque(bat, 3500), 1250)
  assert.ok(Math.abs(engineTorque(bat, 5800) * 5800 * Math.PI / 30 / 745.7 - 900) < 1)
  for (const wet of [0, 1]) {
    const car = new Vehicle(bat)
    car.wetness = wet
    car.reset()
    advance(car, .35, { throttle: 1 })
    assert.equal(car.frontShare, .4)
    advance(car, wet ? 3.15 : 2.35, { throttle: 1 })
    assert.ok(Math.abs(car.speed * 3.6 - 100) < 3)
    assert.equal(car.gear, 2)
    if (wet) assert.ok(car.frontShare > .25 && car.frontShare <= .4)
    advance(car, 2.5, { throttle: 1 })
    assert.equal(car.frontShare, .25)
  }
})

test('a single cold jet launch reaches 290 on a straight even with no gas', () => {
  const v8 = new Vehicle(bat), gas = { throttle: 1 }
  advance(v8, 2, gas)
  for (const throttle of [0, 1]) {
    const car = new Vehicle(bat)
    assert.ok(car.fireRocket())
    advance(car, 2, { throttle })
    assert.equal(car.speed, throttle ? v8.speed : 0)
    advance(car, throttle ? 3 : 6, { throttle })
    assert.ok(car.rocketBurn > 0)
    assert.equal(Math.round(car.speed * 3.6), 290)
    assert.ok(car.speed * 3.6 <= 290)
  }
  advance(v8, 6, gas)
  assert.ok(v8.speed * 3.6 > 200)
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

test('short burns cool faster and a fresh burst is always available after recharge', () => {
  const car = new Vehicle(bat)
  car.fireRocket()
  car.advanceRocket(2)
  car.advanceRocket(3)
  car.cancelRocket()
  assert.equal(car.rocketCooldown, 2)
  car.advanceRocket(car.rocketCooldown)
  assert.ok(car.fireRocket())
  assert.equal(car.rocketSpool, .4)
  for (let i = 0; i < 6; i++) {
    car.advanceRocket(car.rocketSpool)
    assert.equal(car.rocketBurn, 15)
    car.advanceRocket(car.rocketBurn)
    assert.equal(car.rocketCooldown, 10)
    car.advanceRocket(car.rocketCooldown)
    assert.ok(car.fireRocket())
    assert.equal(car.rocketSpool, 2)
  }
})

test('a missing score stays silent and retries on the next spin-up', async t => {
  const requests = t.mock.method(globalThis, 'fetch', async () => ({ ok: false }))
  const score = new JetScore()
  const loading = score.prepare()
  assert.equal(score.prepare(), loading)
  await loading
  score.play(2, 0)
  assert.equal(score.cue, undefined)
  await score.prepare()
  assert.equal(requests.mock.callCount(), 2)
})

test('turbine pitch rises before ignition, roar follows thrust and fades on cutoff', () => {
  const audio = new MotorAudio(), car = new Vehicle(bat)
  assert.equal(audio.dramaticMode, true)
  const score = []
  audio.score = {
    prepare() { score.push('prepare') },
    play(t, age) { score.push(['play', age]) },
    stop(t, fade) { score.push(['stop', fade]) },
  }
  const param = () => ({ value: 0, setTargetAtTime(v) { this.value = v } })
  const voice = () => ({ gain: param(), source: { frequency: param(), playbackRate: param() }, tone: { frequency: param() } })
  const ignition = []
  audio.burst = (...args) => ignition.push(args)
  audio.createJet = () => ({
    turbine: voice(), blades: voice(), fan: voice(), rumble: voice(), roar: voice(), air: voice(), bass: voice(),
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
  assert.deepEqual(score, ['prepare'])
  advance(car, .1)
  audio.updateJet(car, 2, 1)
  assert.deepEqual(score.at(-1), ['play', 0])
  assert.ok(roar.gain.value > 0)
  audio.updateJet(car, 2.01, 1)
  const ignitionHz = turbine.source.frequency.value
  advance(car, 12)
  audio.updateJet(car, 14, 1)
  assert.ok(turbine.source.frequency.value > ignitionHz)
  assert.ok(roar.gain.value > 0)
  assert.ok(audio.jet.fan.gain.value > 0)
  assert.equal(ignition.length, 2)
  car.cancelRocket()
  audio.updateJet(car, 14.1, 1)
  assert.deepEqual(score.at(-1), ['stop', true])
  for (const v of Object.values(audio.jet)) assert.equal(v.gain.value, 0)
})
