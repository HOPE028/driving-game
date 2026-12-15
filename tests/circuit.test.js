import test from 'node:test'
import assert from 'node:assert/strict'
import { sample, locate, length, centerline } from '../layout.js'

test('the circuit closes on the grid with continuous heading and position', () => {
  assert.equal(length, 2045)
  const start = sample(0), previous = sample(-.01)
  assert.deepEqual(start, sample(length))
  assert.ok(Math.abs(start.nx - previous.nx) < .0001)
  assert.ok(Math.hypot(start.x - previous.x, start.z - previous.z) < .011)
  assert.equal(start.x, 0)
  assert.equal(start.z, 0)
  const next = sample(1)
  assert.equal(next.z, -1)
  assert.equal(next.x, 0)
})

test('barriers remain on their own segment including the parallel straights', () => {
  for (let s=0; s<length; s+=.75) {
    const p=sample(s)
    for (const n of [-p.left,0,p.right]) {
      const q=locate(p.x + n*p.nx, p.z + n*p.nz)
      const error = Math.abs(q.s - s)
      assert.ok(Math.min(error,length-error)<.3)
      assert.ok(Math.abs(q.lateral-n)<.035)
      assert.ok(q.halfWidth>=5 && q.barrier > q.halfWidth+1)
      if(n===0) assert.equal(q.grip,1)
      else assert.ok(q.grip<1)
    }
  }
})

test('cached projection handles both the timing line and reset across the track', () => {
  let index=centerline.length-1
  for(const s of [length-.25,.01,.5,2,844,1040,1364,1811,0]){
    const p=sample(s)
    const q=locate(p.x,p.z,index)
    assert.ok(Math.abs(q.s-s)<.1)
    index=q.index
  }
})

test('the modeled centerline and the first braking boards use metre scale', () => {
  // Measure physical chord lengths independently of the lap projection.
  let distance = 0
  for (let i = 0; i < centerline.length; i++) {
    const a = centerline[i], b = centerline[(i + 1) % centerline.length]
    distance += Math.hypot(b.x - a.x, b.z - a.z)
  }
  assert.ok(Math.abs(distance - 2045) < .1)
  const first = sample(212 - 150), last = sample(212 - 50)
  assert.equal(Math.hypot(first.x - last.x, first.z - last.z), 100)
})

test('kerb sound starts on the first painted block and skips the green drain', () => {
  function surface(s, edge) {
    const p = sample(s), offset = -(p.halfWidth + edge)
    return locate(p.x + offset*p.nx, p.z + offset*p.nz).surface
  }
  const first = centerline.find(p => p.s > 865).s
  assert.equal(surface(first - .2, .7), 'grass')
  assert.equal(surface(first + .2, .7), 'kerb')
  assert.equal(surface(882, 1.05), 'kerb')
  assert.equal(surface(882, 1.3), 'asphalt')
  assert.equal(surface(882, 1.7), 'grass')
  assert.equal(surface(1400, .54), 'asphalt')
  assert.equal(surface(1690, 2), 'grass')
  assert.equal(surface(1690, 2.2), 'gravel')
})
