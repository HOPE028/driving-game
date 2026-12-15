// Bake the many small impacts into stereo loops. Only the distinct
// strikes on the painted kerb need individual audio events at runtime.
const clamp = x => Math.max(0, Math.min(1, x))
const random = () => Math.random() * 2 - 1

function runoffBuffer(ctx, gravel) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(2, rate * 3, rate)
  const low = 1 - Math.exp(-2 * Math.PI * (gravel ? 380 : 165) / rate)
  const mid = 1 - Math.exp(-2 * Math.PI * (gravel ? 2200 : 800) / rate)
  const decay = Math.exp(-1 / (rate * (gravel ? .0035 : .043)))
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch)
    let body = 0, brush = 0, burst = 0, swell = 0
    const rise = 1 - Math.exp(-1 / (rate * .009))
    for (let i = 0; i < out.length; i++) {
      const noise = random()
      body += low * (noise - body)
      brush += mid * (noise - brush)
      // Sand sprays in short crunchy bursts. Grass swishes in clumps,
      // with much longer, softer changes in the low-frequency rumble.
      burst *= decay
      if (Math.random() < (gravel ? 138 : 13) / rate) burst = .35 + Math.random()
      swell += rise * (burst - swell)
      const texture = gravel
        ? 1.32*body + (.24 + .95*burst)*brush + .38*burst*noise
        : (1.22 + 1.8*swell)*body + (.2 + .46*swell)*brush
      out[i] = texture * Math.min(1, i/180, (out.length-i)/180)
    }
    if (!gravel) continue
    // Sparse stones ping against the wheel arch above the sandy rush.
    for (let i = 0; i < 92; i++) {
      const start = Math.floor(Math.random() * out.length)
      const pitch = 2 * Math.PI * (1830 + 1450 * random())
      const intensity = .27 + Math.random() ** 2
      for (let j = 0; j < rate*.026; j++) {
        const t = j / rate
        const tick = (.83*Math.sin(pitch*t) + random()) * Math.exp(-310*t)
        const rattle = .54*Math.sin(.49*pitch*t) * Math.exp(-170*t)
        out[(start+j) % out.length] += intensity * (tick + rattle)
      }
    }
  }
  return buffer
}

function kerbBuffer(ctx) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(1, Math.ceil(.125 * rate), rate)
  const out = buffer.getChannelData(0)
  let knock = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    knock += .18 * (random() - knock)
    const flex = Math.sin(2 * Math.PI * (81*t + .22*(1 - Math.exp(-220*t))))
    const rim = Math.sin(2 * Math.PI * 268*t) + .55*Math.sin(2 * Math.PI * 473*t)
    out[i] = Math.min(1, t*2800) * (.69*flex*Math.exp(-38*t) +
      .32*rim*Math.exp(-78*t) + 1.75*knock*Math.exp(-113*t))
  }
  return buffer
}

export class SurfaceAudio {
  constructor(ctx, bus) {
    this.ctx = ctx
    const panner = pan => {
      const node = ctx.createStereoPanner()
      node.pan.value = pan
      node.connect(bus)
      return node
    }
    const loop = gravel => {
      const source = ctx.createBufferSource()
      source.buffer = runoffBuffer(ctx, gravel)
      source.loop = true
      const level = ctx.createGain()
      level.gain.value = 0
      const output = panner(0)
      source.connect(level)
      level.connect(output)
      source.start()
      return { gain: level.gain, rate: source.playbackRate, pan: output.pan }
    }
    this.sand = loop(true)
    this.grass = loop(false)
    this.block = kerbBuffer(ctx)
    this.sides = [panner(.52), panner(-.52)]
    this.previous = [-1, -1, -1, -1]
  }

  strike(wheel, strength, t) {
    const source = this.ctx.createBufferSource()
    source.buffer = this.block
    source.playbackRate.value = (wheel < 2 ? 1.05 : .95) + .04 * random()
    const level = this.ctx.createGain()
    level.gain.value = strength
    source.connect(level)
    level.connect(this.sides[wheel % 2])
    source.start(t)
  }

  update(car, t) {
    const { speed, tireContacts } = car
    const roll = Math.sqrt(clamp(speed / 13)) * clamp(speed / 1.5)
    const pace = clamp(speed / 42)
    let sand = 0, grass = 0, sandSide = 0, grassSide = 0
    for (let i = 0; i < 4; i++) {
      const patch = tireContacts[i]
      const side = i % 2 ? -1 : 1
      if (patch?.surface === 'gravel') { sand++; sandSide += side }
      if (patch?.surface === 'grass') { grass++; grassSide += side }
      // The front and rear wheels hit a stripe at different times. Using
      // its mesh index makes cadence follow distance even in reverse.
      const block = patch?.surface === 'kerb' ? patch.index : -1
      if (block >= 0 && block !== this.previous[i] && roll > 0) {
        this.strike(i, roll * (.66 + .16*pace), t)
      }
      this.previous[i] = block
    }
    const level = roll * (.87 + .32*pace + .22*clamp(car.slip))
    this.mix(this.sand, sand, sandSide, .55*level, .68 + .79*pace, t)
    this.mix(this.grass, grass, grassSide, .51*level, .6 + 1.06*pace, t)
    return (grass + sand) / 4
  }

  mix(voice, count, side, level, rate, t) {
    voice.gain.setTargetAtTime(level * Math.sqrt(count / 4), t, count ? .014 : .03)
    if (!count) return
    voice.pan.setTargetAtTime(.54 * side / count, t, .014)
    voice.rate.setTargetAtTime(rate, t, .05)
  }
}
