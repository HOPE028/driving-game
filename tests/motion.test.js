import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import * as track from '../layout.js'
import { stepSize } from '../session.js'
import { RideMotion } from '../motion.js'

test('roughness follows the actual patches and the camera uses the sprung pose once', () => {
  function roughness(edge) {
    const car = new Vehicle(CARS[0]), motion = new RideMotion()
    const road = {...track.locate(0,0), halfWidth:1}
    const strip = {locate: x => x > edge ? {surface:'gravel', grip:track.runoffGrip.gravel} : road}
    car.speed = 25
    car.ax = -3
    car.ay = 6
    let sum = 0
    for (let i = 0; i < 240; i++) {
      car.z -= car.speed * stepSize
      car.suspension.sample(strip, car, road)
      car.suspension.step(stepSize, car)
      motion.step(car, road, track, 6.5, stepSize)
      assert.equal(motion.heave, car.suspension.heave)
      assert.equal(motion.pitch, car.suspension.pitch)
      assert.equal(motion.roll, car.suspension.roll)
      if (i >= 120) sum += motion.heave**2
    }
    return Math.sqrt(sum/120)
  }
  const paved = roughness(1), split = roughness(0), gravel = roughness(-1)
  assert.ok(paved > 0 && split > paved && gravel > split && gravel < .008)
})

test('kerbs lift the body and impacts settle at rest', () => {
  const car = new Vehicle(CARS[0]), road = track.locate(0, 0)
  const full = new RideMotion()
  // Park with the left tires on the crown. Settling cannot flatten the
  // suspension until the two wheels actually leave the raised surface.
  const p = track.sample(880)
  car.reset(p.x - p.nx * (p.halfWidth - .15), p.z - p.nz * (p.halfWidth - .15), p.yaw)
  const kerb = track.locate(car.x, car.z)
  car.suspension.sample(track, car, kerb)
  for (let i = 0; i < 120; i++) {
    car.suspension.step(stepSize)
    full.step(car, kerb, track, 6.5, stepSize)
  }
  assert.ok(Math.abs(full.heave - .034) < .0001)
  assert.ok(full.roll > .04)
  car.reset()
  full.impact(1)
  full.step(car, road, track, 6.5, stepSize)
  assert.ok(full.jolt > .005)
  for (let i = 0; i < 120; i++) full.step(car, road, track, 6.5, stepSize)
  assert.ok(Math.abs(full.heave) + Math.abs(full.jolt) < 1e-6)
})

test('a shallow angle beside the pit wall keeps the chase distance and eases out', () => {
  const car = new Vehicle(CARS[0]), ride = new RideMotion()
  car.reset(8.1, -60, .18)
  const road = track.locate(car.x, car.z), distance = 6.5
  for (let i = 0; i < 120; i++) ride.step(car, road, track, distance, stepSize)
  const x = distance * Math.sin(ride.followYaw) - ride.insetX
  const z = distance * Math.cos(ride.followYaw) - ride.insetZ
  assert.ok(car.x + x < road.barrier - .35)
  assert.ok(Math.hypot(x, z) > .98 * distance)
  const before = ride.insetX
  car.x = 0
  const straight = track.locate(car.x, car.z)
  ride.step(car, straight, track, distance, stepSize)
  assert.ok(ride.insetX > .8 * before && ride.insetX < before)
  for (let i = 0; i < 90; i++) ride.step(car, straight, track, distance, stepSize)
  assert.ok(ride.insetX < .001)
})

test('the chase arm stays inside its own wall beside the parallel infield straight', () => {
  const car = new Vehicle(CARS[0]), ride = new RideMotion()
  const p = track.sample(1001), side = p.right - 2.5, distance = 6.65
  car.reset(p.x + p.nx * side, p.z + p.nz * side, p.yaw + Math.PI / 2)
  const road = track.locate(car.x, car.z)
  ride.followYaw = car.yaw
  ride.step(car, road, track, distance, stepSize)
  const x = car.x + distance * Math.sin(car.yaw) - ride.insetX
  const z = car.z + distance * Math.cos(car.yaw) - ride.insetZ
  const end = track.locate(x, z)
  assert.ok(Math.abs(end.s - p.s) < .2)
  assert.ok(end.lateral < end.barrier - .35)
})
