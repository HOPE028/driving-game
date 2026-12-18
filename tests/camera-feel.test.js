import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from '../vendor/three.core.min.js'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { layoutFor } from '../layout.js'
import { stepSize } from '../session.js'
import { RideMotion, RenderPose } from '../motion.js'
import { chaseDistance, drivingCamera } from '../cameras.js'

const track = layoutFor('tsukuba')
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' ≠ ' + b)

function advance(ride, car, fun, seconds = 4, hz = 120) {
  const road = track.locate(car.x, car.z)
  for (let i = 0; i < seconds * hz; i++) ride.step(car, road, track, chaseDistance, 1 / hz, fun)
}

function view(angle, car, ride, aspect = 16/9) {
  const camera = new PerspectiveCamera(60, aspect)
  drivingCamera(camera, angle, car, ride)
  return camera
}

test('Fun extends chase and high over a bounded speed range while Simulation stays fixed', () => {
  const car = new Vehicle(CARS[0])
  for (const [speed, blend] of [[0,0], [30,0], [80,.15625], [130,.5], [230,1], [350,1]]) {
    car.speed = speed / 3.6
    const fixed = new RideMotion(), fun = new RideMotion()
    advance(fixed, car)
    advance(fun, car, true)
    for (const [angle, lens] of [['chase',60], ['high',62]]) {
      const normal = view(angle, car, fixed)
      assert.equal(normal.position.z, chaseDistance)
      assert.equal(normal.fov, lens)
      const wide = view(angle, car, fun)
      close(wide.position.z, chaseDistance + .9 * blend)
      close(wide.fov, lens + 7 * blend)
      assert.ok(view(angle, car, fun, 9/16).fov <= 88)
    }
    for (const angle of ['hood','cockpit']) {
      const a = view(angle, car, fixed), b = view(angle, car, fun)
      assert.equal(a.fov, b.fov)
      assert.ok(a.position.equals(b.position) && a.quaternion.equals(b.quaternion))
    }
  }
})

test('speed and mode changes ease at the same rate across frame intervals', () => {
  const car = new Vehicle(CARS[0])
  for (const hz of [30,60,120,144]) {
    car.speed = 75
    const ride = new RideMotion()
    advance(ride, car, true, .5, hz)
    const opening = view('chase', car, ride)
    assert.ok(opening.fov > 60 && opening.fov < 67)
    close(opening.fov, 60 + 7 * (1 - Math.exp(-2.5)))
    const braking = new RideMotion()
    advance(braking, car, true, .5, hz)
    advance(ride, car, false, .5, hz)
    car.speed = 0
    advance(braking, car, true, .5, hz)
    const closing = view('chase', car, ride)
    assert.ok(closing.fov > 60 && closing.fov < opening.fov)
    close(closing.fov, view('chase', car, braking).fov)
    advance(ride, car, false)
    close(view('chase', car, ride).position.z, chaseDistance)
  }
})

test('the lens and arm interpolate together without moving the car', () => {
  const car = new Vehicle(CARS[0]), ride = new RideMotion()
  car.speed = 75
  const before = JSON.stringify(car)
  const pose = new RenderPose(car, ride)
  ride.step(car, track.locate(0,0), track, chaseDistance, stepSize, true)
  const end = view('chase', car, ride)
  pose.sample(car, ride, .5)
  const mid = view('chase', pose.car, pose.ride)
  close(mid.position.z, (chaseDistance + end.position.z) / 2)
  close(mid.fov, (60 + end.fov) / 2)
  assert.equal(JSON.stringify(car), before)
})

test('the longer Fun arm still clears the wall beside the parallel infield straight', () => {
  const car = new Vehicle(CARS[0]), ride = new RideMotion()
  const p = track.sample(1001), side = p.right - 2.5
  car.reset(p.x + p.nx * side, p.z + p.nz * side, p.yaw + Math.PI / 2)
  car.speed = 75
  ride.followYaw = car.yaw
  advance(ride, car, true)
  for (const angle of ['chase','high']) {
    const {x,z} = view(angle, car, ride).position
    const end = track.locate(x, z)
    assert.ok(Math.abs(end.s - p.s) < .2)
    assert.ok(end.lateral < end.barrier - .35)
  }
})

test('the Fun lens makes the same body occupy less screen space at speed', () => {
  const car = new Vehicle(CARS[0])
  car.speed = 68
  const fun = new RideMotion()
  advance(fun, car, true)
  for (const angle of ['chase','high']) {
    function width(ride) {
      const camera = view(angle, car, ride)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const edge = camera.position.clone().set(car.spec.width/2,.7,car.spec.length/2)
      return edge.project(camera).x
    }
    const ratio = width(fun) / width(new RideMotion())
    assert.ok(ratio < .85 && ratio > .65)
  }
})
