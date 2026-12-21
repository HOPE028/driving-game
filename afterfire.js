// The turbine roar and blue plume pulse together, including in mirrors.
export function jetFlutter(age) {
  return .11*Math.sin(age*89) + .16*Math.sin(age*47) + .1*Math.sin(age*13)
}

// One envelope drives the exhaust light and sound. Delays are in seconds of
// driving time, so a paused lap cannot leave a wall-clock timer running.
export class Afterfire {
  constructor() {
    this.reset()
  }

  reset() {
    this.age = 1
    this.power = this.pending = this.wait = this.sequence = 0
  }

  downshift(car, targetRpm) {
    const rev = Math.min(1, targetRpm / car.spec.redline)
    if (rev < .36 || car.forwardSpeed < 4) return
    // A higher rev match and residual load make the pulse stronger. Merge
    // taps inside one handoff rather than stacking several full-volume hits.
    const power = Math.min(1, .3 + (rev - .36) + .12 * car.throttle)
    this.pending = Math.max(this.pending, power)
    this.wait = Math.max(.055 - this.age, car.shiftDuration * .45)
  }

  update(dt) {
    this.age += dt
    if (!this.pending) return 0
    this.wait -= dt
    if (this.wait > 0) return 0

    this.age = 0
    this.sequence++
    this.power = this.pending
    // A hard shift gets a second, smaller crack as the first flame dies.
    this.pending = this.power > .77 ? this.power * .54 : 0
    this.wait = .108 + .024 * Math.random()
    return this.power
  }
}
