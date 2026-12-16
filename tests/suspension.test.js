import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { layoutFor, runoffGrip } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import { Suspension } from '../suspension.js'

// Two straight, constant-width kerbs before and after the Roggia chicane.
const track = layoutFor('monza')
const right = 1888, left = 2020, crest = .068
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' vs ' + expected)

function place(trial, distance, lateral, angle = 0) {
  const p = trial.track.sample(distance), car = trial.car
  car.x = p.x + lateral*p.nx
  car.z = p.z + lateral*p.nz
  car.yaw = p.yaw + angle
  trial.road = trial.track.locate(car.x, car.z)
}

function settle(trial) {
  for (let i = 0; i < 1.5 / stepSize; i++) trial.step({})
  const ride = trial.car.suspension
  assert.equal(ride.moving, false)
  assert.deepEqual([...ride.load], [1,1,1,1])
  assert.equal(trial.running, false)
  assert.equal(trial.elapsed, 0)
}

test('each car can rest with its left or right tires raised before the lap starts', () => {
  for (const spec of CARS) {
    const car = new Vehicle(spec), trial = new TimeTrial(car, track)
    for (const side of [1, -1]) {
      const s = side > 0 ? right : left
      place(trial, s, side * (track.sample(s).halfWidth + .65 - spec.trackWidth/2))
      settle(trial)
      assert.equal(car.kerbLoad, .5)
      near(car.surfaceGrip, .93)
      for (let i = 0; i < 4; i++) {
        const expected = (i%2 === 0) === (side > 0) ? crest : 0
        near(car.tireContacts[i].height, expected)
        near(car.suspension.lift(i), expected)
      }
      near(car.suspension.heave, crest/2)
      near(car.suspension.roll, -side * crest/spec.trackWidth)
      near(car.suspension.pitch, 0)
    }
  }
})

test('nose and tail climb independently and pitch the body in opposite directions', () => {
  const car = new Vehicle(CARS[0]), trial = new TimeTrial(car, track)
  for (const sign of [-1, 1]) {
    place(trial, right, track.sample(right).halfWidth + .65 - car.spec.wheelbase/2, sign*Math.PI/2)
    settle(trial)
    assert.deepEqual(car.tireContacts.map(p => p.height > 0),
      sign < 0 ? [true,true,false,false] : [false,false,true,true])
    near(car.suspension.pitch, sign * crest/car.spec.wheelbase)
    near(car.suspension.heave, crest/2)
    near(car.suspension.roll, 0)
  }
})

test('each individual wheel samples the supplied hub position, including unequal axle widths', () => {
  const hubs = [{across:.84,along:1.36}, {across:-.84,along:1.36},
                {across:.77,along:-1.41}, {across:-.77,along:-1.41}]
  const car = new Vehicle(CARS[0], hubs), trial = new TimeTrial(car, track)
  for (const [i, hub] of hubs.entries()) {
    const side = Math.sign(hub.across), s = side > 0 ? right : left
    const angle = -side * Math.sign(hub.along) * Math.PI/4
    const offset = Math.cos(angle)*hub.across - Math.sin(angle)*hub.along
    // Place this tire on the bevel, where small position errors change its height.
    place(trial, s, side*(track.sample(s).halfWidth + .14) - offset, angle)
    settle(trial)
    assert.equal(car.kerbLoad, .25)
    for (let j = 0; j < 4; j++) near(car.tireContacts[j].height, i === j ? .024 : 0)
    near(car.suspension.heave, .024/4)
    near(car.suspension.pitch, -Math.sign(hub.along)*.024/(2*2.77))
    near(car.suspension.roll, -.024/(4*hub.across))
  }
})

test('compression and rebound settle even at rest and a track change clears all stored travel', () => {
  const car = new Vehicle(CARS[0]), trial = new TimeTrial(car, track), ride = car.suspension
  const offset = track.sample(right).halfWidth + .65 - car.spec.trackWidth/2
  place(trial, right, offset)
  trial.step({})
  assert.ok(ride.heave > 0 && ride.heave < crest/2)
  assert.ok(ride.load[0] > 1 && ride.load[0] <= 1.28)
  assert.equal(ride.load[1], 1)
  settle(trial)
  place(trial, right, 0)
  trial.step({})
  assert.deepEqual(car.tireContacts, [null,null,null,null])
  assert.equal(car.kerbLoad, 0)
  assert.ok(ride.heave > 0 && ride.heave < crest/2)
  assert.ok(ride.load[0] < 1 && ride.load[0] >= .72)
  settle(trial)
  assert.equal(ride.heave, 0)
  place(trial, right, offset)
  trial.step({})
  assert.ok(ride.moving)
  trial.setTrack(layoutFor('bahrain'))
  assert.equal(ride.heave, 0)
  assert.equal(ride.roll, 0)
  assert.equal(ride.pitch, 0)
  assert.deepEqual([...ride.load], [1,1,1,1])
  place(trial, 450, 12)
  settle(trial)
  assert.equal(car.surfaceGrip, runoffGrip.gravel)
  assert.equal(ride.heave, 0)
})

test('launching from the grass beside a kerb raises the front then rear tire on its entry taper', () => {
  const car = new Vehicle(CARS[0]), trial = new TimeTrial(car, track)
  place(trial, 1866, track.sample(right).halfWidth + .65 - car.spec.trackWidth/2)
  settle(trial)
  assert.equal(car.tireContacts[0].surface, 'grass')
  let front = 0, rear = 0, noseUp = false
  for (let i = 0; i < 300; i++) {
    trial.step({throttle: .5})
    const fr = car.tireContacts[0].height, rr = car.tireContacts[2].height
    assert.ok(fr >= rr && Math.abs(fr - front) < .004 && Math.abs(rr - rear) < .004)
    if (fr > .03 && rr === 0 && car.suspension.pitch < 0) noseUp = true
    front = fr
    rear = rr
  }
  assert.ok(noseUp && trial.running)
  near(front, crest)
  near(rear, crest)
  near(car.surfaceGrip, .93)
})

test('a faster crossing excites the same tire heights but gives the body less time to rise', () => {
  function cross(speed) {
    const car = new Vehicle(CARS[0]), trial = new TimeTrial(car, track)
    const ride = car.suspension, replay = new Suspension(car.spec)
    place(trial, right, track.sample(right).halfWidth - car.spec.trackWidth/2 - .60, -.10)
    car.speed = car.forwardSpeed = speed
    car.vx = -Math.sin(car.yaw)*speed
    car.vz = -Math.cos(car.yaw)*speed
    car.gear = speed > 30 ? 5 : 3
    trial.running = true
    let peak = 0, minLoad = 1, maxLoad = 1
    const sequence = [], heights = [0,0,0,0]
    for (let tick = 0; tick < 2/stepSize && trial.distance < 19; tick++) {
      trial.step({})
      replay.follow(track, car, stepSize)
      near(ride.heave, replay.heave)
      near(ride.roll, replay.roll)
      near(ride.pitch, replay.pitch)
      const patches = car.tireContacts
      const state = patches.map((p, i) => p?.height > 0 ? i : '').join('')
      if (sequence.at(-1) !== state) sequence.push(state)
      for (let i = 0; i < 4; i++) {
        const height = patches[i]?.height ?? 0
        heights[i] = Math.max(heights[i], height)
        assert.ok(Math.abs(ride.lift(i) - height) <= .043001)
      }
      peak = Math.max(peak, ride.heave)
      minLoad = Math.min(minLoad, ...ride.load)
      maxLoad = Math.max(maxLoad, ...ride.load)
    }
    assert.deepEqual(sequence, ['', '0', '02', '2', ''])
    assert.deepEqual(heights, [crest,0,crest,0])
    assert.ok(minLoad >= .72 && minLoad < 1 && maxLoad > 1 && maxLoad <= 1.28)
    assert.equal(car.damage, 0)
    return peak
  }
  const slow = cross(20), fast = cross(55)
  assert.ok(slow > fast && fast > 0)
})
