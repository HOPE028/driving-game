// World-space tire debris. Advance on the same 120 Hz clock as the car,
// independently of the number of times the scene is drawn (mirrors, rain).
export const capacity = 1280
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
    this.emitting = new Array(4)
    this.reset()
  }

  reset() {
    this.count = this.time = 0
    this.clouds.fill(0)
    this.grains.fill(0)
    this.emitting.fill(null)
  }

  step(car, dt) {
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
      if (p.kind === 'grain') {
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

    const c = Math.cos(car.yaw), s = Math.sin(car.yaw)
    const pace = clamp(car.speed / 43)
    const speed = Math.min(45, car.speed)
    const spin = Math.min(12, car.wheelspin)
    const wet = car.wetness
    for (let i = 0; i < 4; i++) {
      const front = i < 2, side = i%2 ? -1 : 1
      const surface = car.tireContacts[i]?.surface
      const dirt = surface === 'gravel', grass = surface === 'grass'
      const slip = front ? car.frontSlip : Math.max(car.rearSlip, car.drifting ? .48 : 0)
      const scrub = clamp((slip - .23) / .77)
      const kind = wet ? 'mist' : dirt ? 'sand' : grass ? 'grass' : 'smoke'
      // At walking pace the tread still kicks up a thin line of dust.
      const rolling = dirt ? clamp((speed - .7)/6) : clamp((speed - 2)/10)
      const strength = kind === 'smoke' ? scrub * clamp((car.speed-2)/6) :
        rolling * (.55 + .32*pace + .25*scrub)
      if (strength <= 0) {
        this.emitting[i] = null
        this.clouds[i] = this.grains[i] = 0
        continue
      }

      const {across, along} = car.suspension.centers[i]
      const dx = c*across - s*along, dz = -s*across - c*along
      const vx = car.vx + car.yawRate*dz, vz = car.vz - car.yawRate*dx
      const road = car.tireContacts[i] ?? car.suspension.road
      const base = tireBase(car, i, dx, dz)
      if (this.emitting[i] !== kind) {
        this.emitting[i] = kind
        this.clouds[i] = 1 + Math.random()*.45
        this.grains[i] = dirt ? 1 : 0
      }
      // Fractional emission per wheel avoids a synchronized string of
      // dots and preserves the rate across slow frames and mixed surfaces.
      const rate = Math.min(42, 8 + 1.35*speed) * (.6 + .4*strength)
      this.clouds[i] += dt * rate * (grass || (wet && front) ? .52 : 1)
      if (dirt) this.grains[i] += dt * Math.min(155, 7*speed + 5*spin) * (wet ? .42 : 1)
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
          const throwSpeed = Math.sign(car.forwardSpeed)*(.85 + Math.random()*(speed*.36 + spin*.62))
          const fan = out + 2.4*random()
          p.vx = s*throwSpeed + c*fan
          p.vz = c*throwSpeed - s*fan
          p.vy = .7 + Math.random()*(1.65 + pace*1.3 + spin*.08)
          p.life = .73 + .16*random()
          p.size = .013 + .032*Math.random()**2
          p.alpha = .91
        } else {
          const smoke = kind === 'smoke'
          const carry = (smoke ? .32 : .18) + .12*random()
          p.vx = vx*carry + c*out
          p.vz = vz*carry - s*out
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
            smoke ? 3.5 + .6*random() : 1.66 + 2*pace + .44*random()
          p.size = (1 + .28*random()) * (wet || grass ? .78 : dirt ? .76 + 1.1*pace + .48*burst : 1)
          p.alpha = strength * (wet ? .39 : grass ? .28 : dirt ? (front ? .46 : .82) : .55)
        }
      }
    }
  }
}
