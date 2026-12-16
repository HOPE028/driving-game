import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from '../vendor/three.core.min.js'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { layoutFor } from '../layout.js'
import { TimeTrial, stepSize as dt } from '../session.js'
import { RideMotion, RenderPose, chaseDistance, placeCamera } from '../motion.js'

const track = layoutFor('tsukuba')
const aspect = 16 / 9

test('the first 50 m braking board grows throughout launch in every chase view', () => {
  const camera = new PerspectiveCamera()
  const p = track.sample(212 - 50)
  const x = p.x - p.left + .8
  const l = new Vector3(x - 1.055, 2.12, p.z), r = new Vector3(x + 1.055, 2.12, p.z)
  for (const spec of CARS) {
    const car = new Vehicle(spec), ride = new RideMotion()
    const trial = new TimeTrial(car, track)
    let width = 0
    for (let i = 0; i <= 3 / dt; i++) {
      if (i) {
        trial.step({throttle:1})
        ride.step(car, trial.road, track, chaseDistance, dt)
      }
      placeCamera(camera, aspect, false, car, ride)
      camera.updateMatrixWorld()
      const pixels = 640 * (r.clone().project(camera).x - l.clone().project(camera).x)
      assert.ok(pixels > width, spec.id + ' at tick ' + i)
      width = pixels
    }
  }
})

test('the cockpit keeps the selected car’s eye point and lens from standstill to speed', () => {
  const camera = new PerspectiveCamera()
  for (const spec of CARS) for (const ratio of [4/3, aspect, 2.2]) {
    const car = new Vehicle(spec), ride = new RideMotion()
    placeCamera(camera, ratio, true, car, ride)
    const parked = camera.projectionMatrix.clone()
    car.speed = car.forwardSpeed = 60
    placeCamera(camera, ratio, true, car, ride)
    assert.deepEqual(camera.position.toArray(), spec.eye ?? [.354, 1.157, .173])
    assert.ok(camera.projectionMatrix.equals(parked))
  }
})

test('camera looks into a loaded corner and toward travel in a slide, independent of steering taps', () => {
  const road = track.locate(0, 0), camera = new PerspectiveCamera()
  for (const dir of [-1, 1]) {
    const car = new Vehicle(CARS[0]), ride = new RideMotion()
    car.speed = car.forwardSpeed = 20
    car.steering = -.2 * dir
    for (let i = 0; i < 20; i++) ride.step(car, road, track, chaseDistance, dt)
    assert.equal(ride.glance, 0)
    car.ay = 9 * dir
    for (let i = 0; i < 120; i++) ride.step(car, road, track, chaseDistance, dt)
    placeCamera(camera, aspect, false, car, ride)
    const pan = -camera.getWorldDirection(new Vector3()).x * dir
    assert.ok(pan > .03 && pan < .07)
    assert.ok(ride.glance * dir > .06 && ride.glance * dir < .1)
    car.driftAngle = .45 * dir
    for (let i = 0; i < 120; i++) ride.step(car, road, track, chaseDistance, dt)
    assert.ok(ride.glance * dir < -.09 && ride.glance * dir > -.14)
    assert.ok(ride.followYaw * dir < -.2)
  }
})

test('camera, wheel and car advance together between ticks without moving the simulation', () => {
  const camera = new PerspectiveCamera(), speed = 160 / 3.6
  for (const spec of CARS) for (const hz of [60, 90, 120, 144]) {
    const car = new Vehicle(spec), ride = new RideMotion(), pose = new RenderPose(car, ride)
    let pending = 0, ticks = 0
    for (let frame = 1; frame <= hz; frame++) {
      pending += 1 / hz
      while (pending >= dt) {
        pose.capture(car, ride)
        ticks++
        car.z = -speed * ticks * dt
        car.rearSpin = -car.z / spec.wheelRadius
        pending -= dt
      }
      pose.sample(car, ride, pending / dt)
      placeCamera(camera, aspect, false, pose.car, pose.ride)
      const distance = speed * Math.max(0, frame / hz - dt)
      assert.ok(Math.abs(camera.position.z - chaseDistance + distance) < 1e-9)
      assert.ok(Math.abs(pose.car.rearSpin * spec.wheelRadius - distance) < 1e-9)
      assert.equal(car.z, ticks ? -speed * ticks * dt : 0)
    }
  }
})

test('ghost uses the same sub-tick clock across a sample boundary and the partial finish interval', () => {
  const trial = new TimeTrial(new Vehicle(CARS[0]), track), out = {}
  trial.running = true
  trial.ghost = [0,0,0, 0,-120,120, 0,-170,170]
  trial.best = 17 * dt
  for (const tick of [11.25, 12, 12.5, 16.75, 17]) {
    assert.ok(trial.replay(out, tick))
    assert.ok(Math.abs(out.z + .1*tick) < 1e-9 && Math.abs(out.yaw - .01*tick) < 1e-9)
  }
  assert.equal(trial.replay(out, 17.1), false)
  assert.equal(trial.ticks, 0)
})
