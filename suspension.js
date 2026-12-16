// Hub order throughout physics and the renderer is FR, FL, RR, RL.
// The model origin is between the axles. Weight distribution changes the
// force lever arms in physics.js, not the points where the tires touch.
function footprint(spec) {
  const x = spec.trackWidth / 2, z = spec.wheelbase / 2
  return [{across:x, along:z}, {across:-x, along:z},
          {across:x, along:-z}, {across:-x, along:-z}]
}

export class Suspension {
  constructor(spec, centers = footprint(spec)) {
    this.centers = centers
    this.frontWidth = centers[0].across - centers[1].across
    this.rearWidth = centers[2].across - centers[3].across
    this.base = centers[0].along - centers[2].along
    this.reach = Math.max(...centers.map(p => Math.hypot(p.along,p.across))) + .25
    this.contacts = Array(4)
    this.support = new Float64Array(4)
    this.velocity = new Float64Array(4)
    this.load = new Float64Array(4)
    this.reset()
  }

  reset() {
    this.contacts.fill(null)
    this.support.fill(0)
    this.velocity.fill(0)
    this.load.fill(1)
    this.grip = 1
    this.heave = this.pitch = this.roll = this.kerbLoad = 0
    this.moving = false
    this.road = null
  }

  sample(track, pose, road = track.locate(pose.x,pose.z,this.road?.index)) {
    this.road = road
    this.kerbLoad = 0
    if (road.halfWidth - Math.abs(road.lateral) > this.reach) {
      this.contacts.fill(null)
      this.grip = road.grip
      return
    }
    const s = Math.sin(pose.yaw), c = Math.cos(pose.yaw)
    this.grip = 0
    for (let i = 0; i < 4; i++) {
      const {across,along} = this.centers[i]
      const patch = track.locate(pose.x + c*across - s*along,
        pose.z - s*across - c*along, road.index, true)
      this.contacts[i] = patch
      if (patch.surface === 'kerb') this.kerbLoad += .25
      this.grip += patch.grip * .25
    }
  }

  // The hubs track the mesh directly. Four damped springs give the body
  // time to compress and rebound. The travel limit represents
  // the stiffer end of suspension travel on a sharp leading edge.
  step(dt) {
    if (!this.kerbLoad && !this.moving && this.heave === 0) return
    const y = this.support, v = this.velocity
    this.moving = false
    for (let i = 0; i < 4; i++) {
      const ground = this.contacts[i]?.height ?? 0
      const acceleration = 17*17*(ground-y[i]) - 25*v[i]
      v[i] += acceleration*dt
      y[i] += v[i]*dt
      // Limit the change in tire force: the sidewall absorbs some of a
      // sharp step, and the planar handling model has no airborne mode.
      this.load[i] = 1 + Math.max(-.28,Math.min(.28,acceleration/9.81))
      if (Math.abs(y[i]-ground) + Math.abs(v[i]) < 1e-5) {
        y[i] = ground
        v[i] = 0
        this.load[i] = 1
      } else this.moving = true
    }
    const fr = this.lift(0), fl = this.lift(1), rr = this.lift(2), rl = this.lift(3)
    this.heave = (fr + fl + rr + rl) / 4
    // The GLBs face +Z before the model's half turn. Positive pitch is
    // nose down, positive roll raises the driver's left.
    this.pitch = (rr + rl - fr - fl) / (2*this.base)
    this.roll = .5*((fl - fr)/this.frontWidth + (rl - rr)/this.rearWidth)
  }

  lift(i) {
    const ground = this.contacts[i]?.height ?? 0
    return ground + Math.max(-.043,Math.min(.043,this.support[i]-ground))
  }

  // Rivals and ghosts reconstruct the ride from their displayed position.
  // Limit substeps after a stall and leave their network timing untouched.
  follow(track, pose, dt) {
    this.sample(track,pose)
    const span = Math.min(dt,.1)
    const steps = Math.ceil(span*120)
    for (let i = 0; i < steps; i++) this.step(span/steps)
  }
}
