import test from 'node:test'
import assert from 'node:assert/strict'
import {lightBuffer, lightStarts, revealSeconds} from '../light-sequence.js'

test('the light mix has 24 distinct strikes, a stronger last hit and a fading bass tail', () => {
  const ctx = {
    createBuffer(channels, length, rate) {
      const pcm = Array(channels)
      return {pcm, rate, duration:length/rate, copyToChannel(samples, i) { pcm[i] = samples }}
    }
  }
  const buffer = lightBuffer(ctx)
  assert.equal(lightBuffer(ctx), buffer)
  assert.equal(buffer.duration, 4)
  const {pcm:[left, right], rate} = buffer
  assert.equal(rate, 48000)
  assert.notDeepEqual(left, right)
  for (const channel of [left, right]) assert.ok(channel.every(x => Math.abs(x) < .91))

  function power(start, seconds = .06) {
    let sum = 0, low = 0, bass = 0
    const first = Math.round(start*rate), count = Math.round(seconds*rate)
    for (let i=first; i<first+count; i++) {
      const x = (left[i]+right[i])/2
      low += .016*(x-low) // Approximate the energy below 120 Hz.
      bass += low*low
      sum += x*x
    }
    return {full:sum/count, bass:bass/count}
  }
  const hits = lightStarts.map(t => power(t*revealSeconds))
  assert.equal(hits.length, 24)
  assert.ok(hits.every(hit => hit.full > .003))
  assert.ok(power(.28).full < hits[0].full / 10)
  assert.ok(hits.at(-1).bass > 5 * Math.max(...hits.slice(0,-1).map(hit => hit.bass)))
  assert.ok(power(3.55).bass > .001)
  assert.ok(power(3.97,.03).full < .00001)
})
