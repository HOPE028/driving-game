import {damageStage,rearEngine} from './crash-damage.js'

// World-space tire debris. Advance on the same 120 Hz clock as the car,
// independently of the number of times the scene is drawn (mirrors, rain).
export const capacity = 1280
const maxSpin = 12 // m/s of excess tread speed for full spray
const clamp = x => Math.max(0, Math.min(1, x))
const random = () => 2*Math.random() - 1

// Center asphalt can skip individual tire contacts. In that case extend
// the road tangent at the car to the wheel. Raised kerbs are separate.
export function tireBase(car, i, dx, dz) {
  const road = car.suspension.road
  return car.tireContacts[i]?.baseY ??
    (road?.grade ? road.baseY + road.grade*(road.nz*dx - road.nx*dz) : road?.baseY ?? 0)
}

export class TirePlume {
  constructor() {
    this.particles = Array.from({length:capacity}, () => ({}))
    this.clouds = new Float32Array(4)
    this.grains = new Float32Array(4)
    this.sparks = new Float32Array(4)
    this.smoke = new Float32Array(4)
    this.emitting = new Array(4)
    this.reset()
  }

  reset() {
    this.count = this.time = this.vapor = 0
    this.frontSpin = this.rearSpin = null
    this.clouds.fill(0)
    this.grains.fill(0)
    this.sparks.fill(0)
    this.smoke.fill(0)
    this.emitting.fill(null)
  }

  // Use the same pooled particles as tire smoke. Steam vents where the
  // engine sits, rising at rest and trailing the car as it pulls away.
  engineSmoke(car, dt) {
    const heat = car.parts?.engine ?? 0
    if (!damageStage(heat)) {
      this.vapor = 0
      return
    }
    const {spec, suspension} = car, road = suspension.road
    const c = Math.cos(car.yaw), s = Math.sin(car.yaw)
    const z = spec.length * (rearEngine(spec) ? .27 : -.34)
    this.vapor += dt * (4 + 20*heat)
    while (this.vapor >= 1) {
      this.vapor--
      if (this.count === capacity) continue
      const p = this.particles[this.count++]
      const x = .13*spec.width*random()
      p.x = car.x + c*x + s*z
      p.z = car.z - s*x + c*z
      p.gx = road?.grade ? road.grade*road.nz : 0
      p.gz = road?.grade ? -road.grade*road.nx : 0
      p.baseY = (road?.baseY ?? 0) + p.gx*(p.x-car.x) + p.gz*(p.z-car.z)
      p.y = spec.height*.61 + suspension.clearance
      p.vx = car.vx*.65 + .35*random()
      p.vz = car.vz*.65 + .35*random()
      p.vy = .8 + .4*random()
      p.kind = damageStage(heat)>=2 ? 'engine' : 'steam'
      p.age = 0
      p.phase = this.time*6
      p.angle = Math.PI*random()
      p.shade = random()
      p.spin = 1.7*random()
      p.drag = 1.6
      p.lift = 1.1
      p.life = .95 + heat + .25*random()
      p.size = .32 + .27*heat + .1*random()
      p.alpha = .14 + .45*heat
    }
  }

  // A bare rim skips along hard ground. Fire the streaks out past the
  // wheel arch and trail the contact patch, even when backing up.
  scrape(car, i, dt, dx, dz, vx, vz, c, s) {
    const speed = Math.hypot(vx, vz)
    if (speed < 2) return
    const road = car.tireContacts[i] ?? car.suspension.road
    const side = i%2 ? -1 : 1
    this.sparks[i] += dt * Math.min(105, 6*speed)
    while (this.sparks[i] >= 1) {
      this.sparks[i]--
      if (this.count === capacity) continue
      const p = this.particles[this.count++]
      const out = side * (3.1 + 2.1*random())
      const behind = dt*Math.random()
      p.kind = 'spark'
      p.x = car.x + dx - vx*behind
      p.z = car.z + dz - vz*behind
      p.gx = road?.grade ? road.grade*road.nz : 0
      p.gz = road?.grade ? -road.grade*road.nx : 0
      p.baseY = tireBase(car,i,dx,dz) - (vx*p.gx + vz*p.gz)*behind
      p.y = .04 + (car.tireContacts[i]?.height ?? 0)
      p.carVX = car.vx
      p.carVZ = car.vz
      p.vx = c*out - .14*vx
      p.vz = -s*out - .14*vz
      p.vy = 1.45 + 1.1*random()
      p.age = 0
      p.life = .24 + .1*random()
      p.size = .023 + .009*random()
      p.shade = random()
      p.alpha = 1
    }
  }

  step(car, dt, streetSpray = false) {
    if (dt <= 0) return
    this.time += dt
    // The youngest part of the wake moves with the car. Once the air
    // entrained by the tires slows, the plume follows the crosswind.
    const wind = .68 + .25*Math.sin(this.time*.78)
    for (let i = this.count - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.age += dt
      if (p.age >= p.life) {
        this.particles[i] = this.particles[--this.count]
        this.particles[this.count] = p
        continue
      }
      if (p.kind === 'grain' || p.kind === 'spark') {
        p.vy -= 9.81*dt
        p.vx *= 1 - dt*.82
        p.vz *= 1 - dt*.82
        if (p.y + p.vy*dt < .012) {
          p.vy *= -.28
          p.vx *= .53
          p.vz *= .53
          p.y = .012
          p.life = Math.min(p.life, p.age + .18)
        }
      } else {
        // Nearby puffs roll together, with different rates of dispersion
        // and lift for hot rubber smoke, fine dust and cool water mist.
        const phase = p.phase + p.age*p.spin
        const drag = dt*p.drag
        p.vx += drag*(wind + .74*Math.cos(phase) - p.vx)
        p.vz += drag*(.28 + .64*Math.sin(phase) - p.vz)
        p.vy += drag*(p.lift + .23*Math.sin(phase*1.6) - p.vy)
      }
      p.x += p.vx*dt
      // A particle only travels a few metres. Carry its launch plane
      // with it so grain bounce stays local without more road lookups.
      p.baseY += (p.gx*p.vx + p.gz*p.vz)*dt
      p.y = Math.max(.012, p.y + p.vy*dt)
      p.z += p.vz*dt
    }

    if (car.parts) this.engineSmoke(car, dt)
    // Wet street circuits have their own spray renderer. Blown tires
    // can still scrape the pavement underneath the water.
    if (streetSpray && !car.parts?.tires?.includes(1)) return

    // The animated axle angles integrate signed tread travel. Sample on
    // every tick, including on asphalt and in the air, so landing or
    // crossing a verge never turns accumulated rotation into a burst.
    const {frontSpin, rearSpin, spec} = car
    const reset = this.frontSpin === null || (frontSpin === 0 && rearSpin === 0)
    const frontTread = reset ? 0 : (frontSpin - this.frontSpin) * (spec.frontWheelRadius ?? spec.wheelRadius) / dt
    const rearTread = reset ? 0 : (rearSpin - this.rearSpin) * spec.wheelRadius / dt
    this.frontSpin = frontSpin
    this.rearSpin = rearSpin

    const c = Math.cos(car.yaw), s = Math.sin(car.yaw)
    const speed = Math.min(45, car.speed)
    const wet = car.wetness
    for (let i = 0; i < 4; i++) {
      const front = i < 2, side = i%2 ? -1 : 1
      const surface = car.tireContacts[i]?.surface
      const stage = surface === 'dirt' || surface === 'snow'
      const dirt = surface === 'gravel' || surface === 'dirt', grass = surface === 'grass'
      const loose = dirt || surface === 'snow'
      const slip = car.slicks?.active ? car.slicks.slip[i] : front ? car.frontSlip : car.rearSlip
      const kind = wet ? 'mist' : stage ? surface : dirt ? 'sand' : grass ? 'grass' : 'smoke'
      const smoke = kind === 'smoke'
      // Null patches are common on clear asphalt. Normal force tells us
      // whether the individual tire is actually touching the ground.
      const grounded = car.suspension.normal[i] > 0
      const {across, along} = car.suspension.centers[i]
      const dx = c*across - s*along, dz = -s*across - c*along
      const vx = car.vx + car.yawRate*dz, vz = car.vz - car.yawRate*dx
      const damage = car.parts?.tires[i] ?? 0
      if (damage >= 1 && grounded && !loose && !grass)
        this.scrape(car,i,dt,dx,dz,vx,vz,c,s)
      if (streetSpray) continue
      let spin = 0, backX = 0, backZ = 0
      if (loose) {
        // Only tread moving faster than the rolling contact adds spray.
        // A locked tire still plows gravel, and reversing flips the fan.
        const tread = front ? frontTread : rearTread
        const heading = car.yaw + (front ? car.steering : car.rearSteering)
        const x = Math.sin(heading), z = Math.cos(heading)
        const rolling = -vx*x - vz*z
        spin = Math.min(maxSpin, Math.max(0, Math.abs(tread) - Math.abs(rolling)))
        const direction = Math.sign(spin ? tread : rolling)
        backX = direction*x
        backZ = direction*z
      }
      // Wheelspin flings grit readily. Keep the slower-moving dust lower
      // and thinner until the car builds a wake to carry it away.
      const spraySpeed = Math.min(45, speed + .8*spin)
      const pace = clamp(spraySpeed / 43)
      let strength
      if (smoke) {
        // Rear slip can saturate early in a powered slide. Sideslip
        // separates a shallow slide from a full drift even then.
        const slide = front || car.slicks?.active ? 1 : .3 + .7*clamp((Math.abs(car.driftAngle) - .09)/.4)
        // Damaged rubber scrubs even while driving straight. The wisps
        // follow this wheel's current condition without adding any wear.
        const scrub = damageStage(damage) ? .48*damage*clamp((speed-2)/10) : 0
        const target = Math.max(scrub, clamp((slip - .15)/.85) * slide * clamp((speed - 1)/5))
        const current = this.smoke[i]
        const response = 1 - Math.exp(-dt*(target > current ? 5 : 9))
        strength = this.smoke[i] = grounded && speed > 1 ? current + (target - current)*response : 0
      } else {
        this.smoke[i] = 0
        const rolling = loose ? clamp((spraySpeed - .7)/(6 + .75*spin)) : clamp((speed - 2)/10)
        // A spinning tread digs into sand even without a moving wake.
        // Ignore one tick of braking lag between wheel and body speeds.
        const churn = dirt && spin > .1 ? Math.sqrt(spin/maxSpin) : 0
        strength = clamp(Math.max(rolling, churn) * (.55 + .32*pace + .25*clamp((slip - .23)/.77)))
      }
      if (!grounded || strength <= (smoke ? .02 : 0)) {
        this.emitting[i] = null
        this.clouds[i] = this.grains[i] = 0
        continue
      }

      const road = car.tireContacts[i] ?? car.suspension.road
      const base = tireBase(car, i, dx, dz)
      if (this.emitting[i] !== kind) {
        this.emitting[i] = kind
        this.clouds[i] = (smoke ? 0 : 1) + Math.random()*.45
        this.grains[i] = dirt ? 1 : 0
      }
      // Fractional emission per wheel avoids a synchronized string of
      // dots and preserves the rate across slow frames and mixed surfaces.
      const rate = smoke ? (20 + 18*pace)*Math.sqrt(strength) :
        Math.min(42, 8 + 1.35*spraySpeed) * (.6 + .4*strength)
      // Compacted stages shed less material than circuit sand traps.
      const spray = stage ? .48 : 1
      this.clouds[i] += dt * rate * spray * (grass || (wet && front) ? .52 : 1)
      if (dirt) this.grains[i] += dt * Math.min(155, 7*speed + 9*spin) * (wet ? .42 : 1) * (stage ? .32*spray : 1)
      else this.grains[i] = 0
      while (this.clouds[i] >= 1 || this.grains[i] >= 1) {
        const grain = this.grains[i] >= 1
        if (grain) this.grains[i]--
        else this.clouds[i]--
        if (this.count === capacity) continue
        const p = this.particles[this.count++]
        const behind = dt*Math.random(), width = .12*random()
        p.x = car.x + dx + c*width - vx*behind
        p.z = car.z + dz - s*width - vz*behind
        p.gx = road?.grade ? road.grade*road.nz : 0
        p.gz = road?.grade ? -road.grade*road.nx : 0
        p.baseY = base + p.gx*(c*width - vx*behind) - p.gz*(s*width + vz*behind)
        p.y = (grain ? .055 : .13) + (car.tireContacts[i]?.height ?? 0)
        p.kind = grain ? 'grain' : kind
        p.age = 0
        p.phase = this.time*5 + side*1.7 + .5*random()
        p.angle = Math.PI*random()
        p.spin = side*(1.7 + 1.05*random())
        p.shade = random()
        const out = side*(1.35 + (dirt ? 3.6 : 2)*pace + 1.3*random() + Math.sin(p.phase))
        if (grain) {
          // Loose grains leave the tread in a low rearward fan. The
          // heaviest travel ballistically, then skip and settle.
          const throwSpeed = .85 + Math.random()*(speed*.36 + spin*.62)
          const fan = out + 2.4*random()
          p.vx = backX*throwSpeed + c*fan
          p.vz = backZ*throwSpeed - s*fan
          p.vy = .7 + Math.random()*(1.65 + pace*1.3 + spin*.08)
          p.life = .73 + .16*random()
          p.size = .013 + .032*Math.random()**2
          p.alpha = .91
        } else {
          const carry = (smoke ? .32 : .18) + .12*random()
          p.vx = vx*carry + c*out + backX*spin*.48
          p.vz = vz*carry - s*out + backZ*spin*.48
          // Stagger the billows. At speed the bow wave lifts the sand
          // sharply, then drag takes over so it hangs behind the car.
          const swell = Math.sin(p.phase + i*2.2)
          const burst = kind === 'sand' ? pace*pace : 0
          p.vy = dirt ? 1.1 + 4.6*pace + 4*burst + .88*swell + random() :
            (1.6 + pace*1.8 + random()) * (grass ? .48 : 1)
          p.drag = 2.1 + 1.24*burst + .65*random()
          p.vx += c*side*4*burst
          p.vz -= s*side*4*burst
          p.lift = smoke ? .63 : dirt && !wet ? .08 + .32*swell : -.24
          p.life = wet ? .92 + .18*random() : grass ? 1.3 + .26*random() :
            smoke ? 1.4 + 2.1*strength + .6*random() : 1.66 + 2*pace + .44*random()
          p.size = (1 + .28*random()) * (wet || grass ? .78 : dirt ? .76 + 1.1*pace + .48*burst : .66 + .34*strength)
          p.alpha = strength * spray * (wet ? .39 : grass ? .28 : dirt ? (front ? .46 : .82) : .55)
        }
      }
    }
  }
}
