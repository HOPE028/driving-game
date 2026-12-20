import { defaultDead, lockRange, practiceAngle, practiceTurns, Settle, upright, wrap } from './wheel-tilt.js'
import { validTuning } from './wheel-protocol.js'

const key = 'velocity.grip.v1'
export const defaults = { lock: lockRange.initial, dead: defaultDead, center: 0, feel: true }
const limit = angle => Math.max(30, Math.min(130, Math.round(angle / 5) * 5))

export function loadProfile() {
  try {
    const p = JSON.parse(localStorage.getItem(key))
    if (p && validTuning(p) && Number.isFinite(p.center) && Math.abs(p.center) <= 25 &&
        typeof p.feel === 'boolean') {
      // Earlier calibration silently selected 1° and inferred the range from practice turns.
      if (!p.tuned && p.dead === 1) return { ...defaults, center: p.center, feel: p.feel }
      return p
    }
  } catch { /* Use guided setup when storage is unavailable. */ }
  return null
}
export function saveProfile(profile) {
  try { localStorage.setItem(key, JSON.stringify({ ...profile, tuned: true })) } catch { /* Session only. */ }
}

export class Calibration {
  constructor(profile) {
    this.quick = !!profile
    this.profile = { ...(profile ?? defaults) }
    this.stage = 'center'
    this.still = new Settle()
    this.turnIndex = 0
  }
  step(angle, lean, now) {
    if (!Number.isFinite(angle) || !Number.isFinite(lean) || this.stage === 'center' && !upright(lean)) {
      this.still = new Settle()
      return
    }
    if (this.stage === 'center') {
      const settled = this.still.step(angle, now)
      if (this.still.since === null || this.still.since === now) {
        this.sum = this.count = 0
      }
      this.sum += angle
      this.count++
      if (!settled) return
      this.profile.center = this.sum / this.count
      this.stage = this.quick ? 'ready' : practiceTurns[0]
      return
    }
    // Once centered, allow the driver's grip to move freely. Ignore
    // unreliable readings near flat without losing any completed turns.
    if (this.stage !== practiceTurns[this.turnIndex] || Math.abs(lean) > 60) return
    const turn = wrap(angle - this.profile.center)
    const toward = this.stage === 'right' ? -turn : turn
    if (toward >= practiceAngle) this.stage = practiceTurns[++this.turnIndex] ?? 'pedals'
  }
}

// Count distinct turns and small reversals. Keep no trace of the driver's
// movements and never change a setting while the car is on track.
export class Coaching {
  constructor() {
    this.reset()
  }
  reset() {
    this.windows = this.off = this.bias = this.corrections = this.full = this.short = this.turns = 0
    this.endRun()
  }
  endRun() {
    this.last = this.direction = this.peak = this.start = 0
    this.samples = this.near = 0
  }
  observe(angle, now, { lock, dead }) {
    if (now - this.last < 50) return
    if (now - this.last > 300) this.endRun()
    this.last = now
    if (!this.start) this.start = now
    const amount = Math.abs(angle)
    this.samples++
    if (amount > dead && amount < 6) this.near += Math.sign(angle)
    if (now - this.start >= 1000) {
      this.windows++
      this.start = now
      if (Math.abs(this.near) > this.samples * .8) {
        this.off++
        this.bias += Math.sign(this.near)
      }
      this.samples = this.near = 0
    }
    if (amount > dead && amount < 8) {
      if (angle * this.direction < 0) this.corrections++
      this.direction = Math.sign(angle)
    } else if (amount >= 8) this.direction = 0
    this.peak = Math.max(amount, this.peak)
    if (amount < 6 && this.peak > 15) {
      this.turns++
      if (this.peak >= lock) this.full++
      if (this.peak < lock * .55) this.short++
      this.peak = 0
    }
  }
  suggest({ lock, dead, center }) {
    if (this.windows < 15) return
    if (this.off > this.windows * .6 && Math.abs(this.bias) > this.off * .8 && Math.abs(center) < 24)
      return { change: { center: center + Math.sign(this.bias) }, reason: 'Repeated lean near center. Shift neutral by 1°?' }
    if (this.corrections > this.windows && dead < 5)
      return { change: { dead: dead + 1 }, reason: 'Frequent tiny corrections. Widen the dead zone?' }
    if (this.turns < 8) return
    if (this.full > this.turns * .6 && lock < 130)
      return { change: { lock: limit(lock + 5) }, reason: 'Often at full lock. Give turns more room?' }
    if (this.short > this.turns * .85 && lock > 30)
      return { change: { lock: limit(lock - 5) }, reason: 'Mostly short turns. Try a quicker response?' }
  }
}
