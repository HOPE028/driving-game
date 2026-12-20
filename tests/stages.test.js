import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { layoutFor } from '../layout.js'
import { trackInfo } from '../tracks.js'
import { stageSurfaces } from '../stage-surfaces.js'
import { planLine } from '../driving-line-plan.js'
import { AIField } from '../ai-drivers.js'
import { Vehicle } from '../physics.js'
import { hull } from '../impact-physics.js'
import { TimeTrial } from '../session.js'
import { tirePrintPixels } from '../aggregate.js'

test('dirt prints keep the original gravel visible under both axles', () => {
  let seed = 6041
  const {pixels,width,height} = tirePrintPixels(() => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0
    return seed / 4294967296
  })
  let core = 0, edge = 0, maxAlpha = 0
  for (let x = 0; x < width; x++) {
    let highlights = 0
    for (let y = 0; y < height; y++) {
      const i = 4*(y*width+x), alpha = pixels[i+3]/255
      maxAlpha = Math.max(maxAlpha,alpha)
      if (pixels[i] > 180 && alpha > .06) highlights++
      if (x === 0 || x === width-1) edge = Math.max(edge,alpha)
      if (x === width/2) core += alpha/height
    }
    assert.ok(highlights < height*.65, 'continuous bright edge')
  }
  assert.ok(edge < .03 && core > .08 && core < .2)
  assert.ok((1-maxAlpha)**2 > .4)
})

const truck = CARS.find(spec => spec.id === 'raptor')
const tires = truck.surfaceGrip

for (const [id, surface, length, turns] of [
  ['mesa', 'dirt', 3300, 12], ['kelo', 'snow', 3950, 14],
]) {
  const track = layoutFor(id)
  const { centerline, sample, locate } = track
  const soil = stageSurfaces[surface]

  test(id + ' closes at the level timing straight with packed surface from wall to wall', () => {
    assert.equal(track.id, id)
    assert.equal(track.surface, trackInfo(id).surface)
    assert.equal(track.length, length)
    assert.deepEqual(sample(0), sample(length))
    const mesa = id === 'mesa'
    for (const s of mesa ? [-60, -30, -.001, 0, 20] : [-390, -70, -.001, 0, 100]) {
      const p = sample(s)
      assert.ok(Math.hypot(p.x, p.z + s) < 1e-6 && p.nx > .99999)
      assert.ok(p.baseY === 0 && p.grade === 0)
    }
    let distance = 0, climb = 0
    for (let i = 0; i < centerline.length; i++) {
      const a = centerline[i], b = centerline[(i + 1) % centerline.length]
      distance += Math.hypot(b.x - a.x, b.z - a.z)
      climb += Math.max(0, b.baseY - a.baseY)
      const p = sample((a.s + (b.s || length)) / 2)
      // The short parabolic crests have much tighter vertical curvature.
      // Bound the chord error against the visible mesh even there.
      assert.ok(Math.abs(p.grade) < (mesa ? .21 : .1))
      assert.ok(Math.abs(p.curvatureY) < (mesa ? .024 : .002))
      assert.ok(Math.abs(b.baseY - a.baseY - p.grade * ((b.s || length) - a.s)) < (mesa ? .005 : .001))
      // Search globally so adjacent bends can't accidentally claim a wall.
      for (const d of [-p.left, 0, p.right]) {
        const q = locate(p.x + d * p.nx, p.z + d * p.nz)
        assert.ok(Math.abs(q.s - p.s) < .001 && Math.abs(q.lateral - d) < .02)
        assert.ok(Math.abs(q.baseY - p.baseY) < (mesa ? .01 : .002) && Math.abs(q.grade - p.grade) < .001)
        assert.ok(q.halfWidth >= 5 && q.barrier > q.halfWidth + truck.width)
        assert.equal(q.surface, surface)
        assert.equal(q.soil, soil)
        assert.equal(q.grip, surface === 'dirt' ? .76 : .62)
        if (!d) continue
        assert.equal(track.barrierMaterial(q.index, Math.sign(d)), 'concrete')
        assert.ok(Math.abs(q.barrier - Math.abs(d)) < .02)
        assert.ok(Math.sign(d) * (q.wallNx * p.nx + q.wallNz * p.nz) > .95)
      }
    }
    assert.ok(Math.abs(distance - length) < .1 && climb > (mesa ? 160 : 25))
  })

  test(id + ' keeps the truck body on packed ground at both race grids and two abreast through the bends', () => {
    function fits(x, z, nx, nz) {
      for (const d of [-truck.width / 2, truck.width / 2]) {
        for (const f of [-truck.length / 2, truck.length / 2]) {
          const q = locate(x + d*nx + f*nz, z + d*nz - f*nx)
          assert.ok(Math.abs(q.lateral) < q.barrier)
          assert.equal(q.soil, soil)
        }
      }
    }
    const player = new TimeTrial(new Vehicle(truck), track, null, null, 1)
    const field = new AIField(player, 'normal', true)
    for (const {car} of field.entries) fits(car.x, car.z, 1, 0)
    for (const x of [-3.1, 0, 3.1]) fits(x, 0, 1, 0)
    assert.equal(track.corners.length, turns)
    for (const [s, outside] of track.corners) {
      assert.ok((sample(s + 2).yaw - sample(s - 2).yaw) * outside > 0)
      const p = sample(s)
      for (const d of [-1.55, 1.55]) fits(p.x + d*p.nx, p.z + d*p.nz, p.nx, p.nz)
    }
  })

  test(id + ' uses the same grip for wheel contacts, rivals and the suggested line', () => {
    for (const spec of CARS) {
      const run = new TimeTrial(new Vehicle(spec), track, null, null, 1)
      run.sampleTires()
      const grip = soil.grip * (spec.surfaceGrip?.[surface] ?? 1)
      assert.ok(Math.abs(run.car.surfaceGrip - grip) < 1e-9, spec.id)
      assert.equal(planLine(track,spec).path[0].grip, grip, spec.id)
      assert.equal(new AIField(run,'normal').route.surfaceGrip, grip, spec.id)
    }
  })

  test(id + ' applies the same tire fitment, drag and roughness across the former shoulders', () => {
    assert.equal(soil.plow, surface === 'dirt' ? .145 : .08)
    for (const surfaceGrip of [undefined, tires]) {
      const multiplier = surfaceGrip?.[surface] ?? 1
      const car = new Vehicle({ ...truck, surfaceGrip })
      const run = new TimeTrial(car, track)
      for (const offset of [0, -7, 7, -9, 9]) {
        car.reset(offset, -50)
        run.road = locate(car.x, car.z)
        run.sampleTires()
        for (const patch of car.tireContacts) {
          assert.equal(patch.soil, soil)
          assert.equal(patch.grip, soil.grip * multiplier)
        }
        assert.equal(car.surfaceGrip, soil.grip * multiplier)
      }
      run.setTrack(layoutFor('tsukuba'))
      run.sampleTires()
      assert.equal(car.surfaceGrip, 1)
      assert.deepEqual(car.tireContacts, [null, null, null, null])
    }
  })

  test(id + ' resolves a sideways truck against either concrete wall and resets at the line', () => {
    for (const side of [-1, 1]) {
      const car = new Vehicle(truck), run = new TimeTrial(car, track)
      const hit = []
      run.onContact = (...args) => hit.push(args)
      car.reset(side * (11 - truck.length * .45), -50, Math.PI / 2)
      car.vx = side * 8
      run.road = locate(car.x, car.z)
      run.finishStep()
      assert.equal(hit.length, 1)
      assert.equal(hit[0][3], 'concrete')
      assert.ok(car.damage > 0 && side * car.vx < 0)
      assert.ok(run.road.barrier - Math.abs(run.road.lateral) >= truck.length / 2 - 1e-6)
      run.reset()
      assert.deepEqual([car.x, car.z, car.damage, run.distance, run.elapsed], [0, 0, 0, 0, 0])
    }
  })

  test(id + ' contains a 198 km/h truck at every outside bend without snagging the bumper', () => {
    for (const [s, side] of track.corners) {
      const p = sample(s), d = side * ((side < 0 ? p.left : p.right) - 3.2)
      const car = new Vehicle(truck), run = new TimeTrial(car, track)
      car.reset(p.x + d*p.nx, p.z + d*p.nz, p.yaw)
      car.speed = car.forwardSpeed = 55
      car.vx = 55*p.nz
      car.vz = -55*p.nx
      car.gear = 5
      run.road = locate(car.x, car.z)
      let hit = false
      for (let tick = 0; tick < 240; tick++) {
        run.step({throttle:1})
        const {wallNx, wallNz, index} = run.road
        if (!hit && car.damage) {
          hit = true
          assert.ok(car.vx*wallNx + car.vz*wallNz < 0 && car.forwardSpeed > 40)
        }
        const nx = Math.cos(car.yaw), nz = -Math.sin(car.yaw)
        const tilted = hull(car).spec
        for (const {width,length} of tilted === truck ? [truck] : [truck,tilted]) {
          for (const x of [-width/2, width/2]) for (const z of [-length/2, length/2]) {
            const q = locate(car.x + x*nx - z*nz, car.z + x*nz + z*nx, index, true)
            assert.ok(Math.abs(q.lateral) <= q.barrier + .005, 'corner through wall at ' + q.s)
          }
        }
      }
      assert.ok(hit, 'missed outside wall at ' + s)
    }
  })
}
