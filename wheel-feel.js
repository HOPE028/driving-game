// Crashes, gear shifts, the road, braking and cornering, felt through the
// phone and never heard. Android can vibrate from a web page. iPhone browsers
// only tick, under a finger that moves. See wheel-taptic.js. The iPhone app in
// phone-app can vibrate at any time, so there the page names each moment and
// how strong it is, and the app plays it.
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
// Hands go numb to a constant buzz, so the background stays sparse and
// crashes, shifts and kerbs stand out from it.
// A lazy throb at idle, a quick purr near the redline. Lifting off calms it.
export const enginePause = (revs, throttle) => (330 - 190 * clamp(revs)) * (1.5 - .5 * clamp(throttle))

// The same two for an iPhone. Its ticks all have one strength, so a stronger
// effect is more of them, closer together.
export const hitTicks = speed => 12 + Math.round(48 * clamp(speed / 14))
export const loadPause = level => 170 - 80 * level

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
    this.busy = this.crash = this.next = this.nextKerb = this.nextStone = 0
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
  // stands out from the cornering that led to it.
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
  // One firm knock as the next gear goes in.
  shift(now) {
    if (!this.enabled || now < this.crash) return
    this.busy = now + 260
    this.app?.('shift')
    this.taptic?.ask(10, now, 240)
    if (this.vibrates) this.device.vibrate(100)
  }
  // Called every frame with what the car is doing: load and slow in g, the
  // share of it on a kerb, on stones or on something soft, its speed, how far
  // its tires slide and how hard its engine runs, from 0 to 1. Each has its
  // own rhythm and the most important one wins. Kerbs beat evenly, gravel
  // crunches at random, grass thuds now and then, the limiter hammers,
  // brakes pulse, corners throb and sliding tires chatter. On smooth asphalt
  // only the engine is left, quicker as it revs.
  road({ load = 0, kerb = 0, rough = 0, soft = 0, slow = 0, slip = 0, speed = 0, revs = 0, throttle = 0, limiterCut = false }, now) {
    const rolling = this.enabled && Math.abs(speed) > 1.5
    const braking = rolling ? slowLevel(slow) : 0, corner = this.enabled ? loadLevel(load) : 0
    const onKerb = rolling && kerb > 0, loose = rolling && rough + soft > 0
    if (now < this.busy) return
    if (onKerb) {
      if (now < this.nextKerb) return
      this.nextKerb = now + kerbBeat(speed)
      return this.bump('kerb', 1, 4, 60, now)
    }
    if (loose) {
      if (now < this.nextStone) return
      const pace = clamp(Math.abs(speed) / 35), chance = Math.random()
      if (rough >= soft) {
        this.nextStone = now + (45 + 130 * chance) * (1.5 - pace) / (.5 + .5 * clamp(rough))
        return this.bump('stone', rough * Math.random(), 2 + Math.round(4 * Math.random() * rough), Math.round(35 + 50 * rough * Math.random()), now)
      }
      this.nextStone = now + (170 + 160 * chance) * (1.4 - pace)
      return this.bump('grass', 1, 4, 45, now)
    }
    if (now < this.next) return
    if (limiterCut && throttle > .5) {
      this.next = now + 70
      return this.bump('limiter', 1, 3, 45, now)
    }
    if (braking && slow > .7 * load) {
      this.next = now + 140
      return this.bump('brake', braking, 3 + Math.round(2 * braking), Math.round(50 + 40 * braking), now)
    }
    if (corner < .2 && rolling && slip > .25) {
      this.next = now + 40 + 60 * Math.random()
      return this.bump('slide', clamp(slip), 2, Math.round(30 + 25 * clamp(slip)), now)
    }
    if (!corner) {
      if (!this.enabled || !revs) return
      this.next = now + enginePause(revs, throttle)
      return this.bump('engine', clamp(throttle), 1, Math.round(14 + 14 * throttle), now)
    }
    this.next = now + loadPause(corner)
    // Web vibration has no strength setting, so a heavier load comes in
    // longer, quicker pulses.
    this.bump('corner', corner, 2 + Math.round(corner), Math.round(25 + 35 * corner), now)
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
