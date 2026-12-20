import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { layoutFor } from '../layout.js'
import { CityProps } from '../city-props.js'
import { contactOverlap, resolveContact } from '../vehicle-contact.js'
import { OnlineLaps } from '../online-laps.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import { controls, stageDriver } from './lap-driver.js'

beforeEach(t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
})

const spec = CARS.find(c => c.id === 'r35')
const trial = id => new TimeTrial(new Vehicle(spec), layoutFor(id))

// Probe real tire contacts and the collision solver for a single fixed tick.
function probe(run, s, offset, yaw = 0, outward = 0) {
  const p = run.track.sample(s)
  run.car.reset(p.x + offset * p.nx, p.z + offset * p.nz, p.yaw + yaw)
  run.car.vx = outward
  run.road = run.track.locate(run.car.x, run.car.z)
  run.step({ throttle: 1 })
}

// Place the car a fraction of a tick before the timing beam.
function cross(run, offset = 0) {
  run.car.reset(offset, .1)
  run.car.vz = -30
  run.road = run.track.locate(offset, .1)
  run.distance = run.road.s - (run.approachTicks === null ? 0 : run.track.length)
  run.step({ throttle: 1 })
}

test('one tire off tarmac for one tick disqualifies only the world result', () => {
  for (const [id, s, offset, yaw, tire, material] of [
    ['bahrain', 50, 7.1, -.25, 0, 'gravel'], // sand
    ['tsukuba', 879, -5.73, .035, 1, 'kerb'],
    ['tsukuba', 1400, 4.5, .25, 2, 'grass'],
    ['tsukuba', 1400, -4.5, -.25, 3, 'grass'],
  ]) {
    const run = trial(id)
    run.startFlyingLap()
    cross(run)
    assert.equal(run.worldInvalidReason, null)
    probe(run, s, offset, yaw)
    assert.equal(run.road.surface, 'asphalt')
    const patches = run.car.tireContacts.map(p => p.surface)
    assert.equal(patches[tire], material)
    assert.equal(patches.filter(s => s !== 'asphalt').length, 1)
    const reason = material === 'kerb' ? 'Kerb contact' : 'Off tarmac'
    assert.equal(run.worldInvalidReason, reason)
    probe(run, s + 1, 0)
    assert.equal(run.worldInvalidReason, reason)
    assert.equal(run.invalid, false)
    run.startFlyingLap()
    assert.equal(run.worldInvalidReason, null)
  }
})

test('the asphalt shoulder counts, grass on the timing beam affects both laps', () => {
  const run = trial('tsukuba')
  const events = []
  run.onLapStart = () => events.push(['start', run.worldInvalidReason])
  run.finish = () => events.push(['finish', run.worldInvalidReason])
  run.startFlyingLap()
  probe(run, -20, 7.45)
  assert.equal(run.worldInvalidReason, null) // before the line
  cross(run, 7.1)
  assert.ok(run.car.tireContacts.some(p => p.lateral > p.halfWidth))
  assert.equal(run.worldInvalidReason, null)
  cross(run, 7.45)
  cross(run)
  assert.deepEqual(events, [
    ['start', null], ['finish', 'Off tarmac'], ['start', 'Off tarmac'],
    ['finish', 'Off tarmac'], ['start', null],
  ])
  assert.equal(run.records.read(false).count, 2)
  assert.ok(Number.isFinite(run.best) && run.ghost.length)
})

test('any barrier correction disqualifies even with no damage or audible impact', () => {
  for (const id of ['monaco', 'mesa', 'kelo']) for (const outward of [0, .2, 25]) {
    const run = trial(id)
    run.setDamageEnabled(false)
    const offset = run.track.sample(25).right - spec.width / 2 + .1
    probe(run, 25, offset, 0, outward)
    assert.ok(run.road.lateral < offset)
    assert.equal(run.worldInvalidReason, 'Wall contact')
    assert.equal(run.car.damage, 0)
    assert.equal(run.invalid, false)
    probe(run, 26, 0)
    assert.equal(run.worldInvalidReason, 'Wall contact')
    cross(run)
    assert.equal(run.worldInvalidReason, null)
    assert.ok(Number.isFinite(run.best) && run.ghost.length)
  }
})

// Only barriers are solid on current solo courses. Exercise the same car
// and block solvers as races and city touring inside a timed fixture.
for (const obstacle of [false, true]) {
  const reason = obstacle ? 'Obstacle contact' : 'Vehicle contact'
  test(reason + ' preserves a personal lap but sends clean=false', async () => {
    const run = trial('tsukuba')
    run.setDamageEnabled(false)
    const sent = [], reports = []
    const online = new OnlineLaps(() => 'TestDriver', () => false,
      (_, message) => reports.push(message), async (action, data) => {
        if (action === 'finish') sent.push(data)
        return {id:'fixture'}
      })
    online.attach(run)
    run.startFlyingLap()
    cross(run)
    if (obstacle) {
      const props = new CityProps()
      props.addBox(13, -30, 10, 12)
      run.track = {...run.track, wallContact:car => props.contact(car)}
      probe(run, 30, 7.25)
      assert.ok(run.car.x < 7.25)
    } else {
      const other = trial('tsukuba')
      run.vehicleContacts = () => {
        const car = run.car
        other.car.reset(car.x + spec.width - .03, car.z, car.yaw)
        other.car.vx = car.vx
        other.car.vz = car.vz
        assert.ok(contactOverlap(car, other.car))
        assert.equal(run.worldInvalidReason, null) // a query alone is harmless
        const hit = resolveContact(other.car, car)
        assert.ok(hit.depth > .02)
        assert.equal(hit.closing, 0) // no impulse or damage callback
        assert.equal(other.worldInvalidReason, reason)
      }
      probe(run, 30, 0)
      run.vehicleContacts = null
    }
    assert.equal(run.car.damage, 0)
    assert.equal(run.invalid, false)
    assert.equal(run.worldInvalidReason, reason)
    probe(run, 31, 0)
    cross(run)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(run.worldInvalidReason, null)
    assert.equal(run.records.read(false).count, 1)
    assert.ok(Number.isFinite(run.best) && run.ghost.length)
    assert.deepEqual(sent.map(({valid,clean}) => [valid,clean]), [[true,false]])
    assert.deepEqual(reports, ['Personal only · ' + reason])
  })
}

test('a car hit on the timing beam disqualifies both adjacent laps only', () => {
  const run = trial('tsukuba'), other = new Vehicle(spec), finished = []
  run.finish = () => finished.push(run.worldInvalidReason)
  run.startFlyingLap()
  cross(run)
  run.vehicleContacts = () => {
    other.reset(run.car.x + spec.width - .02, run.car.z)
    other.vx = -8
    assert.ok(resolveContact(run.car, other).closing > 7)
  }
  cross(run)
  assert.equal(run.worldInvalidReason, 'Vehicle contact')
  run.vehicleContacts = null
  cross(run)
  cross(run)
  assert.deepEqual(finished, ['Vehicle contact', 'Vehicle contact', null])
  assert.equal(run.records.read(false).count, 3)
})

test('stage limits follow the road mesh, including a single tire across a curved edge', () => {
  for (const [id, side, station] of [['mesa', -1, 994], ['kelo', 1, 2368.5]]) {
    const run = trial(id)
    const {track, car} = run
    probe(run, 25, 8.5 * side)
    assert.ok(Math.abs(run.road.lateral) > run.road.halfWidth) // AI line width
    assert.equal(run.worldInvalidReason, null)

    // Isolate the surface rule before wall correction. Place one front tire
    // 1 mm either side of the same road edge. The material never changes.
    const i = track.centerline.findIndex(p => p.s > station)
    const a = track.centerline[i], b = track.centerline[i + 1]
    const width = side > 0 ? 'right' : 'left'
    const midX = (a.x + side*a[width]*a.nx + b.x + side*b[width]*b.nx) / 2
    const midZ = (a.z + side*a[width]*a.nz + b.z + side*b[width]*b.nz) / 2
    const yaw = a.yaw - .4*side, c = Math.cos(yaw), s = Math.sin(yaw)
    const {across, along} = car.suspension.centers[side > 0 ? 0 : 1]
    for (const d of [-.001, .001]) {
      const x = midX + side*d*a.nx, z = midZ + side*d*a.nz
      car.reset(x - c*across + s*along, z + s*across + c*along, yaw)
      run.road = track.locate(car.x, car.z)
      run.sampleTires()
      assert.ok(car.tireContacts.every(p => p.surface === track.surface))
      assert.equal(run.worldTrackLimit(), d > 0 ? 'Off stage' : null)
    }
  }
})

test('backtracking still invalidates both paths, while races and drift never open a world lap', () => {
  const run = trial('tsukuba')
  for (let i = 0; i < 240; i++) run.step({ brake: 1 })
  assert.equal(run.invalid, true)
  assert.equal(run.worldInvalidReason, 'Wrong way')
  cross(run)
  assert.equal(run.records.read(false).count, 0)
  run.onLapStart = run.finish = () => assert.fail('Solo callback')
  run.reset(true, 1)
  cross(run, 7.45)
  assert.equal(run.raceFinished, true)
  assert.equal(run.worldInvalidReason, null)
  run.setTrack(layoutFor('drift'))
  cross(run)
  assert.equal(run.worldInvalidReason, null)
})

for (const id of ['tsukuba', 'mesa', 'kelo']) test(id + ' allows a full clean flying lap on its own surface', () => {
  const run = trial(id)
  const {track, car} = run
  const drive = track.surface ? stageDriver(track, false)
    : () => controls(track, car.x, car.z, car.yaw, car.speed, run.road.s, false)
  const events = []
  run.onLapStart = () => events.push(['start', run.lap, run.ticks, run.worldInvalidReason])
  run.finish = () => events.push(['finish', run.lap, run.worldInvalidReason])
  run.startFlyingLap()
  let keys
  for (let i = 0; i < 270 / stepSize && run.lap === 1; i++) {
    if (i % 12 === 0) keys = drive(run)
    run.step(keys)
  }
  assert.deepEqual(events, [['start', 1, 0, null], ['finish', 1, null], ['start', 2, 0, null]])
  assert.equal(run.best, run.lastLap)
})
