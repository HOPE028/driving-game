import test from 'node:test'
import assert from 'node:assert/strict'
import { paceReference } from '../pace-reference.js'

const track = {
  length: 20,
  locate(x, z) {
    return { s: (-z % 20 + 20) % 20, lateral: x, barrier: 10 }
  },
}
const ghost = (...metres) => metres.flatMap(s => [0, -Math.round(s * 100), 0])
const close = (time, expected) => assert.ok(Math.abs(time - expected) < 1e-9, time + ' vs ' + expected)

test('a rolling start preserves the initial distance and a partial final sample uses the lap time', () => {
  const elapsed = paceReference(track, ghost(.4, 5.4, 12, 18, 20.2), .35, .1)
  assert.equal(elapsed(-1), 0)
  assert.equal(elapsed(.2), 0)
  close(elapsed(2.9), .05)
  close(elapsed(19), .325)
  assert.equal(elapsed(20), .35)
  assert.equal(elapsed(21), .35)
  close(elapsed(15), .25)
})

test('the time spent standing or stopped appears only beyond that position', () => {
  const elapsed = paceReference(track, ghost(0, 0, 4, 4, 4, 12, 20), .6, .1)
  assert.equal(elapsed(0), 0)
  close(elapsed(2), .15)
  close(elapsed(4), .2)
  close(elapsed(6), .425)
})

test('a rollback over the grid or along the lap keeps first arrival and interpolates the recrossing', () => {
  const elapsed = paceReference(track, ghost(0, -1, 2, 9, 7, 11, 18, 20), .7, .1)
  close(elapsed(.5), .15)
  close(elapsed(9), .3)
  close(elapsed(10), .475)
})

test('missing, malformed, truncated and mismatched traces give no reference', () => {
  const valid = ghost(0, 6, 12, 20)
  for (const frames of [null, [], valid.slice(0, -1), valid.slice(0, -3),
    ghost(4, 6, 12, 20), ghost(0, 6, 12, 19), ghost(0, 0, 0, 0),
    valid.with(2, '0'), valid.with(3, 2000), valid.with(4, NaN)]) {
    assert.equal(paceReference(track, frames, .3, .1), null)
  }
  assert.equal(paceReference(track, valid, Infinity, .1), null)
  assert.equal(paceReference(track, valid, .3, 0), null)
})
