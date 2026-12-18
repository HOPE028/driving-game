import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { layoutFor, runoffGrip } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'

// The Tsukuba back straight has grass on both sides and no kerbs here.
const track = layoutFor('tsukuba'), p = track.sample(1400)
const grass = -10.5
const surfaces = car => car.tireContacts.map(t => t?.surface ?? 'asphalt')

function start(spec, assists, offset, speed = 0) {
  const car = new Vehicle(spec), trial = new TimeTrial(car, track)
  car.tc = car.abs = car.steeringAssist = assists
  car.reset(p.x + offset*p.nx, p.z + offset*p.nz, p.yaw)
  if (speed) {
    car.speed = car.forwardSpeed = speed
    car.vx = p.nz * speed
    car.vz = -p.nx * speed
    car.gear = 2
    car.rpm = car.roadRpm(2)
  }
  trial.road = track.locate(car.x, car.z)
  trial.sampleTires()
  return trial
}

function launch(spec, assists, offset, gentle = false) {
  const trial = start(spec, assists, offset), { car } = trial
  let initialSpin = 0, excessTravel = 0
  for (let i = 0; i < 2 / stepSize; i++) {
    trial.step({ throttle: gentle ? Math.min(1, (i+1)*stepSize) : 1 })
    if (i < .25 / stepSize) initialSpin = Math.max(initialSpin, car.wheelspin)
    // Excess tread travel catches sustained slip even if both launches
    // eventually reach the same peak wheel speed with TC disabled.
    excessTravel += car.wheelspin * stepSize
  }
  return { car, road: trial.road, initialSpin, excessTravel }
}

for (const id of ['r35', 'gt3rs']) for (const assists of [true, false]) {
  const spec = CARS.find(c => c.id === id)
  const name = id + ' with assists ' + (assists ? 'on' : 'off')

  test(name + ' spins on sudden throttle and pulls toward the grass on split grip', () => {
    const road = launch(spec, assists, 0)
    const turf = launch(spec, assists, grass)
    const gentle = launch(spec, assists, grass, true)
    assert.deepEqual(surfaces(turf.car), Array(4).fill('grass'))
    assert.ok(turf.initialSpin > gentle.initialSpin + 2.5)
    assert.ok(turf.excessTravel > gentle.excessTravel)
    assert.ok(turf.car.speed > 4 && turf.car.speed < .5 * road.car.speed)
    for (const side of [-1, 1]) {
      const offset = side * (p.halfWidth + .25)
      const split = launch(spec, assists, offset)
      const axle = side > 0 ? ['grass', 'asphalt'] : ['asphalt', 'grass']
      assert.deepEqual(surfaces(split.car), [...axle, ...axle])
      assert.equal(split.car.surfaceGrip, (1 + runoffGrip.grass) / 2)
      assert.ok(side * (split.road.lateral - offset) > .03)
      assert.ok(split.car.speed > turf.car.speed && split.car.speed < road.car.speed)
      assert.ok(split.excessTravel > road.excessTravel && split.excessTravel < turf.excessTravel)
    }
  })

  test(name + ' gains sideslip with steering lock and can ease back onto the straight', () => {
    function turn(steer) {
      const trial = start(spec, assists, grass, 18), { car } = trial
      let slip = 0
      for (let i = 0; i < .85 / stepSize; i++) {
        trial.step({ throttle: 1, steer })
        slip = Math.max(slip, Math.abs(car.driftAngle))
      }
      assert.deepEqual(surfaces(car), Array(4).fill('grass'))
      assert.ok(trial.road.lateral > grass && car.forwardSpeed > 15)
      return slip
    }
    const modest = turn(-.35), full = turn(-1)
    assert.ok(full > 1.5 * modest && full < .5)

    const trial = start(spec, assists, grass), { car } = trial
    for (let i = 0; i < 7 / stepSize && car.surfaceGrip < 1; i++) {
      trial.step({ throttle: .55 * Math.min(1, (i+1)*stepSize/.5), steer: -.15 })
    }
    assert.deepEqual(surfaces(car), Array(4).fill('asphalt'))
    assert.equal(car.surfaceGrip, 1)
    assert.ok(car.forwardSpeed > 9 && Math.abs(car.driftAngle) < .1)
    assert.equal(car.damage, 0)
    assert.equal(trial.invalid, false)
  })
}
