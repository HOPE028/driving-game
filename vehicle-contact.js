// World X/Z, with the same positive yaw about +Y as Vehicle.step.
// The right and rear axes of both rectangles are the four possible
// separating axes. The least overlap gives the direction to push apart.
function footprint(car) {
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw)
  return [
    { car, x:c, z:-s, half:car.spec.width / 2 },
    { car, x:s, z:c, half:car.spec.length / 2 },
  ]
}

function radius(box, x, z) {
  return box[0].half * Math.abs(x * box[0].x + z * box[0].z) +
         box[1].half * Math.abs(x * box[1].x + z * box[1].z)
}

// Inspect poses without changing either car. Only spec, x, z and yaw are required.
export function contactOverlap(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z
  // Reject distant cars before constructing the two footprints.
  const reach = (a.spec.length + a.spec.width + b.spec.length + b.spec.width) / 2
  if (dx * dx + dz * dz > reach * reach) return null

  const A = footprint(a), B = footprint(b), axes = [...A, ...B]
  let depth = Infinity, nx, nz, plane
  for (const axis of axes) {
    const { x, z } = axis
    const d = dx * x + dz * z
    const ra = radius(A, x, z)
    const penetration = ra + radius(B, x, z) - Math.abs(d)
    if (penetration <= 0) return null
    if (penetration < depth) {
      depth = penetration
      nx = d < 0 ? -x : x
      nz = d < 0 ? -z : z
      plane = ra - depth / 2
    }
  }

  // Clip a line through the middle of the overlap against both cars.
  // The midpoint of that segment gives a lever arm for a corner hit
  // without arbitrarily picking one corner on a bumper-to-bumper hit.
  const x = a.x + nx * plane, z = a.z + nz * plane
  let lo = -Infinity, hi = Infinity
  for (const axis of axes) {
    const tangent = -nz * axis.x + nx * axis.z
    if (Math.abs(tangent) < 1e-8) continue
    const center = ((axis.car.x - x) * axis.x + (axis.car.z - z) * axis.z) / tangent
    const half = axis.half / Math.abs(tangent)
    lo = Math.max(lo, center - half)
    hi = Math.min(hi, center + half)
  }
  const mid = (lo + hi) / 2
  return { x:x - nz * mid, z:z + nx * mid, nx, nz, depth }
}

const bound = (n, limit) => Math.max(-limit, Math.min(n, limit))
const spinLimit = 4 // rad/s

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
  const hit = contactOverlap(a, b)
  if (!hit) return null
  // Only resolved contacts count. Predictions also call contactOverlap.
  // Report both sides even during the damage cooldown or at zero speed.
  a.onVehicleContact?.()
  b.onVehicleContact?.()
  const { x, z, nx, nz, depth } = hit
  const ma = 1 / a.spec.massKg, mb = 1 / b.spec.massKg
  const ia = 1 / a.spec.yawInertia, ib = 1 / b.spec.yawInertia

  // Project relative velocity at the contact point onto one direction.
  // Include rotation in both the speed and effective inverse mass.
  function impulse(u, v, { frictionLimit, impact } = {}) {
    const ra = (z - a.z) * u - (x - a.x) * v
    const rb = (z - b.z) * u - (x - b.x) * v
    const speed = (a.vx - b.vx) * u + (a.vz - b.vz) * v + a.yawRate * ra - b.yawRate * rb
    if (impact) hit.closing = Math.max(0, speed)
    if (frictionLimit !== undefined) {
      hit.signedSlide = speed
      hit.slide = Math.abs(speed)
    }
    if (frictionLimit === undefined && speed <= 0) return 0
    // A small rebound for impacts, none for a sustained push.
    const change = impact && speed > 1.5 ? speed * 1.09 : speed
    const ka = ra * ra * ia, kb = rb * rb * ib
    let j = change / (ma + mb + ka + kb)
    // An extreme corner strike can reach the spin limit. Recompute the
    // normal impulse using the actual angular response so the cars still
    // separate. At most one new bound per body can become active.
    if (frictionLimit === undefined) {
      for (let i = 0; i < 2; i++) {
        const wa = a.yawRate - j * ra * ia, wb = b.yawRate + j * rb * ib
        const clipA = Math.abs(wa) > spinLimit, clipB = Math.abs(wb) > spinLimit
        if (!clipA && !clipB) break
        const fixedA = clipA ? (a.yawRate - bound(wa, spinLimit)) * ra : 0
        const fixedB = clipB ? (bound(wb, spinLimit) - b.yawRate) * rb : 0
        j = Math.max(0, change - fixedA - fixedB) / (ma + mb + (clipA ? 0 : ka) + (clipB ? 0 : kb))
      }
    } else {
      j = bound(j, frictionLimit)
    }
    a.vx -= j * u * ma
    a.vz -= j * v * ma
    b.vx += j * u * mb
    b.vz += j * v * mb
    a.yawRate = bound(a.yawRate - j * ra * ia, spinLimit)
    b.yawRate = bound(b.yawRate + j * rb * ib, spinLimit)
    return j
  }

  const normal = impulse(nx, nz, { impact:true })
  if (normal > 0) {
    impulse(-nz, nx, { frictionLimit:.18 * normal })
    impulse(nx, nz) // Remove any renewed closing due to frictional torque.
  }

  // Split positional correction by inverse mass, independently of speed.
  // Allow 4 mm of slop and cap the correction for deeply overlapping poses.
  const push = Math.min(.2, .65 * Math.max(0, depth - .004)) / (ma + mb)
  a.x -= nx * push * ma
  a.z -= nz * push * ma
  b.x += nx * push * mb
  b.z += nz * push * mb
  for (const car of [a, b]) {
    // The impulse already includes wheel mass. Rebase the tire speeds
    // so the old wheel momentum cannot drive the cars back together.
    if (normal && car.slicks) car.slicks.active = false
    car.speed = Math.hypot(car.vx, car.vz)
    car.forwardSpeed = -car.vx * Math.sin(car.yaw) - car.vz * Math.cos(car.yaw)
  }
  return hit
}
