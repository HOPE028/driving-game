import { track, releaseOnEnd } from './audio-nodes.js'

// Bake two independent stereo loops on the first wet run. Use different
// lengths so the same splash rarely lines up with the same roof strike.
const rate = 24000

function washBuffer(ctx) {
  const buffer = ctx.createBuffer(2, rate * 3.7, rate)
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch)
    let spray = 0, low = 0, splash = 0
    for (let i = 0; i < out.length; i++) {
      // Fine splashes merge into a steady wash on the road.
      splash *= .978
      if (Math.random() < 420 / rate) splash += Math.random()
      spray += .46 * (Math.random() * 2 - 1 - spray)
      low += .085 * (spray - low)
      out[i] = (.39 + .25 * splash) * (spray - low) * Math.min(1, i/80, (out.length-i)/80)
    }
  }
  return buffer
}

function dropBuffer(ctx) {
  const buffer = ctx.createBuffer(2, rate * 6.1, rate)
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1)
  for (let j = 0; j < 175 * buffer.duration; j++) {
    const start = Math.floor(Math.random() * buffer.length)
    const pan = .15 + .7 * Math.random()
    // Larger drops excite a deeper, longer resonance in the roof and glass.
    const size = Math.random()
    const decay = Math.exp(-1 / (rate * (.003 + .003 * size)))
    const step = 2 * Math.PI * (420 + 1450 * (1 - size) + 480 * Math.random()) / rate
    let level = .24 + .42 * size, tick = 0
    for (let i = 0; level > .002; i++) {
      tick += .5 * (Math.random() * 2 - 1 - tick)
      const hit = level * Math.min(1, i/5) * (.315 * Math.sin(step * i) + tick)
      const index = (start + i) % buffer.length
      left[index] += hit * (1 - pan)
      right[index] += hit * pan
      level *= decay
    }
  }
  return buffer
}

export class RainAudio {
  constructor(ctx, output) {
    this.ctx = ctx
    this.output = output
  }

  loop(buffer, t) {
    const source = this.ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const level = this.ctx.createGain()
    level.gain.value = 0
    source.connect(level).connect(this.output)
    releaseOnEnd(source, level)
    source.start(t, Math.random() * buffer.duration)
    return { source, gain: level.gain }
  }

  stop(t = this.ctx.currentTime) {
    if (!this.wash) return
    for (const voice of [this.wash, this.drops]) {
      track(voice.gain, 0, t, .015)
      voice.source.stop(t + .12)
    }
    this.wash = this.drops = null
  }

  update(wetness, speed, cockpit, t) {
    if (!wetness) return this.stop(t)
    if (!this.wash) {
      this.wash = this.loop(this.washBuffer ??= washBuffer(this.ctx), t)
      this.drops = this.loop(this.dropBuffer ??= dropBuffer(this.ctx), t)
    }
    // The glass screens out distant spray, but drops on the roof sound closer.
    const pace = Math.min(1, speed / 60)
    track(this.wash.gain, wetness * (cockpit ? .052 : .11) * (1 + .85 * pace), t, .08)
    track(this.drops.gain, wetness * (cockpit ? .29 : .14) * (1 + .42 * pace), t, .08)
    track(this.drops.source.playbackRate, 1 + .12 * pace, t, .15)
  }
}
