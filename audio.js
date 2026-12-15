// All continuous sounds run on the audio thread. The animation loop supplies
// RPM, load and contact-patch data, with smoothing between updates.
const clamp = x => Math.max(0, Math.min(1, x))
const random = () => Math.random() * 2 - 1
const track = (param, value, time, tau = .035) => param.setTargetAtTime(value, time, tau)

function noiseBuffer(ctx) {
  const buffer = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const samples = buffer.getChannelData(ch)
    for (let i = 0; i < samples.length; i++) samples[i] = random()
  }
  return buffer
}

// A four-stroke V6 has three firings per crank revolution. Generate one
// second at 3600 rpm, then vary playback rate continuously. Alternating banks
// have different path lengths and levels, with slight cycle-to-cycle variation.
function exhaustBuffer(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  const strength = [1, .63, .92, .68, 1.05, .58]
  const firings = 180
  const period = data.length / firings
  const tau = 2 * Math.PI
  for (let i = 0; i < firings; i++) {
    const start = Math.round((i + .035 * (i % 2) + .012 * random()) * period)
    const level = strength[i % 6] * (1 + .115 * random())
    let air = 0
    // Sum overlapping pressure waves, wrapping the final decays to the start.
    for (let j = 0; j < period * 2.5; j++) {
      const t = j / period
      const p = tau * t
      air = .71 * air + .29 * random()
      const pulse = Math.exp(-3.7*t) * (1 - Math.exp(-48*t))
      const rasp = .27 * Math.sin(p * 2.75) + .13 * Math.sin(p * 5.3) + .68 * air
      const pipe = .23 * Math.sin(p * .53) * Math.exp(-1.6*t)
      const k = (start + j + data.length) % data.length
      data[k] += level * (pulse * (Math.cos(.72*p) + rasp) + pipe)
    }
  }
  return buffer
}

function filter(ctx, type, hz, q) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = hz
  node.Q.value = q
  return node
}

export class MotorAudio {
  constructor() {
    this.enabled = true
    this.ctx = null
    this.boost = 0
    this.lastHit = -1
    this.lastVent = -1
  }

  // Called directly from a press or click, including after a tab interruption.
  unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio || !this.enabled) return
    try {
      if (!this.ctx) this.build(new Audio())
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      // Audio may be blocked by browser privacy or device settings.
      this.ctx?.close().catch(() => {})
      this.ctx = null
    }
  }

  build(ctx) {
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(ctx.destination)
    const bus = this.bus = ctx.createDynamicsCompressor()
    bus.threshold.value = -12
    bus.knee.value = 8
    bus.ratio.value = 6
    bus.attack.value = .003
    bus.release.value = .14
    bus.connect(this.master)
    this.noise = noiseBuffer(ctx)

    const voice = (buffer, type, frequency, q = 0, inlet = null) => {
      const source = buffer ? ctx.createBufferSource() : ctx.createOscillator()
      if (buffer) {
        source.buffer = buffer
        source.loop = true
      }
      const tone = filter(ctx, type, frequency, q)
      const level = ctx.createGain()
      level.gain.value = 0
      if (inlet) {
        source.connect(inlet)
        inlet.connect(tone)
      } else {
        source.connect(tone)
      }
      tone.connect(level)
      level.connect(bus)
      if (buffer) source.start(0, Math.random() * buffer.duration)
      else source.start()
      return { source, tone, gain: level.gain }
    }

    this.engine = voice(exhaustBuffer(ctx), 'lowpass', 800, 0, filter(ctx, 'highpass', 39, 0))
    this.gears = voice(null, 'lowpass', 3200)
    this.spool = voice(this.noise, 'bandpass', 2200, 5)
    this.rush = voice(this.noise, 'lowpass', 680)
    this.road = voice(this.noise, 'bandpass', 340, .7)
    this.grit = voice(this.noise, 'bandpass', 1700, .6)
    this.rumble = voice(null, 'lowpass', 180)
    this.rumble.source.type = 'sawtooth'
    this.squeal = voice(this.noise, 'bandpass', 1150, 24)
    this.scrub = voice(this.noise, 'bandpass', 1760, 5)
    this.setEnabled(this.enabled)
  }

  setEnabled(enabled) {
    this.enabled = enabled
    if (!enabled) {
      this.gear = undefined
      this.boost = this.load = 0
    }
    if (!this.ctx) return
    track(this.master.gain, enabled ? .78 : 0, this.ctx.currentTime, .018)
  }

  // Short one-shot for a pressure release, mechanical clunk or impact.
  burst(volume, start, end, duration, q = 1, pitched = false) {
    const ctx = this.ctx
    const t = ctx.currentTime
    const source = pitched ? ctx.createOscillator() : ctx.createBufferSource()
    const envelope = ctx.createGain()
    const tone = pitched ? source : filter(ctx, 'bandpass', start, q)
    if (!pitched) {
      source.buffer = this.noise
      source.connect(tone)
    }
    tone.frequency.setValueAtTime(start, t)
    tone.frequency.exponentialRampToValueAtTime(end, t + duration)
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(volume, t + .005)
    envelope.gain.exponentialRampToValueAtTime(.0001, t + duration)
    tone.connect(envelope)
    envelope.connect(this.bus)
    if (pitched) source.start(t)
    else source.start(t, Math.random())
    source.stop(t + duration)
  }

  impact(normalSpeed) {
    if (!this.ctx || !this.enabled || this.ctx.currentTime - this.lastHit < .095) return
    const hit = Math.sqrt(clamp(Math.abs(normalSpeed) / 19))
    if (hit < .12) return
    this.lastHit = this.ctx.currentTime
    this.burst(.6 * hit, 114, 33, .38, 1, true)
    this.burst(1.35 * hit, 700, 135, .48, .6)
    this.burst(.5 * hit, 4600, 950, .24, .8)
  }

  update(car, grip = 1) {
    if (!this.ctx || !this.enabled) return
    const t = this.ctx.currentTime
    const dt = Math.min(.1, t - (this.lastTime ?? t))
    this.lastTime = t
    const { rpm, speed, throttle, gear, shifting } = car
    const rev = clamp(rpm / car.spec.redline)
    const load = shifting ? throttle * .14 : throttle
    const change = this.gear !== undefined && this.gear !== gear
    if (change) {
      this.burst(.23, 520, 180, .115)
      this.burst(.085 + .08 * throttle, 116, 66, .12, 1, true)
    }
    if (this.boost > .26 && this.load > .6 && load < .6 && t - this.lastVent > .25) {
      this.burst(.42 * this.boost, 4100, 820, .55, 1.5)
      this.lastVent = t
    }
    this.gear = gear
    this.load = load
    const boost = load * clamp((rev - .23) * 2.7)
    this.boost += (boost - this.boost) * (1 - Math.exp(-dt * (boost > this.boost ? 5 : 9)))

    const limit = rev > .993 && throttle > .85 && Math.sin(t * 124) > 0 ? .47 : 1
    const idle = (1 - rev) ** 6
    const jitter = idle * (.013 * Math.sin(t * 12) + .009 * random())
    track(this.engine.source.playbackRate, rpm / 3600 + jitter, t, .016)
    track(this.engine.tone.frequency, 530 + rev * (950 + 1730 * load), t)
    track(this.engine.gain, limit * (.115 + rev*.185 + load*.48), t, .021)
    track(this.gears.source.frequency, gear < 0 ? 190 + speed*57 : rpm*.234, t)
    track(this.gears.gain, clamp(speed/6) * (gear < 0 ? .028 : .008 + .006*load), t)
    track(this.spool.tone.frequency, 1300 + 2080 * this.boost, t)
    track(this.spool.gain, this.boost * .126, t)

    const rolling = clamp(speed/14)
    const kerb = car.kerbLoad ?? 0
    const loose = clamp((1 - grip - .14 * kerb) / .45)
    // Let wind and road texture build with ground speed even when the
    // engine unloads or drops a gear. Both tones brighten on the straights.
    const airspeed = clamp(speed/70)
    track(this.rush.tone.frequency, 350 + 1150 * airspeed, t, .1)
    track(this.rush.gain, .42 * airspeed ** 1.25, t, .1)
    track(this.road.tone.frequency, 175 + 430 * airspeed, t)
    track(this.road.gain, rolling * (.075 + .19*airspeed + .32*loose), t)
    track(this.grit.gain, rolling * (.19*loose + .07*kerb), t)
    track(this.rumble.source.frequency, 12 + speed*1.9, t)
    track(this.rumble.gain, rolling * (.145*kerb + .036*loose), t, .016)
    const slip = car.slip * rolling * (1 - .92*loose)
    const pitch = 1050 + 215*slip + 65*Math.sin(t*39) + 40*random()
    track(this.squeal.tone.frequency, pitch, t, .012)
    track(this.scrub.tone.frequency, pitch*1.56, t)
    track(this.squeal.gain, .95 * slip, t)
    track(this.scrub.gain, .44 * slip, t)
  }
}
