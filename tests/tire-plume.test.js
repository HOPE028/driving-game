import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle } from '../physics.js'
import { layoutFor, runoffGrip } from '../layout.js'
import { TimeTrial, stepSize as dt } from '../session.js'
import { TirePlume, capacity } from '../tire-plume.js'

test.beforeEach(t => {
  const random = Math.random
  let seed = 35
  Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
  t.after(() => { Math.random = random })
})

const sand = { surface: 'gravel', grip: runoffGrip.gravel }
test('stage tires throw dust or snow powder when dry and mist in rain', () => {
  for (const [id,kind] of [['mesa','dirt'],['kelo','snow']]) for (const wet of [0,1]) {
    const {car,advance} = rolling(130)
    const track = layoutFor(id)
    car.wetness = wet
    car.suspension.sample(track,car)
    car.rearSlip = .9
    const live = advance(2,null,8)
    const kinds = new Set([wet ? 'mist' : kind])
    if (kind==='dirt') kinds.add('grain')
    assert.deepEqual(new Set(live.map(p => p.kind)), kinds)
    assert.ok(live.length<capacity && live.every(p => Number.isFinite(p.baseY+p.y)))
  }
})

function rolling(kph) {
  const car = new Vehicle(CARS.find(spec => spec.id === 'r35'))
  const plume = new TirePlume()
  car.forwardSpeed = kph / 3.6
  car.speed = Math.abs(car.forwardSpeed)
  car.vz = -car.forwardSpeed
  car.gear = 2
  car.rpm = car.roadRpm(2)
  function advance(seconds, input, rearExcess = 0) {
    for (let i = 0; i < seconds / dt; i++) {
      if (input) car.step(dt, input)
      else { // Hold road and tread speeds constant for surface comparisons.
        car.z += car.vz * dt
        car.frontSpin += car.forwardSpeed * dt / (car.spec.frontWheelRadius ?? car.spec.wheelRadius)
        car.rearSpin += (car.forwardSpeed + rearExcess) * dt / car.spec.wheelRadius
      }
      plume.step(car, dt)
    }
    return plume.particles.slice(0, plume.count)
  }
  return { car, plume, advance }
}

test('a first-gear Silvia launch throws gravel from the spinning rears before walking pace', () => {
  const car = new Vehicle(CARS.find(spec => spec.id === 's13'))
  const track = layoutFor('bahrain'), run = new TimeTrial(car, track)
  const plume = new TirePlume()
  car.reset(12, -350)
  run.road = track.locate(car.x, car.z)
  car.tc = false
  for (let i = 0; i < 24; i++) {
    run.step({ throttle: 1 })
    plume.step(car, dt)
  }
  assert.ok(car.gear === 1 && car.speed < .7 && car.rearSlip > .9 && car.frontSlip === 0)
  assert.ok(car.tireContacts.every(p => p.surface === 'gravel'))
  const live = plume.particles.slice(0, plume.count)
  assert.deepEqual(new Set(live.map(p => p.kind)), new Set(['sand','grain']))
  assert.ok(live.every(p => p.z > car.z && p.vz > 0))
})

test('a first-gear GT-R launch kicks sand from both driven axles before walking pace', () => {
  for (const [id, x, z, kind] of [
    ['mesa', 0, -40, 'dirt'], ['mesa', 9, -40, 'dirt'], ['bahrain', 12, -350, 'sand'],
  ]) {
    const car = new Vehicle(CARS.find(spec => spec.id === 'r35'))
    const track = layoutFor(id), run = new TimeTrial(car, track), plume = new TirePlume()
    car.reset(x, z)
    run.road = track.locate(x, z)
    car.tc = false
    for (let i = 0; i < 15; i++) {
      run.step({ throttle: 1 })
      plume.step(car, dt)
    }
    assert.ok(car.gear === 1 && car.speed < .7)
    const live = plume.particles.slice(0, plume.count)
    for (const front of [true, false]) {
      const axle = live.filter(p => (p.z < car.z) === front)
      assert.ok(axle.some(p => p.kind === 'grain' && p.vz > 0))
      assert.ok(axle.some(p => p.kind === kind && p.alpha > .01))
    }
  }
})

test('slow tread spin disturbs sand even at rest, while gentle rolling stays quiet', () => {
  for (const patch of [sand, layoutFor('mesa').locate(0, -40)]) for (const kph of [0, 1]) {
    const { car, advance } = rolling(kph)
    car.tireContacts.fill(patch)
    assert.equal(advance(.2).length, 0)
    const live = advance(.1, null, .35)
    assert.deepEqual(new Set(live.map(p => p.kind)), new Set(['grain', patch === sand ? 'sand' : 'dirt']))
    assert.ok(live.every(p => p.z > car.z && p.alpha > 0))
    assert.ok(advance(.1).every(p => p.age >= .09))
  }
})

test('excess tread speed increases spray at a fixed road speed, including in reverse', () => {
  for (const sign of [-1, 1]) {
    const counts = [0, 4, 12].map(extra => {
      const { car, advance } = rolling(5 * sign)
      advance(dt) // Establish axle angles before crossing onto gravel.
      car.tireContacts[2] = sand
      const live = advance(.4, null, sign * extra)
      const grains = live.filter(p => p.kind === 'grain')
      const dust = live.filter(p => p.kind === 'sand')
      assert.ok(grains.length && grains.every(p => sign * p.vz > 0))
      return [grains.length, dust.length, dust[0].alpha]
    })
    counts[0].forEach((value, i) => assert.ok(value < counts[1][i] && counts[1][i] < counts[2][i]))
  }
})

test('stationary spray follows signed rotation, never stale slip, free revs or unloaded wheels', () => {
  for (const sign of [-1, 1]) {
    const { car, advance } = rolling(0)
    car.tireContacts.fill(sand)
    car.rpm = car.spec.redline
    car.rearSlip = 1
    car.wheelspin = 12
    assert.equal(advance(.2).length, 0)
    car.suspension.normal.fill(0)
    assert.equal(advance(.4, null, sign * 12).length, 0)
    car.suspension.normal[2] = 3000
    assert.equal(advance(.1).length, 0)
    const live = advance(.2, null, sign * 12)
    assert.ok(live.length && live.every(p => p.x > 0 && sign * p.vz > 0))
    const old = advance(.1)
    assert.ok(old.every(p => p.age >= .09))
  }
})

test('only the tire entering sand throws dust and grit, which settle at different rates', () => {
  const { car, advance } = rolling(54)
  assert.equal(advance(.5).length, 0)
  car.tireContacts[1] = sand // Front left
  const first = advance(dt)
  assert.deepEqual(new Set(first.map(p => p.kind)), new Set(['sand', 'grain']))
  assert.ok(first.every(p => p.x < car.x && p.z < car.z))
  advance(.5)
  car.tireContacts[1] = null
  const lingering = advance(1)
  assert.ok(lingering.length && lingering.every(p => p.kind === 'sand' && p.z > car.z && p.age >= .99))
  assert.equal(advance(5).length, 0)
})

test('faster sand passes produce larger and longer-lived trails', () => {
  const runs = [18, 54, 97].map(kph => {
    const { car, advance } = rolling(kph)
    car.tireContacts.fill(sand)
    // Compare the main body of each plume, excluding nearly faded particles.
    const dust = advance(5).filter(p => p.kind === 'sand' && p.age < .7 * p.life)
    const mean = f => dust.reduce((sum, p) => sum + f(p), 0) / dust.length
    return {
      count: dust.length, lifetime: mean(p => p.life), height: mean(p => p.y),
      spread: mean(p => Math.abs(p.x)), distance: mean(p => p.z - car.z)
    }
  })
  for (const key of Object.keys(runs[0])) {
    assert.ok(runs[0][key] < runs[1][key] && runs[1][key] < runs[2][key], key)
  }
})

test('only the slipping F1 slick emits smoke until the car switches back to axle slip', () => {
  const car = new Vehicle(CARS.find(spec => spec.id === 'f1')), plume = new TirePlume()
  car.speed = 30
  car.vz = -car.speed
  car.frontSlip = 1
  car.slicks.active = true
  car.slicks.slip[1] = 1
  for (let i = 0; i < 30; i++) plume.step(car, dt)
  assert.deepEqual(plume.emitting, [null, 'smoke', null, null])
  assert.ok(plume.count > 0 && plume.particles.slice(0, plume.count).every(p => p.x < 0))
  car.slicks.active = false
  plume.step(car, dt)
  assert.deepEqual(plume.emitting, ['smoke', 'smoke', null, null])
})

test('handbrake slides make lingering smoke in the dry and spray in the wet', () => {
  for (const wet of [0, 1]) {
    const { car, advance } = rolling(85)
    car.wetness = wet
    const slide = advance(.5, { throttle: 1, handbrake: 1, steer: 1 })
    assert.ok(car.drifting && slide.length > 0)
    assert.ok(slide.every(p => p.kind === (wet ? 'mist' : 'smoke')))
    car.reset()
    assert.equal(advance(1.5).length > 0, !wet)
  }
})

test('sustained drifts build progressively denser smoke even when rear slip saturates', () => {
  for (const id of ['r35','s13']) {
    const slides = [.5, .75, 1].map(steer => {
      const car = new Vehicle(CARS.find(spec => spec.id === id))
      const run = new TimeTrial(car, layoutFor('drift')), plume = new TirePlume()
      for (let i = 0; i < 720; i++) {
        run.step({ throttle: 1, steer: i >= 180 ? steer : 0, handbrake: +(i >= 180 && i < 228) })
        plume.step(car, dt)
      }
      assert.ok(car.drifting)
      if (id === 's13') assert.equal(car.rearSlip, 1)
      const fresh = plume.particles.slice(0, plume.count).filter(p => p.age < .99)
      assert.ok(fresh.length && fresh.every(p => p.kind === 'smoke' && p.alpha <= .55))
      return { count: fresh.length, alpha: fresh.reduce((sum,p) => sum + p.alpha, 0) / fresh.length }
    })
    const [light, medium, heavy] = slides
    assert.ok(light.count < medium.count && medium.count < heavy.count)
    assert.ok(light.alpha < medium.alpha && medium.alpha < heavy.alpha && heavy.alpha > 2 * light.alpha)
  }
})

test('smoke ramps up and fades per contact, with no carryover across surfaces or resets', () => {
  const { car, plume, advance } = rolling(54)
  car.drifting = true
  car.driftAngle = .5
  assert.equal(advance(.5).length, 0)
  car.rearSlip = 1
  car.tireContacts[3] = sand
  const start = advance(.2).filter(p => p.kind === 'smoke')
  assert.ok(start.length && start.every(p => p.x > 0 && p.alpha < .4))
  const sustained = advance(1).filter(p => p.age < .1)
  assert.deepEqual(new Set(sustained.map(p => p.kind)), new Set(['smoke','sand','grain']))
  assert.ok(sustained.filter(p => p.kind === 'smoke').every(p => p.alpha > .5))
  car.rearSlip = 0
  const release = advance(.2).filter(p => p.kind === 'smoke' && p.age < .19)
  assert.ok(release.length && release.every(p => p.alpha < .51))
  assert.ok(advance(.6).every(p => p.kind !== 'smoke' || p.age > .3))
  car.rearSlip = 1
  car.tireContacts[3] = null
  car.suspension.normal[2] = 0
  const switched = advance(.2).filter(p => p.age < .19)
  assert.ok(switched.length && switched.every(p => p.kind === 'smoke' && p.x < 0 && p.alpha < .4))
  car.suspension.normal.fill(0)
  assert.ok(advance(.2).every(p => p.age >= .19))
  plume.reset()
  car.suspension.normal.fill(3000)
  car.speed = car.forwardSpeed = car.vz = 0
  assert.equal(advance(.5).length, 0)
})

test('sustained four-wheel spray reuses the fixed pool and reset clears the wake', () => {
  const { car, plume, advance } = rolling(200)
  const pool = new Set(plume.particles)
  car.tireContacts.fill(sand)
  const live = advance(10, null, 100)
  assert.ok(live.length <= capacity && live.some(p => p.age < .05))
  assert.ok(live.every(p => pool.has(p) && p.y >= 0 && Number.isFinite(p.x + p.y + p.z)))
  plume.reset()
  assert.equal(plume.count, 0)
  car.speed = car.forwardSpeed = car.vz = car.wheelspin = 0
  assert.equal(advance(.5).length, 0)
})

test('spray and gravel follow the launch grade above and below the grid', () => {
  for (const grade of [-.15, .15]) {
    const { car, advance } = rolling(85)
    car.wetness = 1
    const elevation = z => (300 - z)*grade
    // The asphalt wheels use the center sample. One gravel wheel has
    // its own contact. Both wakes should stay on the same slope.
    car.suspension.road = { grade, nx: 1, nz: 0 }
    car.tireContacts[1] = { ...sand, grade, nx: 1, nz: 0 }
    let live
    for (let i = 0; i < 90; i++) {
      const z = car.z + car.vz*dt
      car.suspension.road.baseY = elevation(z)
      car.tireContacts[1].baseY = elevation(z - car.suspension.centers[1].along)
      live = advance(dt)
    }
    assert.deepEqual(new Set(live.map(p => p.kind)), new Set(['grain', 'mist']))
    assert.ok(live.every(p => Math.abs(p.baseY - elevation(p.z)) < 1e-9 && p.y >= .012))
  }
})

test('crash smoke comes from the engine bay at rest, including with separate wet street spray',()=>{
  for(const id of ['r35','f1']){
    const car=new Vehicle(CARS.find(spec=>spec.id===id))
    const plume=new TirePlume()
    car.suspension.road={baseY:43,nx:1,nz:0,grade:.12}
    car.parts={engine:.24}
    const emit=()=>{
      for(let i=0;i<30;i++)plume.step(car,dt,true)
      return plume.particles.slice(0,plume.count)
    }
    assert.equal(emit().length,0)
    for(const [damage,kind] of [[.25,'steam'],[.65,'engine'],[1,'engine']]){
      car.parts.engine=damage
      const cloud=emit()
      assert.ok(cloud.length>0&&cloud.every(p=>p.kind===kind))
      assert.ok(cloud.every(p=>id==='f1'?p.z>0:p.z<0))
      assert.ok(cloud.every(p=>p.y>0&&Math.abs(p.baseY-43+.12*p.z)<1e-8))
      plume.reset()
      assert.equal(plume.count,0)
    }
  }
})

test('only the damaged tire scrubs and a bare rim throws sparks on pavement', () => {
  for (const kph of [-40, 40]) {
    const { car, advance, plume } = rolling(kph)
    car.parts = { engine: 0, tires: [0, 0, 0, .24] }
    assert.equal(advance(.5).length, 0)
    car.parts.tires[3] = .45
    const wisps = advance(1)
    assert.ok(wisps.length > 0 && wisps.every(p => p.kind === 'smoke' && p.x < 0))
    plume.reset()
    car.parts.tires[3] = 1
    const sparks = advance(1).filter(p => p.kind === 'spark')
    assert.ok(sparks.length > 0 && sparks.every(p => p.x < 0 && p.vx < 0 && p.vz*kph > 0))
    assert.ok(sparks.every(p => p.y >= .012 && Number.isFinite(p.baseY + p.y)))
    car.suspension.normal[3] = 0
    assert.equal(advance(.5).some(p => p.kind === 'spark'), false)
    car.suspension.normal[3] = 3000
    for (const patch of [sand, {surface:'snow'}, {surface:'grass'}]) {
      car.tireContacts[3] = patch
      assert.equal(advance(.5).some(p => p.kind === 'spark'), false)
    }
    plume.reset()
    assert.equal(plume.count, 0)
    assert.equal(plume.sparks[3], 0)
  }
})

test('wet street spray allows rim sparks without duplicating mist or sparking at rest', () => {
  for (const kph of [0, 45]) {
    const { car, plume } = rolling(kph)
    car.parts = { engine: 0, tires: [1, 0, 0, 0] }
    car.wetness = 1
    for (let i = 0; i < 60; i++) plume.step(car, dt, true)
    const live = plume.particles.slice(0, plume.count)
    assert.equal(live.length > 0, kph > 0)
    assert.ok(live.every(p => p.kind === 'spark' && p.x > 0))
  }
})
