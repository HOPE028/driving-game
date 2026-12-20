import { chaseArm } from './cameras.js'

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

// Sprung body and camera motion run on the same fixed ticks as the tires.
// The wheel hubs follow the surface. Cameras share the body settling.
export class RideMotion {
  constructor() {
    this.pitch = this.roll = this.heave = 0
    this.jolt = this.kick = 0
    this.followYaw = this.glance = this.turn = 0
    this.insetX = this.insetZ = 0
    this.speedBlend = 0
  }

  impact(amount) {
    this.kick = Math.max(this.kick, 1.7 * amount)
  }

  step(car, road, track, distance, dt, fun = false) {
    const settle = 1 - Math.exp(-14 * dt)
    // Cabin and chase views use the same sprung pose as the wheel mounts.
    this.heave = car.suspension.heave
    this.pitch = car.suspension.pitch
    this.roll = car.suspension.roll
    // One damped impulse per impact. Ordinary wall scrapes stay steady.
    this.kick -= (720 * this.jolt + 28 * this.kick) * dt
    this.jolt += this.kick * dt

    // Look through the bend the tires are actually tracing. A steering tap
    // or a correction against a slide shouldn't whip the driver's head.
    // Project acceleration across the path to get its angular speed.
    const moving = Math.min(1, car.speed / 6)
    const slip = clamp(car.driftAngle, -.75, .75) * moving
    const ay = car.ay ?? car.suspension.followAy
    const ax = car.ax ?? car.suspension.followAx
    const across = ay * Math.cos(slip) + ax * Math.sin(slip)
    const curve = across / Math.max(10, car.speed) * clamp((car.forwardSpeed ?? car.speed) / 8, 0, 1)
    const grip = clamp(1 - Math.abs(slip) / .4, 0, 1)
    this.turn += (clamp(curve, -.65, .65) * grip - this.turn) * (1 - Math.exp(-6 * dt))
    this.glance += (clamp(.18 * this.turn - .24 * slip, -.13, .13) - this.glance) * settle
    this.followYaw += (car.yaw - .48 * slip - this.followYaw) * (1 - Math.exp(-10 * dt))
    // Ease both lens and arm together, even when switching modes at speed.
    // Smoothstep leaves the framing steady below 30 and above 230 km/h.
    const t = fun ? clamp((car.speed * 3.6 - 30) / 200, 0, 1) : 0
    this.speedBlend += (t * t * (3 - 2 * t) - this.speedBlend) * (1 - Math.exp(-5 * dt))
    distance = chaseArm(this.speedBlend, distance)
    const x = Math.sin(this.followYaw) * distance, z = Math.cos(this.followYaw) * distance

    // Slide the camera along the wall instead of shortening the entire arm
    // on grazing angles. Spring back gently but enforce minimum clearance.
    if (track.tour) return // The city clips against physical buildings, never curbs.
    this.insetX *= 1 - settle
    this.insetZ *= 1 - settle
    if (Math.abs(road.lateral + x * road.nx + z * road.nz) > road.barrier - 4) {
      const end = track.locate(car.x + x, car.z + z, road.index, true)
      const side = Math.sign(end.lateral)
      const nx = end.nx * side, nz = end.nz * side
      const offset = Math.abs(end.lateral) - end.barrier
      // Round the start of wall avoidance over the last 1.5 m.
      const target = offset > .5 ? offset + .5 : Math.max(0, offset + 1.5) ** 2 / 4
      const correction = Math.max(target * settle, offset + .38 - this.insetX * nx - this.insetZ * nz)
      this.insetX += nx * correction
      this.insetZ += nz * correction
    }
  }
}

// FR, FL, RR, RL. The right slick's displacement from the axle mean
// is the left slick's displacement in the opposite direction.
export function wheelSpin(car, i) {
  const spin = i < 2 ? car.frontSpin : car.rearSpin
  const offset = i < 2 ? car.frontSpinOffset : car.rearSpinOffset
  return spin + (i % 2 ? -1 : 1) * (offset ?? 0)
}

// Interpolate the previous and current fixed ticks, including the camera
// arm. Local yaw and wheel spin are continuous, even across the finish line.
// Discrete state (gear, lamps, surface, etc.) stays on the live simulation.
const vehicleFields = ['x','z','yaw','steering','rearSteering','frontSpin','rearSpin']
const formulaFields = [...vehicleFields,'frontSpinOffset','rearSpinOffset']
const bodyFields = ['pitch','roll','heave']
const viewFields = [...bodyFields,'jolt','followYaw','turn','glance','insetX','insetZ','speedBlend']
const wheelFields = ['hub','travel','flex']
const flightFields = ['clearance','gradeOffset','crashPitch','crashRoll']
const terrainFields = ['baseY','grade','nx','nz']
export class RenderPose {
  constructor(car, ride = car.suspension) {
    // AI cars have suspension motion but no camera arm.
    this.vehicleFields = car.spec.openWheel ? formulaFields : vehicleFields
    this.fields = ride === car.suspension ? bodyFields : viewFields
    this.car = Object.create(car)
    this.ride = Object.create(ride)
    this.previous = {}
    this.car.suspension = Object.create(car.suspension)
    this.terrain = {}
    for (const k of wheelFields) {
      this.previous[k] = new Float64Array(4)
      this.car.suspension[k] = new Float64Array(4)
    }
    this.capture(car, ride)
  }

  capture(car, ride = car.suspension) {
    for (const field of this.vehicleFields) this.previous[field] = car[field]
    for (const field of this.fields) this.previous[field] = ride[field]
    for (const k of wheelFields) this.previous[k].set(car.suspension[k])
    for (const k of flightFields) this.previous[k] = car.suspension[k]
    this.previous.road = car.suspension.road
  }

  sample(car, ride, t) {
    const p = this.previous
    for (const k of this.vehicleFields) this.car[k] = p[k] + (car[k] - p[k]) * t
    for (const k of this.fields) this.ride[k] = p[k] + (ride[k] - p[k]) * t
    // Keep the tires on the same clock as the sprung body. Never write
    // interpolated hub positions or road heights into the simulation.
    const suspension = this.car.suspension, live = car.suspension
    for (const k of flightFields) {
      const delta = live[k] - p[k]
      // A landed roll may retire at a whole turn. A race recovery
      // can also right a car between ticks. Neither should spin back.
      const reset = (k === 'crashPitch' || k === 'crashRoll') && Math.abs(delta) > 1
      suspension[k] = reset ? live[k] : p[k] + delta * t
    }
    for (const k of wheelFields) {
      const start = p[k], end = live[k], out = suspension[k]
      for (let i = 0; i < 4; i++) out[i] = start[i] + (end[i] - start[i]) * t
    }
    suspension.heave = this.ride.heave
    suspension.pitch = this.ride.pitch
    suspension.roll = this.ride.roll
    const road = live.road
    if (p.road?.baseY != null && road?.baseY != null) {
      // Reuse both fixed-step terrain samples on hills. Discrete values
      // such as the segment index come from the last completed tick.
      suspension.road = Object.assign(this.terrain, road)
      for (const k of terrainFields) this.terrain[k] = p.road[k] + (road[k] - p.road[k]) * t
    } else suspension.road = road
  }
}
