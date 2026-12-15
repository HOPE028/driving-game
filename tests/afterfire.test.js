import test from 'node:test'
import assert from 'node:assert/strict'
import { Afterfire } from '../afterfire.js'
import { Vehicle } from '../physics.js'
import { CARS } from '../cars.js'

function rolling(kph, gear = 3) {
  const car = new Vehicle(CARS.find(s => s.id === 'r35'))
  const fire = new Afterfire()
  car.onDownshift = rpm => fire.downshift(car, rpm)
  car.speed = car.forwardSpeed = kph / 3.6
  car.vz = -car.speed
  car.gear = gear
  car.rpm = car.roadRpm(gear)
  return { car, fire }
}

function pulses(fire, hz = 60) {
  const hits = []
  for (let i = 1; i <= hz; i++) {
    const power = fire.update(1 / hz)
    if (power) {
      assert.equal(fire.age, 0)
      assert.equal(fire.power, power)
      hits.push({time:i / hz, power})
    }
  }
  return hits
}

test('high-RPM downshifts produce a paired burst across frame rates', () => {
  for (const hz of [30, 60, 120]) {
    const { car, fire } = rolling(135)
    car.shift(-1)
    car.shift(-1)
    const hits = pulses(fire, hz)
    assert.equal(hits.length, 2)
    assert.ok(hits[0].power > .9 && hits[0].power <= 1)
    assert.ok(hits[1].power > 0 && hits[1].power < hits[0].power)
    assert.ok(hits[0].time <= .07)
    const delay = hits[1].time - hits[0].time
    assert.ok(delay >= .1 && delay <= .17)
  }
})

test('modest automatic downshifts give a smaller single pop', () => {
  const { car, fire } = rolling(64)
  car.step(1 / 120, {brake:1})
  assert.equal(car.gear, 2)
  const hits = pulses(fire)
  assert.equal(hits.length, 1)
  assert.ok(hits[0].power < .7)
})

test('no exhaust flashes from upshifts, rejected shifts, reverse or low revs', () => {
  for (const [speed, gear, direction] of [[130,3,1], [110,1,-1], [0,-1,-1], [15,2,-1]]) {
    const { car, fire } = rolling(speed, gear)
    car.shift(direction)
    assert.deepEqual(pulses(fire), [])
  }
})

test('reset clears a pending follow-up and driving time controls the delay', () => {
  const { car, fire } = rolling(140)
  car.shift(-1)
  assert.equal(fire.update(0), 0)
  assert.ok(fire.update(.05) > 0)
  fire.reset()
  assert.equal(fire.power, 0)
  assert.deepEqual(pulses(fire), [])
})
