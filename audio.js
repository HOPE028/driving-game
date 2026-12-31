// All continuous sounds run on the audio thread. The animation loop supplies
// RPM, load and contact-patch data, with smoothing between updates.
import { damageStage } from './crash-damage.js'
import { jetFlutter } from './afterfire.js'
import { JetScore } from './jet-score.js'
import { SurfaceAudio } from './surface-audio.js'
import { ImpactAudio } from './impact-audio.js'
import { RainAudio } from './rain-audio.js'
import { LobbyMusic } from './lobby-music.js'
import { track, disconnectSource, releaseOnEnd } from './audio-nodes.js'
import { cabinSpeakers } from './stereo.js'

const clamp = x => Math.max(0, Math.min(1, x))
const random = () => Math.random() * 2 - 1

function noiseBuffer(ctx) {
  const buffer = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const samples = buffer.getChannelData(ch)
    for (let i = 0; i < samples.length; i++) samples[i] = random()
  }
  return buffer
}

// A floodlight contactor snapping shut, a second contact a few ms later,
// then a low ballast hum. Bake once and let successive banks overlap.
function relayBuffer(ctx) {
  const rate = 24000, buffer = ctx.createBuffer(2, rate * .64, rate)
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch)
    const echo = Math.round(rate * (ch ? .053 : .041))
    let air = 0
    for (let i = 0; i < out.length; i++) {
      const t = i / rate, phase = 2 * Math.PI * t
      const snap = Math.exp(-240*t) + .6 * Math.exp(-320*Math.abs(t - .017))
      const metal = .12 * Math.sin(1580*phase) + .24 * random()
      const thump = .095 * Math.sin(phase * (102 + 65*Math.exp(-45*t))) * Math.exp(-38*t)
      air += .32 * (random() - air)
      const charge = Math.sin(phase * (1740 - 1240*Math.exp(-21*t))) + 4.6*air
      const coil = .041 * (Math.sin(120*phase) + charge) * Math.exp(-8*t)
      const tail = i >= echo ? .31 * out[i - echo] : 0
      out[i] = Math.min(1, i/20, (out.length-i)/200) * (snap*metal + thump + coil + tail)
    }
  }
  return buffer
}

// A two-second loop at 3,600 rpm. Six uneven-strength pulses per 720°
// cycle give the full exhaust note plus the slower beat of each bank.
// Store the outside and inside notes on one playback clock so changing
// cameras can crossfade mid-rev without restarting the firing sequence.
function exhaustBuffer(ctx, cylinders) {
  const n = ctx.sampleRate * 2
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate)
  const outside = buffer.getChannelData(0), inside = buffer.getChannelData(1)
  const period = n / 360
  function fire(out, start, level, frequency, ring, turbulent) {
    let air = 0
    for (let j = 0; j < period * 4; j++) {
      const t = j / period
      const pop = Math.sin(frequency*t) * Math.exp(-2.55*t)
      const body = Math.sin(Math.PI*t) * Math.exp(-1.18*t)
      if (turbulent) air += .12 * (random() - air)
      const bite = (.24 * Math.sin(ring*t) + .85 * air) * Math.exp(-3.35*t)
      out[(n + start + j) % n] += level * (.51 * pop + .34 * body + bite)
    }
  }
  let timing = 0
  for (let i = 0; i < 360; i++) {
    timing = timing * .72 + .052 * random()
    const beat = i + .095 * (i % 2), cylinder = cylinders[i % 6]
    const volume = random(), pitch = random(), rasp = random()
    fire(outside, Math.round((beat + timing) * period), cylinder * (.89 + .27 * volume),
      2 * Math.PI * (.86 + .09 * pitch), 2 * Math.PI * (3.15 + .48 * rasp), true)
    // Keep the bank rhythm through the cabin, with less pulse scatter
    // and none of the broadband turbulence riding each exhaust pulse.
    fire(inside, Math.round((beat + .27 * timing) * period), cylinder * (.89 + .13 * volume),
      2 * Math.PI * (.86 + .03 * pitch), 2 * Math.PI * (3.15 + .15 * rasp), false)
  }
  return buffer
}

// Each row spans two crank revolutions. Pulse strengths, bank imbalance,
// resonances and timing scatter are listening-based estimates (VEHICLES.md).
const voices = {
  r35: {
    cylinders: [1.09, .59, .62, .48, 1.03, .37], turbo: true, intake: 700, whine: .234,
  },
  batmobile: {
    cylinders: [1, .72, .64, .96, .69, 1, .91, .67],
    blowerRatio: 2.4, intake: 405, whine: .13,
  },
  f1: {
    cylinders: [1, .85, .78, .92, .87, .81], turbo: true, delay: .035,
    scatter: .016, body: .48, ring: 2.98, bite: .39, intake: 1460, whine: .34, level: .40,
  },
  laferrari: {
    cylinders: [1, .70, .89, .62, .97, .58, 1, .73, .83, .70, .95, .62],
    scatter: .032, body: .39, ring: 2.06, bite: .34, intake: 980, whine: .24, level: .50,
  },
  countach: {
    cylinders: [1, .32, .54, .37, .77, .55, .99, .33, .62, .53, .75, .48],
    scatter: .067, body: .71, ring: 2.34, bite: .20, intake: 740, whine: .20, level: .53,
  },
  aventador: {
    cylinders: [1, .31, .32, .33, .84, .51, .95, .25, .45, .4, .83, .49],
    scatter: .098, body: .91, ring: 3.04, bite: .44, intake: 830, whine: .20, level: .45,
  },
  gt3rs: {
    cylinders: [1, .44, .81, .84, .91, .56],
    scatter: .052, body: .46, ring: 3.14, bite: .28, intake: 1080, whine: .27, level: .46,
  },
  raptor: {
    cylinders: [1, .59, .81, .60, .91, .52], turbo: true,
    scatter: .042, body: .89, ring: 2.17, bite: .21, intake: 644, whine: .13, level: .44,
  },
  sti: {
    // Unequal header paths group the exhaust pulses in pairs.
    cylinders: [1, .80, .62, .55], delay: .14, turbo: true,
    scatter: .028, body: .81, ring: 2.84, bite: .24, intake: 745, whine: .17, level: .46,
  },
  s13: {
    cylinders: [1, .89, .96, .84], banks: 1, turbo: true,
    scatter: .031, body: .55, ring: 4.08, bite: .35, intake: 840, whine: .19, level: .46,
  },
}

// The Challenger pull-away has a low bank beat underneath a much rougher
// exhaust. Harmonics here are multiples of one 720° cycle, so they follow
// the tach through every shift. Keep the tire squeal out of the engine.
function muscleBuffer(ctx, cylinders) {
  const n = ctx.sampleRate * 2, cycle = n / 60
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate)
  const out = buffer.getChannelData(0)
  const wave = new Float32Array(Math.ceil(cycle))
  // The crank and the uneven bank pulses sit below the full firing
  // rate (8). Keep some of the Challenger's 11th and 21st order rasp.
  const orders = [[2,.93],[3,1.13],[4,1.27],[5,.69],[7,.38],[8,.84],[9,.38],
    [11,.83],[13,.43],[16,.24],[19,.29],[21,.64],[23,.22],[27,.17],[31,.11]]
  for (let i = 0; i < wave.length; i++) {
    const angle = 2*Math.PI*i/cycle
    for (const [order, strength] of orders) wave[i] += strength * Math.sin(order*angle + order*order*.19)
  }
  // Vary each exhaust stroke, keeping the eight pulses locked to the crank.
  let air = 0, timing = 0, last = -1, gain = 1
  for (let i = 0; i < n; i++) {
    const beat = i * 480 / n, stroke = Math.floor(beat)
    if (stroke !== last) {
      gain = cylinders[stroke % 8] * (1 + .43*random())
      last = stroke
    }
    const pop = Math.exp(-3*(beat-stroke))
    air += .11 * (random() - air)
    timing += .006 * (random() - timing)
    const edge = Math.min(1, i/220, (n-i)/220)
    const index = Math.floor((i + cycle + timing*cycle*.19*edge) % cycle)
    const note = wave[index] * (.53 + .91*gain*pop)
    out[i] = .32 * Math.tanh(.26 * note + 3.9 * gain * pop * air * edge)
  }
  return buffer
}

// The afterburner's turbulent exhaust has slow, heavy pressure waves and
// a tearing edge on the peaks. Shape both from the same moving air, with
// a common low end and different high-frequency detail at each ear.
function jetExhaust(ctx, noise) {
  const rate = ctx.sampleRate, n = noise.length
  const buffer = ctx.createBuffer(2, n, rate)
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1)
  const a = noise.getChannelData(0), b = noise.getChannelData(1)
  const pole = hz => 1 - Math.exp(-2*Math.PI*hz/rate)
  const low = pole(42), high = pole(195), edge = pole(860)
  let floor = 0, body = 0, l = 0, r = 0
  for (let i = 0; i < n; i++) {
    body += high * (a[i] - body)
    floor += low * (body - floor)
    l += edge * (a[i] - l)
    r += edge * (b[i] - r)
    const pressure = (body - floor) * 12
    const crackle = .28 + .85 * Math.max(0, pressure)
    const envelope = Math.min(1, i/128, (n-i)/128)
    left[i] = envelope * Math.tanh(pressure + crackle*(l + .06*a[i]))
    right[i] = envelope * Math.tanh(pressure + crackle*(r + .06*b[i]))
  }
  return buffer
}

// Synthesize the exhaust once per car change, then reuse the
// same Web Audio graph. No per-frame oscillators or decoded sample packs.
function bankBuffer(ctx, voice) {
  const { cylinders, banks = 2, scatter, body, ring, bite } = voice
  if (voice === voices.batmobile) return muscleBuffer(ctx, cylinders)
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const out = buffer.getChannelData(0)
  const n = out.length
  const fires = 60 * cylinders.length // two seconds at 3,600 rpm
  const period = n / fires
  let wander = 0
  for (let bank = 0; bank < banks; bank++) {
    const pulse = new Float32Array(Math.ceil(period * 5))
    for (let j = 0; j < pulse.length; j++) {
      const t = j / period
      const phase = 2 * Math.PI * t
      const thump = body * Math.sin(phase * .38) * Math.exp(-.87*t)
      const note = .54 * Math.sin(phase * (.88 + .055*bank)) * Math.exp(-2.08*t)
      const rasp = bite * Math.sin(phase * (ring + .11*bank)) * Math.exp(-2.72*t)
      pulse[j] = voice.level * (thump + note + rasp)
    }
    for (let i = 0; i < fires; i++) {
      if (i % banks !== bank) continue
      wander = wander * .68 + scatter * random()
      const start = Math.round((i + (voice.delay ?? .08)*bank + wander) * period)
      const level = cylinders[i % cylinders.length] * (1 + random() * (.11 + 2*scatter))
      // A pulse is shorter than the loop. Wrap once at the boundary
      // instead of dividing for every sample in a passing engine.
      const offset = (n + start) % n
      const split = Math.min(pulse.length, n - offset)
      for (let j = 0; j < split; j++) out[offset + j] += level * pulse[j]
      for (let j = split; j < pulse.length; j++) out[j - split] += level * pulse[j]
    }
  }
  return buffer
}

// A short pressure pulse rings in the exhaust after the initial crack.
// Keep the low end centered and stagger the softer reflections in stereo.
function afterfireBuffer(ctx, noise, variant) {
  const rate = ctx.sampleRate
  const n = Math.ceil(.28 * rate)
  const buffer = ctx.createBuffer(2, n, rate)
  const direct = new Float32Array(n)
  const cutoff = 1 - Math.exp(-2 * Math.PI * 885 / rate)
  const pitch = 2 * Math.PI * (1 + .06 * variant)
  let air = 0
  for (let i = 0; i < n; i++) {
    const t = i / rate
    air += cutoff * (noise[i] - air)
    const crack = (.76 * noise[i] + .27 * Math.sin(pitch * 835*t)) * Math.exp(-205*t)
    const rasp = (1.62 * air + .2 * Math.sin(pitch * 297*t)) * Math.exp(-58*t)
    const body = Math.sin(pitch * (95*t + .19 * (1 - Math.exp(-155*t))))
    direct[i] = Math.min(1, t * 3500) * Math.tanh(crack + rasp + .36 * body * Math.exp(-34*t))
  }
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch)
    const delay = Math.round(rate * (.046 + .004 * ch + .006 * variant))
    const early = Math.round(delay * .47)
    let echo = 0
    for (let i = 0; i < n; i++) {
      if (i >= delay) echo += cutoff * (out[i - delay] - echo)
      const reflected = .5 * echo + (i >= early ? .26 * out[i - early] : 0)
      out[i] = direct[i] + reflected * Math.min(1, (n - i) / (.04 * rate))
    }
  }
  return buffer
}

// The narrow tone of sliding rubber wanders and breaks up as the tire
// sticks and releases. Give each channel slightly different resonances.
// Synthesize once so the per-frame pitch control can stay smooth.
function tireBuffer(ctx) {
  const n = ctx.sampleRate * 2
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch)
    let phase = 0, ripple = 0, flutter = 0
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate
      flutter = .999 * flutter + .002 * random()
      ripple = .96 * ripple + .04 * random()
      phase += 2 * Math.PI * (1850 + ch*26 + 58*Math.sin(43*t + ch) +
        30*Math.sin(96*t) + 1240*flutter + 570*ripple) / ctx.sampleRate
      const grain = .57 + .19*Math.sin(145*t) + .8*ripple + flutter
      // Taper the loop boundary to avoid a click.
      const edge = Math.min(1, i/300, (n-i)/300)
      out[i] = edge * grain * (Math.sin(phase) + .23*Math.sin(phase*1.96))
    }
  }
  return buffer
}

// Drive a gain with one turn of tread. The loose section hits, rebounds,
// then slaps the road again. Changing the cadence leaves the pitch alone.
function treadPulse(ctx) {
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate / 4), ctx.sampleRate)
  const out = buffer.getChannelData(0)
  const slap = x => clamp(120*x) * Math.exp(-16*Math.max(0, x))
  for (let i = 0; i < out.length; i++) {
    const turn = i / out.length
    out[i] = .06 + slap(turn) + .55*slap(turn - .17)
  }
  return buffer
}

// Short pressure crack, falling rubber thump and a longer rush of air.
function blowoutBuffer(ctx) {
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * .48), ctx.sampleRate)
  const out = buffer.getChannelData(0)
  let hiss = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / ctx.sampleRate
    hiss += .45 * (random() - hiss)
    const thump = Math.sin(2 * Math.PI * (91*t + .47*(1 - Math.exp(-185*t))))
    out[i] = clamp(t*2600) * Math.tanh(2.6*random()*Math.exp(-93*t) +
      1.4*thump*Math.exp(-28*t) + 1.7*hiss*Math.exp(-10*t))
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

// WaveShaper clamps its input to [-1, 1]. Leave room for overlapping
// exhaust, tire and impact peaks, restoring the gain inside the curve.
const trim = .25
function outputStage(ctx) {
  const node = ctx.createWaveShaper()
  const curve = new Float32Array(16385)
  for (let i = 0; i < curve.length; i++) {
    const x = (2 * i / (curve.length - 1) - 1) * 1.31 / trim
    // Keep the mix linear through .55, then ease toward a .86 ceiling.
    const over = Math.max(0, Math.abs(x) - .55)
    curve[i] = over ? Math.sign(x) * (.55 + .31 * over / Math.hypot(.31, over)) : x
  }
  node.curve = curve
  return node
}

export class MotorAudio {
  constructor(stereo) {
    this.stereo = stereo
    this.dramaticMode = true
    this.enabled = true
    this.scene = 'drive'
    this.levels = { master:1, music:1, engine:1, weather:1, tires:1, impacts:1, stereo:1 }
    this.ctx = null
    this.boost = 0
    this.dive = null
    this.lastLamp = -1
  }

  // Retry directly from a press or click if the browser blocked autoplay.
  unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio || !this.enabled) return
    try {
      if (!this.ctx) this.build(new Audio())
      else if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      // Audio may be blocked by browser privacy or device settings.
      this.ctx?.close().catch(() => {})
      this.ctx = null
    }
  }

  build(ctx) {
    this.ctx = ctx
    const channels = this.channels = {}
    for (const [name, level] of Object.entries(this.levels)) {
      channels[name] = ctx.createGain()
      channels[name].gain.value = name === 'master' ? 0 : level
    }
    channels.master.connect(ctx.destination)
    channels.music.connect(channels.master)
    this.music = new LobbyMusic(ctx, channels.music)
    this.driveMix = null
    this.setEnabled(this.enabled)
  }

  // Keep the mute switch and scene fades separate from the saved faders.
  // A curved taper gives more control over quiet sounds.
  setVolumes(volumes) {
    for (const name of Object.keys(this.levels)) {
      if (!Number.isFinite(volumes[name])) continue
      const level = this.levels[name] = clamp(volumes[name] / 100) ** 1.5
      if (!this.ctx) continue
      if (name !== 'master' || this.enabled)
        track(this.channels[name].gain, level, this.ctx.currentTime, .015)
      if (name === 'impacts' && this.lamps && this.driving && this.dive !== null)
        track(this.lamps.gain, trim * level, this.ctx.currentTime, .015)
    }
  }

  // Leave the motor and surface loops unbuilt until the first drive.
  buildDrive(ctx) {
    const { engine, tires, weather, impacts, master } = this.channels
    this.driveMix = ctx.createGain()
    this.driveMix.gain.value = 0
    this.driveMix.connect(master)
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -12
    compressor.knee.value = 8
    compressor.ratio.value = 2.15
    compressor.attack.value = .003
    compressor.release.value = .14
    const bus = ctx.createGain()
    const engineMix = ctx.createGain()
    engine.connect(engineMix).connect(bus)
    tires.connect(bus)
    weather.connect(bus)
    bus.connect(compressor)
    impacts.connect(compressor)
    // Same engine and pitch in either view. Roll off the high frequencies
    // from the tires, exhaust and wind behind the closed cabin glass.
    this.cabin = filter(ctx, 'lowpass', 8500, -2)
    compressor.connect(this.cabin)
    this.output = ctx.createGain()
    this.output.gain.value = trim
    const limiter = outputStage(ctx)
    this.cabin.connect(this.output).connect(limiter).connect(this.driveMix)
    // The switch clicks are in the foreground even high above the car.
    this.lamps = ctx.createGain()
    this.lamps.gain.value = 0
    this.lamps.connect(limiter)
    // Songs have their own cabin and exterior tone, then share the limiter.
    this.speakers = cabinSpeakers(ctx)
    this.speakers.output.connect(this.channels.stereo).connect(this.output)
    this.stereo?.connect(ctx).connect(this.speakers.input)
    this.score = new JetScore(ctx, this.channels.stereo, engineMix.gain, this.speakers.output.gain)
    this.noise = noiseBuffer(ctx)

    // Keep engine EQ separate from wind, transmission and tire noise.
    this.presence = filter(ctx, 'peaking', 1270, .72)
    this.presence.connect(engine)
    this.voiceGains = []
    const voice = (buffer, type, frequency, q = 0, output = engine, inlet = null) => {
      const source = buffer ? ctx.createBufferSource() : ctx.createOscillator()
      if (buffer) {
        source.buffer = buffer
        source.loop = true
      }
      const tone = filter(ctx, type, frequency, q)
      const level = ctx.createGain()
      level.gain.value = 0
      this.voiceGains.push(level.gain)
      let input = source
      if (inlet) for (const node of inlet) input = input.connect(node)
      input.connect(tone)
      tone.connect(level)
      level.connect(output)
      if (buffer) source.start(0, Math.random() * buffer.duration)
      else source.start()
      return { source, tone, gain: level.gain }
    }

    this.profile = voices.r35
    this.v6 = exhaustBuffer(ctx, voices.r35.cylinders)
    this.engineIn = filter(ctx, 'highpass', 39, 0)
    this.v6In = ctx.createChannelSplitter(2)
    this.v6Outside = ctx.createGain()
    this.v6Inside = ctx.createGain()
    this.v6Inside.gain.value = 0
    this.v6In.connect(this.v6Inside, 1).connect(this.engineIn)
    this.engineTap = ctx.createGain()
    this.engine = voice(this.v6, 'lowpass', 800, 0, this.presence,
      [this.engineTap, this.v6In, this.v6Outside, this.engineIn])
    this.intake = voice(this.noise, 'bandpass', 500, 2.2, this.presence)
    this.resonance = voice(this.noise, 'bandpass', 100, 1.8)
    this.gears = voice(null, 'lowpass', 3200)
    this.spool = voice(this.noise, 'bandpass', 2200, 5)
    this.vent = voice(this.noise, 'bandpass', 1600, 1.1)
    this.createBlower = () => {
      const blower = voice(null, 'lowpass', 3400)
      // Four lobes pass per rotor turn. A weaker octave and the adjacent
      // shaft orders give the belt-driven whine a little mechanical texture.
      const harmonics = new Float32Array([0, 0, 0, .09, 1, .12, 0, .05, .77, .05, 0, 0, .17])
      blower.source.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics))
      return blower
    }
    this.rush = voice(this.noise, 'lowpass', 680, 0, weather)
    // Only build the turbine when a jet-equipped car first drives. The
    // shared engine channel handles muting, gain, cabin EQ and limiting.
    this.createJet = () => ({
      bass: voice(null, 'lowpass', 180),
      turbine: voice(null, 'lowpass', 2400),
      blades: voice(null, 'lowpass', 3900),
      fan: voice(this.noise, 'bandpass', 900, 24),
      rumble: voice(this.noise, 'bandpass', 117, 1.3),
      roar: voice(jetExhaust(ctx, this.noise), 'lowpass', 3200),
      air: voice(this.noise, 'bandpass', 800, 2),
    })
    this.rain = new RainAudio(ctx, weather)
    this.road = voice(this.noise, 'bandpass', 340, .7, tires)
    this.squeal = voice(tireBuffer(ctx), 'highpass', 850, 0, tires)
    this.scrub = voice(this.noise, 'bandpass', 2250, 6, tires)
    this.flats = [null, null, null, null]
    this.blown = 0
    this.pops = [-1, 1].map((variant, ch) => afterfireBuffer(ctx, this.noise.getChannelData(ch), variant))
    this.surfaces = new SurfaceAudio(ctx, tires)
    this.impacts = new ImpactAudio(ctx, impacts, bus.gain)
    this.lastPop = -1
  }

  // Use the same firing order as the selected car, but never take over
  // the player's exhaust source. A city trip caches one loop per make.
  trafficExhaust(id) {
    if (id !== 'r35') return bankBuffer(this.ctx, voices[id])
    const outside = this.ctx.createBuffer(1, this.v6.length, this.v6.sampleRate)
    outside.getChannelData(0).set(this.v6.getChannelData(0))
    return outside
  }

  changeEngine(profile) {
    const ctx = this.ctx
    const gtr = profile === voices.r35
    if (profile.blowerRatio) this.blower ??= this.createBlower()
    else if (this.blower) track(this.blower.gain, 0, ctx.currentTime, .006)
    // Prepare the burn loop with the V8, never on the first Rocket tap.
    this.score.stop(ctx.currentTime)
    if (profile === voices.batmobile) {
      this.jet ??= this.createJet()
      if (this.dramaticMode && this.levels.stereo) this.score.prepare()
    }
    const src = ctx.createBufferSource()
    src.buffer = gtr ? this.v6 : bankBuffer(ctx, profile)
    src.loop = true
    const tap = ctx.createGain()
    src.connect(tap).connect(gtr ? this.v6In : this.engineIn)
    const old = this.engine.source, oldTap = this.engineTap
    const t = ctx.currentTime
    oldTap.gain.setTargetAtTime(0, t, .003)
    releaseOnEnd(old, oldTap)
    old.stop(t + .024)
    tap.gain.setValueAtTime(0, t)
    tap.gain.setTargetAtTime(1, t, .006)
    src.start(t)
    this.engine.source = src
    this.engineTap = tap
    this.profile = profile
    this.resetDrivetrain()
  }

  resetDrivetrain() {
    this.gear = undefined
    this.wasCut = false
    this.boost = 0
    if (this.spool) {
      track(this.spool.gain, 0, this.ctx.currentTime, .006)
      track(this.vent.gain, 0, this.ctx.currentTime, .006)
    }
  }

  get driving() {
    return this.enabled && this.scene === 'drive'
  }

  setEnabled(enabled, scene = this.scene) {
    const leavingTrack = scene !== 'drive' && this.scene === 'drive'
    if (leavingTrack) this.intro(null)
    this.enabled = enabled
    this.scene = scene
    if (!this.driving) {
      this.resetDrivetrain()
      this.ignition = undefined
    }
    this.stereo?.allow(this.driving)
    const ctx = this.ctx
    if (!ctx) return
    if (scene !== 'garage') this.music.stop()
    else if (enabled) this.music.start()
    if (this.driving && !this.driveMix) this.buildDrive(ctx)
    const t = ctx.currentTime
    if (this.driveMix) {
      track(this.driveMix.gain, this.driving ? 1 : 0, t, .025)
      if (!this.driving) {
        track(this.lamps.gain, 0, t, .006)
        this.score.stop(t)
        for (let i = 0; i < 4; i++) this.stopFlat(i, t)
        this.blown = null // Establish a fresh baseline on unmute.
      }
      if (leavingTrack) {
        // Never carry a previous run's high revs or skid into the next grid.
        this.jetActive = this.jetFiring = false
        for (const gain of this.voiceGains) track(gain, 0, t, .018)
        this.rain.stop(t)
        this.surfaces.stop(t)
      }
    }
    track(this.channels.master.gain, enabled ? this.levels.master : 0, t, .018)
    // OfflineAudioContext owns its render clock, including suspension.
    if (ctx.startRendering) return
    if (enabled) {
      clearTimeout(this.sleepTimer)
      this.sleepTimer = null
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    } else if (!this.sleepTimer) {
      // Allow the volume ramp and one-shots to finish, then stop the
      // mixer itself. A fast pause/resume cancels this transition.
      this.sleepTimer = setTimeout(() => {
        this.sleepTimer = null
        if (this.enabled || this.ctx !== ctx || ctx.state !== 'running') return
        ctx.suspend().then(() => {
          if (this.enabled && this.ctx === ctx) return ctx.resume()
        }).catch(() => {})
      }, 500)
    }
  }

  // Let the engine wind down as the finish camera pulls away. The next
  // drive restores the gain through setEnabled, even on an instant rematch.
  fadeDrive() {
    if (this.driving && this.driveMix) track(this.driveMix.gain, 0, this.ctx.currentTime, .8)
  }

  // The visual timeline owns the clock, including pause, skip and restart.
  // Never queue catch-up clicks when a slow frame spans multiple banks.
  intro(dive, lamp = false) {
    this.dive = dive
    if (dive === null) {
      this.lastLamp = -1
      if (this.ctx && this.lamps) track(this.lamps.gain, 0, this.ctx.currentTime, .006)
      return
    }
    if (!lamp || !this.driving || !this.ctx || !this.levels.impacts) return
    const t = this.ctx.currentTime
    if (t - this.lastLamp < .044) return
    this.lastLamp = t
    const source = this.ctx.createBufferSource()
    source.buffer = this.relay ??= relayBuffer(this.ctx)
    source.playbackRate.value = 1 + .15 * random()
    track(this.lamps.gain, trim * this.levels.impacts, t, .001)
    source.connect(this.lamps)
    source.onended = disconnectSource
    source.start(t)
  }

  // Short one-shot for a mechanical clunk.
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
    envelope.connect(this.channels.engine)
    releaseOnEnd(source, envelope, pitched ? null : tone)
    if (pitched) source.start(t)
    else source.start(t, Math.random())
    source.stop(t + duration)
  }

  impact(speed, x, z, material, slide) {
    if (!this.ctx || !this.driving || !this.levels.impacts) return
    this.impacts.hit(Math.abs(speed), x, z, material, slide, this.levels.impacts)
  }

  afterfire(intensity, cockpit = false) {
    const ctx = this.ctx
    const strength = clamp(intensity)
    if (!ctx || !this.driving || !strength || ctx.currentTime - this.lastPop < .03) return
    this.lastPop = ctx.currentTime
    const source = ctx.createBufferSource()
    source.buffer = this.pops[Math.floor(Math.random() * this.pops.length)]
    source.playbackRate.value = 1.1 - .14 * strength + .07 * random()
    const level = ctx.createGain()
    level.gain.value = strength * (cockpit && this.profile !== voices.f1 ? .81 : 1.16)
    source.connect(level)
    level.connect(this.channels.engine)
    releaseOnEnd(source, level)
    source.start()
  }

  updateJet(car, t, exterior) {
    const spinning = car.rocketSpool > 0, burning = car.rocketBurn > 0
    if (!spinning && !burning && !this.jetActive) return
    const { bass, turbine, blades, fan, rumble, roar, air } = this.jet ??= this.createJet()
    const age = burning ? car.spec.rocket.seconds - car.rocketBurn : 0
    const scoring = this.dramaticMode && this.levels.stereo > 0
    if (scoring) {
      if (!this.jetActive || !this.scoring) this.score.prepare()
      if (burning) this.score.play(t, age)
      else if (this.jetFiring) this.score.stop(t, true)
    } else this.score.stop(t)
    this.scoring = scoring
    if (burning && !this.jetFiring && age < .15) {
      // Short metal snap followed by the much heavier light-off pulse.
      this.burst(2.1 * exterior, 2900, 720, .23, 3.7)
      this.burst(1.05, 155, 43, .37, 1, true)
    }
    this.jetFiring = burning
    this.jetActive = spinning || burning
    if (!this.jetActive) {
      track(turbine.source.frequency, 710, t, .84)
      track(blades.source.frequency, 1420, t, .78)
      track(turbine.gain, 0, t, .37)
      track(blades.gain, 0, t, .23)
      track(fan.tone.frequency, 350, t, .76)
      track(fan.gain, 0, t, .44)
      track(air.gain, 0, t, .27)
      track(roar.gain, 0, t, .08)
      track(rumble.gain, 0, t, .15)
      track(bass.gain, 0, t, .022)
      return
    }
    // A rising compressor whistle rides above a widening intake hiss.
    // No delayed audio can outlive a cancelled tap.
    const spool = 1 - car.rocketSpool / car.rocketDelay
    const speed = clamp(car.speed/80)
    const flutter = jetFlutter(age)
    const pitch = 310 + 715 * (1 - Math.exp(-spool * 5)) + 240 * spool
    // The shaft keeps winding up after light-off, even at the speed limit.
    const hz = pitch + 315*(1-Math.exp(-age*1.2)) + 98*speed*spool + 18*flutter + 6*Math.sin(26*t)
    const presence = .76 + .24 * exterior
    track(turbine.source.frequency, hz, t, .03)
    track(blades.source.frequency, hz * (2.017 + .012 * Math.sin(23 * t)), t, .03)
    track(turbine.gain, presence * (spinning ? .13 + .11 * spool : .24 + .07*flutter), t, .025)
    track(blades.gain, presence * (spinning ? .045 + .032 * spool : .074), t)
    track(fan.tone.frequency, hz * (.48 + .03*Math.sin(3*age)), t, .05)
    track(fan.gain, spinning ? 1.9*spool : 3 + 1.6*flutter, t)
    if (spinning) {
      track(air.tone.frequency, hz * 1.28, t)
      track(air.gain, presence * (.74 + .84 * spool), t)
      track(rumble.tone.frequency, 84 + 41*spool, t)
      track(rumble.gain, 1.38 + 1.36 * spool, t)
      return
    }
    // Ignition punch, then a broad, uneven rumble under the moving jet.
    const surge = Math.exp(-age * 10)
    const thrust = .45 + .55 * clamp(car.rocketBurn / car.spec.rocket.fade)
    track(bass.source.frequency, 48 + 68 * surge + 11*speed + 8 * flutter, t, .014)
    track(bass.gain, (.22 + .87 * surge) * (.93 + flutter) * thrust, t, .009)
    track(rumble.tone.frequency, 102 + 47*speed + 35*flutter, t)
    track(rumble.gain, (2.6 + 3 * surge + 1.5 * flutter) * thrust, t, .012)
    track(roar.source.playbackRate, .91 + .22*speed + .12*flutter, t, .05)
    track(roar.tone.frequency, 2700 + 850*speed + 1600*flutter, t)
    track(roar.gain, presence * (.64 + .7*surge + .39*flutter) * thrust, t, .014)
    track(air.tone.frequency, 2750 + 970*speed + 680*flutter, t)
    track(air.gain, presence * (.58 + .9*surge + .5*flutter) * thrust, t, .014)
  }

  startEngine(car, cockpit, ignition = true) {
    if (!this.ctx || !this.driving) return
    if (this.dive !== null) ignition = false
    // A restart can jump directly from full boost to a rolling start.
    // Forget the previous gear and pressure without playing a shift or vent.
    this.resetDrivetrain()
    this.score.stop(this.ctx.currentTime)
    if (ignition && car.spec.id === 'batmobile') {
      // The relay and pump start immediately. Never hold up the driver.
      this.burst(.46, 2200, 520, .08, 3)
      this.burst(.075, 410, 1320, .85, 1, true)
    }
    this.ignition = ignition ? this.ctx.currentTime : undefined
    this.update(car, car.surfaceGrip, cockpit)
  }

  update(car, grip = 1, cockpit = false) {
    if (!this.ctx || !this.driving) return
    const profile = voices[car.spec.id]
    const gtr = profile === voices.r35
    const muscle = profile === voices.batmobile
    if (profile !== this.profile) this.changeEngine(profile)
    const t = this.ctx.currentTime
    const dt = Math.min(.1, t - (this.lastTime ?? t))
    this.lastTime = t
    const { speed, gear, shifting } = car
    let { rpm, throttle } = car
    // Rise through the selected engine's rev range and lift into the
    // real rolling start. Leave physics, gearing and the tach untouched.
    const dive = this.dive
    if (dive !== null) {
      const lift = clamp((dive - .84) / .16)
      const pull = 1 - lift*lift*(3 - 2*lift)
      rpm += ((.29 + .63*dive) * car.spec.redline - rpm) * pull
      throttle += (.32 + .58*dive - throttle) * pull
    }
    // Briefly blip the selected engine at the grid without touching physics.
    // Driving off immediately takes precedence over the settling exhaust.
    if (this.ignition !== undefined) {
      const age = t - this.ignition
      if (muscle && age < .45 && speed < 1 && !throttle && !car.rocketSpool) {
        // A few uneven starter strokes before the first exhaust bark.
        const pulse = Math.max(0, Math.sin(age * 48))
        rpm = 430 + 330 * pulse
        throttle = .4 * pulse
      } else if (age >= (muscle ? 1.55 : 1.1) || speed > 1 || (muscle && (throttle || car.rocketSpool))) this.ignition = undefined
      else {
        const fired = muscle ? age - .45 : age
        const blip = Math.sin(Math.PI / 2 * clamp(fired / .2)) * clamp((1.1 - fired) / .9) ** 2
        rpm = Math.max(rpm, car.spec.idleRpm + (muscle ? .28 : .35) * car.spec.redline * blip)
        throttle = Math.max(throttle, .63 * blip)
      }
    }
    if (muscle && rpm > 0) {
      const lope = clamp((1400 - rpm) / 500) * (1 - throttle)
      rpm += lope * (39 * Math.sin(15*t) + 22 * Math.sin(31*t))
    }
    const rev = clamp(rpm / car.spec.redline)
    const isr = car.spec.transmission === 'ISR'
    const load = shifting ? throttle * (isr ? .03 : gtr ? .14 : .29) : throttle
    const change = this.gear !== undefined && this.gear !== gear
    if (change && speed > .5) {
      const duration = gtr ? .15 : car.spec.shiftSeconds * (isr ? 1.4 : .92)
      if (muscle && gear > this.gear && throttle > .65) this.afterfire(.49, cockpit)
      this.burst(muscle ? .74 : isr ? .32 : .23, muscle ? 720 : isr ? 460 : 520, 180, duration)
      this.burst((.085 + .11 * throttle) * (muscle ? 2.25 : isr ? 1.26 : 1), 116, 66, duration + .02, 1, true)
    }
    this.gear = gear

    // Follow the drivetrain's cut and refire, including forced downshifts
    // with no accelerator. Keep airflow audible between combustion bursts.
    const limiting = car.limiterPhase >= 0
    const cut = car.limiterCut
    if (limiting && this.wasCut && !cut) this.afterfire(.45 + .12*throttle + .12*random(), cockpit)
    this.wasCut = cut
    const limit = cut ? .19 : limiting ? 1.24 + .3*(1 - load) : 1
    const responseTime = limiting ? .005 : gtr ? .033 : shifting ? .009 : .023
    const idle = (1 - rev) ** 6
    const jitter = idle * (.013 * Math.sin(t * 12) + .009 * random())
    // The F1 driver's helmet softens the top end slightly. Keep the open
    // intake, turbo, tire and wind sounds, even in the driver's view.
    const openCockpit = cockpit && car.spec.openWheel
    const enclosed = cockpit && !openCockpit
    const exterior = enclosed ? .62 : openCockpit ? .95 : 1
    this.speakers.update(cockpit)
    const jet = car.rocketSpool || car.rocketBurn
    const cutoffHz = enclosed ? (jet ? 4200 : 2250) : openCockpit ? 7200 : 8500
    track(this.cabin.frequency, dive === null ? cutoffHz : Math.min(cutoffHz, 420 + 8100*dive**3), t, .055)
    track(this.v6Outside.gain, enclosed ? 0 : 1, t)
    track(this.v6Inside.gain, enclosed ? 1 : 0, t)
    const roll = clamp(speed / 14)
    const pull = load * (.34 + .66*rev)
    // Build exhaust and intake level through the upper half of the rev
    // range. Keep some of the rise on a high-RPM trailing throttle.
    const high = clamp((rev - .52) / .46)
    const rise = high * high * (3 - 2 * high) * (.45 + .55*load)
    // Let clutch pickup and sustained engine braking carry through the
    // exhaust and cabin without opening the intake or building boost.
    const overrun = clamp(car.engineBrakeForce / (car.spec.massKg * 3))
    // Keep climbing through the last 1,500 RPM. The limiter cuts the
    // exhaust between refires even if the throttle stays wide open.
    const top = limiting ? 1 : clamp((rev - .60) / .38)
    const roar = top ** 2.6 * (limiting ? 1 : .48 + .52*load)
    // Intermittent misses become more audible in limp mode. Let rolling,
    // rain and impact sounds continue after a seized engine falls silent.
    const stage = damageStage(car.parts?.engine ?? 0)
    const miss = stage && Math.sin(27*t) + .55*Math.sin(43*t) > 1.45 - .38*stage
    const combustion = stage === 3 ? 0 : miss ? (stage === 2 ? .18 : .55) : 1
    // Leave space for the turbine at high revs without raising master gain.
    const mix = muscle ? (car.rocketSpool ? .55 : car.rocketBurn ? .29 : .83) : 1
    const drive = combustion * (1 + (cut ? 0 : .5*roar)) * mix
    // Recover part of the rise after compression so the compressor
    // doesn't push the tires and gear changes under the engine.
    const proximity = dive === null ? 1 : .16*clamp(dive*7) + .84*dive**1.45
    const level = (openCockpit ? .95 * trim : trim) * proximity
    track(this.output.gain, level * (1 + (enclosed ? .32 : .47)*roar*(jet ? .35 : 1)), t, dive === 0 ? .001 : .023)
    // Four-stroke engines fire each cylinder once per two revolutions.
    const firingHz = rpm * profile.cylinders.length / 120
    const presence = muscle ? Math.max(65, firingHz * .32) : enclosed ? firingHz : gtr ? 1270 : firingHz * 1.27
    track(this.presence.frequency, presence, t, .055)
    track(this.presence.gain, muscle ? 4 + 3*idle : (enclosed ? 2 : gtr ? 6 : 4) * top, t, .03)
    track(this.engine.source.playbackRate, stage === 3 ? 0 : rpm / 3600 + jitter, t, limiting ? .005 : .016)
    const edge = limiting ? (cut ? -230 : 490) : 0
    const exhaust = 200*rev + 1100*pull + 460*rise + 210*overrun + edge
    const cutoff = muscle ? 360 + 1.08*exterior*exhaust : 320 + exterior*exhaust + (enclosed ? 0 : 820)*roar
    track(this.engine.tone.frequency, cutoff, t, responseTime)
    const pressure = muscle ? .29 + .21*rev + .64*load + .75*idle + .16*overrun : .23 + rev*.23 + load*.67 + .10*overrun
    track(this.engine.gain, drive * limit * pressure * (1 + .77*rise), t, responseTime)

    // The exposed V8 intake opens with the pedal, even at low RPM.
    // Carry its gulp through the firewall as the revs catch up.
    track(this.intake.tone.frequency, 290 + rev*profile.intake, t)
    const airflow = muscle ? (.4*load + .16*pull) * exterior
      : enclosed ? 0 : .065*rev + pull*(gtr ? .68 : .43)
    track(this.intake.gain, drive * airflow * (1 + .51*rise) * (cut ? .37 : 1), t, responseTime)
    track(this.resonance.tone.frequency, 88 + 47*rev, t)
    track(this.resonance.gain, enclosed ? 0 : combustion * (.33 + .6*pull + .22*rev + .14*overrun) * (cut ? .36 : 1), t, responseTime)
    track(this.gears.source.frequency, gear < 0 ? 190 + speed*57 : rpm*profile.whine, t)
    const whine = (.002 + .003*load) * (muscle ? drive : 1)
    track(this.gears.gain, roll * (gear < 0 ? .022 : whine), t)

    if (profile.turbo) {
      // Only the GT-R holds pressure through its short DCT shifts.
      const demand = gtr ? throttle * clamp((rev - .23) * 2.7) : load * clamp((rpm - 2300) / 2200)
      const response = demand > this.boost ? 5 : 6.5
      this.boost += (demand - this.boost) * (1 - Math.exp(-dt * response))
      const relief = clamp(this.boost - demand)
      track(this.spool.tone.frequency, 900 + 2220 * this.boost, t)
      track(this.spool.gain, enclosed ? 0 : this.boost * (gtr ? .095 : .16), t)
      track(this.vent.tone.frequency, 870 + 2150 * this.boost, t, .058)
      track(this.vent.gain, relief * (gtr ? .22 : .42) * exterior, t, .055)
    }
    if (profile.blowerRatio) {
      // The belt sets pitch even on a lift. Opening the bypass quiets
      // the whine immediately, with no stored pressure to vent.
      track(this.blower.source.frequency, rpm / 60 * profile.blowerRatio, t, .016)
      track(this.blower.gain, drive * exterior * (.004*rev + load*(.023 + .172*rev)), t, .016)
    }

    const loose = this.surfaces.update(car, t)
    this.rain.update(car.wetness, speed, enclosed, t)
    const airspeed = clamp(speed/70)
    this.updateJet(car, t, exterior)
    track(this.rush.tone.frequency, 290 + 930 * airspeed * exterior, t, .1)
    track(this.rush.gain, enclosed ? 0 : .39 * airspeed ** 1.25, t, .1)
    track(this.road.tone.frequency, 260 + 540 * airspeed + 620 * car.wetness, t)
    const contact = car.suspension?.airborne ? 0 : roll
    track(this.road.gain, enclosed ? 0 : contact * (.22 + .23*airspeed) * grip, t)

    const dry = 1 - .65 * car.wetness
    this.updateTires(car, t, contact * (1 - .98*loose) * dry * exterior, airspeed)
    if (car.parts || this.flats.some(Boolean)) this.updateFlats(car, t)
  }

  // Allocate voices only for damaged wheels, in physics order FR, FL, RR, RL.
  startFlat(i, t) {
    const ctx = this.ctx
    const pan = ctx.createStereoPanner()
    pan.pan.value = i % 2 ? -.67 : .67
    pan.connect(this.channels.tires)
    const noise = ctx.createBufferSource(), pulse = ctx.createBufferSource()
    noise.buffer = this.noise
    pulse.buffer = this.treadPulse ??= treadPulse(ctx)
    noise.loop = pulse.loop = true
    const tone = filter(ctx, 'lowpass', 500, 9)
    const gate = ctx.createGain(), level = ctx.createGain()
    gate.gain.value = level.gain.value = 0
    pulse.connect(gate.gain)
    noise.connect(tone).connect(gate).connect(level).connect(pan)
    noise.onended = pulse.onended = disconnectSource
    noise.start(t, i*.37)
    pulse.start(t, i*.23*pulse.buffer.duration)
    return this.flats[i] = { noise, pulse, tone, gain:level.gain, pan }
  }

  stopFlat(i, t) {
    const voice = this.flats[i]
    if (!voice) return
    track(voice.gain, 0, t, .008)
    voice.noise.stop(t + .06)
    voice.pulse.stop(t + .06)
    voice.pop?.stop(t)
    this.flats[i] = null
  }

  updateFlats(car, t) {
    const roll = car.suspension?.airborne ? 0 : clamp(car.speed / 2)
    let blown = 0
    for (let i = 0; i < 4; i++) {
      const damage = car.parts?.tires[i] ?? 0, stage = damageStage(damage)
      if (!stage) {
        this.stopFlat(i, t)
        continue
      }
      const voice = this.flats[i] ?? this.startFlat(i, t)
      if (stage === 3) {
        blown |= 1 << i
        if (this.blown !== null && !(this.blown & (1 << i)) && this.levels.tires) {
          const pop = voice.pop = this.ctx.createBufferSource()
          pop.buffer = this.blowout ??= blowoutBuffer(this.ctx)
          pop.connect(voice.pan)
          pop.onended = disconnectSource
          // Let the body impact sound first so it doesn't mask the burst.
          pop.start(t + .1)
        }
      }
      const axle = i < 2 ? car.frontTread : car.rearTread
      const tread = Math.abs(car.slicks?.active ? car.slicks.tread[i] : axle ?? car.speed)
      const radius = (i < 2 && car.spec.frontWheelRadius) || car.spec.wheelRadius
      const turns = tread / (2 * Math.PI * radius)
      track(voice.pulse.playbackRate, turns * voice.pulse.buffer.duration, t, .025)
      // The muffled rubber knock gives way to a bright, gritty rim scrape.
      track(voice.tone.frequency, stage === 3 ? 2450 : 390 + 940*damage, t)
      track(voice.gain, roll * clamp(tread) * (.28 + 1.29*damage**2.6), t, .018)
    }
    this.blown = blown
  }

  updateTires(car, t, contact, airspeed) {
    // Start with the broader hiss of scrubbing. As the rear lets go,
    // bring in a higher, more sustained squeal which bends on recovery.
    const angle = clamp(Math.abs(car.driftAngle) / .42)
    const slip = clamp(car.slip)
    // A loaded front tire scrubs as it pushes wide. Keep the long,
    // higher-pitched squeal for rear breakaway and four-wheel slides.
    const push = clamp(car.frontSlip - car.rearSlip)
    const braking = Math.max(car.frontABS ? car.frontUsage : 0, car.rearABS ? car.rearUsage : 0)
    const skid = Math.max(slip, .26*braking)
    const sing = skid * contact * clamp((slip - .18) / .65) * (1 - .42*push)
    // Before breakaway, let the tread hiss as cornering force builds.
    // Axle usage alone would also play this on straight launches and stops.
    const lateral = clamp((Math.abs(car.ay) - 2.5) / 6.5)
    const usage = clamp((Math.max(car.frontUsage, car.rearUsage) - .35) / .65)
    const scrub = Math.max(skid, .24 * lateral * usage) * contact
    const pitch = .72 + .18*slip + .14*angle + .18*airspeed - .14*push
    track(this.squeal.source.playbackRate, pitch, t, .035)
    track(this.squeal.gain, sing * .155, t, sing ? .025 : .068)
    track(this.scrub.tone.frequency, pitch*2460, t, .024)
    track(this.scrub.gain, (.26 + .15*push)*scrub, t)
  }
}
