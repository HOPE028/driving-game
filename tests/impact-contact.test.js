import test from 'node:test'
import assert from 'node:assert/strict'
import { AIField } from '../ai-drivers.js'
import { CARS } from '../cars.js'
import { layoutFor } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial } from '../session.js'

const spec = CARS[0]

function listen(trial) {
  const events = []
  trial.onContact = (x, z, speed, material, slide) => events.push({ x, z, speed, material, slide })
  return events
}

// The player crosses the lane at 10 m/s, facing world -X. A rival's
// nose touches the player's door from either direction along world Z.
function crossTraffic(side, speed, contact = true) {
  const player = new TimeTrial(new Vehicle(spec), layoutFor('tsukuba'), null, null, 1)
  const field = new AIField(player, 'normal', contact)
  const rival = field.bots[0].trial
  const door = listen(player), nose = listen(rival)
  const car = player.car
  player.running = true
  car.reset(car.x, car.z, Math.PI / 2)
  car.vx = -10
  const gap = (spec.width + spec.length) / 2 - .06
  rival.car.reset(car.x, car.z - side * gap, side > 0 ? Math.PI : 0)
  rival.car.vz = side * speed
  field.step({})
  return { door, nose, car }
}

test('a rotated side hit reports each car’s own panel, impulse and relative slide', () => {
  for (const side of [-1, 1]) {
    const { door, nose, car } = crossTraffic(side, 16)
    assert.equal(door.length, 1)
    assert.equal(nose.length, 1)
    assert.ok(door[0].x * side > .8 && Math.abs(door[0].z) < .2)
    assert.ok(nose[0].z < -2 && Math.abs(nose[0].x) < .2)
    assert.equal(door[0].material, 'car')
    // A slightly off-centre hit rotates the panel before friction acts.
    assert.ok(Math.abs(door[0].slide - 10) < .6)
    assert.equal(door[0].slide, nose[0].slide)
    assert.ok(Math.abs(door[0].speed - Math.hypot(car.vx + 10, car.vz)) < .1)
    assert.ok(car.damage > 0)
  }
})

test('a light tap makes contact without damage, separating and ghost cars stay silent', () => {
  const tap = crossTraffic(1, 2)
  assert.equal(tap.door.length, 1)
  assert.ok(tap.door[0].speed > 0 && tap.door[0].speed < 1.75)
  assert.equal(tap.car.damage, 0)
  for (const { door, nose } of [crossTraffic(1, -2), crossTraffic(-1, 16, false)]) {
    assert.equal(door.length + nose.length, 0)
  }
})

test('barriers report their material and separate scrape speed from the blow', () => {
  for (const [id, s, side, material, speed] of [
    ['tsukuba', 60, 1, 'concrete', 1],
    ['tsukuba', 280, -1, 'padding', 8],
    ['tsukuba', 280, 1, 'rail', 8],
    ['monza', 500, 1, 'rail', 8],
  ]) {
    const track = layoutFor(id), p = track.sample(s)
    const car = new Vehicle(spec), trial = new TimeTrial(car, track)
    const events = listen(trial)
    const offset = side * ((side > 0 ? p.right : p.left) - .8)
    car.reset(p.x + offset * p.nx, p.z + offset * p.nz, p.yaw)
    trial.road = track.locate(car.x, car.z)
    const { wallNx: nx, wallNz: nz } = trial.road
    const norm = Math.hypot(nx, nz)
    car.vx = (speed * nx - 22 * nz) / norm
    car.vz = (speed * nz + 22 * nx) / norm
    trial.finishStep()
    assert.equal(events.length, 1)
    const hit = events[0]
    assert.equal(hit.material, material)
    assert.ok(hit.x * side > .8)
    assert.ok(Math.abs(hit.speed - speed) < .01)
    assert.ok(Math.abs(hit.slide - 22) < .01)
    assert.equal(car.damage > 0, speed > 1.75)
  }
})

// Approach the wall on Monaco's paved start straight with the closest
// corner just clear of the barrier. Stop on the first contact tick.
function wallStrike(side, speed, degrees, model = spec) {
  const track = layoutFor('monaco'), p = track.sample(30)
  const car = new Vehicle(model), trial = new TimeTrial(car, track)
  const events = listen(trial)
  const angle = degrees * Math.PI / 180
  const extent = (model.width * Math.cos(angle) + model.length * Math.sin(angle)) / 2
  car.reset(side * ((side > 0 ? p.right : p.left) - extent), p.z, -side * angle)
  car.vx = -speed * Math.sin(car.yaw)
  car.vz = -speed * Math.cos(car.yaw)
  trial.road = track.locate(car.x, car.z)
  trial.running = true
  for (let tick = 0; tick < 12 && !events.length; tick++) trial.step({})
  assert.equal(events.length, 1)
  return car
}

test('faster angled wall hits take a larger share of speed and turn the nose farther away', () => {
  for (const side of [-1, 1]) {
    const low = wallStrike(side, 20, 30)
    const high = wallStrike(side, 60, 30)
    const fast = wallStrike(side, 80, 30)
    assert.ok(low.speed / 20 > .65 && high.speed / 60 < .45)
    assert.ok(fast.speed / 80 < high.speed / 60)
    assert.ok(side * high.yawRate > 1 && side * (fast.yawRate - high.yawRate) > 0)
    assert.ok(side * high.vx < -5 && high.vz < 0)
    assert.ok(low.damage < high.damage && high.damage < fast.damage)
  }
})

test('a fast brush stays steady while a square hit limits bounce and resets slick speeds', () => {
  const formula = CARS.find(car => car.openWheel)
  const brush = wallStrike(1, 80, 1, formula)
  assert.equal(brush.damage, 0)
  assert.ok(brush.speed > 76 && Math.abs(brush.vx) < .01)
  assert.ok(brush.slicks.active)
  const crash = wallStrike(1, 80, 90, formula)
  assert.equal(crash.damage, 1)
  assert.ok(crash.vx < 0 && crash.speed < 8 && Math.abs(crash.yawRate) < .01)
  assert.equal(crash.slicks.active, false)
})
