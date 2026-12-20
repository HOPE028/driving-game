import { Suspension } from './suspension.js'
import { FormulaTires, steerFormula } from './formula-physics.js'

// Integrate axle or individual tire forces at 120 Hz, independently of rendering.
// World forward at zero yaw is -Z, with positive yaw and steering to the left.
const G = 9.81
const RPM = 30 / Math.PI
const cutFraction = .31 // Fraction of each limiter cycle without ignition
const spinDecay = 3.5 // Free wheelspin decay rate during a cut, per second
const maxWheelspin = 12 // Excess tread speed in m/s
const wheelMass = 65 // Equivalent rotating mass of all four wheels, kg
const spinGripLoss = 0.7
const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x))
const mix = (a, b, f) => a + (b - a) * f
const follow = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt))

// Approximate the missing parts of the full-throttle curve around its
// published torque plateau and power peak. One mechanical hp is 745.7 W.
export function engineTorque(spec, rpm) {
  if (spec.torqueCurve) {
    // Interpolate the combustion engine separately. The LaFerrari
    // motor adds torque through the transmission, capped by motor power.
    // The Countach motor drives the rear output and is applied after shifting.
    const curve = spec.torqueCurve
    let i = 1
    while (i < curve.length - 1 && rpm > curve[i][0]) i++
    const [x0, y0] = curve[i - 1], [x1, y1] = curve[i]
    const engine = mix(y0, y1, clamp((rpm - x0) / (x1 - x0)))
    const motor = spec.motor
    return engine + (motor && !motor.rearReduction
      ? Math.min(motor.torqueNm, motor.powerKw * 1000 * RPM / Math.max(1, rpm)) : 0)
  }
  const [lo, hi] = spec.torqueRpm
  const peak = spec.torqueNm
  const atPower = spec.horsepower * 745.7 * RPM / spec.powerRpm
  if (rpm < lo) return peak * mix(0.36, 1, clamp((rpm - spec.idleRpm) / (lo - spec.idleRpm)))
  if (rpm < hi) return peak
  if (rpm < spec.powerRpm) return mix(peak, atPower, (rpm - hi) / (spec.powerRpm - hi))
  return atPower * mix(1, 0.94, clamp((rpm - spec.powerRpm) / (spec.redline - spec.powerRpm)))
}

// Normalized lateral force. The tire builds grip, peaks and then slides.
// Regularizing the denominator keeps the contact patch stable at parking speed.
function lateral(side, along, stiffness, soft) {
  const angle = Math.atan2(side, Math.max(Math.abs(along), 2.5))
  return -Math.sin((1.4 + .22 * soft) * Math.atan(stiffness * (1 - .38 * soft) * angle))
}

// Relative displacement of the surface under the tread. Keep this
// separate from peak grip so painted kerbs never behave like loose soil.
// Firm gravel lets the tread bite without winding on excessive steering lock.
function softness(patch) {
  if (patch?.soil) return patch.soil.softness
  return patch?.surface === 'gravel' ? .10 : patch?.surface === 'grass' ? .48 : 0
}

// At high drive demand the sod shears before TC can hook the tire up.
// Weight the effect per driven axle, including a single wheel on the verge.
function breakaway(patch, grass) {
  if (patch?.surface === 'grass') return grass
  return patch?.soil?.shear ?? 0
}

// Sand yields under drive torque even below the peak traction limit.
// A circuit's loose sand is between Red Mesa's hardpack and deep verge.
function sandShear(patch) {
  if (patch?.surface === 'gravel') return .38
  return patch?.surface === 'dirt' ? patch.soil?.shear ?? 0 : 0
}

// Tune sand drag independently of steering and wheelspin.
function plowFactor(patch, soft) {
  if (patch?.soil) return patch.soil.plow
  return patch?.surface === 'gravel' ? .50 : soft
}

// A tire on the shoulder or kerb still adds rolling resistance when
// another tire leaves the pavement. Loose contacts get plowing drag instead.
function pavedLoss(patch, soft) {
  return soft ? 0 : 1 - (patch?.grip ?? 1)
}

// Reserve some grip for turning during traction control and ABS intervention.
function longitudinalLimit(load, side, reserve) {
  return load * Math.sqrt(1 - reserve * side * side)
}

// A loaded tire gains force less than proportionally. Use the spring
// reactions from the last fixed tick once, before combining tire forces.
function axleCapacity(right, left, staticLoad, rightGrip, leftGrip) {
  const sensitivity = .09
  return right * rightGrip * (1 - sensitivity * (2 * right / staticLoad - 1)) +
    left * leftGrip * (1 - sensitivity * (2 * left / staticLoad - 1))
}

// Estimated performance-tire response. Temperatures are per axle in Celsius,
// with a broad peak and separate penalties for cold and overheated rubber.
function thermalGrip(temp) {
  return 1 - 0.18 * clamp((65 - temp) / 50) - 0.27 * clamp((temp - 95) / 50)
}

function tireTemp(temp, dt, speed, wet, load, fx, fy, side, slipSpeed) {
  // Contact patch work (watts) and rolling flex heat the tread. The rest of
  // the tire, airflow and water conduct heat away, including while coasting.
  const flex = 0.006 * load * speed
  const scrub = Math.abs(fy * side) + Math.abs(fx) * (slipSpeed + speed * 0.045)
  const ambient = 26 - wet * 10
  const cooling = (temp - ambient) * (0.0035 + 0.001 * wet + speed * (0.00012 + 0.00028 * wet))
  const heat = (flex + 0.8 * scrub) / 18000 // Effective J/K per axle
  return Math.min(160, temp + (heat - cooling) * dt)
}

export class Vehicle {
  constructor(spec, wheelCenters) {
    this.spec = spec
    if (spec.slicks) this.slicks = new FormulaTires()
    this.suspension = new Suspension(spec, wheelCenters)
    this.manual = false
    this.abs = this.tc = this.steeringAssist = true
    this.wetness = 0
    this.reset()
  }

  reset(x = 0, z = 0, yaw = 0) {
    this.parts?.repair()
    this.rocketSpool = this.rocketBurn = this.rocketCooldown = this.rocketWarm = 0
    this.rocketReserve = this.spec.rocket?.capacity ?? 0
    this.rocketDuration = this.spec.rocket?.seconds ?? 0
    this.rocketDelay = this.spec.rocket?.spool ?? 0
    this.kickdownTime = 0
    this.x = x
    this.z = z
    this.yaw = yaw
    this.vx = this.vz = this.ax = this.ay = this.yawRate = 0
    this.kerbLoad = 0
    // Front right, front left, rear right, rear left. Null means clear tarmac.
    this.suspension.reset()
    this.body = null
    this.overturned = false
    this.pitch = this.roll = this.lift = this.groundY = this.bottomY = 0
    if (this.slicks) {
      this.slicks.active = false
      this.slicks.tread.fill(0)
      this.slicks.slip.fill(0)
      this.frontAero = this.frontSpinOffset = this.rearSpinOffset = 0
    }
    this.tireContacts = this.suspension.contacts
    this.surfaceGrip = 1
    this.speed = this.forwardSpeed = this.steering = this.rearSteering = this.throttle = 0
    this.boostPressure = this.motorForce = this.aeroOpen = this.downforce = 0
    this.frontSpin = this.rearSpin = this.slip = this.driftAngle = 0
    this.frontTread = this.rearTread = null
    this.frontExcess = this.rearExcess = 0 // m/s of tread speed above rolling
    this.damage = this.brake = this.handbrake = this.frontShare = 0
    this.frontSlip = this.rearSlip = 0
    this.frontUsage = this.rearUsage = 0
    this.frontABS = this.rearABS = false
    this.drifting = this.braking = this.shifting = this.launching = false
    this.slideWindow = this.powerSlide = 0
    // Reset a run with pre-warmed tires, retaining the chosen driver aids.
    this.frontTemp = this.rearTemp = this.slicks ? mix(72, 55, this.wetness) : mix(68, 48, this.wetness)
    this.handbrakeRelief = this.frontLock = this.rearLock = this.wheelspin = 0
    this.absActive = this.tcActive = false
    this.gear = 1
    this.rpm = this.spec.idleRpm
    this.shiftDuration = this.spec.shiftSeconds
    this.shiftTime = this.shiftCooldown = this.reverseTime = this.stick = 0
    this.syncMomentum = this.engineBrakeForce = 0
    this.limiterPhase = -1
  }

  toggleManual() {
    this.manual = !this.manual
  }

  rpmPerMps(gear) {
    const s = this.spec
    const ratio = gear < 0 ? s.reverseRatio : s.gearRatios[gear - 1]
    return ratio * s.finalDrive * (s.transferRatio ?? 1) * RPM / s.wheelRadius
  }

  roadRpm(gear) {
    return Math.abs(this.forwardSpeed) * this.rpmPerMps(gear)
  }

  shift(direction, automatic = false) {
    if (this.parts?.disabled) return false
    const next = this.gear + Math.sign(direction)
    if (!direction || next < 1 || next > this.spec.gearRatios.length) return false
    // Each downshift tap can interrupt the previous clutch handoff, even from AT.
    const quickDown = !automatic && direction < 0
    if (this.shifting && !quickDown) return false
    const targetRpm = this.roadRpm(next)
    if (automatic && direction < 0 && targetRpm > this.spec.redline) return false
    // The throttle blip handles most of the rev match. The wheels supply
    // the remainder as the new clutch takes up. A dip during a limiter
    // cut doesn't create a fresh rev match if the driver downshifts again.
    const current = this.limiterPhase >= 0 ? Math.max(this.spec.redline, this.rpm) : this.rpm
    const ceiling = this.spec.overrunRpm ?? this.spec.redline
    const jump = clamp(Math.min(targetRpm, ceiling) - current, 0, this.spec.redline / 2)
    this.syncMomentum = direction < 0 ? Math.max(this.syncMomentum, this.spec.syncInertia * jump / RPM) : 0
    this.limiterPhase = -1
    if (!automatic) this.manual = true
    this.kickdownTime = 0
    this.gear = next
    // Blip to redline before the clutch engages. Allow upshifts through any
    // intermediate gears that are still above the limiter.
    if (targetRpm >= this.spec.redline) this.rpm = this.spec.redline
    this.shifting = true
    this.shiftDuration = this.spec.shiftSeconds * (quickDown ? 0.5 : 1)
    this.shiftTime = this.shiftDuration
    this.shiftCooldown = this.shiftTime + (this.slicks ? .09 : .22)
    if (direction < 0) this.onDownshift?.(targetRpm)
    return true
  }

  get limiterCut() {
    return this.limiterPhase >= 0 && this.limiterPhase % 1 < cutFraction
  }

  updateLimiter(dt, road, spinRpm) {
    const max = this.spec.redline
    // The driven wheels can keep pushing the engine against the limiter
    // after a forced downshift, even with the accelerator fully released.
    // Allow a small road-speed dead band during a powered cut.
    const holding = this.limiterPhase >= 0
    const driven = road + spinRpm
    const powered = this.throttle > .2 && driven >= max - (holding ? 145 + .28*spinRpm : 15)
    if (this.shifting || this.handbrake > .2 || (road < max && !powered)) {
      this.limiterPhase = -1
      return
    }
    // A fuel cut can't stop the driven wheels winding up the crank on a
    // forced downshift. Let the clutch slip at the mechanical ceiling.
    if (this.manual && this.gear > 0 && this.spec.overrunRpm && road > max) {
      this.limiterPhase = 0
      this.rpm = Math.min(road, this.spec.overrunRpm)
      return
    }
    // Count cycles in physics time. Slightly uneven pickup keeps the
    // exhaust pulses and needle together at any rendering frame rate.
    const hz = 4.8 + 1.3 * this.throttle + .43 * Math.sin(2.49 * this.limiterPhase)
    this.limiterPhase = holding ? this.limiterPhase + dt * hz : 0
    // The engine unloads quickly, then takes longer to spin back up.
    // Model compliance at the clutch without forcing road speed to jump.
    const phase = this.limiterPhase % 1
    const sag = .064 + .009 * Math.sin(1.8 * Math.floor(this.limiterPhase))
    const x = this.limiterCut ? phase / cutFraction : (1 - phase) / (1 - cutFraction)
    this.rpm = max * (1 - sag * x * x * (3 - 2*x))
  }

  drivetrain(dt, accelerator, pedal, lever) {
    const s = this.spec
    if (this.parts?.disabled) {
      // Let the tires bring the wreck to rest and hold it on a slope.
      // Bypass the reverse interlock and electric assistance as well.
      this.braking = true
      this.brake = Math.max(.55, pedal)
      this.throttle = this.handbrake = this.motorForce = 0
      this.shifting = false
      this.syncMomentum = this.reverseTime = this.shiftTime = this.shiftCooldown = 0
      this.limiterPhase = -1
      this.rpm = this.parts.engine >= 1 ? 0 : s.idleRpm
      return 0
    }
    // Hold the opposite pedal at rest to change direction.
    const change = this.gear < 0 ? accelerator > 0 : pedal > 0 && !accelerator
    this.reverseTime = change && this.speed < 0.3 && !lever ? this.reverseTime + dt : 0
    if (this.reverseTime > (this.gear < 0 ? 0.06 : 0.30)) {
      this.gear = this.gear < 0 ? 1 : -1
      this.shiftTime = this.shiftCooldown = this.reverseTime = this.brake = 0
      this.syncMomentum = 0
      this.limiterPhase = -1
    }
    // A firm first bite, then a progressive squeeze. Tapping S reaches
    // partial pressure. Pedals and triggers can hold it indefinitely.
    const request = clamp(this.gear < 0 ? accelerator : pedal)
    const pressure = this.slicks ? request : request * (1 + .12 * (1 - request))
    const rate = this.slicks ? (pressure > this.brake ? 26 : 38) : (pressure > this.brake ? 17 : 24)
    this.brake = follow(this.brake, pressure, rate, dt)
    if (!request && this.brake < .005) this.brake = 0
    this.braking = request > 0 || lever > 0
    const gas = request ? 0 : this.gear < 0 ? pedal * 0.55 : accelerator
    // A lift during a quick downshift closes the throttle before the new
    // clutch engages, so residual power doesn't mask the deceleration.
    const closeRate = this.syncMomentum > 0 && this.shifting ? 48 : 24
    this.throttle = follow(this.throttle, gas, gas ? 13 : closeRate, dt)
    this.handbrake = follow(this.handbrake, lever, lever ? 22 : 10, dt)
    // Avoid an extra tick from roundoff at the end of a shift.
    this.shiftTime = this.shiftTime > dt + 1e-9 ? this.shiftTime - dt : 0
    this.shiftCooldown = Math.max(0, this.shiftCooldown - dt)
    this.shifting = this.shiftTime > 0

    if (!this.manual && this.gear > 0 && !this.shiftCooldown && !this.drifting && !lever && this.powerSlide < .1) {
      // Returning to AT while coasting must also recover from a forced downshift.
      const up = !gas ? s.redline : s.kickdownDelay ? 2600 + 3800 * gas ** 1.6 : s.redline * (.60 + .38 * gas)
      // Include rolling slip in the shift point, but don't chase a burnout.
      const shaft = this.forwardSpeed + (this.slicks?.active ? Math.min(.09 * this.speed, this.rearExcess) : 0)
      if (Math.abs(shaft) * this.rpmPerMps(this.gear) > up) this.shift(1, true)
      else if (this.gear > 1) {
        const lower = this.roadRpm(this.gear - 1)
        if (s.kickdownDelay) {
          const kick = gas > .85 && lower < 5200
          this.kickdownTime = kick ? this.kickdownTime + dt : 0
          // Keep a gap to the next upshift so light pedal input cannot
          // send the box hunting between two of the widely spaced ratios.
          if (this.kickdownTime >= s.kickdownDelay ||
              (this.roadRpm(this.gear) < 1700 + 450 * gas && lower < up - 400)) this.shift(-1, true)
        } else {
          const down = s.redline * (this.slicks
            ? .50 + Math.max(.34 * gas, .42 * request)
            : .45 + .4 * gas + .20 * request)
          if (lower < down) this.shift(-1, true)
        }
      }
    } else this.kickdownTime = 0
    // Clutch slip on launch and rev matching during a shift.
    const rpmRate = this.rpmPerMps(this.gear)
    const road = Math.abs(this.forwardSpeed) * rpmRate
    // Let the engine bog under initial clutch load, then recover as the
    // shaft catches up. Keep the GT-R's boost-building launch control.
    const takeup = s.torqueCurve ? .84 + .16*clamp(road / s.launchRpm) : 1
    const launch = this.gear === 1 ? s.launchRpm * takeup : s.idleRpm + 750
    const spinRpm = (this.slicks?.active ? this.rearExcess : this.wheelspin) * rpmRate
    const power = this.parts?.power ?? 1
    const rpm = clamp(Math.max(road + spinRpm, mix(s.idleRpm, launch, this.throttle * power)), s.idleRpm, s.redline)
    const matchRate = this.shifting ? 17 * s.shiftSeconds / this.shiftDuration : 48
    this.rpm = follow(this.rpm, rpm, matchRate, dt)
    this.updateLimiter(dt, road, spinRpm)
    // A single dry clutch interrupts drive more distinctly than a DCT.
    const interruption = this.slicks ? .21 : s.transmission === 'ISR' || s.transmission === 'MT' ? 1 : s.transmission === 'PDK' ? .46 : .75
    const clutch = 1 - interruption * Math.sin(Math.PI * this.shiftTime / this.shiftDuration)
    // Let taller gears reach the cut under load. Feather torque on pickup
    // so a low gear cannot push past its road-speed limit in a single tick.
    const pickup = this.limiterPhase >= 0 ? 75 : 15
    const driven = this.slicks?.active ? road + spinRpm : road
    // During a burn the turbine supplements the V8 in fourth. Restore
    // the normal governor on cutoff without changing the car's velocity.
    const limit = this.gear < 0 && s.reverseLimitKph ? s.reverseLimitKph :
      this.rocketBurn ? s.rocket.limitKph : s.topSpeedKph
    const cut = this.limiterCut ? 0 : clamp((s.redline - driven) / pickup) * clamp((limit - this.speed * 3.6) / .5)
    const gearing = rpmRate / RPM
    const drive = this.braking ? 0 : this.throttle * clutch * cut * (1 - this.handbrake) * (this.parts ? power : 1 - this.damage * .22)
    let powered = engineTorque(s, this.rpm) * drive * s.drivetrainEfficiency
    if (s.turboLag) {
      // Reach 90% pressure in the configured spool time. Residual pressure
      // carries through a shift but bleeds off on a closed throttle.
      const demand = this.throttle * clamp((this.rpm - 1400) / 1600)
      this.boostPressure = follow(this.boostPressure, demand, 2.3 / s.turboLag, dt)
      powered *= 1 - .38 * Math.max(0, demand - this.boostPressure)
    }
    if (s.motor?.rearReduction) {
      const { torqueNm, powerKw, assistKph, rearReduction } = s.motor
      const boost = Math.min(torqueNm * rearReduction / s.wheelRadius, powerKw * 1000 / Math.max(1, this.speed))
      const available = clamp((assistKph - this.speed * 3.6) / 10)
      this.motorForce = !this.braking && this.gear > 0
        ? boost * available * this.throttle * cut * (1 - this.handbrake) * .94 * power : 0
    }

    // Back-driving the engine must overcome pumping, friction and gearbox
    // losses. Let the clutch open near idle and during a handbrake pull.
    const rev = this.rpm / s.redline
    const drag = s.engineBrakeNm * (.2 + .22 * rev + .58 * rev * rev)
    const coupled = clamp((road - s.idleRpm) / s.idleRpm) * (1 - this.handbrake)
    let impulse = 0
    if (this.syncMomentum > 0) {
      const takeUp = clamp(1 - 2 * this.shiftTime / this.shiftDuration)
      impulse = this.syncMomentum * (1 - Math.exp(-takeUp * dt / .12))
      this.syncMomentum -= impulse
      if (this.syncMomentum < .0001) this.syncMomentum = 0
    }
    // Under power the cut briefly reverses torque before combustion
    // resumes. Above the gear's speed range keep the forced shift slipping.
    const closed = this.limiterCut && (this.rpm > s.redline || (road <= s.redline && spinRpm < 145)) ? 1 : 1 - this.throttle * power
    const overrun = this.forwardSpeed * this.gear > 0
      ? (drag * clutch + impulse / dt) * coupled * closed / s.drivetrainEfficiency
      : 0
    // A spinning wheel still pushes against loose ground as it slows
    // during a cut. Reflect the driveline inertia to the tread and add
    // the four wheels' estimated equivalent mass. Tire limits still apply.
    const rotatingMass = wheelMass + s.syncInertia * gearing * gearing
    const carry = this.limiterCut && !this.braking && !this.slicks?.active ? rotatingMass * spinDecay * this.wheelspin : 0
    return (powered - overrun) * gearing + carry
  }

  // A handbrake flick gives the driver time to pick up the throttle.
  // Renew the window through a direction change, where slip briefly
  // crosses zero. Small stick inputs alone mustn't hold the gear forever.
  updateSlide(dt, steer, throttle, brake, handbrake, grip) {
    const turn = Math.abs(steer)
    // Track a continuous first-gear pull from near rest. This lets the
    // driver steer before or after flooring it without triggering a drift
    // from a small grid correction or powering out of a slow hairpin.
    this.launching = this.gear === 1 && !this.shifting && !brake && !handbrake && throttle > .85 &&
      this.forwardSpeed >= 0 && (this.speed < 5 || this.launching)
    const launch = this.launching && this.throttle > .85 && turn > .65 && Math.sign(steer) * this.stick > .6
    if (handbrake && turn > .12 && this.forwardSpeed > 5) this.slideWindow = .55
    else this.slideWindow = Math.max(0, this.slideWindow - dt)
    // When the driver catches the slide, crossing center shouldn't cut
    // power to the rear wheels while the car is still sideways.
    const steering = turn > .08 || (!this.steeringAssist && this.drifting)
    const sustain = (launch || this.slideWindow > 0 && this.forwardSpeed > 4) &&
      !handbrake && !brake && this.gear > 0 && grip > .8 && throttle > .2 && steering
    if (sustain && (this.drifting || turn > .4)) this.slideWindow = .35
    const releaseRate = throttle && !handbrake ? 4 : 8
    this.powerSlide = follow(this.powerSlide, sustain ? 1 : 0, sustain ? 16 : releaseRate, dt)
    if (this.powerSlide < .001) this.powerSlide = 0
  }

  steer(dt, steer, u, v, traction, soft, loose, response = 1) {
    // Speed-sensitive keyboard steering. Self-alignment and yaw feedback
    // help the driver catch an oversteer slide with just two digital keys.
    const s = this.spec
    // With manual countersteering, respond quickly through the entire
    // steering travel. Only the driver's input chooses the direction.
    const returnRate = this.steeringAssist && this.drifting ? 3.2 : 12
    const direct = !this.steeringAssist && (this.drifting || this.handbrake > .02 || this.powerSlide > .01)
    // Soften key presses without reducing the available lock or slowing release.
    // A response above 1 means a wheel. Follow the driver's hands both ways.
    const wheel = response > 1
    const rate = direct ? 30 : steer || wheel ? 7.3 : returnRate
    this.stick = follow(this.stick, steer, steer || wheel ? rate * response : rate, dt)
    // Keep enough low-speed lock to steer out of the runoff. At speed,
    // let the tires exceed peak slip before the steering assist catches it.
    // Reduce the lateral acceleration target as the long-wheelbase
    // truck enters loose ground, retaining full lock at parking speed.
    const cornering = mix(12, s.looseCornering ?? 12, clamp(soft / .10)) * traction
    const speedBias = 36 - 50 * Math.min(soft, traction, .4)
    const slipAngle = .16 * soft * loose + 0.02 * this.handbrake + mix(0.034, 0.055 - this.brake * 0.008, traction)
    const lock = Math.min(s.steeringLock, Math.atan(cornering * s.wheelbase / (u * u + speedBias)) + slipAngle)
    // With assistance off, keep small inputs precise at speed and give
    // the driver the full steering range to catch a slide in either direction.
    const target = this.steeringAssist
      ? this.assistedSteering(lock, u, v, traction, soft, loose)
      : this.stick * mix(lock, s.steeringLock, Math.abs(this.stick) ** 3)
    this.steering = follow(this.steering, target, 28, dt)
    // Rear steering shortens the low-speed turning circle and tracks in
    // phase on fast bends. Ratios and the crossover are estimates.
    if (s.rearSteer) {
      const phase = mix(-1, .62, clamp((Math.abs(u) - 10) / 20))
      this.rearSteering = follow(this.rearSteering, this.steering * s.rearSteer * phase, 15, dt)
    }
  }

  assistedSteering(lock, u, v, traction, soft, loose) {
    const s = this.spec
    const beta = Math.atan2(-v, Math.max(4, u))
    // When braking unloads the rear, let the car rotate into the corner
    // before helping catch a growing slide. Leave handbrake drifts alone.
    const trail = clamp(this.brake * 3) * (1 - this.handbrake)
    const slipRange = 0.095 - this.brake * 0.035 + this.handbrake * 0.06
    // Sideslip grows when the nose rotates faster than the path (ay / u).
    // Look up to 180 ms ahead so the assist can ease off as the tires catch
    // up, instead of winding on opposite lock mid-turn and again on release.
    // Deforming ground and a still-sliding rear after a handbrake pull
    // also make the rolling path unreliable, even when peak grip is high.
    const rolling = clamp((u - 5) / 7) * clamp((traction - soft - .5) / .2)
    const slide = Math.max(this.handbrake, this.handbrakeRelief)
    const lead = .18 * rolling * (1 - trail) * clamp(1 - 4 * slide)
    const projected = beta + lead * (this.yawRate - this.ay / Math.max(u, 6))
    const assist = clamp((Math.abs(projected) - .035 - .01 * trail - .068 * loose) / slipRange) * clamp((u - 2) / 5)
    const targetRate = this.stick * (8.5 - this.brake * 3) * traction / Math.max(u, 8)
    // Heavy yaw damping on entry steers the fronts past the direction of
    // travel and can actually reverse the car's cornering force.
    const yawDamping = mix(.28 + .25 * trail, .14, this.handbrake)
    const counter = projected * (1 + .7 * trail + .5 * clamp((Math.abs(beta) - .25) / .3))
      + yawDamping * (this.yawRate - targetRate)
    // With a loose rear axle, holding lock into a slide can overwhelm
    // countersteering. Lift or unwind the wheel to restore full assistance.
    const digging = this.tireContacts[2]?.soil || this.tireContacts[3]?.soil
    const rotation = digging ? clamp((Math.abs(projected) - .11) / .16)
      * clamp(this.stick * projected * 10) * clamp(this.throttle + this.handbrake) : 0
    let target = lock * this.stick - assist * counter * (1 - .47 * rotation)
    if (this.powerSlide) {
      // Follow the front contact patch and damp *changes* of sideslip,
      // leaving the driver in control of the angle through the bend.
      const heading = Math.atan2(v + s.wheelbase * (1 - s.frontWeight) * this.yawRate, Math.max(4, u))
      // At walking speed the direction of travel is still settling.
      const pathRate = (this.ay * u - this.ax * v) / Math.max(36, this.speed ** 2) * clamp((this.speed - 4) / 6)
      // Leave enough opposite lock in reserve to catch hot rear tires.
      const hot = clamp((this.rearTemp - 95) / 50)
      const angle = (s.steeringLock - .05 - .14 * hot) * this.stick
      const slip = .085 * this.stick + .38 * (angle - beta) - .28 * (this.yawRate - pathRate)
      target = mix(target, heading + clamp(slip, -.18, .18), this.powerSlide)
    }
    return clamp(target, -s.steeringLock, s.steeringLock)
  }

  // Only one phase runs at a time. Count simulation time so a slow frame
  // cannot fire a delayed launch after braking or pausing.
  fireRocket() {
    const jet = this.spec.rocket
    if (!jet || !this.rocketReserve || this.rocketSpool || this.rocketBurn || this.rocketCooldown ||
        this.gear < 1 || this.forwardSpeed < -.5 || this.braking ||
        this.parts?.disabled || this.overturned || this.suspension.airborne) return false
    this.rocketDelay = this.rocketWarm ? jet.warmSpool : jet.spool
    this.rocketSpool = this.rocketDelay
    this.rocketDuration = Math.min(this.rocketReserve, jet.seconds)
    return true
  }

  cancelRocket() {
    if (this.rocketBurn) {
      const jet = this.spec.rocket
      const used = this.rocketDuration - this.rocketBurn
      this.rocketCooldown = Math.max(1, jet.recharge * used / jet.seconds)
      this.rocketWarm = 10
    }
    this.rocketSpool = this.rocketBurn = 0
  }

  advanceRocket(dt) {
    this.rocketWarm = Math.max(0, this.rocketWarm - dt)
    // Snap the last fractional tick at phase boundaries.
    if (this.rocketSpool) {
      this.rocketSpool -= dt
      if (this.rocketSpool <= 1e-9) {
        this.rocketSpool = 0
        this.rocketBurn = this.rocketDuration
      }
    } else if (this.rocketBurn) {
      this.rocketReserve -= Math.min(this.rocketBurn, dt)
      if (this.rocketReserve < 1e-9) this.rocketReserve = 0
      this.rocketBurn -= dt
      if (this.rocketBurn <= 1e-9) {
        this.rocketBurn = 0
        this.rocketCooldown = this.rocketReserve ? this.spec.rocket.recharge : 0
      }
    } else if (this.rocketCooldown) {
      this.rocketCooldown -= dt
      if (this.rocketCooldown <= 1e-9) this.rocketCooldown = 0
    }
  }

  // Pedals and handbrake range from 0 to 1, steering from -1 to +1.
  // grip scales dry asphalt traction, grade is rise/run along the car heading.
  step(dt, input, grip = 1, grade = 0) {
    this.stepPlanar(dt, input, grip, grade)
    this.suspension.step(dt, this)
  }

  tireGrip(i, fallback) {
    const grip = this.tireContacts[i]?.grip ?? fallback
    return this.parts ? grip * this.parts.grip(i) : grip
  }

  // TimeTrial resolves barriers and resamples the road between these steps.
  stepPlanar(dt, { throttle = 0, brake = 0, steer = 0, steerResponse = 1, handbrake = 0,
    analogSteer = false, directWheel = false }, grip = 1, grade = 0) {
    const s = this.spec
    const m = s.massKg
    const a = s.wheelbase * (1 - s.frontWeight)
    const b = s.wheelbase * s.frontWeight
    const sin = Math.sin(this.yaw)
    const cos = Math.cos(this.yaw)
    const u = this.forwardSpeed = -this.vx * sin - this.vz * cos
    const v = -this.vx * cos + this.vz * sin
    this.speed = Math.hypot(u, v)
    // Only driver input cuts a burst. Rebound and automatic crash braking
    // must leave its clock, flame and sound running.
    if ((this.rocketSpool || this.rocketBurn) && (brake || handbrake)) this.cancelRocket()
    if (this.parts) {
      this.parts.updateForces(this.speed)
      if (this.parts.disabled) throttle = handbrake = steer = 0
    }
    const engineForce = this.drivetrain(dt, +throttle, +brake, +handbrake)
    this.surfaceGrip = grip

    // Load transfer, aerodynamic loads and road condition.
    const area = 0.5 * 1.225 * s.frontalArea
    const aero = area * this.speed ** 2
    // Open active aero on a full-throttle straight and restore wing load
    // before a turn or under braking. Figures are maximum downforce.
    if (s.aeroRelief) {
      const straight = clamp(1 - Math.abs(this.ay) / 4 - Math.abs(steer))
      const open = this.braking ? 0 : straight * clamp((this.throttle - .7) / .3) * clamp((this.speed - 20) / 10)
      const flap = this.slicks ? +(open > .92 && u > 38 && !this.wetness && Math.abs(this.driftAngle) < .03) : open
      this.aeroOpen = follow(this.aeroOpen, flap, this.slicks && !flap ? 34 : 11, dt)
    }
    const fullLoad = s.downforceCoefficient * (this.slicks ? area * u * u : aero)
    this.downforce = fullLoad * (1 - this.aeroOpen * (s.aeroRelief ?? 0))
    if (this.slicks) this.frontAero = .42 * fullLoad
    const wet = clamp(this.wetness)
    const waterGrip = 1 - wet * (0.21 + 0.1 * clamp(this.speed / 70))
    const condition = this.parts ? waterGrip : waterGrip * (1 - this.damage * 0.1)
    const traction = grip * condition
    // Keep the axles separate when only the front or rear has left the road.
    const patches = this.tireContacts
    const fr = softness(patches[0]), fl = softness(patches[1])
    const rr = softness(patches[2]), rl = softness(patches[3])
    const softF = (fr + fl) / 2, softR = (rr + rl) / 2
    const soft = (softF + softR) / 2
    const fast = clamp((Math.abs(u) - 7) / 9)
    const loose = soft * fast
    this.updateSlide(dt, steer, throttle, brake, handbrake, grip)
    const spin = clamp(this.wheelspin / maxWheelspin) * clamp((1 - grip) / 0.45) * (1 - .54 * loose)
    // Keep the shared loose-surface, reverse and deliberate drift handling.
    // Re-seed wheel speeds from the road on return to the circuit.
    const circuit = this.slicks && !soft && this.gear > 0 && !this.powerSlide &&
      !this.slideWindow && this.handbrake < .001 && !this.suspension.airborne
    if (this.slicks && !circuit) this.slicks.active = false
    if (this.slicks && directWheel) {
      this.stick = steer
      this.steering = s.steeringLock * steer
    } else if (circuit) steerFormula(this, dt, steer, u, v, traction, steerResponse, analogSteer)
    else this.steer(dt, steer, u, v, traction * (1 - spinGripLoss * spin), soft, loose, steerResponse)
    const drag = (s.dragCoefficient - this.aeroOpen * (s.dragRelief ?? 0)) * aero / Math.max(this.speed, 0.1)
    if (this.suspension.airborne) {
      // Only air drag acts in XZ. Steering assist damps the rotation left
      // by a last-second correction without redirecting the flight.
      if (this.steeringAssist) this.yawRate *= Math.exp(-2.6*dt)
      this.freeWheels(dt, engineForce)
      this.integrate(dt, sin, cos, -drag * u / m, -drag * v / m, 0)
      return
    }
    if (circuit) {
      this.slicks.step(this, dt, u, v, engineForce, condition, grip, drag, grade)
      return
    }
    const weight = m * G
    const loads = this.suspension.normal
    const frontLoad = loads[0] + loads[1], rearLoad = loads[2] + loads[3]
    const frontMax = s.tireMu * condition * thermalGrip(this.frontTemp) *
      axleCapacity(loads[0], loads[1], weight * s.frontWeight, this.tireGrip(0, grip), this.tireGrip(1, grip))
    const rearMax = s.tireMu * condition * thermalGrip(this.rearTemp) *
      axleCapacity(loads[2], loads[3], weight * (1 - s.frontWeight), this.tireGrip(2, grip), this.tireGrip(3, grip))

    // Velocity of each contact patch in its own wheel frame.
    const c = Math.cos(this.steering)
    const t = Math.sin(this.steering)
    const fwd = u * c + (v + a * this.yawRate) * t
    const side = (v + a * this.yawRate) * c - u * t
    const rc = Math.cos(this.rearSteering), rt = Math.sin(this.rearSteering)
    const rearLong = u * rc + (v - b * this.yawRate) * rt
    const tail = (v - b * this.yawRate) * rc - u * rt
    const latF = lateral(side, fwd, 11.3, softF)
    const latR = lateral(tail, rearLong, 13.2, softR)
    const limitF = longitudinalLimit(frontMax, latF, .87)
    // As tread speed approaches the gear limit there is less slip speed
    // available to push the sliding rear tire forward. Reserve a little
    // more lateral grip in first to keep tight donuts from spiraling out.
    const slide = this.powerSlide
    const first = this.gear === 1 ? slide : 0
    const launch = first * clamp((10 - this.speed) / 4)
    const headroom = clamp(1 - this.roadRpm(this.gear) / s.redline)
    // The STI keeps both axles driven even in a donut. Let the rears
    // break away sooner only on a deliberate first-gear drift launch.
    const thrust = .18 + .58 * headroom - (this.gear === 1 ? .05 : 0) + (s.driftLaunchThrust ?? .16) * launch
    const limitR = mix(longitudinalLimit(rearMax, latR, .95), rearMax * thrust, slide)
    // TC cuts torque if a rear slide builds or drive demand exceeds the
    // friction circle. The transfer clutch still works with TC switched off.
    const rearSlip = Math.atan2(Math.abs(tail), Math.max(2.5, Math.abs(rearLong)))
    const cut = this.tc ? 0.79 * clamp((rearSlip - 0.115) / 0.22) * (1 - slide) : 0
    const drive = Math.sign(this.gear) * (Math.max(0, engineForce) + this.motorForce) * (1 - cut)
    // Send excess rear torque to the front up to the transfer clutch limit.
    const [minFront, maxFront] = s.frontDriveRange
    const demand = Math.abs(drive)
    const share = demand > limitF + limitR
      ? limitF / Math.max(1, limitF + limitR)
      : 1 - limitR * 0.86 / Math.max(1, demand)
    // Only combustion torque can pass through the Countach transfer clutch.
    // A [0, 0] range makes both drive and engine braking purely rear-wheel.
    const transferable = demand > 0 ? clamp(1 - this.motorForce * (1 - cut) / demand) : 1
    this.frontShare = clamp(mix(share, .12, slide), minFront * transferable, maxFront * transferable)
    // Open the transfer clutch partway on a deliberate slide, then
    // recover normal rear-biased AWD smoothly as the tires hook up.
    if (s.launchAWD) {
      const launchShare = mix(maxFront, minFront, clamp((this.speed - 5) / 12))
      this.frontShare = mix(Math.max(this.frontShare, launchShare), .12, slide)
    }
    // In a powered slide, meter the transfer clutch against the thrust
    // the rear tires can put down. Excess engine torque spins the rears
    // instead of pulling the car straight through the front axle.
    const requestedF = drive * this.frontShare
    const driveR = drive - requestedF
    const slideFwd = Math.min(drive, limitR / (1 - this.frontShare)) * this.frontShare
    const driveF = mix(requestedF, slideFwd, slide)
    const excessF = clamp((Math.abs(driveF) - limitF) / Math.max(1, frontMax * 0.65))
    const excessR = clamp((Math.abs(driveR) - limitR) / Math.max(1, rearMax * 0.65))
    this.tcActive = this.tc && demand > 100 && (cut > 0.01 || excessF > 0 || excessR > 0)
    // Excessive wheelspin trades available traction for slip speed and heat.
    // Loose grains move even under traction control. A driven tire has
    // to slip to build thrust, leaving less force available for turning.
    const load = .5 * clamp((this.throttle - .4) / .6)
    // A sharp pedal step briefly breaks the turf even from rest. Let TC
    // recover at walking pace so a car can steer out of a wall scrape.
    const stab = clamp(10 * (throttle - this.throttle))
    const grass = clamp((this.speed - 4) / 3) + stab * clamp((4 - this.speed) / 2)
    const shearF = load * (breakaway(patches[0], grass) + breakaway(patches[1], grass))
    const shearR = load * (breakaway(patches[2], grass) + breakaway(patches[3], grass))
    const spinF = Math.min(1, excessF * (1 + .65 * shearF)) * (this.tc ? .14 * softF + .23 * shearF : 1)
    const spinRLimit = this.tc ? .32 * softR + .34 * shearR : 1
    const normalSpin = Math.min(1, excessR * (1 + .8 * shearR)) * mix(spinRLimit, this.tc ? .46 : .56, slide)
    const remaining = Math.max(0, s.redline / this.rpmPerMps(this.gear) - Math.abs(u))
    const overspeed = Math.min(remaining, maxWheelspin)
    // At speed the tread still pulls through loose grains. Scale this
    // small slip by axle effort, leaving an undriven axle free to roll.
    const sandF = sandShear(patches[0]) + sandShear(patches[1])
    const sandR = sandShear(patches[2]) + sandShear(patches[3])
    const shearSpeed = load * Math.min(2, .5 + .075 * Math.abs(u))
    const creepF = sandF * shearSpeed * clamp(Math.abs(driveF) / Math.max(1, frontMax))
    const creepR = sandR * shearSpeed * clamp(Math.abs(driveR) / Math.max(1, rearMax))
    const frontTarget = Math.max(overspeed * spinF, Math.min(remaining, creepF))
    const normalRear = Math.max(overspeed * normalSpin, Math.min(remaining, creepR))
    // In first the rear axle can wind all the way up to the limiter.
    // Keep the tread turning through an ignition cut, using the same
    // slip speed for the revs, tire heating and wheel animation.
    const spinTarget = this.limiterCut ? 0 : remaining * clamp(excessR * 2)
    const rearTarget = mix(normalRear, spinTarget, first)
    const cutting = this.limiterCut && !this.braking
    const driven = mix(rearTarget, frontTarget, this.frontShare * (1 - first))
    this.wheelspin = follow(this.wheelspin, driven, cutting ? spinDecay : 16, dt)
    // Torque drops during an ignition cut. Carry each spinning axle's
    // own inertia through it, including when AWD changes its torque split.
    const carry = cutting ? Math.exp(-spinDecay * dt) : 0
    const rearSpeed = mix(normalRear, Math.min(remaining, this.wheelspin), first)
    const extraF = Math.max(frontTarget, sandF ? Math.min(remaining, this.frontExcess * carry) : 0)
    const extraR = Math.max(rearSpeed, sandR ? Math.min(remaining, this.rearExcess * carry) : 0)
    this.frontExcess = extraF
    this.rearExcess = extraR
    // Spin breaks lateral grip on launch. As the tail swings out, the
    // sideways component of the contact force grows to catch the slide.
    const spinR = mix(normalSpin, clamp(extraR / 7), launch * clamp((6 - Math.abs(tail)) / 4))

    // Caliper bias sets the requested force independently of weight transfer.
    // Slip at one end can trigger ABS without releasing the other axle.
    const brakeForce = this.brake * weight * s.brakeForceG
    const brakingScale = s.brakeMu / s.tireMu
    // At opposite lock a hard stop at the front can turn the nose even
    // further into the slide. Leave ABS room to recover lateral grip.
    const recovery = this.abs && this.drifting ? clamp((Math.abs(this.driftAngle) - .17) / .25) : 0
    const brakeF = longitudinalLimit(frontMax * brakingScale, latF, .31) * (1 - .60 * recovery)
    // With ABS, ease off the unloaded rear axle earlier during cornering.
    const rearReserve = longitudinalLimit(rearMax * brakingScale, latR, .90)
    const brakeR = this.abs ? rearReserve : longitudinalLimit(rearMax * brakingScale, latR, .55)
    // Rear-biased overrun. The transfer clutch can send up to half to the
    // front when the rear is busy cornering. Engine drag alone never
    // lights the brakes or activates the service-brake ABS.
    const coast = Math.max(0, -engineForce)
    if (coast > 0) {
      this.frontShare = clamp(Math.max(.2, 1 - .8 * rearReserve / coast), minFront, maxFront)
    }
    const coastF = Math.min(coast * this.frontShare, brakeF)
    const coastR = Math.min(coast * (1 - this.frontShare), rearReserve)
    this.engineBrakeForce = coastF + coastR
    const stopF = clamp(fwd * m / dt, -brakeForce, brakeForce) * s.brakeBias + Math.sign(fwd) * coastF
    const stopR = clamp(rearLong * m / dt, -brakeForce, brakeForce) * (1 - s.brakeBias) + Math.sign(rearLong) * coastR
    const lockF = Math.abs(stopF) > brakeF && Math.abs(fwd) > 1
    const lockR = Math.abs(stopR) > brakeR && Math.abs(rearLong) > 1
    this.frontABS = this.abs && lockF
    this.rearABS = this.abs && lockR
    this.absActive = this.frontABS || this.rearABS
    this.frontLock = follow(this.frontLock, !this.abs && lockF ? 1 : 0, 27, dt)
    this.rearLock = follow(this.rearLock, !this.abs && lockR ? 1 : 0, 27, dt)
    const fxF = clamp(driveF, -limitF, limitF) * (1 - .20 * spinF) - clamp(stopF, -brakeF, brakeF)
    const fxR = clamp(driveR, -limitR, limitR) * (1 - .20 * spinR) - clamp(stopR, -brakeR, brakeR)
    // A friction ellipse per axle. Steering and braking draw from the
    // same capacity. Releasing pressure progressively restores side force.
    const usedF = fxF * fwd < 0 ? fxF / brakingScale : fxF
    const usedR = fxR * rearLong < 0 ? fxR / brakingScale : fxR
    // A turned front tire still pushes loose material sideways as it spins.
    const frontLoss = (spinGripLoss - .15 * softF * fast) * spinF
    // Spinning rears also push gravel sideways. Keep some lateral force
    // through a powered turn, especially with traction control off.
    const rearGravel = (patches[2]?.surface === 'gravel' ? .5 : 0) + (patches[3]?.surface === 'gravel' ? .5 : 0)
    const rearLoss = (spinGripLoss - (s.gravelBite ?? .15) * rearGravel + .23 * launch) * spinR
    const fyF = latF * Math.sqrt(Math.max(0, frontMax ** 2 - usedF ** 2)) * (1 - frontLoss)
    const fyR = latR * Math.sqrt(Math.max(0, rearMax ** 2 - usedR ** 2)) * (1 - rearLoss)
    // Simulate feathering the handbrake once the rear breaks away. Straight
    // pulls still lock the wheels. Ease the assist out more slowly than the
    // lever releases so the wheels cannot briefly lock again on release.
    const corner = clamp((rearSlip - 0.04) / 0.12) * clamp((u - 3) / 6)
    this.handbrakeRelief = follow(this.handbrakeRelief, handbrake ? corner : 0, handbrake ? 16 : 2, dt)
    const rearSlide = Math.max(this.rearLock, this.handbrake)
    const relief = rearSlide > this.rearLock ? this.handbrakeRelief * (1 - this.rearLock / rearSlide) : 0
    // Friction opposes the sliding contact patch. As tread speed catches
    // up to road speed, more of the same grip budget can turn the car.
    const skid = rearLong * (1 - 0.8 * relief)
    const slideF = -frontMax * 0.78 / Math.max(Math.hypot(fwd, side), 0.16)
    const slideR = -rearMax * mix(0.78, 0.98, relief) / Math.max(Math.hypot(skid, tail), 0.16)
    const tireX = mix(fxF, fwd * slideF, this.frontLock)
    const tireY = mix(fyF, side * slideF, this.frontLock)
    const tireRX = mix(fxR, skid * slideR, rearSlide)
    const tireRY = mix(fyR, tail * slideR, rearSlide)
    const rearX = tireRX * rc - tireRY * rt
    const rearY = tireRX * rt + tireRY * rc
    const frontY = tireX * t + tireY * c
    const frontX = tireX * c - tireY * t

    this.frontUsage = Math.max(this.frontLock, Math.hypot(usedF, fyF) / Math.max(1, frontMax))
    this.rearUsage = Math.max(rearSlide, Math.hypot(usedR, fyR) / Math.max(1, rearMax))
    // Rolling tires still slow relative to the pavement as brake demand
    // approaches the peak. A lock takes the wheel all the way to zero.
    const slipRatioF = .105 * clamp(Math.abs(stopF) / Math.max(1, brakeF)) ** 2
    const slipRatioR = .105 * clamp(Math.abs(stopR) / Math.max(1, brakeR)) ** 2
    const lostF = fwd * mix(slipRatioF, 1, this.frontLock)
    const lostR = mix(rearLong * slipRatioR, skid, rearSlide)
    const slipF = extraF + Math.abs(lostF)
    const slipR = extraR + Math.abs(lostR)
    this.frontTemp = tireTemp(this.frontTemp, dt, this.speed, wet, frontLoad, tireX, tireY, side, slipF)
    this.rearTemp = tireTemp(this.rearTemp, dt, this.speed, wet, rearLoad, tireRX, tireRY, tail, slipR)

    // Sand builds up in front of the tire. Its resistance rises with
    // speed and pulls the car toward the side that entered the trap.
    const plow = .06 + .003 * Math.min(this.speed, 30)
    const right = plowFactor(patches[0], fr) + plowFactor(patches[2], rr)
    const left = plowFactor(patches[1], fl) + plowFactor(patches[3], rl)
    const firm = soft
      ? (pavedLoss(patches[0], fr) + pavedLoss(patches[1], fl) +
        pavedLoss(patches[2], rr) + pavedLoss(patches[3], rl)) / 4
      : Math.max(0, 1 - grip)
    const rolling = plow * (left + right) / 4 + (.12 + .003 * this.speed) * firm
    const dragLoad = weight * clamp(u / .9, -1, 1)
    const resistance = dragLoad * (.014 + rolling)
    const dragMoment = dragLoad * plow * (left - right) * s.trackWidth / 8
    const ax = (frontX + rearX - drag * u - resistance) / m - G * grade
    const ay = (frontY + rearY - drag * v) / m
    this.frontTread = fwd + Math.sign(drive) * extraF - lostF
    this.rearTread = rearLong + Math.sign(drive) * extraR - lostR
    this.integrate(dt, sin, cos, ax, ay, frontY * a - rearY * b + dragMoment)
    // A tight donut can have nearly zero forward speed. Require real
    // travel, wheelspin and rotation into the slide to exclude parking turns.
    const donut = this.gear === 1 && this.powerSlide > .5 && this.wheelspin > 3 &&
      this.speed > .8 && this.yawRate * this.driftAngle > .1
    this.drifting = (this.forwardSpeed > 4 || donut) && rearSlip > 0.10 &&
      Math.abs(this.driftAngle) > (this.drifting ? 0.105 : 0.145)
    const threshold = .065 * this.speed + .6
    const scrubF = Math.max(Math.abs(side), extraF + Math.abs(fwd) * this.frontLock)
    const scrubR = Math.max(Math.abs(tail), extraR + Math.abs(skid) * rearSlide)
    this.frontSlip = clamp((scrubF - threshold) / 4)
    this.rearSlip = clamp((scrubR - threshold) / 4)
    this.slip = Math.max(this.frontSlip, this.rearSlip)
  }

  freeWheels(dt, engineForce) {
    const s = this.spec
    this.frontUsage = this.rearUsage = this.engineBrakeForce = 0
    this.frontSlip = this.rearSlip = this.slip = this.frontLock = this.rearLock = 0
    this.frontABS = this.rearABS = this.absActive = this.tcActive = this.drifting = false
    this.frontExcess = this.rearExcess = 0
    // Carry signed tread speeds and the torque split from the last contact.
    const rpmRate = this.rpmPerMps(this.gear)
    const brake = this.brake * s.massKg * G * s.brakeForceG
    const limit = s.redline / rpmRate
    const direction = Math.sign(this.gear)
    const roll = (tread, share, stop) => {
      const inertia = wheelMass / 2 + share * s.syncInertia * (rpmRate / RPM) ** 2
      const drive = share * (engineForce + this.motorForce)
      const speed = tread ?? this.forwardSpeed
      const gain = clamp(drive * dt / inertia, 0, Math.max(0, limit - direction * speed))
      const next = speed + direction * gain
      const loss = (stop + Math.max(0, -drive)) * dt / inertia
      return Math.sign(next) * Math.max(0, Math.abs(next) - loss)
    }
    this.frontTread = roll(this.frontTread, this.frontShare, brake * s.brakeBias)
    this.rearTread = roll(this.rearTread, 1 - this.frontShare, brake * (1 - s.brakeBias) + this.handbrake * s.massKg * G)
    this.wheelspin = clamp(direction * this.rearTread - Math.abs(this.forwardSpeed), 0, maxWheelspin)
  }

  // Integrate forces in world coordinates and the axle moments about the CG.
  integrate(dt, sin, cos, ax, ay, moment) {
    const s = this.spec
    if (this.parts && !this.suspension.airborne) {
      const rolling = G * clamp(this.forwardSpeed / .9, -1, 1)
      ax -= rolling * this.parts.drag
      moment += rolling * s.massKg * s.trackWidth * .5 * this.parts.pull
    }
    if (this.rocketBurn) {
      // Thrust acts along the chassis independently of tire grip, gearing
      // and the engine governor. Taper near the jet limit without snapping
      // the car back to its normal top speed when the burst ends.
      const jet = s.rocket
      const taper = clamp((jet.limitKph - this.speed * 3.6) / 1.5)
      const thrust = Math.min(1, (this.rocketDuration - this.rocketBurn + dt) / jet.rise, this.rocketBurn / jet.fade)
      if (!this.suspension.airborne && !this.overturned && !this.parts?.disabled)
        ax += jet.thrust / s.massKg * taper * thrust
    }
    this.ax = follow(this.ax, ax, 13, dt)
    this.ay = follow(this.ay, ay, 13, dt)
    this.vx += (-ax * sin - ay * cos) * dt
    this.vz += (-ax * cos + ay * sin) * dt
    this.yawRate += moment / s.yawInertia * dt
    // Four shredded tires can creep down steep grades as rolling drag
    // fades near zero. Let the disabled car settle before that point.
    const stopping = this.speed < .075 || (this.speed < .5 && this.parts?.disabled)
    if (!this.suspension.airborne && stopping && (this.braking || (!this.rocketBurn && this.throttle < 0.025))) {
      this.vx = this.vz = this.yawRate = 0
    }
    if (s.rocket) this.advanceRocket(dt)
    this.x += this.vx * dt
    this.z += this.vz * dt
    this.yaw += this.yawRate * dt
    this.speed = Math.hypot(this.vx, this.vz)
    const sinYaw = Math.sin(this.yaw), cosYaw = Math.cos(this.yaw)
    this.forwardSpeed = -this.vx * sinYaw - this.vz * cosYaw
    this.frontSpin += this.frontTread * dt / (s.frontWheelRadius ?? s.wheelRadius)
    this.rearSpin += this.rearTread * dt / s.wheelRadius
    const sideways = this.vx * cosYaw - this.vz * sinYaw
    this.driftAngle = Math.atan2(sideways, Math.max(1, Math.abs(this.forwardSpeed)))
  }
}
