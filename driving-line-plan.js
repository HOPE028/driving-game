// Read-only recommendations. Distances in metres, speeds in m/s.
const g = 9.81
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi))

// Signed inverse circumradius in XZ. Positive turns go to the right.
function curvature(a, b, c) {
  const x = b.x-a.x, z = b.z-a.z, u = c.x-b.x, v = c.z-b.z
  return 2*(x*v-z*u) / Math.sqrt((x*x+z*z)*(u*u+v*v)*((x+u)**2+(z+v)**2))
}

// Spread sharp changes of direction into the available approach and exit.
// Relax on an evenly spaced grid so dense mesh sampling at a hairpin doesn't
// give it more weight. Every movement is constrained to a road cross-section.
function trajectory(track, margin) {
  const n = Math.ceil(track.length/8), step = track.length/n
  const road = Array.from({length:n}, (_, i) => track.sample(i*step))
  const path = road.map(p => ({x:p.x, z:p.z, offset:0, bend:0}))
  // Start with a broad window to position the car before turn-in, then
  // balance neighbouring bends at progressively finer scales.
  for (let pass=0; pass<144; pass++) {
    const stride = pass<32 ? 3 : pass<64 ? 2 : 1
    for (let i=0; i<n; i++) {
      path[i].bend = curvature(path[(i+n-stride)%n], path[i], path[(i+stride)%n])
    }
    for (let i=0; i<n; i++) {
      const p = path[i], r = road[i], room = Math.max(0, r.halfWidth-margin)
      const change = 2*p.bend - path[(i+n-stride)%n].bend - path[(i+stride)%n].bend
      p.offset = clamp(p.offset + .034*(step*stride)**2*change, -room, room)
      p.x = r.x+r.nx*p.offset
      p.z = r.z+r.nz*p.offset
    }
  }

  // Smooth cubic B-spline back onto the actual (non-uniform) mesh rows.
  return track.centerline.map(r => {
    const at = r.s/step, i = Math.floor(at), t = at-i
    const offset = (path[(i+n-1)%n].offset*(1-t)**3 + path[i].offset*(4-6*t*t+3*t**3)
      + path[(i+1)%n].offset*(4-6*(1-t)**2+3*(1-t)**3) + path[(i+2)%n].offset*t**3)/6
    const room = Math.max(0, r.halfWidth-margin)
    const d = clamp(offset, -room, room)
    return {x:r.x+r.nx*d, z:r.z+r.nz*d, offset:d}
  })
}

// Use contact grip on the suggested path, never the player's current runoff.
// The stage layouts also support a tire multiplier on dirt and snow.
export function planLine(track, spec, wetness = 0) {
  const road = track.centerline, n = road.length
  const path = trajectory(track, spec.width/2+.95)
  const top = spec.topSpeedKph/3.6
  const aero = .5*1.225*spec.frontalArea/spec.massKg
  const load = aero*spec.downforceCoefficient*.75
  const drag = aero*spec.dragCoefficient
  const power = spec.horsepower*745.7*spec.drivetrainEfficiency/spec.massKg

  for (let i=0; i<n; i++) {
    const p = path[i], r = road[i], next = path[(i+1)%n]
    const patch = track.locate(p.x, p.z, i, true)
    p.grip = patch.soil ? patch.soil.grip*(spec.surfaceGrip?.[patch.surface] ?? 1) : patch.grip
    p.distance = Math.hypot(next.x-p.x, next.z-p.z)
    p.slope = g*(r.grade ?? 0)
    p.crest = Math.min(0, r.curvatureY ?? 0)
    // Measure the smoothed path itself over roughly two car lengths.
    let a = (i+n-1)%n, b = (i+1)%n
    while (Math.hypot(path[a].x-p.x, path[a].z-p.z) < 5) a = (a+n-1)%n
    while (Math.hypot(path[b].x-p.x, path[b].z-p.z) < 5) b = (b+1)%n
    p.bend = Math.abs(curvature(path[a], p, path[b]))
  }

  // Work in squared speeds. Two backward sweeps carry braking zones across
  // start/finish. Allow for partial wing load, cool wet tires and crests.
  let v2 = top*top
  for (let i=2*n-1; i>=0; i--) {
    const p = path[i%n]
    const speed = Math.sqrt(v2)
    const water = 1-wetness*(.21+.1*Math.min(1, speed/70))
    const grip = p.grip*water*(1-.06*wetness)
    const normal = g + Math.max(-.32*g, p.crest*v2) + load*v2
    // Reserve extra steering authority in fast sweepers, where the game
    // reduces lock. Do not depend on uphill assist under braking.
    const fraction = .69-.09*clamp((speed-20)/20, 0, 1)
    const lateral = fraction*spec.tireMu*grip*normal
    const turning = Math.min(1, v2*p.bend/lateral)
    const brake = Math.min(g*spec.brakeForceG, spec.brakeMu*grip*normal)
    p.decel = Math.max(1, .64*brake*Math.sqrt(1-.8*turning**2) + drag*v2 + Math.min(0,p.slope))
    v2 = Math.min(top*top, lateral/Math.max(.0001, p.bend), v2+2*p.decel*p.distance)
    p.limit = v2
  }
  // Look half a second along the envelope. Smooth out individual mesh
  // boundaries by interpolating rather than rounding the preview station.
  for (let i=0; i<n; i++) {
    const p = path[i]
    let j = i, ahead = .5*Math.sqrt(p.limit)
    while (ahead > path[j].distance) {
      ahead -= path[j].distance
      j = (j+1)%n
    }
    const q = path[j]
    p.preview = q.limit + (path[(j+1)%n].limit-q.limit)*ahead/q.distance
  }
  return {path, power, drag, traction:.7*g*spec.tireMu*(1-.31*wetness)}
}

// 0 = accelerate, .4 = hold/lift, 1 = brake. Keep an overspeed warning
// even if the next section opens out beyond the current corner.
export function urgency(p, speed) {
  const delta = Math.max(speed-Math.sqrt(p.preview), speed-Math.sqrt(p.limit)-.35*p.decel)
  return clamp(.4+1.2*delta/p.decel, 0, 1)
}

// Start each frame at actual speed. Project the approaching colors assuming
// the driver follows the guidance, with finite power and braking distance.
export function projectedSpeed(plan, p, next, speed, distance) {
  const drive = Math.min(plan.traction*p.grip, .85*plan.power/Math.max(speed, 1))
  const accel = drive - plan.drag*speed*speed - .014*g - p.slope
  const fastest = speed*speed + 2*accel*distance
  const slowest = speed*speed - 2*p.decel*distance
  return Math.sqrt(Math.max(0, slowest, Math.min(fastest, next.limit)))
}
