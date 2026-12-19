// Paved-circuit dynamics for the 2022 single-seater. Distances in metres,
// angles in radians, forces in newtons. FR, FL, RR, RL as in Suspension.
const g = 9.81
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const follow = (value, target, rate, dt) => value + (target - value) * (1 - Math.exp(-rate * dt))

// Smooth, sublinear increase in grip under aero load, even when one tire
// carries most of an axle. Relative load is 1 at rest on level ground.
const loadFactor = relative => (.5 + .5 * relative) ** -.18

// Partial Ackermann. The inside wheel follows the tighter arc in hairpins.
export function formulaWheelAngle(spec, steer, index) {
  const offset = (index ? -1 : 1) * .32 * spec.trackWidth / spec.wheelbase
  return Math.atan2(Math.sin(steer), Math.cos(steer) + offset * Math.sin(steer))
}

// Estimate the steer needed to reach the slicks' peak, including the
// difference in front and rear slip angles. Keep the rack steady over bumps.
export function formulaLock(spec, speed, grip) {
  const square = speed * speed
  const load = 1 + .5 * 1.225 * spec.frontalArea * spec.downforceCoefficient * square / (spec.massKg * g)
  const lateral = g * spec.tireMu * grip * load * loadFactor(load)
  const offset = 25 + 85 * clamp((speed - 6) / 10)
  const slip = .010 + .025 * clamp((speed - 29) / 34)
  return Math.min(spec.steeringLock, Math.atan(lateral * spec.wheelbase / (square + offset)) + slip)
}

export function steerFormula(car, dt, steer, u, v, grip, response, analog) {
  const { spec, yawRate } = car
  // The stick has already been calibrated. A key needs time to traverse
  // the rack, but must unwind promptly between chicane direction changes.
  const rate = analog ? 30 : !steer ? 16 : (steer * car.stick < 0 ? 14 : 7) * response
  car.stick = follow(car.stick, steer, rate, dt)
  const fast = clamp((u - 22) / 45)
  const demand = car.stick * (1 - .60 * fast * (1 - car.stick ** 2))
  const lock = formulaLock(spec, u, grip)
  let target = demand * lock
  if (u > 5) {
    // A normally cornering slick runs at several degrees of slip. Only
    // correct excess rear slip and rotation beyond the current path rate.
    const tail = Math.atan2(spec.wheelbase * spec.frontWeight * yawRate - v, u)
    const excess = Math.sign(tail) * Math.max(0, Math.abs(tail) - .057)
    const slide = clamp(Math.abs(excess) / .035) * clamp((u - 5) / 6)
    if (car.steeringAssist) {
      const pathRate = (car.ay * u - car.ax * v) / (u * u + v * v)
      target -= slide * (1.4 * excess + .22 * (yawRate - pathRate))
    } else if (tail * demand < 0) {
      target += slide * demand * (spec.steeringLock - lock)
    }
  }
  const limited = clamp(target, -spec.steeringLock, spec.steeringLock)
  car.steering = follow(car.steering, limited, 44, dt)
}

// Combined slip curve. The same contact patch has to transmit both
// components. Beyond peak slip, sliding rubber produces less force.
const friction = slip => Math.sin(1.42 * Math.atan(1.22 * slip))

function temperature(temp, watts, dt, speed, wet) {
  const cooling = (temp - 26 + 10 * wet) * (.0035 + speed * (.00012 + .00025 * wet))
  return Math.min(160, temp + dt * (watts / 32000 - cooling))
}

export class FormulaTires {
  constructor() {
    this.tread = new Float64Array(4)
    this.slip = new Float64Array(4)
    this.active = false
  }

  step(car, dt, u, v, engineForce, condition, grip, drag, grade) {
    const { spec: s, suspension, yawRate, wetness } = car
    const weight = s.massKg * g
    const drive = Math.max(0, engineForce)
    const coast = Math.max(0, -engineForce)
    const brake = weight * s.brakeForceG * car.brake
    // More front pressure on initial application. Migrate rearward as
    // the pedal comes up, blending engine braking into the rear request.
    const bias = s.brakeBias + .035 * (car.brake - .5)
    const frontBrake = brake * bias
    const rearBrake = Math.max(coast, brake - frontBrake)
    const tread = this.tread
    // A limited-slip differential resists differences in wheel speed. Its
    // locking torque increases on power, with a small preload on overrun.
    const diff = this.active ? clamp((tread[2] - tread[3]) * (75 + .04 * drive),
      -220 - .25 * drive, 220 + .25 * drive) : 0
    const gearing = car.rpmPerMps(car.gear) * Math.PI / 30
    const rearMass = 15 + .5 * s.syncInertia * gearing ** 2
    let fx = 0, fy = 0, moment = 0
    car.engineBrakeForce = coast
    car.tcActive = car.frontABS = car.rearABS = false
    car.frontLock = car.rearLock = car.frontSlip = car.rearSlip = 0
    car.frontUsage = car.rearUsage = 0
    let frontHeat = 0, rearHeat = 0
    for (let i = 0; i < 4; i++) {
      const front = i < 2
      const across = (i % 2 ? -.5 : .5) * s.trackWidth
      const along = ((front ? 1 : 0) - s.frontWeight) * s.wheelbase
      const angle = front ? formulaWheelAngle(s, car.steering, i) : 0
      const c = Math.cos(angle), t = Math.sin(angle)
      const longitudinal = u + across * yawRate, lateral = v + along * yawRate
      const roll = longitudinal * c + lateral * t
      const side = lateral * c - longitudinal * t
      const load = suspension.normal[i]
      const rest = .5 * weight * (front ? s.frontWeight : 1 - s.frontWeight)
      const temp = front ? car.frontTemp : car.rearTemp
      const thermal = 1 - .24 * clamp((70 - temp) / 50) - .32 * clamp((temp - 100) / 40)
      const normal = load * loadFactor(load / rest) * thermal * condition * (car.tireContacts[i]?.grip ?? grip)
      const lateralLimit = s.tireMu * normal, longitudinalLimit = s.brakeMu * normal
      const speed = Math.max(6, Math.abs(roll))
      const sy = -(front ? 16 : 18) * Math.atan2(side, speed)
      const demand = friction(sy) ** 2
      const pressure = .5 * (front ? frontBrake : rearBrake)
      const power = front ? 0 : .5 * drive + (i === 2 ? -diff : diff)
      let wheel = this.active ? tread[i] : roll
      // At peak longitudinal grip the tread slips about 9%. Back off
      // earlier as the tire takes a side load, especially at the rear.
      const brakeTarget = Math.abs(roll) - .093 * speed * (1 - (front ? .55 : .81) * demand)
      const driveTarget = roll + .088 * speed * (1 - .92 * demand)

      // Integrate wheel inertia faster than the chassis. Equivalent mass
      // is I/r², so torque/r and contact force give tread acceleration.
      // A stationary braked wheel stays stopped until road torque wins.
      const inertia = front ? 12 : rearMass
      const rollingStart = !this.active && Math.abs(roll) > 6
      const steps = rollingStart ? 1 : Math.max(2, Math.ceil(dt * 30 * longitudinalLimit / (inertia * speed)))
      const h = dt / steps
      let x = 0, y = 0, heat = 0
      for (let n = 0; n < steps; n++) {
        const slip = wheel - roll
        const sx = 17 * slip / speed
        const combined = Math.sqrt(sx * sx + sy * sy)
        const scale = combined ? friction(combined) / combined : 0
        const tireX = sx * scale * longitudinalLimit
        const tireY = sy * scale * lateralLimit
        wheel -= tireX * h / inertia
        let gain = power * h / inertia
        if (car.tc && drive && gain > 0 && wheel + gain > driveTarget) {
          car.tcActive = true
          gain = Math.max(0, driveTarget - wheel)
        }
        wheel += gain
        let loss = pressure * h / inertia
        if (car.abs && brake && Math.abs(wheel) - loss < brakeTarget) {
          if (front) car.frontABS = true
          else car.rearABS = true
          loss = Math.max(0, Math.abs(wheel) - brakeTarget)
        }
        wheel = Math.sign(wheel) * Math.max(0, Math.abs(wheel) - loss)
        x += tireX
        y += tireY
        heat += tireX * slip - tireY * side
      }
      tread[i] = wheel
      x /= steps
      y /= steps
      const forward = x * c - y * t, left = x * t + y * c
      fx += forward
      fy += left
      moment += along * left + across * forward
      const watts = .55 * heat / steps + .006 * load * Math.abs(roll)
      const lock = clamp(((Math.abs(roll) - Math.abs(wheel)) / speed - .11) / .89)
      const scrub = Math.max(Math.abs(side) - .085 * speed, Math.abs(wheel - roll) - .12 * speed)
      const slip = clamp((scrub - .5) / 4)
      this.slip[i] = slip
      const usage = clamp(Math.hypot(x / Math.max(1, longitudinalLimit), y / Math.max(1, lateralLimit)))
      if (front) {
        frontHeat += watts
        car.frontLock = Math.max(car.frontLock, lock)
        car.frontSlip = Math.max(car.frontSlip, slip)
        car.frontUsage = Math.max(car.frontUsage, usage)
      } else {
        rearHeat += watts
        car.rearLock = Math.max(car.rearLock, lock)
        car.rearSlip = Math.max(car.rearSlip, slip)
        car.rearUsage = Math.max(car.rearUsage, usage)
      }
    }
    this.active = true
    car.absActive = car.frontABS || car.rearABS
    car.slip = Math.max(car.frontSlip, car.rearSlip)
    car.frontTemp = temperature(car.frontTemp, frontHeat, dt, car.speed, wetness)
    car.rearTemp = temperature(car.rearTemp, rearHeat, dt, car.speed, wetness)
    car.frontTread = .5 * (tread[0] + tread[1])
    car.rearTread = .5 * (tread[2] + tread[3])
    // Retain each axle's mean for existing telemetry and the half
    // difference for independent tire rotation in the cockpit and replay.
    car.frontSpinOffset += (tread[0] - car.frontTread) * dt / s.frontWheelRadius
    car.rearSpinOffset += (tread[2] - car.rearTread) * dt / s.wheelRadius
    // Rolling slip spins the engine faster too. Only count slip beyond
    // the peak of the force curve as wheelspin.
    car.rearExcess = Math.max(0, car.rearTread - u)
    car.wheelspin = Math.max(0, car.rearExcess - .09 * Math.abs(u))
    const rolling = weight * (.014 + (.12 + .003 * car.speed) * (1 - grip)) * clamp(u / .9, -1, 1)
    const ax = (fx - drag * u - rolling) / s.massKg - g * grade
    const ay = (fy - drag * v) / s.massKg
    car.integrate(dt, Math.sin(car.yaw), Math.cos(car.yaw), ax, ay, moment)
    const rearSlip = Math.abs(v - yawRate * s.frontWeight * s.wheelbase) / Math.max(6, Math.abs(u))
    car.drifting = car.forwardSpeed > 4 && rearSlip > .1 && Math.abs(car.driftAngle) > (car.drifting ? .105 : .145)
  }
}
