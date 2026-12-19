// Crashes, gear shifts, the road, braking and cornering, felt through the phone. Android can
// vibrate from a web page. iPhones tick under a finger on the wheel (see
// wheel-taptic.js) and add their speaker.
import { spacing } from './wheel-taptic.js'

const clamp = x => Math.min(1, Math.max(0, x))

// Closing speed in m/s to milliseconds of vibration. A brush is a bump, a
// crash is a long jolt with an aftershock.
export function hitPattern(speed) {
  const jolt = Math.round(150 + 650 * clamp(speed / 14))
  return speed > 5 ? [jolt, 35, Math.round(jolt * .45)] : [jolt]
}
// A road car corners at about 1 g, which already fills the hands. The F1 car
// goes past the top of the scale.
export const loadLevel = g => Math.pow(clamp((g - .4) / 2.4), .5)
// Braking hard is about 1 g in a road car and over 4 g in the F1 car.
export const slowLevel = g => Math.sqrt(clamp((g - .15) / 1.6))
// A lazy throb at idle, a quick purr near the redline. Lifting off calms it.
export const enginePause = (revs, throttle) => (160 - 120 * clamp(revs)) * (1.5 - .5 * clamp(throttle))
const beat = 100

// The same two for an iPhone. Its ticks all have one strength, so a stronger
// effect is more of them, closer together.
export const hitTicks = speed => 12 + Math.round(48 * clamp(speed / 14))
export const loadPause = level => 30 - 22 * level

// Kerb stripes are about two meters long. Past about 60 km/h they would blur into
// one buzz, so keep the beats far enough apart to count.
const stripe = 2
const frame = 16
export const kerbBeat = speed => Math.min(400, Math.max(125, 1000 * stripe / Math.max(1, Math.abs(speed))))

// The pitch that moves a phone speaker, and the case around it, the most.
const shake = 165

// Half a second of nothing, as a sound file.
function quiet() {
  const rate = 8000, size = rate / 2, data = new DataView(new ArrayBuffer(44 + size))
  const text = (at, word) => [...word].forEach((c, i) => data.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF'); data.setUint32(4, 36 + size, true); text(8, 'WAVEfmt ')
  data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true)
  data.setUint32(24, rate, true); data.setUint32(28, rate, true)
  data.setUint16(32, 1, true); data.setUint16(34, 8, true)
  text(36, 'data'); data.setUint32(40, size, true)
  for (let i = 44; i < data.byteLength; i++) data.setUint8(i, 128)
  return new Blob([data], { type: 'audio/wav' })
}

export class Feel {
  constructor(device = globalThis.navigator, taptic = null) {
    this.device = device
    this.taptic = taptic?.works ? taptic : null
    this.vibrates = typeof device?.vibrate === 'function'
    this.enabled = true
    this.busy = this.crash = this.next = this.nextKerb = this.nextStone = 0
  }
  // Sound needs a tap before it may start.
  unlock() {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext
    if (this.vibrates || !Context) return
    // Otherwise the silent switch mutes the page. Browsers without the setting
    // leave it alone while an ordinary sound file plays, even an empty one.
    const session = globalThis.navigator?.audioSession
    if (session) session.type = 'playback'
    else if (globalThis.Audio) {
      this.silence ??= Object.assign(new Audio(URL.createObjectURL(quiet())), { loop: true })
      this.silence.play().catch(() => {})
    }
    this.ctx ??= new Context()
    this.ctx.resume()
    if (this.rumble) return
    const { ctx } = this, tone = ctx.createOscillator(), drive = ctx.createWaveShaper()
    // Round off the peaks, so everything can play near full volume.
    drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(3 * (i / 512 - 1)))
    drive.connect(ctx.destination)
    this.out = drive
    tone.frequency.value = shake
    this.rumble = ctx.createGain()
    this.rumble.gain.value = 0
    tone.connect(this.rumble).connect(drive)
    tone.start()
  }
  // A call or a locked screen silences the page until the next touch.
  wake() {
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume()
    if (this.silence?.paused) this.silence.play().catch(() => {})
  }
  // The driver is watching the computer, so every press answers by touch.
  // Two beats for the brake tell it from the gas. iPhones click instead.
  tick(name) {
    if (!this.enabled) return
    this.taptic?.ask(6, performance.now(), 160)
    if (this.vibrates) this.device.vibrate(name === 'b' ? [45, 45, 45] : name === 'g' || name === 'h' ? 45 : 60)
    else if (this.ctx) for (const wait of name === 'b' ? [0, .07] : [0]) {
      const { ctx } = this, at = ctx.currentTime + wait, tone = ctx.createOscillator(), gain = ctx.createGain()
      tone.frequency.value = name === 'g' ? 520 : name === 'b' ? 300 : 800
      gain.gain.setValueAtTime(.12, at)
      gain.gain.exponentialRampToValueAtTime(.001, at + .03)
      tone.connect(gain).connect(ctx.destination)
      tone.start(at)
      tone.stop(at + .04)
    }
  }
  // A short shake from the speaker. Level 1 is all it has.
  thump(level, seconds, pitch = shake) {
    if (!this.ctx) return
    const { ctx } = this, at = ctx.currentTime, tone = ctx.createOscillator(), gain = ctx.createGain()
    tone.frequency.value = pitch
    // Hold the strength, then let go quickly. A long fade feels weak.
    gain.gain.setValueAtTime(level, at)
    gain.gain.setValueAtTime(level, at + seconds * .7)
    gain.gain.linearRampToValueAtTime(0, at + seconds)
    tone.connect(gain).connect(this.out)
    tone.start(at)
    tone.stop(at + seconds + .02)
  }
  // A crash comes before everything else, then leaves a short silence so it
  // stands out from the cornering that led to it.
  hit(speed, now) {
    if (!this.enabled) return
    const pattern = hitPattern(speed), ticks = hitTicks(speed)
    const lasts = this.taptic ? ticks * frame : pattern.reduce((a, b) => a + b)
    this.busy = this.crash = now + lasts + 120
    // Wait longer than usual for a thumb that is holding still.
    this.taptic?.ask(ticks, now, lasts + 500)
    if (this.vibrates) this.device.vibrate(pattern)
    this.thump(1, .3 + .6 * clamp(speed / 14), 150)
  }
  // One firm knock as the next gear goes in.
  shift(now) {
    if (!this.enabled || now < this.crash) return
    this.busy = now + 260
    this.taptic?.ask(10, now, 240)
    if (this.vibrates) this.device.vibrate(100)
    this.thump(1, .15)
  }
  // Called every frame with what the car is doing: load and slow in g, the
  // share of it on a kerb, on stones or on something soft, its speed, how far
  // its tires slide and how hard its engine runs, from 0 to 1. Each has its
  // own rhythm and the most important one wins. Kerbs beat evenly, gravel
  // crunches at random, grass thuds now and then, the limiter hammers,
  // brakes pulse, corners buzz and sliding tires chatter. On smooth asphalt
  // only the engine is left, quicker as it revs.
  road({ load = 0, kerb = 0, rough = 0, soft = 0, slow = 0, slip = 0, speed = 0, revs = 0, throttle = 0, limiterCut = false }, now) {
    const rolling = this.enabled && Math.abs(speed) > 1.5
    const braking = rolling ? slowLevel(slow) : 0, corner = this.enabled ? loadLevel(load) : 0
    const onKerb = rolling && kerb > 0, loose = rolling && rough + soft > 0
    if (this.rumble) this.rumble.gain.setTargetAtTime(onKerb ? 0 : Math.max(corner * .7, revs * (.1 + .15 * throttle)), this.ctx.currentTime, .05)
    if (now < this.busy) return
    if (onKerb) {
      if (now < this.nextKerb) return
      this.nextKerb = now + kerbBeat(speed)
      return this.bump(4, 60, now, [1, .065])
    }
    if (loose) {
      if (now < this.nextStone) return
      const pace = clamp(Math.abs(speed) / 35), chance = Math.random()
      if (rough >= soft) {
        this.nextStone = now + (45 + 130 * chance) * (1.5 - pace) / (.5 + .5 * clamp(rough))
        return this.bump(2 + Math.round(4 * Math.random() * rough), Math.round(35 + 50 * rough * Math.random()), now, [.5 + .5 * rough, .03 + .04 * Math.random(), 130 + 90 * chance])
      }
      this.nextStone = now + (170 + 160 * chance) * (1.4 - pace)
      return this.bump(4, 45, now, [.6, .09, 130])
    }
    if (now < this.next) return
    if (limiterCut && throttle > .5) {
      this.next = now + 70
      return this.bump(3, 45, now, [1, .035, 210])
    }
    if (braking && slow > .7 * load) {
      this.next = now + 120
      return this.bump(3 + Math.round(2 * braking), Math.round(50 + 40 * braking), now, [.5 + .5 * braking, .08])
    }
    if (corner < .2 && rolling && slip > .25) {
      this.next = now + 40 + 60 * Math.random()
      return this.bump(2, Math.round(30 + 25 * clamp(slip)), now, [.7, .03, 190])
    }
    if (!corner) {
      if (!this.enabled || !revs) return
      this.next = now + enginePause(revs, throttle)
      return this.bump(1, Math.round(14 + 14 * throttle), now, [.3 + .3 * throttle, .03])
    }
    this.next = now + (this.taptic ? loadPause(corner) : beat)
    // Web vibration has no strength setting, so a heavier load fills more of
    // each tenth of a second.
    this.bump(1, Math.round(55 + 45 * corner), now)
  }
  bump(ticks, ms, now, sound) {
    // Drop what is left over, or the beats run into each other.
    this.taptic?.ask(ticks, now, ticks * frame + 8)
    if (this.vibrates) this.device.vibrate(ms)
    if (sound) this.thump(...sound)
  }
  stop() {
    this.silence?.pause()
    this.taptic?.clear()
    if (this.vibrates) this.device.vibrate(0)
    if (this.rumble) this.rumble.gain.value = 0
  }
}
