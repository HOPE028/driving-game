import {MathUtils, PerspectiveCamera, Vector3} from './vendor/three.core.min.js'
import {drivingCamera} from './cameras.js'
import {RenderPose} from './motion.js'
import {lightBank, raceIntroLights} from './race-intro-lights.js'

const {smoothstep, lerp} = MathUtils
const revealSeconds = 3.5, diveSeconds = 3.25
export const introSeconds = revealSeconds + diveSeconds
const aerialFov = 42

// Find a heading that fills the screen without turning the camera more
// than a quarter turn on the way down. Refit only on a viewport change.
function frameCourse(track, aspect, heading) {
  let best
  for (let i = -12; i <= 12; i++) {
    const yaw = heading + i * Math.PI / 24
    const c = Math.cos(yaw), s = Math.sin(yaw)
    let left = Infinity, right = -Infinity, front = Infinity, back = -Infinity
    let low = Infinity, high = -Infinity
    for (const p of track.centerline) {
      const u = p.x*c - p.z*s, v = p.x*s + p.z*c, y = p.baseY ?? 0
      left = Math.min(left, u)
      right = Math.max(right, u)
      front = Math.min(front, v)
      back = Math.max(back, v)
      low = Math.min(low, y)
      high = Math.max(high, y)
    }
    const height = Math.max((right-left)/(.82*aspect), (back-front)/.63)
    const distance = height / (2*Math.tan(aerialFov*Math.PI/360)) + (high-low)/2
    const cost = distance * (1 + .004*Math.abs(i))
    if (!best || cost < best.cost) {
      // Leave the lower edge clear for the circuit name and skip control.
      const u = (left+right)/2, v = (front+back)/2 + .055*distance
      best = {aspect, yaw, distance, cost, center:new Vector3(u*c+v*s, (low+high)/2, v*c-u*s)}
    }
  }
  return best
}

// Only the rendered pose travels. Finish with exactly the position, wheel
// phase and speed of the real flying start or stopped AI grid slot.
function approach(game, pose, dive) {
  const {trial, world, car:live} = game
  pose.sample(live, game.ride, 1)
  const {car, ride} = pose
  let remaining
  if (trial.duel) {
    remaining = 6*(1-dive*dive)**2
    car.z += remaining
    car.speed = 24*dive*(1-dive*dive)/diveSeconds
    car.braking = dive > .63 && dive < .98
  } else {
    remaining = live.speed*diveSeconds*(1-dive*dive)/2
    const p = world.track.sample(trial.road.s-remaining)
    car.x = p.x
    car.z = p.z
    car.yaw = ride.followYaw = Math.atan2(-p.nz, p.nx)
    car.suspension.road = world.track.locate(p.x, p.z)
    car.speed = live.speed*dive
  }
  car.forwardSpeed = car.speed
  car.frontSpin = -remaining/(car.spec.frontWheelRadius ?? car.spec.wheelRadius)
  car.rearSpin = -remaining/car.spec.wheelRadius
}

export class RaceIntro {
  constructor(game) {
    this.game = game
    this.time = this.bank = 0
    this.pose = new RenderPose(game.car, game.ride)
    this.aim = new Vector3()
    this.camera = new PerspectiveCamera()
    this.roadView = new PerspectiveCamera()
    this.cockpit = false
    this.configure()
    game.sound.intro(0)
  }

  configure() {
    const {world, view} = this.game
    view.cockpit(this.cockpit)
    const night = !!world.scene.userData.night
    if (this.night !== night) {
      this.lights?.dispose()
      this.lights = raceIntroLights(world)
      this.night = night
    }
  }

  // The shot starts almost vertical. Interpolate distance in log space
  // so even Eifelring has a full second at car scale before the handoff.
  fly(reveal, dive, aspect) {
    const {game, camera, aim, pose:{car, ride}} = this
    const {world, angle} = game
    // Keep shadows, crowd detail and the road probes near the car as
    // they follow the previous frame's regular camera position.
    const destination = world.camera
    if (this.frame?.aspect !== aspect) this.frame = frameCourse(world.track, aspect, game.car.yaw)
    const {center, yaw, distance} = this.frame
    const from = distance*(1+.065*(1-reveal))
    const range = from*(8/from)**smoothstep(dive, 0, .81)
    const bearing = yaw + .065*(reveal-.5)
    const delta = Math.atan2(Math.sin(bearing-car.yaw), Math.cos(bearing-car.yaw))
    const heading = car.yaw + delta*(1-smoothstep(dive, .02, .55)) + .18*Math.sin(Math.PI*dive)
    const pitch = lerp(1.37, .29, smoothstep(dive, .29, .8))
    const reach = range*Math.cos(pitch)
    aim.set(car.x, (car.suspension.road?.baseY ?? 0)+.65, car.z)
    aim.lerp(center, range/from*(1-smoothstep(dive, 0, .52)))
    camera.position.set(reach*Math.sin(heading), range*Math.sin(pitch), reach*Math.cos(heading)).add(aim)
    camera.lookAt(aim)
    camera.aspect = destination.aspect = aspect
    camera.fov = lerp(aerialFov, 64, smoothstep(dive, .08, .66))
    camera.far = Math.max(world.camera.far, range*2.4)
    camera.near = Math.max(.115, range*.08)

    // Mounted cameras first catch up behind the car, then glide forward
    // above the roof. Use the fitted eye point and lens for the last frames.
    const mounted = angle === 'cockpit' || angle === 'hood'
    const catchUp = smoothstep(dive, .6, mounted ? .8 : .97)
    const mount = mounted ? smoothstep(dive, .8, .985) : 0
    drivingCamera(destination, mounted ? 'chase' : angle, car, ride, game.view.root, null, world.track)
    camera.position.lerp(destination.position, catchUp)
    camera.quaternion.slerp(destination.quaternion, catchUp)
    camera.fov = lerp(camera.fov, destination.fov, catchUp)
    camera.near = lerp(camera.near, destination.near, catchUp)
    if (mount > 0) {
      drivingCamera(destination, angle, car, ride, game.view.root, null, world.track)
      camera.position.lerp(destination.position, mount)
      camera.position.y += .55*Math.sin(Math.PI*mount)
      camera.quaternion.slerp(destination.quaternion, mount)
      camera.fov = lerp(camera.fov, destination.fov, mount)
      camera.near = lerp(camera.near, destination.near, mount)
    }
    camera.updateProjectionMatrix()
  }

  draw(dt, aspect) {
    this.time += dt
    const reveal = Math.min(1, this.time/revealSeconds)
    const dive = this.dive = Math.max(0, (this.time-revealSeconds)/diveSeconds)
    const {game, camera, pose:{car, ride}} = this
    const {world, sound} = game
    dt = Math.min(dt, .25)
    const bank = lightBank(reveal)
    this.lights.update(reveal, dive)
    sound.intro(dive, bank > this.bank)
    this.bank = bank
    const cockpit = game.cockpit && dive >= .93
    if (cockpit !== this.cockpit) game.view.cockpit(this.cockpit = cockpit)
    approach(game, this.pose, dive)
    sound.update(car, car.surfaceGrip, cockpit)
    world.rival?.update(car, 1, dt)
    game.drawPose(car, ride, dt, cockpit)
    this.fly(reveal, dive, aspect)

    // Only the aerial lens needs a longer sightline. Restore the road
    // settings before updating the car's reflections and mirrors again.
    const {fog} = world.scene, density = fog.density
    const {flyover} = world.weather
    flyover.value = 1-smoothstep(dive, .47, .65)
    const altitude = camera.position.y-this.aim.y
    fog.density = Math.min(density, .24/Math.max(1, altitude))
    // Three caches a full-size refraction target for every camera that
    // renders the STI. Borrow the warmed driving camera for the draw so
    // a fresh flyover on every restart never needs another target.
    this.roadView.copy(world.camera, false)
    try {
      world.camera.copy(camera, false)
      game.render(world.camera)
    } finally {
      world.camera.copy(this.roadView, false)
      flyover.value = 0
      fog.density = density
    }
  }

  dispose() {
    this.lights.dispose()
    this.game.sound.intro(null)
    this.game.view.cockpit(this.game.cockpit)
    this.game.world.rear.invalidate()
  }
}
