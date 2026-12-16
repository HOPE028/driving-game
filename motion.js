const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

// Sprung body and camera motion run on the same fixed ticks as the tires.
// The wheel hubs follow the surface. Cameras share the body settling.
export class RideMotion {
  constructor() {
    this.pitch = this.roll = this.heave = 0
    this.dive = this.lean = this.ripple = 0
    this.jolt = this.kick = 0
    this.followYaw = this.glance = 0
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

    // Ease into a slide and fade the travel-direction cue near a standstill.
    const moving = Math.min(1, car.speed / 6)
    const slip = clamp(car.driftAngle, -.75, .75) * moving
    this.glance += (.38 * car.steering * moving - .2 * slip - this.glance) * settle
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
