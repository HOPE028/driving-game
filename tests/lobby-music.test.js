import {test} from 'node:test'
import assert from 'node:assert/strict'
import {LobbyMusic} from '../lobby-music.js'

test('garage music builds into the drop and loops without silence or clipping', () => {
  const ramps = []
  const ctx = {
    currentTime:0,
    createBuffer(count,length,rate) {
      const pcm = Array.from({length:count}, () => new Float32Array(length))
      return {length,sampleRate:rate,getChannelData:i => pcm[i]}
    },
    createGain:() => ({
      connect() {},
      gain:{setTargetAtTime(...args) { ramps.push(args) }},
    }),
    createBufferSource:() => ({
      connect:node => node,
      start() {},
      stop(time) { this.stopped = time },
    }),
  }
  const music = new LobbyMusic(ctx, {})
  music.start()
  const {source} = music, {buffer} = source
  assert.equal(source.loop, true)
  assert.equal(music.fade.gain.value, 0)
  assert.ok(ramps[0][0] > 0 && ramps[0][2] > .3)
  for (const ch of [0, 1]) {
    const samples = buffer.getChannelData(ch)
    assert.ok(Math.abs(samples[0] - samples.at(-1)) < .03)
    const power = []
    for (let i = 0; i < samples.length; i += buffer.sampleRate) {
      let sum = 0, peak = 0
      for (const sample of samples.subarray(i, i + buffer.sampleRate)) {
        sum += sample * sample
        peak = Math.max(peak, Math.abs(sample))
      }
      assert.ok(peak < 1 && sum / buffer.sampleRate > .001)
      power.push(sum)
    }
    assert.ok(power[8] > 1.5 * power[0])
  }

  // Moving between menus keeps the same transport. Entering a race
  // fades it out, then the garage can reuse the score without rendering.
  music.start()
  assert.equal(music.source, source)
  ctx.currentTime = 2
  music.stop()
  assert.equal(ramps.at(-1)[0], 0)
  assert.ok(source.stopped > ctx.currentTime && source.stopped < ctx.currentTime + .5)
  music.start()
  assert.notEqual(music.source, source)
  assert.equal(music.source.buffer, buffer)
})
