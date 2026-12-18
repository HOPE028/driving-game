import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import { layoutFor } from '../layout.js'
import { controls } from './lap-driver.js'

function lap(t, track, wet, spec) {
  const car = new Vehicle(spec)
  car.wetness = wet ? 1 : 0
  const run = new TimeTrial(car, track)
  let input, peakSpeed = 0
  const timeout = track.length > 5000 ? 240 : 120
  for (let tick = 0; tick < timeout / stepSize; tick++) {
    if (tick % 12 === 0) input = controls(track, car.x, car.z, car.yaw, car.speed, run.road.s, wet, spec)
    run.step(input)
    peakSpeed = Math.max(peakSpeed, car.speed)
    const road = run.road
    assert.ok(Math.abs(road.lateral) + car.spec.width / 2 < road.halfWidth)
    if (run.lap === 2) {
      assert.equal(run.best, (tick + 1) * stepSize)
      assert.ok(run.ghost.length > 0)
      const { sectors } = run.pace.history[0]
      assert.equal(sectors.length, 3)
      assert.equal(sectors.reduce((a,b) => a+b), Math.floor(run.best * 1000))
      // Check the saved trace against a crossing timed independently at 120 Hz.
      const gap = run.pace.gap(track.length / 3, sectors[0] / 1000)
      assert.ok(Number.isFinite(gap) && Math.abs(gap) < .01)
      assert.equal(car.damage, 0)
      t.diagnostic('Lap ' + run.best.toFixed(2) + ' s, peak ' + Math.round(peakSpeed * 3.6) + ' km/h')
      return
    }
  }
  assert.fail('Did not cross the finish line within ' + timeout + ' simulated seconds')
}

for (const id of ['tsukuba', 'monza', 'bahrain']) {
  const track = layoutFor(id)
  for (const spec of CARS) {
    for (const wet of [false,true]) {
      test(spec.id + ' completes a standing-start lap on ' + (wet?'wet':'dry') + ' ' + id, t => lap(t, track, wet, spec))
    }
  }
}
