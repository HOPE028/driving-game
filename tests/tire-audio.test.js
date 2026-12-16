import test from 'node:test'
import assert from 'node:assert/strict'
import { MotorAudio } from '../audio.js'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'

// Capture the two Web Audio gain targets, before the common mixer.
function gains(spec, input, ticks, launch = false) {
  const car = new Vehicle(spec)
  if (!launch) {
    car.vz = -25
    car.manual = true
    car.gear = 3
  }
  for (let i = 0; i < ticks; i++) car.step(1 / 120, input)
  const param = () => ({ setTargetAtTime(value) { this.value = value } })
  const audio = new MotorAudio()
  audio.scrub = { tone: { frequency: param() }, gain: param() }
  audio.squeal = { source: { playbackRate: param() }, gain: param() }
  audio.updateTires(car, ticks / 120, 1, car.speed / 70)
  return [audio.scrub.gain.value, audio.squeal.gain.value]
}

test('sustained cornering progressively raises tire hiss before squeal', () => {
  for (const spec of CARS) {
    const turn = steer => gains(spec, { throttle: .17, steer }, 180)
    const [moderate, first] = turn(.35)
    const [loaded, second] = turn(.55)
    assert.deepEqual(turn(.15), [0, 0])
    assert.ok(moderate > 0 && loaded > moderate && loaded < .065, spec.id)
    assert.deepEqual([first, second], [0, 0])
    assert.ok(Math.abs(turn(-.55)[0] - loaded) < 1e-9)
  }
})

test('straight acceleration and braking stay quiet until ABS, and slides retain full gain', () => {
  const spec = CARS[0]
  assert.deepEqual(gains(spec, { throttle: 1 }, 120, true), [0, 0])
  assert.deepEqual(gains(spec, { brake: .5 }, 72), [0, 0])
  const [abs, squeal] = gains(spec, { brake: 1 }, 72)
  assert.ok(abs > .06 && abs < .07)
  assert.equal(squeal, 0)
  assert.deepEqual(gains(spec, { steer: 1, handbrake: 1 }, 60), [.26, .155])
})
