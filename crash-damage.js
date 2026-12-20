// Crash simulator only. Damage is cumulative, from pristine (0) to failed (1).
// Keep the physics wheel order FR, FL, RR, RL. Sides and mirrors are left, right.
const clamp = x => Math.max(0, Math.min(1, x))
const wheelSide = i => 1 - i % 2
const warning = .25, critical = .65
const rearEngines = new Set(['f1', 'laferrari', 'countach', 'aventador', 'gt3rs'])
export const rearEngine = spec => rearEngines.has(spec.id)
export const damageStage = x => x >= 1 ? 3 : x >= critical ? 2 : x >= warning ? 1 : 0

export class CrashDamage {
  constructor() {
    this.tires = [0, 0, 0, 0]
    this.sides = [0, 0]
    this.mirrors = [0, 0]
    this.repair()
  }

  repair() {
    this.tires.fill(0)
    this.sides.fill(0)
    this.mirrors.fill(0)
    this.engine = this.rear = 0
    this.power = 1
    this.drag = this.pull = 0
  }

  // The phone wheel and cockpit have only one damage gauge. Show the
  // worst mechanical fault so a detached mirror can't pin it at 100%.
  get worst() {
    return Math.max(this.engine, this.rear, ...this.tires, ...this.sides)
  }

  get disabled() {
    if (this.engine >= 1 || this.rear >= 1 || Math.min(...this.sides) >= 1) return true
    let flats = 0
    for (const tire of this.tires) if (tire >= 1) flats++
    return flats >= 2
  }

  hit(spec, localX, localZ, energy, contact) {
    // Use the same normalized strike as body dents. Cap a single blow so a
    // head-on crash leaves a short interval of limp power before seizure.
    const crush = .8 * energy ** 1.2
    const x = 2 * localX / spec.width, z = 2 * localZ / spec.length
    const end = clamp((Math.abs(z) - .25) / .65)
    const flank = clamp((Math.abs(x) - .25) / .65)
    const side = x < 0 ? 0 : 1
    const longitudinal = crush * end * (.45 + .55 * Math.abs(contact?.nz ?? z))
    // A crushed nose compromises cooling on every car. A rear strike
    // damages the final drive and can also reach a rear or mid-mounted engine.
    if (z < 0 || rearEngine(spec)) this.engine = clamp(this.engine + longitudinal)
    if (z > 0) this.rear = clamp(this.rear + longitudinal)
    this.sides[side] = clamp(this.sides[side] + crush * flank * (.5 + .5 * Math.abs(contact?.nx ?? x)))
    // A fast brush can snap a protruding mirror before buckling the door.
    const mirror = flank * clamp((.45 - Math.abs(z + .16)) / .26)
    const scrape = clamp(Math.abs(contact?.slide ?? 0) / 30)
    this.mirrors[side] = clamp(this.mirrors[side] + mirror * energy * (4 + 2 * scrape))

    // Locate wheel wells relative to the axles. A central bumper strike
    // nudges both wheels, a corner hit concentrates force on one.
    const axle = spec.wheelbase / spec.length
    for (let i = 0; i < 4; i++) {
      const position = i < 2 ? -axle : axle
      const bumper = z * position > 0 ? .20 * end * (1 - flank) : 0
      const reach = clamp(1 - Math.abs(z - position) / (2 * axle))
      const direct = wheelSide(i) === side ? flank * Math.sqrt(reach) * (1 + .3 * energy) : 0
      this.tires[i] = clamp(this.tires[i] + crush * (bumper + direct))
    }
  }

  grip(i) {
    return (1 - .85 * this.tires[i] ** 1.5) * (1 - .22 * this.sides[wheelSide(i)])
  }

  step(dt, car) {
    // Cooling and driveline faults worsen under power. Bent bodywork and
    // punctures worsen with ground travel. Neither is a wall-clock timer.
    const load = dt * car.throttle * (1 - car.handbrake)
    if (this.engine >= warning) this.engine = clamp(this.engine + load * (.006 + .023 * this.engine))
    if (this.rear >= warning) this.rear = clamp(this.rear + load * (.006 + .023 * this.rear))
    const distance = car.suspension.airborne ? 0 : dt * car.speed
    for (let side = 0; side < 2; side++) {
      const panel = this.sides[side]
      if (panel >= warning) this.sides[side] = clamp(panel + distance * (.0006 + .001 * panel))
      // A crushed wheel arch can start rubbing a previously sound tire.
      const rub = panel >= critical ? .0012 : 0
      for (let i = 1 - side; i < 4; i += 2) {
        const tire = this.tires[i]
        const leak = tire >= warning ? .001 + .002 * tire : 0
        this.tires[i] = clamp(tire + distance * (leak + rub))
      }
    }
    // Reduce delivered torque, including electric assistance. In limp
    // mode taper the remaining power out at 14–32 km/h without clipping
    // momentum from a crash or the effect of a downhill slope.
    const fault = Math.max(this.engine, this.rear)
    this.power = Math.max(.03, (1 - fault) ** 1.5)
    if (fault >= critical) this.power *= clamp((9 - 14 * (fault - critical) - car.speed) / 2)
    const left = this.resistance(0), right = this.resistance(1)
    this.drag = left + right
    this.pull = left - right
  }

  // Unequal rolling resistance creates a yaw moment toward the damaged
  // side. Express each side's drag as a fraction of vehicle weight.
  resistance(side) {
    return .055 * (this.tires[1 - side] ** 2 + this.tires[3 - side] ** 2) + .025 * this.sides[side] ** 2
  }
}
