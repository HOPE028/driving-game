// A phone held sideways is a steering wheel. Positive angles are to the
// left, like the car's steering. No DOM here, so Node can test it.
const rad = Math.PI / 180
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
export const wrap = angle => ((angle + 180) % 360 + 360) % 360 - 180

// World up in the phone's own axes: x to its right, y to its top, z out of
// the glass.
function up({ beta, gamma, axes }) {
  if (axes) return axes
  if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return null
  return [-Math.cos(beta * rad) * Math.sin(gamma * rad), Math.sin(beta * rad)]
}

// Some browsers only supply accelerometer readings. Rotation about the
// glass comes from the same two components of world up as orientation.
export function gravityReading(gravity, inverted = false) {
  const { x, y, z } = gravity ?? {}
  if (![x, y, z].every(Number.isFinite)) return null
  const magnitude = Math.hypot(x, y, z)
  if (magnitude < 1) return null
  const scale = (inverted ? -1 : 1) / magnitude
  return { axes: [x * scale, y * scale, z * scale] }
}

// The way up the driver is holding it. 90 has the top of the phone on the
// left and 270 on the right. Some tablets are sideways to begin with.
export function grip(reading, naturallyWide = false) {
  const v = up(reading)
  if (!v) return null
  return naturallyWide ? (v[1] >= 0 ? 0 : 180) : v[0] >= 0 ? 90 : 270
}

// Rotation about the screen, so leaning the phone back does not weaken the
// steering. Lying almost flat leaves nothing to measure that from. Blend
// into the height of the raised edge there, which stays steady.
export function wheelAngle(reading, hold) {
  const v = up(reading)
  if (!v) return null
  const [x, y] = v
  const [right, top] = hold === 90 ? [-y, x] : hold === 270 ? [y, -x] : hold === 180 ? [-x, -y] : [x, y]
  const turn = Math.atan2(right, top) / rad
  const edge = Math.asin(clamp(right, -1, 1)) / rad
  const trust = clamp((Math.hypot(right, top) - .25) / .2, 0, 1)
  return edge + wrap(turn - edge) * trust
}

// The illustration always tracks the actual phone angle.
export const lockRange = { min: 30, max: 130, step: 5, initial: 60 }
export const defaultDead = 3
export const uprightLimit = 15
export const practiceAngle = 20
export const practiceTurns = ['right', 'left', 'right', 'left']

// Match the whole degrees shown on the guide, including the 15° boundary.
export const upright = tilt => Number.isFinite(tilt) && Math.round(Math.abs(tilt)) <= uprightLimit

// Ignore a small tremor, then rise steadily to full steering at `lock`
// degrees. A phone is light and turns easily, so keep the middle calm and
// save the quick part for the last few degrees.
export function wheelSteer(angle, lock = lockRange.initial, dead = defaultDead) {
  if (!Number.isFinite(angle)) return 0
  const travel = clamp((Math.abs(angle) - dead) / (lock - dead), 0, 1)
  return Math.sign(angle) * travel * (.65 + .35 * travel) || 0
}

// Both screens preview the same whole-degree reading from the guide.
export function steeringPreview(angle, lock, dead) {
  const value = Math.round(100 * wheelSteer(Math.round(angle), lock, dead))
  return value ? Math.abs(value) + '% ' + (value > 0 ? 'left' : 'right') : 'Centered'
}

// Center the wheel once the phone is sideways and held still, so the driver
// does not need to reach for a button.
export class Settle {
  constructor() { this.since = null }
  step(angle, now) {
    if (!Number.isFinite(angle) || Math.abs(angle) > 25) { this.since = null; return false }
    if (this.since === null || Math.abs(angle - this.from) > 3) {
      this.from = angle
      this.since = now
    }
    return now - this.since > 700
  }
}

// How far the glass leans away from vertical, independent of wheel rotation.
export function lean(reading) {
  const v = up(reading)
  return v ? Math.acos(Math.min(1, Math.hypot(v[0], v[1]))) / rad : null
}

// Positive when the glass faces up. The top edge must come toward the
// driver in that case. Use the screen normal so either landscape grip works.
export function pitch({ beta, gamma, axes }) {
  const z = axes ? axes[2] : Math.cos(beta * rad) * Math.cos(gamma * rad)
  return Math.asin(clamp(z, -1, 1)) / rad
}
