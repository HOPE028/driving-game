import test from 'node:test'
import assert from 'node:assert/strict'
import { layoutFor } from '../layout.js'
import { driftRoadFrame, padRadius } from '../drift-layout.js'
import { CARS } from '../cars.js'
import { Suspension } from '../suspension.js'

const track = layoutFor('drift')
const { sample, locate, length, centerline } = track

test('Kirisame Hills has a continuous, level donut pad across the loop seam', () => {
  assert.equal(track.id, 'drift')
  assert.ok(padRadius >= 75)
  for (const s of [-125, -.01, 0, 125]) {
    const p = sample(s)
    assert.ok(Math.hypot(p.x, p.z+s) < 1e-6 && p.nx > .99999)
    assert.equal(p.baseY, 0)
  }
  // Reuse the previous contact hint, including while crossing backwards.
  let hint
  for (let r = 0; r <= padRadius; r += padRadius/8) {
    for (let degree = 0; degree <= 360; degree++) {
      const a = degree*Math.PI/180
      const road = locate(r*Math.cos(a), r*Math.sin(a), hint)
      hint = road.index
      assert.equal(road.surface, 'asphalt')
      assert.equal(road.grip, 1)
      assert.ok(road.baseY === 0 && road.grade === 0)
      assert.ok(road.barrier-Math.abs(road.lateral) >= 4.99)
    }
  }
})

test('the wide course stays clear of neighboring hillsides and has smooth climbs and dips', () => {
  let distance = 0, climb = 0, crests = 0
  for (let i = 0; i < centerline.length; i++) {
    const a = centerline[i], b = centerline[(i+1)%centerline.length]
    distance += Math.hypot(b.x-a.x, b.z-a.z)
    climb += Math.max(0, b.baseY-a.baseY)
    if (a.grade > 0 && b.grade <= 0) crests++
    assert.ok(Math.abs(a.grade-b.grade) < .002 && Math.abs(a.grade) < .11)
    const p = sample((a.s + (b.s || length))/2)
    assert.ok(p.halfWidth >= 16)
    // Include 20 metres behind each barrier for terrain and scenery.
    for (const d of [-p.left-20, -p.left, 0, p.right, p.right+20]) {
      const q = locate(p.x+d*p.nx, p.z+d*p.nz)
      assert.ok(Math.abs(q.s-p.s) < .001 && Math.abs(q.lateral-d) < .01)
      assert.ok(Math.abs(q.baseY-p.baseY) < .001)
      if (d === 0) assert.equal(q.grip, 1)
      else if (Math.abs(d) === p.left || Math.abs(d) === p.right) {
        assert.ok(Math.abs(q.barrier-Math.abs(d)) < .025)
        assert.ok(Math.sign(d)*(q.wallNx*p.nx+q.wallNz*p.nz) > .65)
      }
    }
  }
  assert.ok(Math.abs(distance-length) < .1 && length === 3333)
  assert.ok(climb > 90 && crests === 4)
})

test('linked bends have raised inside kerbs and room to slide through each change of direction', () => {
  assert.equal(track.corners.length, 19)
  for (const [s,outside] of track.corners) {
    const p = sample(s), d = -outside*(p.halfWidth+.6)
    const radius = 4*outside/(sample(s+2).yaw-sample(s-2).yaw)
    assert.ok(radius > 50 && radius < 101)
    const road = locate(p.x+d*p.nx, p.z+d*p.nz)
    assert.equal(road.surface, 'kerb')
    assert.ok(Math.abs(road.height-.068) < 1e-6)
  }
})

test('the displayed wheel plane follows both sides of the entire Drift route', () => {
  const cars = CARS.map(spec => ({ suspension: new Suspension(spec) }))
  for (let i = 0; i < centerline.length; i++) {
    const a = centerline[i], b = centerline[(i+1)%centerline.length]
    const p = sample((a.s + (b.s || length))/2)
    for (const car of cars) for (const d of [1.6-p.halfWidth, 0, p.halfWidth-1.6]) {
      car.x = p.x + d*p.nx
      car.z = p.z + d*p.nz
      const road = Object.freeze(locate(car.x, car.z, i))
      car.suspension.road = road
      for (const slip of [0, -.55, .55, Math.PI/2, Math.PI]) {
        car.yaw = p.yaw + slip
        const frame = driftRoadFrame(track, car)
        assert.equal(car.suspension.road, road)
        // A rigid plane can bridge a small twist at a bend entrance.
        // Bound both buried and suspended wheels, including in reverse.
        const c = Math.cos(car.yaw), s = Math.sin(car.yaw)
        for (const { across, along } of car.suspension.centers) {
          const dx = c*across - s*along, dz = -s*across - c*along
          const plane = frame.baseY + frame.grade*(dx*frame.nz - dz*frame.nx)
          const ground = locate(car.x+dx, car.z+dz, i).baseY
          assert.ok(Math.abs(plane-ground) < .02,
            `${car.suspension.spec.id} wheel at ${p.s} m, offset ${d}, yaw ${slip}`)
        }
      }
    }
  }
})
