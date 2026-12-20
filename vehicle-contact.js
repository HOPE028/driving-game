import {collide,vehicleHit} from './impact-physics.js'
export {contactOverlap} from './impact-physics.js'

// Use the change in this car's velocity, so a glancing rub at racing
// speed doesn't count as a head-on impact. Dents use chassis coordinates.
export function applyContactDamage(trial, hit, vx, vz) {
  const { car } = trial
  const speed = Math.hypot(car.vx - vx, car.vz - vz)
  if (!speed) return false
  const x = hit.x - car.x, z = hit.z - car.z, s = Math.sin(car.yaw), c = Math.cos(car.yaw)
  // Reverse each car's own impulse to get an outward direction. This
  // includes friction even when the contact is far off the bumper centre.
  const dx = (vx - car.vx) / speed, dz = (vz - car.vz) / speed
  return trial.impact(x * c - z * s, x * s + z * c, speed, 'car', hit.slide, {
    nx:dx * c - dz * s, nz:dx * s + dz * c, slide:hit.signedSlide, wall:false
  })
}

// Resolve one pair after movement at 120 Hz. Both bodies are mutable.
// Returns null or the world contact point, A-to-B normal, penetration
// depth in metres and pre-impact closing speed in metres per second.
export function resolveContact(a, b) {
  const hit = vehicleHit(a, b)
  if (!hit) return null
  a.onVehicleContact?.()
  b.onVehicleContact?.()
  return Object.assign(hit,collide(a,b,hit,null,true))
}
