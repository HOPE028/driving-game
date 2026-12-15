import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import * as track from '../layout.js'

// Test driver. Look through each bend and press or release digital keys
// ten times a second. It has no access to the car's position setters.
function controls(x, z, yaw, speed, s, wet) {
  const aim = track.sample(s + 4 + speed * 0.65)
  const error = Math.sin(Math.atan2(x - aim.x, z - aim.z) - yaw)
  // Brake earlier and carry less speed into wet corners.
  const lateral = wet ? 5.5 : 8
  const braking = wet ? 5 : 7
  let target = 80
  for (let ahead = 0; ahead <= 250; ahead += 5) {
    const turn = track.sample(s + ahead + 2.5).yaw - track.sample(s + ahead - 2.5).yaw
    const curvature = Math.max(0.001, Math.abs(Math.sin(turn)) / 5)
    const speedSquared = lateral / curvature + 2 * braking * Math.max(0, ahead - 6)
    target = Math.min(target, Math.sqrt(speedSquared))
  }
  return {
    steer: Math.abs(error) < 0.03 ? 0 : Math.sign(error),
    throttle: speed < target - 0.8,
    brake: speed > target + 0.8,
  }
}

function lap(t, wet) {
  const car = new Vehicle(CARS.find(c => c.id === 'r35'))
  car.wetness = wet ? 1 : 0
  const run = new TimeTrial(car, track)
  let input, peakSpeed = 0
  for (let tick = 0; tick < 120 / stepSize; tick++) {
    if (tick % 12 === 0) input = controls(car.x, car.z, car.yaw, car.speed, run.road.s, wet)
    run.step(input)
    peakSpeed = Math.max(peakSpeed, car.speed)
    const road = run.road
    assert.ok(Math.abs(road.lateral) + car.spec.width / 2 < road.halfWidth)
    if (run.lap === 2) {
      assert.equal(run.best, (tick + 1) * stepSize)
      assert.ok(run.ghost.length > 0)
      t.diagnostic('Lap ' + run.best.toFixed(2) + ' s, peak ' + Math.round(peakSpeed * 3.6) + ' km/h')
      return
    }
  }
  assert.fail('Did not cross the finish line within two simulated minutes')
}

test('digital controls can complete a standing-start lap on dry asphalt', t => lap(t, false))
test('digital controls can complete a standing-start lap on wet asphalt', t => lap(t, true))
