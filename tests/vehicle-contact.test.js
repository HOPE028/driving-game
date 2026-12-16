import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { stepSize } from '../session.js'
import { contactOverlap, resolveContact } from '../vehicle-contact.js'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`)
const energy = c => (c.spec.massKg * (c.vx ** 2 + c.vz ** 2) + c.spec.yawInertia * c.yawRate ** 2) / 2

function car(pose = {}, spec = CARS[0]) {
  return { spec, x:0, z:0, yaw:0, vx:0, vz:0, yawRate:0, ...pose }
}

test('footprints distinguish a clean pass from a turned car across the same lane', () => {
  const a = car({vz:-40}), b = car({x:2.5})
  assert.equal(resolveContact(a, b), null)
  b.yaw = Math.PI / 2
  const before = [{...a}, {...b}]
  const hit = contactOverlap(a, b)
  near(hit.depth, (a.spec.width + b.spec.length) / 2 - b.x)
  near(hit.nx, 1)
  near(hit.z, 0)
  assert.deepEqual([a, b], before)
})

test('rear impact transfers momentum by mass, with little bounce and no spin', () => {
  const a = car({vz:-36}), b = car({z:-4.5, vz:-12}, CARS[4])
  const momentum = () => a.vz * a.spec.massKg + b.vz * b.spec.massKg
  const before = momentum()
  const hit = resolveContact(a, b)
  near(hit.closing, 24)
  near(hit.nz, -1)
  near(momentum(), before)
  assert.ok(b.speed - 12 > 36 - a.speed, 'lighter lead car should change speed more')
  assert.ok(b.speed > a.speed && b.speed - a.speed < 3)
  for (const c of [a, b]) {
    near(c.yawRate, 0)
    near(c.forwardSpeed, -c.vz)
  }
})

test('a side swipe turns the front away and allows the faster car to slide past', () => {
  const a = car({vz:-30}), b = car({x:1.85, z:-.8, vx:-3, vz:-20})
  const hit = resolveContact(a, b)
  near(hit.closing, 3)
  assert.ok(a.vx < 0 && a.yawRate > 0 && hit.z < 0)
  assert.ok(b.vz - a.vz < 10 && b.vz - a.vz > 9)
})

test('separating overlap is corrected gradually without changing velocities', () => {
  const a = car({vx:-1}), b = car({x:.001, vx:1})
  for (let tick = 0; tick < 40; tick++) {
    const prev = b.x - a.x
    assert.equal(resolveContact(a, b).closing, 0)
    assert.ok(b.x - a.x - prev <= .201)
    near(a.vx, -1)
    near(b.vx, 1)
  }
  near(b.x - a.x, a.spec.width - .004)
})

test('high-speed oblique impacts dissipate energy and agree for either driver order', () => {
  for (const spec of CARS) {
    for (let i = 0; i < 36; i++) {
      const a = car({vz:-90, yawRate:1}, spec)
      const b = car({x:.7, z:-2.7, yaw:i * Math.PI / 18, vx:-25, vz:75, yawRate:-2})
      const before = energy(a) + energy(b)
      const copyA = {...a}, copyB = {...b}
      const hit = resolveContact(a, b)
      resolveContact(copyB, copyA)
      assert.ok(hit.closing > 0)
      assert.ok(energy(a) + energy(b) < before)
      const along = c => (c.vx + c.yawRate * (hit.z - c.z)) * hit.nx +
                         (c.vz - c.yawRate * (hit.x - c.x)) * hit.nz
      assert.ok(along(a) <= along(b) + 1e-8, 'impact point must stop closing even at the spin limit')
      for (const [c, copy] of [[a, copyA], [b, copyB]]) {
        assert.ok(Math.abs(c.yawRate) <= 4)
        near(c.speed, Math.hypot(c.vx, c.vz))
        near(c.forwardSpeed, -c.vx * Math.sin(c.yaw) - c.vz * Math.cos(c.yaw))
        for (const key of ['x','z','vx','vz','yawRate']) near(c[key], copy[key])
      }
    }
  }
})

test('head-on cars at 120 Hz stay apart and settle under sustained throttle', () => {
  const a = new Vehicle(CARS[0]), b = new Vehicle(CARS[0])
  b.reset(0, -5, Math.PI)
  a.vz = -85
  b.vz = 85
  for (let i = 0; i < 5 / stepSize; i++) {
    a.step(stepSize, {throttle:1})
    b.step(stepSize, {throttle:1})
    resolveContact(a, b)
    assert.ok(a.z - b.z > 3.5)
  }
  assert.ok(a.speed < .01 && b.speed < .01)
  assert.ok(a.z - b.z >= a.spec.length - .01)
})
