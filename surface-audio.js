// Bake the many small impacts into stereo loops. Only the distinct
// strikes on the painted kerb need individual audio events at runtime.
import { track, disconnectSource } from './audio-nodes.js'

const clamp = x => Math.max(0, Math.min(1, x))
const random = () => Math.random() * 2 - 1

function grassBuffer(ctx) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(2, rate * 3, rate)
  const low = 1 - Math.exp(-2 * Math.PI * 165 / rate)
  const mid = 1 - Math.exp(-2 * Math.PI * 800 / rate)
  const decay = Math.exp(-1 / (rate * .043))
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch)
    let body = 0, brush = 0, burst = 0, swell = 0
    const rise = 1 - Math.exp(-1 / (rate * .009))
    for (let i = 0; i < out.length; i++) {
      const noise = random()
      body += low * (noise - body)
      brush += mid * (noise - brush)
      burst *= decay
      if (Math.random() < 13 / rate) burst = .35 + Math.random()
      swell += rise * (burst - swell)
      const texture = (1.22 + 1.8*swell)*body + (.2 + .46*swell)*brush
      out[i] = texture * Math.min(1, i/180, (out.length-i)/180)
    }
  }
  return buffer
}

// A tire pushes up a bow wave of loose sand, then throws fine grains
// into the wheel well. Keep the two textures at independent rates.
function sandBuffers(ctx) {
  const rate = ctx.sampleRate
  const tread = ctx.createBuffer(2, rate * 4, rate)
  const spray = ctx.createBuffer(2, rate * 4, rate)
  const pole = hz => 1 - Math.exp(-2 * Math.PI * hz / rate)
  const sub = pole(116), low = pole(310), mid = pole(1420), high = pole(5600)
  const slow = pole(12), fast = pole(140), decay = Math.exp(-1 / (.005 * rate))
  const crumble = Math.exp(-1 / (.021 * rate))
  // Broad, heavily damped wheel-well response. A handful of grains hit
  // close together and die away within a few milliseconds.
  const thud = Math.exp(-550 / rate)
  const step = 2 * Math.PI * 530 / rate
  const ring = 2 * thud * Math.cos(step), impulse = Math.sin(step)
  for (let c = 0; c < 2; c++) {
    const a = tread.getChannelData(c), b = spray.getChannelData(c)
    let patch = 0, swell = 0, grain = 0, grit = 0, hit = 0, clump = 0
    let base = 0, growl = 0, rumble = 0, crush = 0, dust = 0, sand = 0, knock = 0, fine = 0
    let arch = 0, last = 0
    for (let i = 0; i < a.length; i++) {
      // Deep ruts vary over decimetres. Short dense clumps break apart
      // under the tread. A few larger pieces land with a dull thud.
      if (Math.random() * rate < 14) patch = Math.random()
      if (Math.random() * rate < 180) grain = Math.random() ** 2
      swell += slow * (patch - swell)
      grit += fast * (grain - grit)
      hit *= decay
      // Coarse pockets collapse in groups. At crawling speed the tire
      // rolls over each separate crunch before the next group starts.
      clump *= crumble
      if (Math.random() * rate < 4 + 10*swell) clump = .55 + .65*Math.random()
      let stone = 0
      if (Math.random() * rate < 13 + 175*clump) {
        stone = random() * (.65 + .85*clump)
        hit = Math.abs(stone)
      }
      const fleck = Math.random() * rate < 85 + 1400*clump ? random() : 0
      const grains = Math.random() * rate < 3950 ? random() : 0
      crush += mid * (.18*random() + 14*stone + 6*fleck - crush)
      knock += mid * (crush - knock)
      growl += low * (crush - growl)
      rumble += low * (growl - rumble)
      base += sub * (rumble - base)
      const edge = Math.min(1, i/180, (a.length-i)/180)
      const body = (1.28 + 1.25*swell + 1.2*hit)*(rumble - base) +
        (.84 + .76*grit + .67*hit)*(knock - growl)
      a[i] = edge * body / Math.sqrt(1 + body*body)
      const response = ring*arch - thud*thud*last + impulse*(1.1*stone + .28*fleck)
      last = arch
      arch = response
      dust += high * (3.05*grains + 7*fleck - dust)
      fine += high * (dust - fine)
      sand += mid * (fine - sand)
      const spray = (.21 + .16*swell + .34*grit + .49*clump + .27*hit)*(fine - sand)
      const scatter = 1.06*arch + spray
      b[i] = edge * scatter / Math.sqrt(1 + .65*scatter*scatter)
    }
  }
  return { tread, spray }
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
    const panner = (pan, destination = bus) => {
      const node = ctx.createStereoPanner()
      node.pan.value = pan
      node.connect(destination)
      return node
    }
    const loop = buffer => {
      const level = ctx.createGain()
      level.gain.value = 0
      const output = panner(0)
      level.connect(output)
      return { buffer, level, pan: output.pan, source: null, fadingUntil: 0 }
    }
    const { tread, spray } = sandBuffers(ctx)
    this.sand = loop(tread)
    this.spray = loop(spray)
    this.grass = loop(grassBuffer(ctx))
    this.block = kerbBuffer(ctx)
    // Kerb strength follows car speed, shared across the four wheels.
    this.kerb = ctx.createGain()
    this.kerb.connect(bus)
    this.sides = [panner(.52, this.kerb), panner(-.52, this.kerb)]
    this.previous = [-1, -1, -1, -1]
  }

  strike(wheel, strength, t) {
    const source = this.ctx.createBufferSource()
    source.buffer = this.block
    source.playbackRate.value = (wheel < 2 ? 1.05 : .95) + .04 * random()
    this.kerb.gain.value = strength
    source.connect(this.sides[wheel % 2])
    source.onended = disconnectSource
    source.start(t)
  }

  update(car, t) {
    const { speed, tireContacts } = car
    const roll = Math.sqrt(clamp(speed / 13)) * clamp(speed / 1.5)
    const pace = clamp(speed / 42)
    let sand = 0, grass = 0, sandSide = 0, grassSide = 0, scrub = 0
    for (let i = 0; i < 4; i++) {
      const patch = car.suspension?.airborne ? null : tireContacts[i]
      const side = i % 2 ? -1 : 1
      if (patch?.surface === 'gravel' || patch?.surface === 'dirt') {
        sand++
        sandSide += side
        scrub += i < 2 ? car.frontSlip : car.rearSlip
      }
      // Packed snow shares the soft, low-frequency roll of the grass loop.
      if (patch?.surface === 'grass' || patch?.surface === 'snow') { grass++; grassSide += side }
      // The front and rear wheels hit a stripe at different times. Using
      // its mesh index makes cadence follow distance even in reverse.
      const block = patch?.surface === 'kerb' && !patch.kerb ? patch.index : -1
      if (block >= 0 && block !== this.previous[i] && roll > 0) {
        this.strike(i, roll * (.66 + .16*pace), t)
      }
      this.previous[i] = block
    }
    const level = roll * (.87 + .32*pace + .22*clamp(car.slip))
    scrub /= Math.max(sand, 1)
    const dig = clamp(scrub + .45*car.brake + .2*car.throttle)
    const loose = roll * (.88 + .32*pace + .26*dig)
    this.mix(this.sand, sand, sandSide, .93*loose, .34 + 1.24*pace, t)
    const spray = (.25 + .45*clamp(pace*2.1) + .1*dig) * loose * (1 - .37*car.wetness)
    this.mix(this.spray, sand, sandSide, spray, .81 + .42*pace + .1*scrub, t)
    this.mix(this.grass, grass, grassSide, .51*level, .6 + 1.06*pace, t)
    return (grass + sand) / 4
  }

  stop(t) {
    for (const voice of [this.sand, this.spray, this.grass]) {
      if (!voice.source) continue
      track(voice.level.gain, 0, t, .018)
      voice.source.stop(t + .15)
      voice.source = null
      voice.fadingUntil = 0
    }
    this.previous.fill(-1)
  }

  mix(voice, count, side, level, rate, t) {
    // Spin up loops only on contact. Keep them alive over tiny gaps in
    // the runoff, then release the source once its fade is inaudible.
    if (!count) {
      if (!voice.source) return
      if (!voice.fadingUntil) {
        track(voice.level.gain, 0, t, .03)
        voice.fadingUntil = t + .24
      } else if (t >= voice.fadingUntil) {
        voice.source.stop(t)
        voice.source = null
      }
      return
    }
    voice.fadingUntil = 0
    if (!voice.source) {
      const source = this.ctx.createBufferSource()
      source.buffer = voice.buffer
      source.loop = true
      source.connect(voice.level)
      source.onended = disconnectSource
      source.start(t, t % voice.buffer.duration)
      voice.source = source
    }
    track(voice.level.gain, level * Math.sqrt(count / 4), t, .014)
    track(voice.pan, .54 * side / count, t, .014)
    track(voice.source.playbackRate, rate, t, .05)
  }
}
