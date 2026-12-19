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

function hold(ride, input, ticks) {
  for (let i = 0; i < ticks; i++) ride.step(stepSize, input)
}

test('all suspensions load the outside, transfer through a reversal and rebound', () => {
  const peakAngles = new Set()
  for (const spec of CARS) {
    const ride = new Suspension(spec)
    const weight = spec.massKg*9.81
    const turn = {ay: 9.81}
    hold(ride, turn, 6)
    const entry = ride.roll
    hold(ride, turn, 300)
    // Stiffer spring rates settle sooner and keep the floor close to level.
    const [rise, low, high, travel] = spec.openWheel ? [.9,.005,.01,.002] : [.4,.02,.065,.01]
    assert.ok(entry > 0 && entry < rise*ride.roll, spec.id)
    assert.ok(ride.roll > low && ride.roll < high, spec.id)
    peakAngles.add(ride.roll.toFixed(4))
    for (const i of [0,2]) {
      assert.ok(ride.travel[i] > travel && ride.travel[i+1] < -travel)
      assert.ok(ride.hub[i] < 0 && ride.hub[i+1] > 0)
      assert.ok(ride.normal[i] > ride.normal[i+1] && ride.normal[i+1] > 0)
    }
    const [fr,fl,rr,rl] = ride.normal
    near(fr+fl+rr+rl, weight)
    assert.ok(Math.abs(fr+rr-weight/2 - weight*spec.cgHeight/spec.trackWidth) < .01)
    hold(ride, {ay:-9.81}, 1)
    assert.ok(ride.roll > 0, 'the sprung mass cannot switch sides in one tick')
    hold(ride, {ay:-9.81}, 120)
    assert.ok(ride.roll < -low && ride.normal[0] < ride.normal[1])
    let rebound = 0
    for (let i = 0; i < 120; i++) {
      ride.step(stepSize)
      rebound = Math.max(rebound, ride.roll)
    }
    if (spec.openWheel) assert.ok(rebound > .0001 && rebound < .001, spec.id)
    else assert.ok(rebound > .0005 && rebound < .01, spec.id)
    hold(ride, {}, 200)
    near(ride.roll, 0)
    for (const travel of ride.travel) near(travel, 0)
  }
  assert.equal(peakAngles.size, CARS.length)
})

test('each car transmits acceleration, braking and aerodynamic load through its springs', () => {
  for (const spec of CARS) {
    const car = new Vehicle(spec), ride = car.suspension
    const staticFront = ride.normal[0]+ride.normal[1]
    for (let i = 0; i < 120; i++) car.step(stepSize, {throttle:1})
    const lift = spec.openWheel ? .001 : .005
    assert.ok(ride.pitch < -lift && ride.travel[2] > lift, spec.id)
    assert.ok(ride.normal[0]+ride.normal[1] < staticFront)
    for (let i = 0; i < 60; i++) car.step(stepSize, {brake:1})
    assert.ok(ride.pitch > 2*lift && ride.travel[0] > 2*lift, spec.id)
    assert.ok(ride.normal[0]+ride.normal[1] > staticFront)
    assert.ok(ride.travel[2] < 0)
    car.reset()
    hold(ride, {downforce:2000}, 360)
    assert.ok(ride.heave < 0 && ride.travel.every(x => x > 0))
    assert.ok(Math.abs(ride.normal[0]+ride.normal[1] - staticFront - .42*2000) < .01)
    car.reset()
    assert.equal(ride.heave + ride.roll + ride.pitch, 0)
    for (const values of [ride.travel,ride.hub,ride.flex]) assert.deepEqual([...values],[0,0,0,0])
    near(ride.normal[0]*2, staticFront)
  }
})

test('a raised corner adds diagonal load while a following tire sees the same road detail', () => {
  for (const spec of CARS) {
    const ride = new Suspension(spec)
    const rest = ride.normal.slice()
    ride.roadInput[0] = .068
    hold(ride, {}, 180)
    assert.ok(ride.normal[0] > rest[0] && ride.normal[3] > rest[3])
    assert.ok(ride.normal[1] < rest[1] && ride.normal[2] < rest[2])
    near(ride.normal[0]+ride.normal[1]+ride.normal[2]+ride.normal[3], spec.massKg*9.81)
    for (const id of ['tsukuba','monza','bahrain']) {
      const layout = layoutFor(id)
      const pose = {x:0,z:-30,yaw:0,speed:25}
      ride.reset()
      ride.sample(layout, pose)
      const [fr,fl] = ride.roadInput
      assert.notEqual(fr,fl)
      pose.z -= spec.wheelbase
      ride.sample(layout, pose)
      near(ride.roadInput[2],fr)
      near(ride.roadInput[3],fl)
    }
  }
})

test('a high-speed kerb strike under trail braking stays within bump travel across the fleet', () => {
  for (const spec of CARS) {
    const car = new Vehicle(spec), ride = car.suspension
    car.speed = car.forwardSpeed = 70
    car.vz = -70
    car.gear = Math.min(6, spec.gearRatios.length)
    let peak = 0
    for (let i = 0; i < 190; i++) {
      ride.roadInput[0] = i > 120 && i < 130 ? crest : 0
      car.step(stepSize, i < 90 ? {throttle:.5} : {brake:.82, steer:1})
      peak = Math.max(peak, ...ride.travel)
      assert.ok(ride.normal.every(n => n >= 0 && Number.isFinite(n)))
    }
    assert.ok(peak > .04 && peak < .053, spec.id + ' ' + peak)
  }
})

test('a nearby rival leans across a heading wrap without extra network data', () => {
  const ride = new Suspension(CARS[0])
  const pose = {x:0,z:0,yaw:Math.PI-.01,speed:20}
  ride.follow(track,pose,1/60)
  for (let frame=0; frame<40; frame++) {
    pose.yaw += .48/60
    if (pose.yaw > Math.PI) pose.yaw -= 2*Math.PI
    ride.follow(track,pose,1/60)
  }
  assert.ok(ride.roll > .03 && ride.roll < .06)
  assert.ok(ride.travel[0] > 0 && ride.travel[1] < 0)
  ride.reset()
  ride.follow(track,pose,1/60)
  assert.ok(Math.abs(ride.roll) < .002)
})

test('Eifel crests and dips load the four springs once, along the road tangent only', () => {
  const eifel = layoutFor('eifel')
  for (const spec of CARS) for (const station of [7201,1275]) {
    const ride = new Suspension(spec), p = eifel.sample(station)
    const road = eifel.locate(p.x,p.z)
    const pose = {...p, vx:42*p.nz, vz:-42*p.nx}
    const bend = Math.max(-.32*9.81, Math.min(.38*9.81, road.curvatureY * 42**2))
    const force = () => ride.normal.reduce((a,b)=>a+b,0)
    // Omit visual speed to isolate a sustained vertical curve from pavement ripple.
    ride.sample(eifel,pose,road)
    const target = spec.massKg*(9.81+bend)
    assert.ok(Math.abs(force()-target)<.01)
    hold(ride,pose,360)
    assert.ok(Math.abs(force()-target)<.01)
    assert.ok(ride.heave*bend < 0)
    for (const load of ride.normal) assert.ok(load>0)
    // The same speed directly across the track adds no crest load.
    pose.vx = 42*p.nx
    pose.vz = 42*p.nz
    ride.sample(eifel,pose,road)
    hold(ride,pose,360)
    assert.ok(Math.abs(force()-spec.massKg*9.81)<.01)
    near(ride.heave,0)
  }
})
