import test from 'node:test'
import assert from 'node:assert/strict'
import { AIField } from '../ai-drivers.js'
import { CARS } from '../cars.js'
import { layoutFor } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import { applyContactDamage, resolveContact } from '../vehicle-contact.js'

const track = layoutFor('tsukuba')
const spec = CARS[0]
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} should be near ${b}`)

test('damage keeps its threshold, accumulation and cap, and switching off repairs without a restart', () => {
  const hits = [], sounds = []
  const run = new TimeTrial(new Vehicle(spec), track, (...hit) => hits.push(hit))
  run.onContact = (...sound) => sounds.push(sound)
  const strike = speed => run.impact(0, -spec.length / 2, speed, 'rail', 4)
  assert.equal(run.damageEnabled, true)
  assert.equal(strike(1.75), false)
  assert.equal(sounds.length, 1)
  assert.equal(hits.length, 0)
  assert.equal(run.car.damage, 0)
  assert.equal(strike(7), true)
  near(hits[0][3], .25)
  near(run.car.damage, .84 * .25 ** 1.35)
  strike(12.25)
  near(run.car.damage, .84 * (.25 ** 1.35 + .5 ** 1.35))
  strike(50)
  assert.equal(hits[2][3], 1)
  assert.equal(run.car.damage, 1)

  run.car.vz = -20
  run.ticks = 120
  run.setDamageEnabled(false)
  assert.equal(run.car.damage, 0)
  assert.equal(run.car.vz, -20)
  assert.equal(run.ticks, 120)
  run.reset()
  assert.equal(run.damageEnabled, false)
  assert.equal(strike(50), true) // Keep the collision cooldown and camera kick.
  assert.equal(hits.length, 4)
  assert.equal(sounds.length, 5)
  assert.equal(run.car.damage, 0)
  run.setDamageEnabled(true)
  strike(50)
  assert.equal(run.car.damage, .84)
  run.reset()
  assert.equal(run.car.damage, 0)
})

test('angled wall hits report the outward chassis normal and signed scrape without changing rebound', () => {
  const p = track.sample(60)
  for (const yaw of [-Math.PI / 2, -.42, 0, .42, Math.PI / 2]) {
    for (const slide of [-12, 12]) {
      function strike(enabled) {
        const car = new Vehicle(spec)
        let hit
        const run = new TimeTrial(car, track, (x, z, speed, energy, contact) => {
          hit = { x, z, speed, energy, contact }
        })
        run.setDamageEnabled(enabled)
        // On this straight, world +X points into the right barrier.
        car.reset(p.x + p.right - .7, p.z, yaw)
        run.road = track.locate(car.x, car.z)
        car.vx = 15
        car.vz = slide
        run.finishStep()
        assert.equal(car.damage > 0, enabled)
        assert.ok(car.vx < 0)
        return { hit, x:car.x, z:car.z, vx:car.vx, vz:car.vz, yawRate:car.yawRate }
      }
      const result = strike(true)
      assert.deepEqual(strike(false), result)
      const { x, z, speed, contact } = result.hit
      assert.equal(contact.wall, true)
      near(contact.nx, Math.cos(yaw))
      near(contact.nz, Math.sin(yaw))
      near(contact.slide, slide)
      near(x, contact.nx * spec.width / 2)
      near(z, contact.nz * spec.length / 2)
      near(speed, 15)
    }
  }
})

test('door and nose strikes follow each car’s impulse in its own frame, including glancing friction', () => {
  for (const slide of [-10, 10]) {
    const door = new TimeTrial(new Vehicle(spec), track)
    const nose = new TimeTrial(new Vehicle(spec), track)
    const a = door.car, b = nose.car
    a.reset(0, 0, Math.PI / 2)
    a.vx = -slide
    b.reset(0, (spec.width + spec.length) / 2 - .04)
    b.vz = -16
    const hit = resolveContact(a, b)
    for (const [run, vx, vz] of [[door, -slide, 0], [nose, 0, -16]]) {
      const { car } = run
      let event
      run.hit = (x, z, speed, energy, contact) => { event = { x, z, speed, contact } }
      assert.ok(applyContactDamage(run, hit, vx, vz))
      const { x, z, speed, contact } = event
      if (car === a) assert.ok(x < -.8 && Math.abs(z) < .1)
      else assert.ok(z < -2 && Math.abs(x) < .1)
      assert.equal(contact.wall, false)
      near(contact.slide, slide)
      near(Math.hypot(contact.nx, contact.nz), 1)
      const c = Math.cos(car.yaw), s = Math.sin(car.yaw)
      near((contact.nx * c + contact.nz * s) * speed, vx - car.vx)
      near((contact.nz * c - contact.nx * s) * speed, vz - car.vz)
    }
  }
})

test('damage off leaves every car with its undamaged acceleration', () => {
  for (const carSpec of CARS) {
    function launch(enabled, strike) {
      const car = new Vehicle(carSpec), run = new TimeTrial(car, track)
      run.setDamageEnabled(enabled)
      if (strike) run.impact(0, -carSpec.length / 2, 23, 'rail', 0)
      for (let i = 0; i < 2 / stepSize; i++) car.step(stepSize, { throttle:1 })
      return car.speed
    }
    const baseline = launch(true, false)
    assert.equal(launch(false, true), baseline, carSpec.id)
    assert.ok(launch(true, true) < baseline, carSpec.id)
  }
})

test('AI rivals inherit the player’s setting and solid collisions still transfer momentum when off', () => {
  for (const enabled of [true, false]) {
    const player = new TimeTrial(new Vehicle(spec), track, null, null, 1)
    player.setDamageEnabled(enabled)
    const field = new AIField(player, 'normal', true)
    for (const bot of field.bots) assert.equal(bot.trial.damageEnabled, enabled)
    const front = field.bots[1].car
    player.car.reset(front.x, front.z + spec.length - .03)
    player.car.vz = -20
    field.resolveContacts()
    assert.ok(front.vz < 0 && player.car.vz > -20)
    assert.equal(front.damage > 0, enabled)
    assert.equal(player.car.damage > 0, enabled)
  }
})
