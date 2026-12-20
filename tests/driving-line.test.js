import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Scene, Vector3} from '../vendor/three.core.min.js'
import {drivingCamera} from '../cameras.js'
import {RideMotion} from '../motion.js'
import {CARS} from '../cars.js'
import {tracks} from '../tracks.js'
import {layoutFor} from '../layout.js'
import {Vehicle} from '../physics.js'
import {TimeTrial, stepSize} from '../session.js'
import {planLine, projectedSpeed, urgency} from '../driving-line-plan.js'
import {DrivingLine} from '../driving-line.js'

const nissan = CARS.find(c => c.id === 'r35')
const porsche = CARS.find(c => c.id === 'gt3rs')
const tsukuba = layoutFor('tsukuba')
const monza = layoutFor('monza')
const indexAt = (track, s) => track.centerline.findIndex(r => r.s >= s)

test('all circuits keep car width in bounds with a continuous closed braking envelope', () => {
  const widest = CARS.reduce((a,b) => a.width>b.width ? a : b)
  for (const {id} of tracks) {
    const track = layoutFor(id)
    const {path} = planLine(track, widest, 1)
    assert.equal(path.length, track.centerline.length)
    for (let i=0; i<path.length; i++) {
      const p = path[i], q = path[(i+1)%path.length]
      const road = track.locate(p.x, p.z, i, true)
      assert.ok(Math.abs(road.lateral)+widest.width/2+.9 < road.halfWidth, id)
      assert.ok(Math.abs(p.offset-q.offset)<.6*p.distance && p.distance<5, id)
      assert.ok(p.limit>0 && Math.sqrt(p.limit)<=widest.topSpeedKph/3.6, id)
      assert.ok(p.limit<=q.limit+2*p.decel*p.distance+1e-6, id)
      assert.ok(Number.isFinite(urgency(p, 30)), id)
    }
  }
})

test('outside entry, inside apex and exit on the left hairpin and both Monza chicane turns', () => {
  const hairpin = planLine(tsukuba, nissan).path
  const at = s => hairpin[indexAt(tsukuba, s)].offset
  assert.ok(at(555)>2 && at(626)<-2 && at(696)>2)
  const chicane = planLine(monza, nissan).path
  const offset = s => chicane[indexAt(monza, s)].offset
  assert.ok(offset(716)<-2 && offset(772)>2 && offset(811)<-2 && offset(858)>2)
})

test('faster arrivals, weaker brakes and rain move the brake cue up the straight', () => {
  const dry = planLine(monza, nissan), wet = planLine(monza, nissan, 1)
  const weak = planLine(monza, {...nissan, brakeForceG:.75})
  const strong = planLine(monza, porsche)
  const onset = (plan, speed) => monza.centerline[plan.path.findIndex(p => urgency(p,speed)>.88)].s
  const brake = onset(dry, 55)
  assert.ok(brake>450 && brake<650)
  assert.ok(onset(dry, 40) > brake+60)
  assert.ok(onset(weak, 55) < brake-40)
  assert.ok(onset(wet, 55) < brake-40)
  assert.ok(onset(strong, 55) > brake+10)
  const apex = indexAt(monza, 810)
  assert.ok(wet.path[apex].limit < dry.path[apex].limit)
  assert.ok(dry.path[apex].limit < strong.path[apex].limit)
  for (const spec of CARS) {
    const plan = planLine(monza, spec)
    assert.equal(urgency(plan.path[apex], 5), 0)
    assert.equal(urgency(plan.path[apex], 30), 1)
    const p = plan.path[0]
    const speed = projectedSpeed(plan, p, plan.path[1], 35, p.distance)
    assert.ok(speed>35 && speed<36)
  }
})

test('the approach allows for a downhill grade, a crest and car-specific loose-surface tires', () => {
  const at = s => indexAt(tsukuba, s)
  const dry = planLine(tsukuba, nissan).path
  const hill = planLine({...tsukuba, centerline:tsukuba.centerline.map(p =>
    ({...p, grade:-.1, curvatureY:-.002}))}, nissan).path
  assert.ok(hill[at(110)].limit < dry[at(110)].limit)
  assert.ok(hill[at(620)].limit < dry[at(620)].limit)
  for (const [surface, grip] of [['snow',.62], ['dirt',.76]]) {
    const track = {...tsukuba, locate:()=>({surface, grip, soil:{grip}})}
    const plain = planLine(track, nissan).path
    const fitted = planLine(track, {...nissan, surfaceGrip:{[surface]:1.15}}).path
    for (const i of [at(110),at(620)]) {
      assert.ok(plain[i].limit < fitted[i].limit && fitted[i].limit < dry[i].limit)
    }
  }
})

test('brake guidance leaves distance for the simulated car to slow to the first chicane', () => {
  for (const spec of [nissan, porsche]) for (const wet of [0,1]) {
    const {path} = planLine(monza, spec, wet)
    const car = new Vehicle(spec)
    car.wetness = wet
    car.reset()
    car.speed = car.forwardSpeed = 60
    car.vz = -car.speed
    car.gear = 5
    const cue = path.findIndex(p => urgency(p, car.speed)>.9)
    const available = 760-monza.centerline[cue].s
    const target = Math.sqrt(path[indexAt(monza, 760)].limit)
    for (let i=0; i<10/stepSize && car.speed>target; i++) {
      car.step(stepSize, {brake:1})
    }
    assert.ok(car.speed<=target && -car.z<available)
  }
})

test('one reusable road strip spans the lap seam and hides when guidance is inappropriate', () => {
  const track = layoutFor('eifel'), scene = new Scene()
  const car = new Vehicle(nissan), trial = new TimeTrial(car, track)
  const line = new DrivingLine({world:{scene,track}, car})
  const {mesh} = line, {geometry} = mesh, {position, guidance} = geometry.attributes
  assert.ok(line.matches({world:{track}, car}))
  assert.ok(!line.matches({world:{track:tsukuba}, car}))
  assert.ok(!line.matches({world:{track}, car:{spec:nissan, wetness:1}}))
  assert.ok(!line.matches({world:{track}, car:new Vehicle(porsche)}))
  const place = (s, speed) => {
    const p = track.sample(s)
    car.reset(p.x, p.z, p.yaw)
    car.speed = car.forwardSpeed = speed
    trial.road = track.locate(p.x, p.z)
    line.update(trial, false)
  }
  place(-15, 65)
  assert.ok(mesh.visible && mesh.material.depthTest && !mesh.material.depthWrite)
  const full = geometry.drawRange.count
  const version = position.version
  assert.deepEqual(position.updateRanges,[{start:0,count:(full/3+2)*3}])
  position.clearUpdateRanges()
  for (let i=2; i<=full/3; i+=2) {
    assert.ok(guidance.getY(i)>guidance.getY(i-2))
    assert.ok(Math.abs(position.getZ(i)-position.getZ(i-2))<5)
  }
  line.update(trial, true)
  assert.ok(geometry.drawRange.count<full && geometry.drawRange.count>0)
  assert.equal(position.version,version)
  assert.deepEqual(guidance.updateRanges,[{start:0,count:(geometry.drawRange.count/3+2)*4}])
  place(4000, 30)
  assert.ok(position.version>version)
  assert.ok(Math.abs(position.getY(0)-track.centerline[trial.road.index].baseY)<.04)
  const short = geometry.drawRange.count, prev = position.version
  place(4000, 70)
  assert.ok(geometry.drawRange.count>short && position.version>prev)
  assert.deepEqual(position.updateRanges,[{start:0,count:(geometry.drawRange.count/3+2)*3}])
  for (const change of [{wrong:true}, {raceFinished:true}, {road:{...trial.road,lateral:20}}]) {
    line.update({...trial, ...change}, false)
    assert.equal(mesh.visible,false)
  }
  car.gear = -1
  line.update(trial, false)
  assert.equal(mesh.visible,false)
  place(45, 60)
  assert.ok(mesh.visible && geometry.attributes.position===position)
  line.dispose()
  assert.equal(scene.children.length,0)
})

test('guidance stays visible across both packed stages and hides on paved circuit runoff', () => {
  for (const id of ['mesa', 'kelo', 'tsukuba']) {
    const track = layoutFor(id), car = new Vehicle(nissan)
    const trial = new TimeTrial(car, track)
    const line = new DrivingLine({world:{scene:new Scene(), track}, car})
    for (const x of [-8, 8]) {
      car.reset(x, -50)
      trial.road = track.locate(x, -50)
      line.update(trial, false)
      assert.equal(line.mesh.visible, id !== 'tsukuba')
    }
    line.dispose()
  }
})

test('the visible approach changes from green to braking in every driving camera at phone and desktop sizes', () => {
  const car = new Vehicle(nissan), trial = new TimeTrial(car, tsukuba)
  const line = new DrivingLine({world:{scene:new Scene(), track:tsukuba}, car})
  const {geometry} = line.mesh, {position, guidance} = geometry.attributes
  const camera = new PerspectiveCamera(), ride = new RideMotion()
  car.reset(0, -125)
  trial.road = tsukuba.locate(car.x, car.z)
  car.speed = car.forwardSpeed = 35
  line.update(trial, true)
  // One approach should contain all four guidance levels in order.
  const levels = [0,.4,.68,1]
  for (let i=0; i<=geometry.drawRange.count/3 && levels.length; i+=2) {
    if (Math.abs(guidance.getZ(i)-levels[0])<.1) levels.shift()
  }
  assert.deepEqual(levels, [])
  const center = new Vector3()
  for (const [width,height] of [[844,390],[1280,720]]) {
    camera.aspect = width/height
    for (const [angle,blend] of [['chase',0],['chase',1],['cockpit',0],['hood',0],['high',0],['high',1]]) {
      // Exercise both the fixed lens and the widest Fun chase projection.
      ride.speedBlend = blend
      for (const speed of [12,48]) {
        car.speed = car.forwardSpeed = speed
        line.update(trial, height<400)
        drivingCamera(camera, angle, car, ride)
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        let visible = 0
        for (let k=0; k<=geometry.drawRange.count/3; k+=2) {
          center.fromBufferAttribute(position,k)
          const distance = car.z-center.z
          if (distance<12 || distance>36) continue
          center.project(camera)
          assert.ok(Math.abs(center.x)<1 && Math.abs(center.y)<1 && Math.abs(center.z)<1, angle)
          assert.equal(guidance.getW(k),1)
          assert.equal(guidance.getZ(k),speed===12 ? 0 : 1)
          visible++
        }
        assert.ok(visible>8)
      }
    }
  }
  line.dispose()
})

test('live line updates cannot change a flying lap or shared race simulation', () => {
  for (const duel of [false,true]) {
    const track = tsukuba
    const trials = [0,1].map(() => new TimeTrial(new Vehicle(nissan), track))
    for (const t of trials) duel ? t.reset(true, 2) : t.startFlyingLap()
    const contacts = trials.map(t => t.car.onVehicleContact)
    const line = new DrivingLine({world:{scene:new Scene(),track}, car:trials[0].car})
    for (let i=0; i<600; i++) {
      for (const t of trials) t.step({throttle:1, steer:i>455?-.25:0})
      if (i%2===0) line.update(trials[0], false)
    }
    const state = (t,i) => {
      // The contact callback closes over its own trial. Check it against
      // that driver's original handler, then compare all simulation data.
      const {onVehicleContact,...car} = t.car
      assert.equal(onVehicleContact, contacts[i])
      return [car, t.road, t.distance, t.elapsed, t.lap, t.ticks, t.raceElapsed,
        t.frames, t.telemetry, t.worldInvalidReason]
    }
    const [withLine,withoutLine] = trials.map(state)
    assert.deepEqual(withLine, withoutLine)
    line.dispose()
  }
})
