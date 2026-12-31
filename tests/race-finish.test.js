import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Vector3} from '../vendor/three.core.min.js'
import {RaceFinish} from '../race-finish.js'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {RideMotion} from '../motion.js'
import {TimeTrial} from '../session.js'
import {layoutFor} from '../layout.js'
import {tracks} from '../tracks.js'

function setup(id) {
  const track = layoutFor(id), car = new Vehicle(CARS.find(c => c.id === 'laferrari'))
  return {
    car, trial:new TimeTrial(car,track,null,null,1), ride:new RideMotion(), angle:'cockpit',
    world:{track, camera:new PerspectiveCamera(), tires:{step(){}}},
    sound:{fadeDrive(){}},
    view:{cockpit(on){this.inside=on}},
    drawPose(pose){this.drawn=pose}
  }
}

// Run the actual last physics tick, slightly off the centreline.
function cross({trial,car}, speed) {
  car.reset(1.5,.05)
  car.speed=car.forwardSpeed=speed
  car.vz=-speed
  trial.road=trial.track.locate(car.x,car.z)
  trial.distance=trial.road.s
  trial.ticks=9000
  trial.step({throttle:1})
  assert.ok(trial.raceFinished)
}

test('the display car rolls along each course while the timing and vehicle stay at the line', () => {
  for (const {id} of tracks) {
    const game = setup(id), {trial,car,world:{track}} = game
    cross(game,95) // Reach the first bend in Monaco.
    const snapshot = () => JSON.stringify([trial.lap,trial.raceElapsed,trial.raceDistance,trial.raceInvalid,trial.road,car])
    const result = snapshot(), shot = new RaceFinish(game)
    let speed = car.speed, station = trial.road.s
    for (let i=0; i<120; i++) {
      shot.step(.1,1280,720)
      const pose = game.drawn, road = track.locate(pose.x,pose.z)
      assert.ok(road.s >= station && Math.abs(road.lateral) < road.halfWidth,id)
      assert.ok(pose.speed >= 0 && pose.speed <= speed,id)
      if (!i) assert.ok(road.s > station+8 && pose.speed > .85*speed,id)
      const distance = road.s-trial.road.s
      assert.ok(Math.abs((pose.frontSpin-car.frontSpin)*car.spec.frontWheelRadius-distance) < .02,id)
      assert.ok(Math.abs((pose.rearSpin-car.rearSpin)*car.spec.wheelRadius-distance) < .02,id)
      assert.ok(Math.cos(pose.yaw-track.sample(road.s).yaw) > .99,id)
      assert.equal(pose.suspension.road.baseY,road.baseY,id)
      speed=pose.speed
      station=road.s
    }
    assert.equal(speed,0,id)
    assert.equal(snapshot(),result,id)
  }
})

test('the camera clears the lights and frames the car beside or above the results on resize', () => {
  const game = setup('monza'), {camera,track} = game.world
  cross(game,40)
  const shot = new RaceFinish(game)
  shot.frame(1280,720,game.car.yaw)
  assert.equal(game.view.inside,false)
  for (let i=0; i<60; i++) {
    shot.step(.1,1280,720)
    if (-game.drawn.z < track.gantry) assert.ok(camera.position.y < 5)
  }
  assert.ok(camera.position.y > 10)
  for (const [w,h] of [[1280,720],[390,844]]) {
    shot.step(0,w,h)
    camera.updateMatrixWorld()
    const {x,y,z} = new Vector3(game.drawn.x,.5,game.drawn.z).project(camera)
    assert.ok(Math.abs(x)<.85 && Math.abs(y)<.85 && Math.abs(z)<1)
    assert.ok(w>h ? x<-.15 : y>.3)
  }
})

test('a slow finish clears the gantry and winds down the engine without changing the result', () => {
  const game = setup('monza')
  cross(game,20) // The unadjusted stopping point would be under the lights.
  const {trial, car, world} = game
  const elapsed = trial.raceElapsed
  const speeds = []
  game.sound = {
    driving:true,
    fadeDrive(){this.fading=true},
    update(pose){speeds.push(pose.speed)},
    setEnabled(on){this.driving=on}
  }
  const shot = new RaceFinish(game)
  for (let i=0; i<80; i++) shot.step(.1,1280,720)
  assert.ok(game.sound.fading && !game.sound.driving)
  assert.ok(speeds.length > 1 && speeds[0] <= car.speed && speeds.at(-1) < speeds[0])
  assert.ok(game.drawn.suspension.road.s > world.track.gantry+8)
  assert.ok(world.camera.position.y > 10)
  assert.equal(trial.raceElapsed,elapsed)
})

test('a rematch starts its own coast at the new speed and respects reduced motion', () => {
  const game = setup('tsukuba')
  cross(game,50)
  new RaceFinish(game).step(5,1280,720)
  game.trial.reset(true,1,true)
  game.multiplayer=true
  game.reducedMotion={matches:true}
  cross(game,20)
  const rematch = new RaceFinish(game)
  rematch.step(.1,1280,720)
  assert.ok(game.drawn.speed>17 && Math.abs(game.drawn.z-game.car.z+2)<.2)
  rematch.step(6,1280,720)
  assert.ok(game.world.camera.position.y<6)
  assert.equal(game.angle,'cockpit')
})
