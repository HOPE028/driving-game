// Crashes, gear shifts, rough ground, hard braking and top speed, felt
// through the phone and never heard. Android can vibrate from a web page. iPhones only
// tick, under a finger on the wheel. See wheel-taptic.js.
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
// The last tenth before the car's top speed, from 0 to 1.
export const flatOut = pace => clamp((pace - .9) / .1)

// The same for an iPhone. Its ticks all have one strength, so a stronger
// effect is more of them, closer together.
export const hitTicks = speed => 12 + Math.round(48 * clamp(speed / 14))

// Kerb stripes are about two meters long. Past about 60 km/h they would blur into
// one buzz, so keep the beats far enough apart to count.
const stripe = 2
const frame = 16
export const kerbBeat = speed => Math.min(400, Math.max(125, 1000 * stripe / Math.max(1, Math.abs(speed))))

export class Feel {
  constructor(device = globalThis.navigator, taptic = null) {
    this.device = device
    this.taptic = taptic?.works ? taptic : null
    this.vibrates = typeof device?.vibrate === 'function'
    this.enabled = true
    this.busy = this.crash = this.next = this.nextKerb = this.nextStone = 0
  }
  // The driver is watching the computer, so every press answers by touch.
  // Two beats for the brake tell it from the gas.
  tick(name) {
    if (!this.enabled) return
    this.taptic?.ask(6, performance.now(), 160)
    if (this.vibrates) this.device.vibrate(name === 'b' ? [45, 45, 45] : name === 'g' || name === 'h' ? 45 : 60)
  }
  // A crash comes before everything else, then leaves a short pause so it
  // stands out from the road that led to it.
  hit(speed, now) {
    if (!this.enabled) return
    const pattern = hitPattern(speed), ticks = hitTicks(speed)
    const lasts = this.taptic ? ticks * frame : pattern.reduce((a, b) => a + b)
    this.busy = this.crash = now + lasts + 120
    // Wait longer than usual for a thumb that is holding still.
    this.taptic?.ask(ticks, now, lasts + 1500)
    if (this.vibrates) this.device.vibrate(pattern)
  }
  // One firm knock as the next gear goes in.
  shift(now) {
    if (!this.enabled || now < this.crash) return
    this.busy = now + 260
    this.taptic?.ask(10, now, 240)
    if (this.vibrates) this.device.vibrate(100)
  }
  // Called every frame with what the car is doing: the share of it on a
  // kerb, on stones or on something soft, how fast it slows in g, its brake
  // and speed, and its pace as a share of its top speed. Plain asphalt stays silent, or the
  // hands go numb and nothing stands out. Each of the rest has its own rhythm
  // and the most important one wins. Kerbs beat evenly, gravel crunches at
  // random, grass thuds now and then, hard braking pulses and the car hums as
  // it nears its top speed.
  road({ kerb = 0, rough = 0, soft = 0, slow = 0, brake = 0, speed = 0, pace = 0 }, now) {
    if (!this.enabled || now < this.busy || !(Math.abs(speed) > 1.5)) return
    if (kerb > 0) {
      if (now < this.nextKerb) return
      this.nextKerb = now + kerbBeat(speed)
      return this.bump(4, 60, now)
    }
    if (rough + soft > 0) {
      if (now < this.nextStone) return
      const quick = clamp(Math.abs(speed) / 35), chance = Math.random()
      if (rough >= soft) {
        this.nextStone = now + (45 + 130 * chance) * (1.5 - quick) / (.5 + .5 * clamp(rough))
        return this.bump(2 + Math.round(4 * Math.random() * rough), Math.round(35 + 50 * rough * Math.random()), now)
      }
      this.nextStone = now + (170 + 160 * chance) * (1.4 - quick)
      return this.bump(4, 45, now)
    }
    if (now < this.next) return
    // Drag alone slows the F1 car hard, so this needs the pedal too.
    if (brake > .1 && slow > .4) {
      const braking = slowLevel(slow)
      this.next = now + 140
      return this.bump(3 + Math.round(2 * braking), Math.round(50 + 40 * braking), now)
    }
    if (pace < .9) return
    const level = flatOut(pace)
    this.next = now + 190 - 80 * level
    this.bump(2, Math.round(25 + 20 * level), now)
  }
  bump(ticks, ms, now) {
    // Drop what is left over, or the beats run into each other.
    this.taptic?.ask(ticks, now, ticks * frame + 8)
    if (this.vibrates) this.device.vibrate(ms)
  }
  stop() {
    this.taptic?.clear()
    if (this.vibrates) this.device.vibrate(0)
  }
}
