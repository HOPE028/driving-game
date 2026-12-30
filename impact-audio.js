// Impacts are short, mono sources placed relative to the driver's seat.
// Bake the resonances once. A collision only starts two or three voices.
import { releaseOnEnd } from './audio-nodes.js'

const clamp = x => Math.max(0, Math.min(1, x))
const noise = () => 2*Math.random() - 1
const tau = 2*Math.PI

// A short, heavy chassis impulse with a second, smaller knock as the
// mounting points flex. Keep some energy above small speakers' bass cutoff.
function chassis(ctx) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(1, Math.ceil(.46*rate), rate)
  const out = buffer.getChannelData(0)
  let knock = 0
  for (let i = 0; i < out.length; i++) {
    const t = i/rate
    knock += .08*(noise() - knock)
    const flex = Math.sin(tau*(61*t + .32*(1 - Math.exp(-185*t))))
    const frame = Math.sin(tau*137*t) + .6*Math.sin(tau*223*t)
    const rebound = Math.max(0, t-.043)
    out[i] = clamp(t*1800)*Math.tanh(.98*flex*Math.exp(-14*t) +
      (.48*frame + 3.8*knock)*Math.exp(-31*t) +
      .42*Math.sin(tau*83*rebound)*Math.exp(-21*rebound))
  }
  return buffer
}

// Rubber striking the bumper, the downward resonance of a hollow shell
// and a short second slap from the weighted foot.
function pylon(ctx) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(1, Math.ceil(.18*rate), rate)
  const out = buffer.getChannelData(0)
  let air = 0
  for (let i = 0; i < out.length; i++) {
    const t = i/rate, tail = Math.max(0, t-.064)
    const phase = tau*(98*t + 2.53*(1-Math.exp(-52*t)))
    air += .16*(noise() - air)
    out[i] = clamp(1200*t)*Math.tanh(
      (1.48*Math.sin(phase)+.57*Math.sin(phase*2.03))*Math.exp(-28*t) +
      (air*3.1+.26*Math.sin(phase*4.9))*Math.exp(-85*t) +
      .41*Math.sin(tau*142*tail)*Math.exp(-55*tail))
  }
  return buffer
}

function splash(ctx) {
  const rate = ctx.sampleRate, buffer = ctx.createBuffer(1, Math.ceil(.94*rate), rate)
  const out = buffer.getChannelData(0)
  let foam = 0, pressure = 0
  for (let i = 0; i < out.length; i++) {
    const t = i/rate
    foam += (.44-.3*t)*(noise()-foam)
    pressure += .028*(foam-pressure)
    out[i] = Math.tanh(clamp(64*t)*(7*pressure*Math.exp(-4*t) +
      foam*(.9+1.7*Math.sin(11*t)**2)*Math.exp(-3.4*t) + .64*Math.sin(tau*57*t)*Math.exp(-13*t)))
  }
  return buffer
}

// Irregular clusters of small strikes excite damped panel resonances.
// A rail rings longer, concrete breaks up into grit, padding absorbs the snap.
const materials = {
  car:      { hz:415,  ring:.012, decay:.112, grit:.48, volume:1 },
  concrete: { hz:294,  ring:.006, decay:.083, grit:.73, volume:1.12 },
  rail:     { hz:544,  ring:.016, decay:.122, grit:.49, volume:.92 },
  padding:  { hz:158,  ring:.009, decay:.066, grit:.09, volume:.61 },
}

function crush(ctx, { hz, ring, decay, grit }) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(1, Math.ceil(5*decay*rate), rate)
  const out = buffer.getChannelData(0)
  const damp = Math.exp(-1/(rate*ring))
  const w = tau*hz/rate
  const pole = 2*damp*Math.cos(w), driveGain = Math.sin(w)
  const edge = 1 - Math.exp(-tau*6400/rate)
  const fall = Math.exp(-1/(rate*.006))
  let last = 0, panel = 0, burst = 1, dust = 0, body = 0
  for (let i = 0; i < out.length; i++) {
    const t = i/rate
    burst *= fall
    if (Math.random()*rate < 67) burst = .52 + .55*Math.random()
    const snap = i === 0 ? 1 : Math.random()*rate < 1700 ? noise() : 0
    const drive = (.16 + burst)*snap
    const next = pole*panel - damp*damp*last + drive*driveGain
    last = panel
    panel = next
    dust += edge*((.18 + burst)*(noise() + 4*snap) - dust)
    body += .105*(dust - body)
    const texture = .21*panel + 3.2*body + grit*2.2*(dust - body)
    out[i] = Math.min(1, t*2900, (out.length-i)/(.02*rate)) *
      Math.tanh(1.7*texture*Math.exp(-t/decay))
  }
  // Stagger the smaller knocks and rattles as the panels settle. Give
  // each one a different pair of partials so the rail doesn't play a note.
  for (let k = 0; k < 110; k++) {
    const delay = .022 + Math.random()**1.55*decay*4.6
    const at = Math.round(rate*delay), pitch = w*(.74 + 3.6*Math.random()**2)
    const length = rate*ring*(.13 + .54*Math.random())
    const gain = grit*(.29 + .84*Math.random())*Math.exp(-.57*delay/decay)
    for (let j = 0; j < 4*length && at+j < out.length; j++) {
      const clang = Math.sin(pitch*j) + .41*Math.sin(2.37*pitch*j)
      out[at+j] += gain*(.53*clang + 1.07*noise())*Math.exp(-j/length)
    }
  }
  return buffer
}

// Pick a different slice for each overlap. A sustained scrape should not
// repeat the attack of the crash or turn into a steady pitched tone.
function scrape(ctx) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(1, rate, rate)
  const out = buffer.getChannelData(0)
  const pole = hz => 1 - Math.exp(-tau*hz/rate)
  const high = pole(4300), low = pole(530), fall = Math.exp(-1/(rate*.007))
  let rough = 0, fine = 0, pressure = 0
  for (let i = 0; i < out.length; i++) {
    pressure *= fall
    if (Math.random()*rate < 86) pressure = Math.random()
    const grit = Math.random()*rate < 2400 ? 4*noise() : 0
    fine += high*(noise() + grit - fine)
    rough += low*(fine - rough)
    out[i] = Math.tanh((.36 + 1.48*pressure)*(fine - rough))
  }
  return buffer
}

export class ImpactAudio {
  constructor(ctx, bus, background) {
    this.ctx = ctx
    this.bus = bus
    this.background = background
    this.body = chassis(ctx)
    this.pylon = pylon(ctx)
    this.water = splash(ctx)
    this.grind = scrape(ctx)
    this.panels = {}
    for (const [name, spec] of Object.entries(materials)) this.panels[name] = crush(ctx, spec)
    this.last = new Map()
    this.nextScrape = 0
  }

  play(buffer, gain, rate, pan, duration, attack = .001, offset = 0) {
    const ctx = this.ctx, t = ctx.currentTime
    const source = ctx.createBufferSource(), level = ctx.createGain(), side = ctx.createStereoPanner()
    source.buffer = buffer
    source.playbackRate.value = rate
    side.pan.value = pan
    level.gain.setValueAtTime(0, t)
    level.gain.linearRampToValueAtTime(gain, t + attack)
    level.gain.setValueAtTime(gain, t + duration*.45)
    level.gain.linearRampToValueAtTime(0, t + duration)
    source.connect(level).connect(side).connect(this.bus)
    releaseOnEnd(source, level, side)
    source.start(t, offset)
    source.stop(t + duration)
  }

  hit(speed, x = 0, z = -1, material = 'car', slide = 0, level = 1) {
    const t = this.ctx.currentTime
    const pan = .76*Math.max(-1, Math.min(1, x))
    const front = clamp(-z), rear = clamp(z)
    // Individual posts are removed from collision on the first hit.
    // Preserve the rhythm of the row even at 80 metres per second.
    if(material==='kerb'){
      const gain=Math.sqrt(clamp(speed/11))
      this.play(this.body,.97*gain,.98+.21*front+.034*noise(),pan,.18)
      this.play(this.pylon,.54*gain,1.56+.24*rear,pan,.091)
      return
    }
    if (material === 'surf') {
      if (t >= (this.nextSurf ?? 0)) {
        this.nextSurf = t + .48
        this.play(this.water, .32 + .59*clamp(speed/22), 1.24, pan, .43)
      }
      return
    }
    if (material === 'water') {
      this.play(this.water, 1.85, 1, 0, .93)
      return
    }
    // Separate the ring of a lid, wood on asphalt, hollow rails and bags.
    // Use the existing short impulse and resonators so successive impacts
    // have no sample synthesis or loading on the simulation path.
    if (material==='barrel') {
      const level=.43+.78*Math.sqrt(clamp(speed/25))
      this.play(this.body,level,.86,pan,.21)
      this.play(this.panels.rail,level*.78,.67+.06*noise(),pan,.48)
      return
    }
    if (material==='bin'||material==='crate'||material==='hurdle'||material==='sack') {
      const level=.36+.79*Math.sqrt(clamp(speed/27))
      const tone=material==='bin'?1.71:material==='crate'?1.14:material==='sack'?.54:.78
      this.play(this.pylon,level,tone+.045*noise(),pan,.18)
      if(material!=='sack')this.play(material==='bin'?this.panels.rail:this.body,
        level*(material==='crate'?.44:.56),material==='hurdle'?1.59:1.97,pan,.22)
      return
    }
    if (material === 'pylon') {
      const force = Math.sqrt(clamp(speed/30))
      this.play(this.pylon, .62+1.36*force, 1.05-.12*force+.063*noise(), pan, .164)
      return
    }
    const panel = this.panels[material]
    const volume = materials[material].volume
    // Tangential motion makes a rasp, independent of the force of the
    // blow. Overlap short grains during a continuous brush with a wall.
    if (slide > 2 && t >= this.nextScrape) {
      const rub = Math.sqrt(clamp((slide - 2)/29))
      const pitch = material === 'rail' ? 1.16 : material === 'padding' ? .48 : .84
      this.play(this.grind, volume*.58*rub, pitch*(.71 + .48*rub), pan, .17, .04, Math.random()*.7)
      this.nextScrape = t + .084
    }
    if (speed < .35) return
    // Suppress chatter on the same panel, never a harder second hit or
    // a different contact (for example a car pushing us into a wall).
    const zone = material + (Math.abs(x) > .6 ? x < 0 ? 'L' : 'R' : z < 0 ? 'F' : 'B')
    const previous = this.last.get(zone)
    if (previous && t - previous.time < .11 && speed < previous.speed*1.4) return
    this.last.set(zone, {time:t, speed})

    const force = Math.sqrt(clamp(speed/32))*(.48 + .52*clamp(speed/6))
    const punch = clamp(speed/8)
    // The nose cracks, doors have a hollow ring and the rear is deeper.
    const pitch = 1.15 - .29*force + .23*front - .28*rear + .035*noise()
    this.play(this.body, 1.84*force, pitch, .54*pan, .13 + .38*force)
    this.play(panel, volume*force*(.86 + 1.27*punch), pitch, pan, .08 + .7*force)

    // Clear space under the transient without lifting the master ceiling.
    if (speed > 2) {
      const gain = this.background
      gain.cancelScheduledValues(t)
      gain.setTargetAtTime(1 - .77*force*level, t, .004)
      gain.setTargetAtTime(1, t + .035 + .09*force, .084)
    }
  }
}
