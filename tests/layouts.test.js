import test from 'node:test'
import assert from 'node:assert/strict'
import { layoutFor, sample, locate, centerline, runoffGrip } from '../layout.js'
import { monza, bahrain } from '../routes.js'
import { monaco } from '../monaco.js'
import { eifel } from '../eifel.js'
import { kelo, mesa } from '../stages.js'
import { drift } from '../drift-layout.js'

test('a distance rounded up to the lap length samples the timing line', () => {
  for (const id of ['tsukuba', 'monza', 'bahrain', 'monaco', 'eifel', 'kelo', 'mesa', 'drift']) {
    const track = layoutFor(id)
    assert.deepEqual(track.sample(-Number.EPSILON), track.sample(0), id)
  }
})

test('cached arcs match a full walk through the route on either side of each tangent', () => {
  for (const {id, length, sections} of [monza, bahrain, monaco, eifel, kelo, mesa, drift]) {
    const track = layoutFor(id)
    let end = 0
    for (const [, span] of sections) {
      end += span
      for (const distance of [end-span*.5, end-1e-8, end, end+1e-8, end-length, end+length]) {
        const point = track.sample(distance)
        let remaining = point.s, x = 0, z = 0, angle = 0
        for (const [radius, metres] of sections) {
          const step = Math.min(remaining, metres)
          const next = radius ? angle + step/radius : angle
          x += radius ? radius*(Math.cos(angle)-Math.cos(next)) : Math.sin(angle)*step
          z += radius ? radius*(Math.sin(angle)-Math.sin(next)) : -Math.cos(angle)*step
          angle = next
          remaining -= step
          if (remaining <= 0) break
        }
        assert.deepEqual([point.x, point.z, point.yaw], [x, z, -angle], id+' at '+distance)
      }
    }
  }
})

test('legacy and unknown tracks resolve to the original Tsukuba geometry', () => {
  const track = layoutFor()
  assert.equal(track, layoutFor('tsukuba'))
  assert.equal(track, layoutFor('missing'))
  assert.equal(track.sample, sample)
  assert.equal(track.locate, locate)
  assert.equal(track.centerline, centerline)
})

for (const [id, length, turns, firstTurn, ground] of [
  ['monza', 5793, 11, 760, 'grass'],
  ['bahrain', 5412, 15, 710, 'gravel'],
]) {
  const track = layoutFor(id)
  const { sample, locate, centerline } = track
  const contact = (s, side, edge) => {
    const p = sample(s), offset = side * (p.halfWidth + edge)
    return locate(p.x + p.nx * offset, p.z + p.nz * offset)
  }

  test(id + ' closes on the timing line and matches the GP distance', () => {
    assert.equal(layoutFor(id), track)
    assert.equal(track.id, id)
    assert.equal(track.length, length)
    assert.equal(centerline.length, 2048)
    assert.deepEqual(sample(0), sample(length))
    for (const s of [-70, -.001, 0, 175]) {
      const p = sample(s)
      assert.ok(Math.hypot(p.x, p.z + s) < .00001)
      assert.ok(Math.abs(p.nz) < .00001 && p.nx > .99999)
      assert.deepEqual([p.halfWidth, p.left, p.right], [7.5, 11, 9.4])
    }
    let distance = 0
    for (let i = 0; i < centerline.length; i++) {
      const a = centerline[i], b = centerline[(i + 1) % centerline.length]
      distance += Math.hypot(b.x - a.x, b.z - a.z)
    }
    assert.ok(Math.abs(distance - length) < .1)
    assert.equal(track.braking[0][0], firstTurn)
    const [turn, , board] = track.braking[0]
    assert.equal(sample(turn - board).z, board - firstTurn)
    assert.ok(sample(turn + 1).x > 0)
  })

  test(id + ' projects both barriers and the road to their own sections', () => {
    for (let s = 0; s < length; s += .75) {
      const p = sample(s)
      for (const d of [-p.left, 0, p.right]) {
        const q = locate(p.x + p.nx * d, p.z + p.nz * d)
        const error = Math.abs(q.s - s)
        assert.ok(Math.min(error, length - error) < .001)
        assert.ok(Math.abs(d - q.lateral) < .025)
        assert.ok(q.halfWidth >= 6 && q.barrier > q.halfWidth + 1.6)
        if (d === 0) assert.equal(q.grip, 1)
        else {
          assert.ok(Math.abs(q.barrier - Math.abs(d)) < .07)
          assert.ok(Math.sign(d) * (q.wallNx * p.nx + q.wallNz * p.nz) > .8)
        }
      }
    }
  })

  test(id + ' uses signed apex kerbs, local traps and matching off-track grip', () => {
    assert.equal(track.corners.length, turns)
    for (const [s, outside] of track.corners) {
      assert.ok((sample(s + 2).yaw - sample(s - 2).yaw) * outside > 0)
      assert.equal(contact(s, -outside, .6).surface, 'kerb')
      assert.equal(contact(s, -outside, 1.3).surface, 'asphalt')
    }
    assert.equal(track.gravel(firstTurn, -1), true)
    assert.equal(contact(firstTurn, -1, 3).surface, 'gravel')
    assert.equal(track.gravel(450, -1), false)
    assert.equal(contact(450, -1, .4).surface, 'asphalt')
    assert.equal(contact(450, -1, 3).surface, ground)
    assert.equal(contact(450, -1, 3).grip, runoffGrip[ground])
  })
}
