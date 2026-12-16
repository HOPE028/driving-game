import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { stepSize as dt } from '../session.js'
import { TirePlume, capacity } from '../tire-plume.js'

test.beforeEach(t => {
  const random = Math.random
  let seed = 35
  Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
  t.after(() => { Math.random = random })
})

const sand = { surface: 'gravel', grip: .46 }
function rolling(kph) {
  const car = new Vehicle(CARS.find(spec => spec.id === 'r35'))
  const plume = new TirePlume()
  car.speed = car.forwardSpeed = kph / 3.6
  car.vz = -car.speed
  car.gear = 2
  car.rpm = car.roadRpm(2)
  function advance(seconds, input) {
    for (let i = 0; i < seconds / dt; i++) {
      if (input) car.step(dt, input)
      else car.z += car.vz * dt // Hold speed constant for surface comparisons.
      plume.step(car, dt)
    }
    return plume.particles.slice(0, plume.count)
  }
  return { car, plume, advance }
}

test('only the tire entering sand throws dust and grit, which settle at different rates', () => {
  const { car, advance } = rolling(54)
  assert.equal(advance(.5).length, 0)
  car.tireContacts[1] = sand // Front left
  const first = advance(dt)
  assert.deepEqual(new Set(first.map(p => p.kind)), new Set(['sand', 'grain']))
  assert.ok(first.every(p => p.x < car.x && p.z < car.z))
  advance(.5)
  car.tireContacts[1] = null
  const lingering = advance(1)
  assert.ok(lingering.length && lingering.every(p => p.kind === 'sand' && p.z > car.z && p.age >= .99))
  assert.equal(advance(5).length, 0)
})

test('faster sand passes produce larger and longer-lived trails', () => {
  const runs = [18, 54, 97].map(kph => {
    const { car, advance } = rolling(kph)
    car.tireContacts.fill(sand)
    // Compare the main body of each plume, excluding nearly faded particles.
    const dust = advance(5).filter(p => p.kind === 'sand' && p.age < .7 * p.life)
    const mean = f => dust.reduce((sum, p) => sum + f(p), 0) / dust.length
    return {
      count: dust.length, lifetime: mean(p => p.life), height: mean(p => p.y),
      spread: mean(p => Math.abs(p.x)), distance: mean(p => p.z - car.z)
    }
  })
  for (const key of Object.keys(runs[0])) {
    assert.ok(runs[0][key] < runs[1][key] && runs[1][key] < runs[2][key], key)
  }
})

test('handbrake slides make lingering smoke in the dry and spray in the wet', () => {
  for (const wet of [0, 1]) {
    const { car, advance } = rolling(85)
    car.wetness = wet
    const slide = advance(.5, { throttle: 1, handbrake: 1, steer: 1 })
    assert.ok(car.drifting && slide.length > 0)
    assert.ok(slide.every(p => p.kind === (wet ? 'mist' : 'smoke')))
    car.reset()
    assert.equal(advance(1.5).length > 0, !wet)
  }
})

test('sustained four-wheel spray reuses the fixed pool and reset clears the wake', () => {
  const { car, plume, advance } = rolling(200)
  const pool = new Set(plume.particles)
  car.tireContacts.fill(sand)
  car.wheelspin = 12
  const live = advance(10)
  assert.ok(live.length <= capacity && live.some(p => p.age < .05))
  assert.ok(live.every(p => pool.has(p) && p.y >= 0 && Number.isFinite(p.x + p.y + p.z)))
  plume.reset()
  assert.equal(plume.count, 0)
  car.speed = car.forwardSpeed = car.vz = car.wheelspin = 0
  assert.equal(advance(.5).length, 0)
})

test('spray and gravel follow the launch grade above and below the grid', () => {
  for (const grade of [-.15, .15]) {
    const { car, advance } = rolling(85)
    car.wetness = 1
    const elevation = z => (300 - z)*grade
    // The asphalt wheels use the center sample. One gravel wheel has
    // its own contact. Both wakes should stay on the same slope.
    car.suspension.road = { grade, nx: 1, nz: 0 }
    car.tireContacts[1] = { ...sand, grade, nx: 1, nz: 0 }
    let live
    for (let i = 0; i < 90; i++) {
      const z = car.z + car.vz*dt
      car.suspension.road.baseY = elevation(z)
      car.tireContacts[1].baseY = elevation(z - car.suspension.centers[1].along)
      live = advance(dt)
    }
    assert.deepEqual(new Set(live.map(p => p.kind)), new Set(['grain', 'mist']))
    assert.ok(live.every(p => Math.abs(p.baseY - elevation(p.z)) < 1e-9 && p.y >= .012))
  }
})
