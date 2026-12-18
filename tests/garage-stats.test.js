import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { garageStats } from '../garage-stats.js'

const metrics = {
  power: 'horsepower', torque: 'torqueNm', top: 'topSpeedKph',
  handling: 'tireMu', braking: 'brakeMu',
}

test('every garage bar is proportional to its own fleet leader', () => {
  for (const [id, key] of Object.entries(metrics)) {
    const best = Math.max(...CARS.map(car => car[key]))
    for (const car of CARS) {
      const { percent, value } = garageStats(car)[id]
      assert.ok(percent > 0 && percent <= 100, car.id + ' ' + key)
      assert.ok(Math.abs(percent / 100 - car[key] / best) < 1e-12)
      if (id === 'handling' || id === 'braking') assert.equal(value, Math.round(percent))
    }
  }
})

test('the three original specifications keep their display labels', () => {
  for (const car of CARS) {
    const stats = garageStats(car)
    assert.equal(stats.power.value, car.horsepower)
    assert.equal(stats.torque.value, car.torqueLabel ?? car.torqueNm)
    assert.equal(stats.top.value, car.topSpeedLabel ?? car.topSpeedKph)
  }
})

test('adding a new leader rescales only the affected rows, including for existing cars', () => {
  const car = CARS[0]
  const before = garageStats(car)
  for (const [id, key] of Object.entries(metrics)) {
    const leader = { ...car, [key]: 2 * Math.max(...CARS.map(spec => spec[key])) }
    const fleet = [...CARS, leader]
    const after = garageStats(car, fleet)
    assert.equal(garageStats(leader, fleet)[id].percent, 100)
    assert.equal(after[id].percent, before[id].percent / 2)
    for (const other of Object.keys(metrics)) {
      if (other !== id) assert.deepEqual(after[other], before[other])
    }
  }
})
