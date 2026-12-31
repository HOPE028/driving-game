import {MathUtils, Quaternion, Vector3} from './vendor/three.core.min.js'
import {drivingCamera} from './cameras.js'
import {Suspension} from './suspension.js'

const {lerp, smoothstep} = MathUtils
const seconds = 8

// Only the display car rolls on. The timed car, its suspension and the
// final multiplayer snapshot stay exactly where the last tick left them.
export class RaceFinish {
  constructor(game) {
    const {car, trial, world, view} = game
    this.game = game
    this.time = this.liftAt = 0
    this.start = trial.road
    this.car = Object.create(car)
    const ride = this.car.suspension = new Suspension(car.spec, car.suspension.centers)
    this.car.tireContacts = ride.contacts
    this.car.ax = this.car.ay = null // Reconstruct load transfer from the displayed path.
    this.car.frontSlip = this.car.rearSlip = this.car.slip = this.car.throttle = 0
    this.car.frontABS = this.car.rearABS = false
    this.car.drifting = false
    this.car.slicks = null
    this.car.limiterPhase = -1
    this.car.rocketBurn = this.car.rocketSpool = 0
    ride.sample(world.track, this.car, this.start)
    view.cockpit(false)
    view.exhaust?.reset()
    game.sound.fadeDrive()

    // Ease down from the actual crossing speed. Keep even the fastest
    // runs on the opening stretch, clear of Monaco's next overhead sign.
    this.power = Math.max(3, car.speed*seconds/148)
    this.travel = car.speed*seconds/this.power
    // Coast a little farther if the car would stop under the start lights.
    const gap = world.track.gantry - this.start.s
    this.extra = this.travel > gap-10 ? Math.max(0, gap+18-this.travel) : 0
    this.arm = new Vector3()
    this.aim = new Quaternion()
  }

  step(dt, width, height) {
    const {game, car, start} = this
    const {world, car:live} = game
    const {track, tires} = world
    this.time = Math.min(seconds, this.time+dt)
    const t = this.time/seconds
    const distance = this.travel*(1-(1-t)**this.power) + this.extra*smoothstep(t, 0, 1)
    const point = track.sample(start.s+distance)
    const merge = Math.min(1, distance/100)
    const lateral = start.lateral*(1-smoothstep(merge, 0, 1))
    const heading = point.yaw + Math.atan(6*start.lateral*merge*(1-merge)/100)
    car.x = point.x + point.nx*lateral
    car.z = point.z + point.nz*lateral
    const align = smoothstep(this.time, 0, 1.2)
    const yaw = heading-live.yaw
    car.yaw = live.yaw + align*Math.atan2(Math.sin(yaw), Math.cos(yaw))
    const pace = (1-t)**(this.power-1)
    car.speed = car.forwardSpeed = live.speed*pace + this.extra*6*t*(1-t)/seconds
    car.vx = -Math.sin(heading)*car.speed
    car.vz = -Math.cos(heading)*car.speed
    car.frontSpin = live.frontSpin + distance/(car.spec.frontWheelRadius ?? car.spec.wheelRadius)
    car.rearSpin = live.rearSpin + distance/car.spec.wheelRadius
    const turn = track.sample(point.s+car.spec.wheelbase).yaw - point.yaw
    car.steering = lerp(live.steering, turn, align)
    car.rearSteering = live.rearSteering*(1-align)
    car.braking = this.time > .45 && car.speed > .2
    car.rpm = lerp(car.spec.idleRpm, live.rpm, pace)
    car.downforce = live.downforce*pace*pace
    car.suspension.follow(track, car, dt)

    // Keep the trailing lens below the crossbar until the whole arm is
    // through. A very slow finisher can stop well short of the gantry.
    if (start.s+this.travel+this.extra > track.gantry && point.s < track.gantry+8)
      this.liftAt = this.time
    this.frame(width, height, point.yaw)
    if (game.multiplayer) world.rival?.update(car, 1, dt)
    if (game.sound.driving) {
      if (this.time < 4) game.sound.update(car, car.suspension.grip, false)
      else game.sound.setEnabled(false)
    }
    tires.step(car, dt, !!(car.wetness && track.streets?.spray))
    game.drawPose(car, car.suspension, dt, false, tires)
  }

  frame(width, height, heading) {
    const {game, car, arm, aim} = this
    const {camera, track} = game.world
    const narrow = width < 560 || width <= height
    camera.aspect = width/height
    const high = game.angle === 'high' || game.reducedMotion?.matches
    drivingCamera(camera, high ? 'high' : 'chase', car, game.ride, game.view.root, null, track)
    const lift = game.reducedMotion?.matches ? 0 : smoothstep(this.time-this.liftAt, 0, 3)
    const turn = heading + .44*lift
    const y = (car.suspension.frame.baseY ?? 0) + .55
    arm.set(car.x+6*Math.sin(turn), y+17, car.z+6*Math.cos(turn))
    camera.position.lerp(arm, lift)
    camera.fov = lerp(camera.fov, 48, lift)
    const compose = game.reducedMotion?.matches ? 1 : smoothstep(this.time, 0, .8)
    aim.copy(camera.quaternion)
    camera.lookAt(car.x, y, car.z)
    camera.quaternion.slerp(aim, 1-compose)

    // Frame the car in the space beside the standings, or above them on
    // a phone. Rotate the lens locally so the driving projection stays centered.
    const scale = Math.tan(camera.fov*Math.PI/360)
    if (narrow) camera.rotateX(-Math.atan(.54*scale)*compose)
    else camera.rotateY(-Math.atan(Math.min(.55, .48*camera.aspect)*scale)*compose)
    camera.updateProjectionMatrix()
  }
}
