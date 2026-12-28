import test from 'node:test'
import assert from 'node:assert/strict'
import {FogExp2, Group, PerspectiveCamera, Scene, Vector3} from '../vendor/three.core.min.js'
import {RaceIntro, introSeconds} from '../race-intro.js'
import {drivingCamera} from '../cameras.js'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {RideMotion} from '../motion.js'
import {TimeTrial} from '../session.js'
import {layoutFor} from '../layout.js'
import {tracks} from '../tracks.js'

function setup(id, spec=CARS[0], angle='chase', grid=false) {
  const track = layoutFor(id), car = new Vehicle(spec), trial = new TimeTrial(car,track)
  if (grid) {
    trial.reset(true)
    car.reset(-3.42,29.35)
    trial.road = track.locate(car.x,car.z)
  } else trial.startFlyingLap()
  const world = {
    track, camera:new PerspectiveCamera(75,1,.12,1150), scene:new Scene(),
    weather:{flyover:{value:0}}, rear:{invalidate(){}}
  }
  world.scene.fog = new FogExp2(0,.002)
  const ride = new RideMotion()
  ride.followYaw = car.yaw
  return {
    world, car, trial, ride, angle, cockpit:angle==='cockpit',
    view:{root:new Group(), cockpit(on){this.inside=on}},
    drawPose(c){
      this.view.root.position.set(c.x,(c.suspension.road?.baseY ?? 0)+.003,c.z)
      this.view.root.rotation.set(0,c.yaw,0,'YXZ')
    },
    render(){},
    sound:{intro(dive){this.dive=dive}, update(){}}
  }
}

test('all course outlines stay inside the aerial shot and above the title on resize', () => {
  const point = new Vector3()
  for (const {id} of tracks) {
    const game = setup(id), intro = new RaceIntro(game)
    intro.draw(3.5,1)
    for (const aspect of [.5,.75,4/3,16/9,2.4,3.56]) {
      intro.draw(0,aspect)
      intro.camera.updateMatrixWorld()
      for (const p of game.world.track.centerline) {
        point.set(p.x,p.baseY ?? 0,p.z).project(intro.camera)
        assert.ok(Math.abs(point.x)<.94 && point.y<.86 && point.y>-.64 && Math.abs(point.z)<1,
          id+' at aspect '+aspect)
      }
    }
    assert.equal(game.world.weather.flyover.value,0)
    assert.equal(game.world.scene.fog.density,.002)
    intro.dispose()
  }
})

test('the flyover reuses the driving camera for refraction and restores the road lens after a failed draw', () => {
  const game = setup('tsukuba')
  const camera = game.world.camera
  const intro = new RaceIntro(game)
  const far = camera.far
  game.render = lens => {
    assert.equal(lens, camera)
    assert.equal(lens.near, intro.camera.near)
    assert.ok(lens.position.equals(intro.camera.position))
    throw Error('draw interrupted')
  }
  assert.throws(() => intro.draw(1, 1.6), /draw interrupted/)
  assert.equal(camera.far, far)
  assert.ok(camera.near < 1)
  assert.ok(camera.position.distanceTo(intro.camera.position) > 100)
  assert.equal(game.world.weather.flyover.value, 0)
  assert.equal(game.world.scene.fog.density, .002)
  intro.dispose()
})

test('the dive moves only the display car and reaches the selected camera before the countdown', () => {
  for (const spec of CARS) for (const angle of ['chase','high','cockpit','hood']) {
    const game = setup('monaco',spec,angle)
    const {car,trial,ride,view,world} = game
    const intro = new RaceIntro(game)
    assert.ok(introSeconds+trial.countdown<=10)
    const start = [car.x,car.z,car.yaw,car.speed,trial.countdown,trial.ticks]
    intro.draw(5.6,1.6)
    assert.equal(view.inside,false)
    assert.ok(Math.hypot(intro.pose.car.x-car.x,intro.pose.car.z-car.z)>5)
    assert.ok(intro.pose.car.speed>0 && intro.pose.car.speed<car.speed)
    intro.draw(introSeconds-5.6,1.6)
    assert.deepEqual([car.x,car.z,car.yaw,car.speed,trial.countdown,trial.ticks],start)
    const expected = new PerspectiveCamera(75,1.6)
    drivingCamera(expected,angle,car,ride,view.root,null,world.track)
    const actual = intro.camera
    assert.ok(expected.position.distanceTo(actual.position)<.01,spec.id+' '+angle)
    assert.ok(expected.quaternion.angleTo(actual.quaternion)<.001)
    assert.equal(actual.near,expected.near)
    assert.equal(actual.fov,expected.fov)
    assert.equal(view.inside,game.cockpit)
    intro.dispose()
  }
})

test('AI grid car rolls to a stop in its own slot without starting the field', () => {
  const game = setup('bahrain',CARS[0],'chase',true)
  const intro = new RaceIntro(game), {car,trial} = game
  intro.draw(5.2,1.7)
  assert.ok(intro.pose.car.speed>0 && intro.pose.car.z>car.z)
  intro.draw(introSeconds-5.2,1.7)
  assert.equal(intro.pose.car.z,car.z)
  assert.equal(intro.pose.car.x,car.x)
  assert.equal(intro.pose.car.speed,0)
  assert.equal(trial.running,false)
  intro.dispose()
})

test('changing time of day and skipping mid-reveal restores the cockpit, scene and audio', () => {
  const game = setup('eifel',CARS[0],'cockpit')
  const intro = new RaceIntro(game), {scene} = game.world
  intro.draw(1,1)
  scene.userData.night = true
  intro.configure()
  intro.draw(.1,1)
  assert.equal(scene.children.length,1)
  assert.equal(intro.night,true)
  assert.equal(game.sound.dive,0)
  intro.dispose()
  assert.equal(scene.children.length,0)
  assert.equal(game.sound.dive,null)
  assert.equal(game.view.inside,true)
})
