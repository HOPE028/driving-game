// The car gaining speed, gear changes, rough ground, hard braking and crashes, felt
// through the phone and never heard. Android can vibrate from a web page.
// iPhone browsers only tick, under a finger that moves. See wheel-taptic.js.
// The iPhone app in phone-app can vibrate at any time, so there the page
// names each moment and how strong it is, and the app plays it.
import { spacing } from './wheel-taptic.js'

const clamp = x => Math.min(1, Math.max(0, x))

// Closing speed in m/s to milliseconds of vibration. A brush is a bump, a
// crash is a long jolt with an aftershock.
export function hitPattern(speed) {
  const jolt = Math.round(150 + 650 * clamp(speed / 14))
  return speed > 5 ? [jolt, 35, Math.round(jolt * .45)] : [jolt]
}
// Braking hard is about 1 g in a road car and over 4 g in the F1 car.
export const slowLevel = g => Math.sqrt(clamp((g - .15) / 1.6))
// The road's own beat, in milliseconds. `pace` is the share of the car's top
// speed. Most driving happens in the lower half, so most of the change does too.
export const build = pace => Math.sqrt(clamp(pace))
export const speedBeat = pace => 250 - 155 * build(pace)
// Between two gears the engine lets go of the car, and the next beat is late.
const breath = 190

// The same for an iPhone. Its ticks all have one strength, so a stronger
// effect is more of them, closer together.
export const hitTicks = speed => 12 + Math.round(48 * clamp(speed / 14))

// Kerb stripes are about two meters long. Past about 60 km/h they would blur into
// one buzz, so keep the beats far enough apart to count.
const stripe = 2
const frame = 16
export const kerbBeat = speed => Math.min(400, Math.max(125, 1000 * stripe / Math.max(1, Math.abs(speed))))

// How long the app takes over a hit. See phone-app/haptics.js.
export const hitStrength = speed => clamp(speed / 14)
export const hitLasts = strength => strength < .2 ? 180 : 430 + 80 * (1 + Math.round(5 * strength))

// Null outside the app.
export function appBridge(view = globalThis.window) {
  const app = view?.ReactNativeWebView
  return app ? (name, strength = 1) => app.postMessage(JSON.stringify({ type: 'feel', name, strength })) : null
}

export class Feel {
  constructor(device = globalThis.navigator, taptic = null, app = null) {
    this.device = device
    this.app = app
    this.taptic = !app && taptic?.works ? taptic : null
    this.vibrates = !app && typeof device?.vibrate === 'function'
    this.enabled = true
    this.busy = this.crash = this.next = this.nextSpeed = this.nextKerb = this.nextStone = this.pace = 0
  }
  // The driver is watching the computer, so every press answers by touch.
  // Two beats for the brake tell it from the gas.
  tick(name) {
    if (!this.enabled) return
    this.app?.(name === 'b' ? 'brakePress' : 'press')
    this.taptic?.ask(6, performance.now(), 160)
    if (this.vibrates) this.device.vibrate(name === 'b' ? [45, 45, 45] : name === 'g' || name === 'h' ? 45 : 60)
  }
  // A crash comes before everything else, then leaves a short pause so it
  // stands out from the road that led to it.
  hit(speed, now) {
    if (!this.enabled) return
    const pattern = hitPattern(speed), ticks = hitTicks(speed)
    const strength = hitStrength(speed)
    const lasts = this.app ? hitLasts(strength) : this.taptic ? ticks * frame : pattern.reduce((a, b) => a + b)
    this.busy = this.crash = now + lasts + 120
    this.app?.('hit', strength)
    // Wait longer than usual for a thumb that is holding still.
    this.taptic?.ask(ticks, now, lasts + 1500)
    if (this.vibrates) this.device.vibrate(pattern)
  }
  // A gear change is a breath in the beat of the road. Nothing plays, and
  // anything else the car is doing carries on.
  shift(now) { this.nextSpeed = Math.min(Math.max(now, this.nextSpeed), now + speedBeat(this.pace)) + breath }
  // Called every frame with what the car is doing: the share of it on a
  // kerb, on stones or on something soft, how fast it slows in g, its brake
  // and speed, and its pace as a share of its top speed. Each has its own rhythm
  // and the most important one wins. Kerbs beat evenly, gravel crunches at
  // random, grass thuds now and then and hard braking pulses. Plain asphalt
  // is the lightest, and beats quicker and firmer as the car speeds up.
  road({ kerb = 0, rough = 0, soft = 0, slow = 0, brake = 0, speed = 0, pace = 0 }, now) {
    this.pace = pace
    if (!this.enabled || now < this.busy || !(Math.abs(speed) > 1.5)) return
    if (kerb > 0) {
      if (now < this.nextKerb) return
      this.nextKerb = now + kerbBeat(speed)
      return this.bump('kerb', 1, 4, 60, now)
    }
    if (rough + soft > 0) {
      if (now < this.nextStone) return
      const quick = clamp(Math.abs(speed) / 35), chance = Math.random()
      if (rough >= soft) {
        this.nextStone = now + (45 + 130 * chance) * (1.5 - quick) / (.5 + .5 * clamp(rough))
        return this.bump('stone', rough * Math.random(), 2 + Math.round(4 * Math.random() * rough), Math.round(35 + 50 * rough * Math.random()), now)
      }
      this.nextStone = now + (170 + 160 * chance) * (1.4 - quick)
      return this.bump('grass', 1, 4, 45, now)
    }
    // Drag alone slows the F1 car hard, so this needs the pedal too.
    if (brake > .1 && slow > .4) {
      if (now < this.next) return
      const braking = slowLevel(slow)
      this.next = now + 140
      return this.bump('brake', braking, 3 + Math.round(2 * braking), Math.round(50 + 40 * braking), now)
    }
    if (now < this.nextSpeed || now < this.next) return
    const level = build(pace)
    this.nextSpeed = now + speedBeat(pace)
    this.bump('speed', level, 1 + Math.round(level), Math.round(16 + 26 * level), now)
  }
  bump(name, strength, ticks, ms, now) {
    this.app?.(name, strength)
    // Drop what is left over, or the beats run into each other.
    this.taptic?.ask(ticks, now, ticks * frame + 8)
    if (this.vibrates) this.device.vibrate(ms)
  }
  stop() {
    this.app?.('stop')
    this.taptic?.clear()
    if (this.vibrates) this.device.vibrate(0)
  }
}
