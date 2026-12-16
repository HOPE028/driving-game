const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

// Sprung body and camera motion run on the same fixed ticks as the tires.
// The wheel hubs follow the surface. Cameras share the body settling.
export class RideMotion {
  constructor() {
    this.pitch = this.roll = this.heave = 0
    this.dive = this.lean = this.ripple = 0
    this.jolt = this.kick = 0
    this.followYaw = this.glance = this.turn = 0
    this.insetX = this.insetZ = 0
  }

  impact(amount) {
    this.kick = Math.max(this.kick, 1.7 * amount)
  }

  step(car, road, track, distance, dt) {
    const settle = 1 - Math.exp(-14 * dt)
    // Let the nose take a quick set under braking and settle back on release.
    const pitch = clamp(-car.ax * (car.ax < 0 ? .0021 : .0017), -.022, .026)
    this.dive += (pitch - this.dive) * (1 - Math.exp(-(pitch > this.dive ? 22 : 14) * dt))
    this.lean += (clamp(car.ay * .0024, -.03, .03) - this.lean) * settle

    // Sample long and short ripples in world metres. A partial excursion
    // excites the suspension in proportion to the tires on the loose surface.
    const rough = clamp((1 - car.surfaceGrip - .14 * car.kerbLoad) / .54, 0, 1)
    const ripple = .005 * Math.sin(.42 * car.x + .87 * car.z)
                 + .003 * Math.sin(1.23 * car.x - .59 * car.z)
    const bump = rough * ripple * Math.min(1, car.speed / 8)
    this.ripple += (bump - this.ripple) * (1 - Math.exp(-26 * dt))
    this.heave = this.ripple + car.suspension.heave
    this.pitch = this.dive + car.suspension.pitch
    this.roll = this.lean + car.suspension.roll
    // One damped impulse per impact. Ordinary wall scrapes stay steady.
    this.kick -= (720 * this.jolt + 28 * this.kick) * dt
    this.jolt += this.kick * dt

    // Look through the bend the tires are actually tracing. A steering tap
    // or a correction against a slide shouldn't whip the driver's head.
    // Project acceleration across the path to get its angular speed.
    const moving = Math.min(1, car.speed / 6)
    const slip = clamp(car.driftAngle, -.75, .75) * moving
    const across = car.ay * Math.cos(slip) + car.ax * Math.sin(slip)
    const curve = across / Math.max(10, car.speed) * clamp(car.forwardSpeed / 8, 0, 1)
    const grip = clamp(1 - Math.abs(slip) / .4, 0, 1)
    this.turn += (clamp(curve, -.65, .65) * grip - this.turn) * (1 - Math.exp(-6 * dt))
    this.glance += (clamp(.18 * this.turn - .24 * slip, -.13, .13) - this.glance) * settle
    this.followYaw += (car.yaw - .48 * slip - this.followYaw) * (1 - Math.exp(-10 * dt))
    const x = Math.sin(this.followYaw) * distance, z = Math.cos(this.followYaw) * distance

    // Slide the camera along the wall instead of shortening the entire arm
    // on grazing angles. Spring back gently but enforce minimum clearance.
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

// Interpolate the previous and current fixed ticks, including the camera
// arm. Local yaw and wheel spin are continuous, even across the finish line.
// Discrete state (gear, lamps, surface, etc.) stays on the live simulation.
const vehicleFields = ['x','z','yaw','steering','rearSteering','frontSpin','rearSpin']
const viewFields = ['pitch','roll','heave','ripple','jolt','followYaw','turn','glance','insetX','insetZ']
export class RenderPose {
  constructor(car, ride) {
    this.car = Object.create(car)
    this.ride = Object.create(ride)
    this.previous = {}
    this.capture(car, ride)
  }

  capture(car, ride) {
    for (const field of vehicleFields) this.previous[field] = car[field]
    for (const field of viewFields) this.previous[field] = ride[field]
  }

  sample(car, ride, t) {
    const p = this.previous
    for (const k of vehicleFields) this.car[k] = p[k] + (car[k] - p[k]) * t
    for (const k of viewFields) this.ride[k] = p[k] + (ride[k] - p[k]) * t
  }
}

// Keep a fixed lens at each aspect ratio. Changing focal length under
// acceleration can make an approaching braking board appear to recede.
export const chaseDistance = 5.88
const defaultEye = [.354, 1.157, .173]

export function placeCamera(camera, aspect, cockpit, car, ride) {
  camera.aspect = aspect
  if (cockpit) {
    camera.near = .035
    camera.fov = clamp(76 / aspect ** .44, 62, 96)
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw)
    const [ex, ey, ez] = car.spec.eye ?? defaultEye
    const x = ex + ey * ride.roll, z = ez - ey * ride.pitch
    const y = ey + ride.jolt + ride.heave - ex * ride.roll + ez * ride.pitch
    camera.position.set(car.x + x*c + z*s, y, car.z + z*c - x*s)
    camera.rotation.set(-.107 - .71 * ride.pitch, car.yaw + ride.glance, -.55 * ride.roll, 'YXZ')
  } else {
    camera.near = .115
    camera.fov = Math.min(88, 60 + Math.max(0, 1.12 - aspect) * 29)
    const x = Math.sin(ride.followYaw) * chaseDistance - ride.insetX
    const z = Math.cos(ride.followYaw) * chaseDistance - ride.insetZ
    const reach = Math.min(1, Math.hypot(x, z) / chaseDistance)
    const lift = 1.2 * (1 - reach) ** 2
    const aim = 6.4 * reach * reach / chaseDistance
    // Pan into the corner independently of the arm. Ease back to the car
    // when the arm shortens against a barrier.
    const pan = .1 * ride.turn * (1 + aim) * reach
    const rise = .58 * (ride.heave - ride.ripple)
    camera.position.set(car.x + x, 2.14 + ride.jolt + .18 * ride.ripple + rise + lift, car.z + z)
    camera.lookAt(car.x - x*aim - z*pan, .49 + rise, car.z - z*aim + x*pan)
  }
  camera.updateProjectionMatrix()
}
