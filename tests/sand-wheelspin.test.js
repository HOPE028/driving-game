import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { layoutFor } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'

const gtr = CARS.find(car => car.id === 'r35')
const silvia = CARS.find(car => car.id === 's13')

for (const [name, id, x, z] of [
  // Keep the whole two-second launch on the level grid before the first climb.
  ['Red Mesa hardpack', 'mesa', 0, -5],
  ['Red Mesa shoulder', 'mesa', 9, -5],
  ['Bahrain sand', 'bahrain', 12, -350],
]) {
  // Straight and level. The axles integrate the speed at the start of
  // each physics tick. Compare actual tread travel in metres to that roll.
  function launch(spec, tc, throttle, handbrake = 0) {
    const track = layoutFor(id), car = new Vehicle(spec)
    const run = new TimeTrial(car, track)
    car.reset(x, z)
    run.road = track.locate(x, z)
    car.tc = tc
    car.manual = true
    let roll = 0
    for (let i = 0; i < .5 / stepSize; i++) {
      roll += car.forwardSpeed * stepSize
      run.step({ throttle, handbrake })
    }
    assert.equal(car.gear, 1)
    return { roll, front: car.frontSpin * (spec.frontWheelRadius ?? spec.wheelRadius),
      rear: car.rearSpin * spec.wheelRadius }
  }

  test(name + ' keeps a parked GT-R still and rolls freely at light throttle', () => {
    assert.deepEqual(launch(gtr, false, 1, 1), { roll: 0, front: 0, rear: 0 })
    const { roll, front, rear } = launch(gtr, false, .2)
    assert.ok(roll > 0 && Math.abs(front - roll) < .001 && Math.abs(rear - roll) < .001)
  })

  test(name + ' spins only driven axles on a full first-gear launch and TC limits slip', () => {
    const tc = launch(gtr, true, 1), free = launch(gtr, false, 1)
    for (const axle of ['front', 'rear']) {
      const excess = tc[axle] - tc.roll
      assert.ok(excess > .03 && free[axle] - free.roll > excess + 1, axle)
    }
    const { roll, front, rear } = launch(silvia, false, 1)
    assert.ok(Math.abs(front - roll) < .001 && rear > roll + 1)
  })

  test(name + ' keeps spinning through brief ignition cuts under power', () => {
    const track = layoutFor(id), car = new Vehicle(gtr), run = new TimeTrial(car, track)
    car.reset(x, z)
    run.road = track.locate(x, z)
    car.tc = false
    let cuts = 0
    for (let i = 0; i < 2 / stepSize; i++) {
      const {frontSpin, rearSpin, forwardSpeed} = car
      run.step({throttle: 1})
      if (!car.limiterCut || car.wheelspin < 4) continue
      cuts++
      const front = (car.frontSpin - frontSpin) * gtr.wheelRadius / stepSize
      const rear = (car.rearSpin - rearSpin) * gtr.wheelRadius / stepSize
      for (const speed of [front, rear]) {
        assert.ok(speed > forwardSpeed + 3)
        assert.ok(speed * car.rpmPerMps(1) <= gtr.redline + .01)
      }
    }
    assert.ok(cuts > 5)
  })

  test(name + ' lets the powered tread slip at speed and roll again on a lift', () => {
    const patch = layoutFor(id).locate(x,z)
    const car = new Vehicle(gtr)
    car.tireContacts.fill(patch)
    car.manual = true
    car.gear = 4
    car.vz = -35
    for (const throttle of [1, 0]) {
      let roll = 0
      const start = car.rearSpin
      for (let i = 0; i < .5 / stepSize; i++) {
        roll -= car.vz * stepSize
        car.step(stepSize, {throttle}, patch.grip)
      }
      const excess = (car.rearSpin - start) * gtr.wheelRadius - roll
      if (throttle) assert.ok(excess > .04)
      else {
        // Engine braking can leave the tread slightly slower than the road.
        assert.ok(excess <= 0 && excess > -.01 * roll)
        assert.equal(car.rearExcess, 0)
      }
    }
  })
}
