import { tireGrip } from './stage-surfaces.js'

// Hub order throughout physics and the renderer is FR, FL, RR, RL.
// The model origin is between the axles. Weight distribution changes the
// force lever arms in physics.js, not the points where the tires touch.
const G = 9.81
const limit = (x, max) => Math.max(-max, Math.min(max, x))

function footprint(spec) {
  const x = spec.trackWidth / 2, z = spec.wheelbase / 2
  return [{across:x, along:z}, {across:-x, along:z},
          {across:x, along:-z}, {across:-x, along:-z}]
}

// Estimated front, rear and roll frequencies (Hz) and damping ratio.
// The rear rate is higher to settle the second hit over a crest. Roll
// includes bar stiffness, which doesn't resist parallel wheel travel.
const tuning = {
  r35:       [1.72, 1.82, 1.94, .56],
  countach:  [1.76, 1.91, 2.01, .54],
  aventador: [1.87, 2.03, 2.17, .58],
  laferrari: [1.93, 2.05, 2.23, .57],
  gt3rs:     [2.09, 2.23, 2.43, .61],
  s13:       [1.88, 2.06, 2.16, .57],
  sti:       [1.64, 1.78, 1.91, .57],
  raptor:    [1.42, 1.54, 1.73, .54],
  batmobile: [1.93, 1.88, 2.13, .58],
  f1:        [4.65, 4.88, 5.13, .65],
}

// Mass-normalized spring. Positive displacement means compression. Return
// the force per kg transmitted by the spring and damper, including the
// transient reaction as the driver releases the brakes or changes sides.
class Spring {
  constructor(hz, damping) {
    const omega = 2*Math.PI*hz
    this.rate = omega * omega
    this.damping = 2 * damping * omega
    this.reset()
  }

  reset() {
    this.position = this.velocity = 0
  }

  step(dt, force) {
    const x = this.position, v = this.velocity
    const stop = Math.max(0, Math.abs(x) - .034)
    const reaction = this.rate * (x + Math.sign(x)*85*stop*stop) +
      this.damping * (v*x < 0 ? 1.12 : 1) * v
    this.velocity += (force - reaction) * dt
    this.position += this.velocity * dt
    if (Math.abs(force) + Math.abs(this.velocity) + Math.abs(this.position) < 1e-6) this.reset()
    return reaction
  }
}

export class Suspension {
  constructor(spec, centers = footprint(spec)) {
    this.spec = spec
    this.centers = centers
    this.frontWidth = centers[0].across - centers[1].across
    this.rearWidth = centers[2].across - centers[3].across
    this.base = centers[0].along - centers[2].along
    this.reach = Math.max(...centers.map(p => Math.hypot(p.along,p.across))) + .25
    const [front, rear, roll, damping] = tuning[spec.id] ?? tuning.r35
    this.front = new Spring(front, damping)
    this.rear = new Spring(rear, damping)
    this.bar = new Spring(roll, damping)
    this.bumpRate = this.bar.rate*2
    this.bumpDamping = 2*(damping+.06)*Math.sqrt(this.bumpRate)
    this.contacts = Array(4)
    this.footprints = new Float64Array(8)
    this.kerbPulse = new Float64Array(4)
    this.roadInput = new Float64Array(4)
    this.support = new Float64Array(4)
    this.velocity = new Float64Array(4)
    this.load = new Float64Array(4)
    this.normal = new Float64Array(4)
    this.flex = new Float64Array(4)
    this.hub = new Float64Array(4)
    this.travel = new Float64Array(4)
    this.reset()
  }

  reset() {
    this.front.reset()
    this.rear.reset()
    this.bar.reset()
    this.contacts.fill(null)
    this.footprints.fill(NaN)
    this.kerbPulse.fill(0)
    this.kerbStrike=null
    this.roadInput.fill(0)
    this.support.fill(0)
    this.velocity.fill(0)
    this.load.fill(1)
    this.flex.fill(0)
    this.hub.fill(0)
    this.travel.fill(0)
    const {massKg,frontWeight} = this.spec
    this.normal.fill(.5*massKg*G*frontWeight,0,2)
    this.normal.fill(.5*massKg*G*(1-frontWeight),2)
    this.grip = 1
    this.heave = this.pitch = this.roll = this.kerbLoad = 0
    this.moving = false
    this.lastSpeed = null
    this.followAx = this.followAy = 0
    this.road = null
    this.vertical = 0
    this.airborne = false
    this.clearance = this.gradeOffset = this.vy = 0
    this.crashPitch = this.crashRoll = 0
  }

  // Wheels, chassis and mounted cameras move as one in flight. Keep the
  // actual road underneath for shadows, landing checks and wheel effects.
  get frame() {
    const road = this.road
    return this.clearance > 0
      ? {...road, baseY:(road?.baseY??0)+this.clearance, grade:(road?.grade??0)+this.gradeOffset}
      : road
  }

  jump(jumps, road, along, dt) {
    const previous = this.road
    // Use the same fixed wing area for live cars and saved paths, which
    // have no history of the active aero setting.
    const {frontalArea,downforceCoefficient,massKg} = this.spec
    const fall = G + .5*1.225*frontalArea*downforceCoefficient*along*along/massKg
    if (dt && this.airborne) {
      // Integrate in world height, independent of the slope below the car.
      this.clearance += previous.baseY-road.baseY + dt*(this.vy-.5*fall*dt)
      this.vy -= fall*dt
      if (this.clearance <= 0) {
        // The tires absorb the closing speed relative to the landing slope.
        // Feed a bounded compression impulse into the existing dampers.
        const hit = Math.min(1.45, .25*Math.max(0,road.grade*along-this.vy))
        this.front.velocity += hit
        this.rear.velocity += hit
        this.clearance = this.vy = 0
      }
    } else {
      this.clearance = this.vy = 0
      for (const {start,end,radius} of jumps) {
        // The ground falls away when v²/R exceeds downward acceleration.
        // Only the component along the straight counts, in either direction.
        if (along*along <= fall*radius) continue
        const [s,y,percent] = along>0 ? start : end
        const t = (road.s-s)/along
        if (t <= 0) continue
        // Live cars must actually cross the lip. Replays, saved ghosts
        // and remote cars can appear mid-jump, so reconstruct their arc
        // from the displayed speed and distance along the straight.
        if (dt !== undefined && (!previous || (previous.s-s)*along > 0)) continue
        const launch = along*percent/100
        const gap = y+t*(launch-.5*fall*t)-road.baseY
        if (gap <= 0) continue
        this.clearance = gap
        this.vy = launch-fall*t
        break
      }
    }
    this.airborne = this.clearance > 0
    this.gradeOffset = 0
    if (this.airborne) {
      // Point along the flight path, easing back onto the landing slope.
      // Limit the angle close to the ground so neither axle cuts through.
      const closing = road.grade*along-this.vy
      const align = this.clearance/(this.clearance + .25*Math.max(0,closing))
      if (Math.abs(along)>1) this.gradeOffset = limit(-closing*align/along,this.clearance/this.reach)
      this.vertical = -G
    }
  }

  sample(track, pose, road = track.locate(pose.x,pose.z,this.road?.index), dt) {
    // Only speed along the road contributes to crest unloading or dip
    // compression. Use heading as a fallback for poses without a velocity.
    this.vertical = 0
    if (road.curvatureY || track.jumps) {
      const along = pose.vx == null || pose.vz == null
        ? (pose.speed ?? 0)*(road.nx*Math.cos(pose.yaw) - road.nz*Math.sin(pose.yaw))
        : pose.vx*road.nz - pose.vz*road.nx
      this.vertical = Math.max(-.32*G,Math.min(.38*G,road.curvatureY*along*along))
      // Once struck, the impact solver owns the trajectory through landing.
      if (track.jumps && !pose.body) this.jump(track.jumps,road,along,dt)
      // A rolling start has no previous spring tick to supply the tire loads.
      if (!this.road) {
        const {massKg,frontWeight} = this.spec
        const half = .5*massKg*(G+this.vertical)
        this.normal.fill(half*frontWeight,0,2)
        this.normal.fill(half*(1-frontWeight),2)
      }
    }
    this.road = road
    this.kerbLoad = 0
    this.kerbStrike=null
    const city=track.id==='gotham'
    const clear = !!road.soil || !road.nearKerb && road.halfWidth - Math.abs(road.lateral) > this.reach
    // Stage wheels share one material all the way to the wall. Omit baseY
    // so effects project each wheel onto the local tangent.
    const line = road.soil
      ? { surface: road.surface, soil: road.soil, grip: tireGrip(this.spec, road),
          height: 0, grade: road.grade, nx: road.nx, nz: road.nz }
      : null
    const s = Math.sin(pose.yaw), c = Math.cos(pose.yaw)
    const rolling = this.airborne ? 0 : Math.min(1, (pose.speed ?? 0)/6)
    const props = track.tour?.props
    this.grip = 0
    for (let i = 0; i < 4; i++) {
      const {across,along} = this.centers[i]
      const x = pose.x + c*across - s*along, z = pose.z - s*across - c*along
      let patch = clear ? line : track.locate(x,z,road.index,true)
      if(city)patch=this.crossKerb(track,road,patch,x,z,i,dt)
      this.contacts[i] = patch
      if (patch?.surface === 'kerb') this.kerbLoad += .25
      else if(city)this.kerbLoad+=this.kerbPulse[i]*.25
      this.grip += (patch?.grip ?? road.grip) * .25
      // Small pavement undulations in world metres. A following rear tire
      // meets the same bump. Leave the modeled kerb profile exact and keep
      // grit out of ground heights used by contact shadows and skid marks.
      const amplitude = patch?.soil ? patch.soil.roughness : patch?.surface === 'gravel' ? .014 : patch?.surface === 'grass' ? .010 :
        patch?.surface === 'kerb' ? 0 : .0035
      this.roadInput[i] = (patch?.height ?? 0) + rolling*amplitude*(
        .6*Math.sin(.43*x + .71*z) + .4*Math.sin(1.31*x - 1.07*z))
      if (props?.rubble?.size) this.roadInput[i] += props.bump(x,z,patch?.baseY??pose.groundY)
    }
  }

  // The body can clear a whole kerbstone between two physics ticks.
  // Sweep just the tyre whose surface changed, never all four wheels
  // down the length of a street. Low entrances and raised stones use
  // the same profile as the rendered pavement.
  crossKerb(track,road,patch,x,z,i,dt){
    const previous=this.contacts[i],j=i*2,points=this.footprints
    const dx=x-points[j],dz=z-points[j+1]
    points[j]=x
    points[j+1]=z
    const travel=dx*dx+dz*dz
    if(!dt||this.airborne||!Number.isFinite(travel)||travel>4){
      this.kerbPulse[i]=0
      return patch
    }
    this.kerbPulse[i]=Math.max(0,this.kerbPulse[i]-dt*11)
    if(previous?.kerb||this.kerbPulse[i])return patch
    if(!patch?.kerb&&patch&&patch.surface!==(previous?.surface??'asphalt')&&travel>.14**2){
      const steps=Math.ceil(Math.sqrt(travel)/.14)
      for(let n=1;n<steps;n++){
        const sample=track.locate(x-dx*n/steps,z-dz*n/steps,road.index,true)
        if(sample.kerb){patch=sample;break}
      }
    }
    if(!patch?.kerb)return patch
    const speed=Math.abs(patch.nx*dx+patch.nz*dz)/dt
    if(speed<.43)return patch
    const impact=Math.min(1.32,patch.kerb/.105)*Math.min(1,speed/10)
    this.kerbPulse[i]=1
    this.velocity[i]+=Math.min(1.2,1.08*impact)
    if(!this.kerbStrike||this.kerbStrike.speed<impact*11){
      const {across,along}=this.centers[i]
      this.kerbStrike={across,along,speed:impact*11,nx:patch.nx,nz:patch.nz}
    }
    return patch
  }

  // Resolve inertial loads in axle bounce and body roll, superimposed on
  // the four individual road inputs. The geometric share goes straight to
  // the tires. The remainder acts through the springs, so a reversal takes
  // time and a loaded axle can overshoot on release.
  step(dt, pose) {
    const {massKg,frontWeight,cgHeight,wheelbase,trackWidth} = this.spec
    const frontMass = massKg*frontWeight, rearMass = massKg-frontMass
    const transfer = -massKg*(pose?.ax ?? this.followAx)*cgHeight/wheelbase
    const down = this.airborne ? 0 : pose?.downforce ?? 0
    // Opening the F1 rear flap unloads the rear axle only.
    const frontAero = Math.min(down, pose?.frontAero ?? .42*down)
    const direct = .40*transfer
    // Split vertical inertia the same way as brake dive. It reaches the
    // tires once through these reactions, separately from aerodynamic load.
    const gravity = G + .40*this.vertical
    const f = this.front.step(dt, (transfer-direct + frontAero)/frontMass + .60*this.vertical)
    const r = this.rear.step(dt, (direct-transfer + (down-frontAero))/rearMass + .60*this.vertical)
    const front = Math.max(0,frontMass*(gravity+f) + direct)
    const rear = Math.max(0,rearMass*(gravity+r) - direct)
    // Positive lateral acceleration loads the right tires in a left turn.
    const across = 2*(pose?.ay ?? this.followAy)*cgHeight/trackWidth
    const lateral = .24*across + this.bar.step(dt, .76*across)
    const y = this.support, v = this.velocity
    this.moving = Math.abs(this.front.velocity)+Math.abs(this.rear.velocity)+Math.abs(this.bar.velocity) > 1e-5
    for (let i = 0; i < 4; i++) {
      const ground = this.roadInput[i]
      const acceleration = this.bumpRate*(ground-y[i]) - this.bumpDamping*v[i]
      v[i] += acceleration*dt
      y[i] += v[i]*dt
      // Only the short bump impulse is limited. The tire can still
      // completely unload under combined braking and cornering.
      this.load[i] = 1 + limit(acceleration/G,.28)
      if (Math.abs(y[i]-ground) + Math.abs(v[i]) < 1e-5) {
        y[i] = ground
        v[i] = 0
        this.load[i] = 1
      } else this.moving = true
    }

    // A rigid chassis can't twist with the road. The part left over after
    // fitting a plane to the four supports loads opposite diagonal tires.
    // Limit each split to the axle total if the inside tire unloads.
    const diagonal = (y[0]-y[1]-y[2]+y[3])*massKg*this.bar.rate/8
    const frontSplit = limit(frontMass*lateral + diagonal, front)
    const rearSplit = limit(rearMass*lateral - diagonal, rear)
    const n = this.normal
    n[0] = .5*(front+frontSplit)*this.load[0]
    n[1] = .5*(front-frontSplit)*this.load[1]
    n[2] = .5*(rear+rearSplit)*this.load[2]
    n[3] = .5*(rear-rearSplit)*this.load[3]
    if (this.airborne) n.fill(0)

    // Independent tire sidewalls deflect under normal force. The hub
    // follows the road even while the chassis is still rebounding.
    const flex = this.flex
    for (let i = 0; i < 4; i++) {
      const staticLoad = .5*G*(i<2 ? frontMass : rearMass)
      const target = limit((staticLoad - n[i])/310000, .011)
      flex[i] += (target-flex[i])*Math.min(1,dt*48)
      if (Math.abs(flex[i]-target) < 1e-8) flex[i] = target
      this.hub[i] = this.roadInput[i] + flex[i]
    }

    const fr = this.lift(0), fl = this.lift(1), rr = this.lift(2), rl = this.lift(3)
    // The GLBs face +Z before the model's half turn. Positive pitch is
    // nose down, positive roll raises the driver's left.
    this.roll = .5*((fl-fr)/this.frontWidth + (rl-rr)/this.rearWidth) +
      (2*this.bar.position + .5*(flex[1]-flex[0]+flex[3]-flex[2]))/trackWidth
    const nose = this.axleHeight(0, (fr+fl+flex[0]+flex[1])/2 - this.front.position)
    const tail = this.axleHeight(2, (rr+rl+flex[2]+flex[3])/2 - this.rear.position)
    this.heave = (nose+tail)/2
    this.pitch = (tail-nose)/this.base
    for (let i = 0; i < 4; i++) {
      const {across,along} = this.centers[i]
      this.travel[i] = this.hub[i] - (this.heave - this.pitch*along - this.roll*across)
    }
  }

  // Pitch, roll and the road can all compress the same corner. Once the
  // first bump rubber engages at 39 mm, progressively take up the last
  // 14 mm by lifting the sprung axle, keeping both tires on the surface.
  axleHeight(i, height) {
    const right = this.hub[i] + this.roll*this.centers[i].across
    const left = this.hub[i+1] + this.roll*this.centers[i+1].across
    const excess = Math.max(right,left) - height - .039
    return excess > 0 ? height + excess*excess/(.014+excess) : height
  }

  lift(i) {
    const ground = this.roadInput[i]
    return ground + limit(this.support[i]-ground,.043)
  }

  // Rivals and ghosts reconstruct the ride from their displayed position.
  // Limit substeps after a stall and leave their network timing untouched.
  follow(track, pose, dt) {
    this.sample(track,pose)
    // Nearby rivals send speed and heading but no accelerations. Bound
    // corrections from network interpolation and wrap the heading delta.
    if (pose.speed != null && pose.ax == null && dt > 0) {
      if (this.lastSpeed != null && dt <= .1) {
        const smoothing = 1-Math.exp(-13*dt)
        const ax = (pose.speed-this.lastSpeed)/dt
        const ay = pose.speed*Math.sin(pose.yaw-this.lastYaw)/dt
        this.followAx += (limit(ax,16)-this.followAx)*smoothing
        this.followAy += (limit(ay,17)-this.followAy)*smoothing
      } else this.followAx = this.followAy = 0
      this.lastSpeed = pose.speed
      this.lastYaw = pose.yaw
    }
    const span = Math.min(dt,.1)
    const steps = Math.ceil(span*120)
    for (let i = 0; i < steps; i++) this.step(span/steps,pose)
  }
}
