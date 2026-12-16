import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { runoffGrip } from '../layout.js'
import { Vehicle, engineTorque } from '../physics.js'

const spec = CARS.find(car => car.id === 'r35')
const dt = 1 / 120
const gas = { throttle: 1 }
const kph = car => car.speed * 3.6

function drive(car, seconds, input, grip = 1, grade = 0) {
  for (let tick = 0; tick < Math.round(seconds / dt); tick++) car.step(dt, input, grip, grade)
}

function launch(targetKph, model = spec) {
  const car = new Vehicle(model)
  for (let tick = 0; tick < 40 / dt && kph(car) < targetKph; tick++) car.step(dt, gas)
  assert.ok(kph(car) >= targetKph)
  return car
}

test('the torque curve meets both rated peaks', () => {
  assert.equal(engineTorque(spec, 3600), 652)
  assert.equal(engineTorque(spec, 5600), 652)
  const powerW = rpm => engineTorque(spec, rpm) * rpm * Math.PI / 30
  assert.equal(Math.round(powerW(6800) / 745.7), 600)
  for (let rpm = spec.idleRpm; rpm <= spec.redline; rpm += 10) {
    assert.ok(powerW(rpm) <= spec.horsepower * 745.7 + 0.01)
  }
})

test('the GR6 shifts through all forward ratios and reaches its estimated top speed', () => {
  assert.deepEqual(spec.gearRatios, [4.056, 2.301, 1.595, 1.248, 1.001, 0.796])
  assert.equal(spec.finalDrive, 3.7)
  assert.equal(spec.reverseRatio, 3.383)
  const car = new Vehicle(spec)
  const gears = new Set()
  let sixtyMph, quarterMile
  for (let i = 1; i <= 40 / dt; i++) {
    car.step(dt, gas)
    gears.add(car.gear)
    assert.ok(car.rpm <= spec.redline)
    assert.ok(car.frontShare >= 0 && car.frontShare <= 0.5)
    if (!sixtyMph && car.speed >= 26.8224) sixtyMph = i * dt
    if (!quarterMile && -car.z >= 402.336) quarterMile = i * dt
  }
  assert.deepEqual([...gears], [1, 2, 3, 4, 5, 6])
  assert.ok(sixtyMph > 2.9 && sixtyMph < 3.5)
  assert.ok(quarterMile > 10.9 && quarterMile < 11.9)
  assert.ok(Math.abs(kph(car) - spec.topSpeedKph) < 2)
  assert.equal(car.x, 0)
})

test('manual upshifts take time, drop revs and can return to automatic', () => {
  const car = new Vehicle(spec)
  car.toggleManual()
  drive(car, 3, gas)
  assert.equal(car.gear, 1)
  assert.ok(kph(car) > 61 && kph(car) < 63)
  assert.equal(car.shift(1), true)
  assert.equal(car.shifting, true)
  assert.equal(car.shift(1), false)
  drive(car, 0.2, gas)
  assert.equal(car.shifting, false)
  assert.ok(car.rpm < 5000)
  assert.equal(car.gear, 2)
  car.toggleManual()
  drive(car, 2.5, gas)
  assert.equal(car.gear, 3)
})

test('rapid downshifts interrupt an automatic upshift and stop at first gear', () => {
  const car = launch(156)
  assert.equal(car.gear, 4)
  assert.equal(car.shifting, true)
  const speed = car.speed
  for (const gear of [3, 2, 1]) {
    assert.equal(car.shift(-1), true)
    assert.equal(car.manual, true)
    assert.equal(car.gear, gear)
    assert.equal(car.speed, speed)
    if (gear <= 2) assert.equal(car.rpm, spec.redline)
  }
  assert.equal(car.shift(-1), false)
  assert.equal(car.gear, 1)
  drive(car, spec.shiftSeconds / 2, gas)
  assert.equal(car.shifting, false)
  drive(car, 0.5, gas)
  assert.equal(car.gear, 1)
  assert.ok(car.limiterPhase >= 0 && car.rpm <= spec.redline)
  assert.ok(car.speed < speed && car.speed > speed - 1)
  assert.equal(car.damage, 0)
})

test('a forced downshift bounces off redline with no throttle until road speed catches up', () => {
  const car = launch(130)
  car.shift(-1)
  assert.equal(car.rpm, spec.redline)
  let cuts = 0, trough = Infinity, peak = 0
  for (let i = 0; i < 2 / dt; i++) {
    const before = car.limiterCut
    car.step(dt, {})
    if (car.limiterCut && !before) cuts++
    if (i > 30) {
      assert.ok(car.throttle < .01 && car.rpm <= spec.redline)
      trough = Math.min(trough, car.rpm)
      peak = Math.max(peak, car.rpm)
    }
  }
  assert.ok(cuts >= 8 && cuts <= 11)
  assert.ok(peak > spec.redline - 10 && peak - trough > 350 && trough > 6500)
  assert.ok(kph(car) > 110 && kph(car) < 116)
  drive(car, 1, {})
  assert.ok(car.limiterPhase < 0 && !car.limiterCut)
  assert.ok(Math.abs(car.rpm - car.roadRpm(2)) < 30)
})

test('manual redline cuts and restores torque in every rev-limited gear', () => {
  for (const gear of [1, 2, 3, 4, 5, 6]) {
    const car = new Vehicle(spec)
    car.manual = true
    car.gear = gear
    car.rpm = spec.redline - 120
    car.speed = car.forwardSpeed = car.rpm / car.rpmPerMps(gear)
    car.vz = -car.speed
    drive(car, 3, gas)
    if (gear === 6) {
      // The separate top-speed cap is reached before the engine redline.
      assert.ok(car.limiterPhase < 0 && Math.abs(kph(car) - spec.topSpeedKph) < 1)
      continue
    }
    let cuts = 0, pulls = 0
    const speeds = []
    for (let i = 0; i < 1 / dt; i++) {
      const cutting = car.limiterCut, before = car.speed
      car.step(dt, gas)
      if (!cutting && car.limiterCut) cuts++
      if (car.limiterCut) assert.ok(car.speed < before)
      else if (car.speed > before) pulls++
      assert.ok(car.roadRpm(gear) <= spec.redline && car.rpm <= spec.redline)
      speeds.push(kph(car))
    }
    assert.ok(cuts >= 5 && cuts <= 7 && pulls > 20)
    assert.ok(Math.max(...speeds) - Math.min(...speeds) < 1)
    assert.ok(car.shift(1) && !car.limiterCut && car.limiterPhase < 0)
  }
})

test('both shift modes can climb through gears that still exceed redline', () => {
  for (const manual of [true, false]) {
    const car = launch(140)
    assert.equal(car.shift(-1, true), false)
    assert.equal(car.manual, false)
    car.shift(-1)
    car.shift(-1)
    assert.equal(car.gear, 1)
    if (manual) {
      drive(car, 0.1, {})
      assert.equal(car.shift(1), true)
      assert.equal(car.rpm, spec.redline)
      drive(car, 0.2, {})
      assert.equal(car.shift(1), true)
    } else {
      car.toggleManual()
    }
    drive(car, 1, {})
    assert.equal(car.gear, 3)
    assert.ok(Math.abs(car.rpm - car.roadRpm(3)) < 30)
  }
})

test('braking below the limiter restores normal rev matching and drive', () => {
  const car = launch(130)
  car.shift(-1)
  assert.equal(car.rpm, spec.redline)
  drive(car, 1, { brake: 1 })
  assert.equal(car.gear, 2)
  assert.ok(Math.abs(car.rpm - car.roadRpm(2)) < 100)
  const speed = car.speed
  drive(car, 0.3, gas)
  assert.ok(car.speed > speed)
  assert.ok(car.rpm < spec.redline)
})

test('braking from 100 km/h stops the car before reverse engages', () => {
  const car = launch(100)
  const startZ = car.z
  const stop = { brake: 1 }
  drive(car, 2.55, stop)
  const distance = startZ - car.z
  assert.ok(distance > 30 && distance < 38)
  assert.equal(car.speed, 0)
  assert.equal(car.gear, 1)
  drive(car, 1, stop)
  assert.equal(car.gear, -1)
  assert.ok(car.forwardSpeed < -1 && car.vz > 0)
  drive(car, 1, gas)
  assert.equal(car.gear, 1)
  assert.ok(car.forwardSpeed > 0)
})

test('turning at full brake remains controllable under ideal road conditions', () => {
  const car = launch(150)
  for (let i = 0; i < 5.5 / dt; i++) {
    car.step(dt, { steer: -1, brake: 1 })
    if (car.speed === 0) break
    assert.ok(car.forwardSpeed > 0)
  }
  assert.equal(car.speed, 0)
  assert.ok(car.yaw < -0.25 && car.yaw > -Math.PI / 2)
})

test('a handbrake tap produces a recoverable slide in both directions', () => {
  for (const steer of [-1, 1]) {
    const car = launch(90)
    drive(car, 0.5, { ...gas, steer, handbrake: 1 })
    drive(car, 0.25, { ...gas, steer })
    assert.equal(car.drifting, true)
    assert.ok(car.driftAngle * steer > 0.24)
    assert.ok(car.yaw * steer > 0.2)
    drive(car, 2, gas)
    assert.equal(car.drifting, false)
    assert.ok(Math.abs(car.driftAngle) < 0.01)
    assert.ok(Math.abs(car.yawRate) < 0.03)
  }
})

test('the velocity vector keeps turning through a sustained slide in either direction', () => {
  for (const steer of [-1, 1]) for (const tc of [true, false]) {
    const car = launch(85)
    car.tc = tc
    const input = { ...gas, steer, handbrake: 1 }
    const course = () => steer * Math.atan2(-car.vx, -car.vz)
    drive(car, 0.4, input)
    const entry = course()
    drive(car, 0.6, input)
    // Turning the body alone must not count as turning the path.
    assert.ok(car.drifting && course() > entry + 0.12)
    assert.ok(steer * car.yaw - course() > 0.2)
    assert.ok(Math.abs(steer * (car.yaw - car.driftAngle) - course()) < 1e-6)
    drive(car, 1, input)
    assert.ok(course() > 0.6 && course() < 1)
    assert.ok(-steer * car.x > 8)
    assert.ok(kph(car) < 65 && car.forwardSpeed > 0)
  }
})

test('a straight handbrake pull locks the rears and only a slide restores partial rotation', () => {
  for (const steer of [0, 1]) {
    const car = launch(90)
    const input = { steer, handbrake: 1 }
    drive(car, 0.8, input)
    const spin = car.rearSpin
    drive(car, 0.1, input)
    const treadSpeed = (car.rearSpin - spin) * spec.wheelRadius / 0.1
    if (steer) assert.ok(treadSpeed > 0.4 * car.forwardSpeed && treadSpeed < car.forwardSpeed)
    else assert.ok(Math.abs(treadSpeed) < 0.01 && car.x === 0)
  }
})

test('releasing both keys lets a drift settle onto the new course', () => {
  const car = launch(90)
  drive(car, 0.5, { ...gas, steer: 1, handbrake: 1 })
  drive(car, 1.5, gas)
  assert.ok(Math.atan2(-car.vx, -car.vz) > 0.22)
  assert.ok(!car.drifting && Math.abs(car.driftAngle) < 0.01 && Math.abs(car.yawRate) < 0.03)
})

test('sideways tire scrub costs speed even with no brakes applied', () => {
  const straight = new Vehicle(spec)
  const slide = new Vehicle(spec)
  straight.gear = slide.gear = 2
  straight.vz = -25
  slide.vz = -25 * Math.cos(0.45)
  slide.vx = 25 * Math.sin(0.45)
  drive(straight, 0.5, {})
  drive(slide, 0.5, {})
  assert.ok(kph(slide) + 2 < kph(straight))
})

test('repeated drifts shed speed on every cycle, even at full throttle', () => {
  const car = launch(100)
  for (let i = 0; i < 4; i++) {
    const before = kph(car)
    drive(car, 0.5, { ...gas, steer: 1, handbrake: 1 })
    drive(car, 0.5, { ...gas, steer: 1 })
    assert.equal(car.drifting, true)
    assert.ok(kph(car) < before - 4)
    assert.ok(car.forwardSpeed > 0)
  }
  assert.ok(kph(car) < 70)
})

test('road grip, slope, damage and vehicle configuration affect acceleration', () => {
  const speed = (carSpec, grip, grade, damage = 0) => {
    const car = new Vehicle(carSpec)
    car.damage = damage
    drive(car, 4, gas, grip, grade)
    return kph(car)
  }
  const baseline = speed(spec)
  assert.ok(speed(spec, 0.5) < baseline * 0.6)
  assert.ok(speed(spec, 1, 0.1) < baseline)
  assert.ok(speed(spec, 1, 0, 1) < baseline)
  const secondCar = { ...spec, horsepower: 300, torqueNm: 326, gearRatios: [3.6, 2, 1.5, 1] }
  assert.ok(speed(secondCar) < baseline * 0.8)
})

test('reset retains assist choices and starts with weather-appropriate tire temperatures', () => {
  const car = new Vehicle(spec)
  assert.ok(car.abs && car.tc)
  const initial = car.frontTemp
  car.wetness = 1
  car.tc = car.abs = false
  car.reset()
  assert.equal(car.wetness, 1)
  assert.ok(car.frontTemp < initial && car.frontTemp === car.rearTemp)
  assert.equal(car.tc, false)
  assert.equal(car.abs, false)
  assert.equal(car.tcActive, false)
  assert.equal(car.absActive, false)
})

test('traction control intervenes on a wet launch and limits wheelspin and heating', () => {
  const launchWet = tc => {
    const car = new Vehicle(spec)
    car.wetness = 1
    car.tc = tc
    car.reset()
    drive(car, 1, gas)
    return car
  }
  const assisted = launchWet(true)
  const unassisted = launchWet(false)
  assert.ok(assisted.tcActive && !unassisted.tcActive)
  assert.ok(assisted.speed > unassisted.speed)
  assert.ok(unassisted.rearSpin > assisted.rearSpin)
  assert.ok(unassisted.rearTemp > assisted.rearTemp)
  drive(assisted, 0.5, {})
  assert.equal(assisted.tcActive, false)
})

test('ABS protects steering under heavy braking while the handbrake bypasses ABS', () => {
  const assisted = launch(100)
  const locked = launch(100)
  locked.abs = false
  const braking = { brake: 1, steer: 1 }
  drive(assisted, 1.5, braking)
  drive(locked, 1.5, braking)
  assert.ok(assisted.absActive && !locked.absActive)
  assert.ok(assisted.yaw > locked.yaw + 0.15)
  assert.ok(locked.frontLock > 0.95 && assisted.frontLock === 0)
  assert.ok(locked.frontTemp > assisted.frontTemp)
  drive(assisted, 0.3, { handbrake: 1 })
  assert.equal(assisted.absActive, false)
  assert.ok(assisted.handbrake > 0.95)
})

test('wet pavement, cold or overheated tires, and wheel lock extend braking distance', () => {
  function stop(temp, wetness = 0, abs = true) {
    const car = new Vehicle(spec)
    car.wetness = wetness
    car.abs = abs
    car.frontTemp = car.rearTemp = temp
    car.gear = 2
    car.vz = -100 / 3.6
    for (let tick = 0; tick < 6 / dt; tick++) {
      car.step(dt, { brake: 1 })
      if (car.speed === 0) return -car.z
    }
    assert.fail('Car failed to stop')
  }
  const dry = stop(78)
  assert.ok(stop(78, 1) > dry * 1.2)
  assert.ok(stop(78, 0, false) > dry * 1.15)
  assert.ok(stop(25) > dry * 1.1)
  assert.ok(stop(130) > dry * 1.1)
})

test('drifts heat the rear tires, then both axles cool while parked', () => {
  const car = launch(100)
  for (let i = 0; i < 4; i++) {
    drive(car, 0.5, { ...gas, steer: 1, handbrake: 1 })
    drive(car, 0.5, { ...gas, steer: 1 })
  }
  assert.ok(car.rearTemp > car.frontTemp + 10)
  drive(car, 10, { handbrake: 1 })
  const { frontTemp, rearTemp } = car
  assert.equal(car.speed, 0)
  drive(car, 30, {})
  assert.ok(car.frontTemp < frontTemp && car.rearTemp < rearTemp)
})

for (const model of CARS) test(model.id + ' accelerates and brakes more slowly on gravel and pulls toward the runoff', () => {
  const road = new Vehicle(model), gravel = new Vehicle(model)
  gravel.tireContacts.fill({ surface: 'gravel', grip: runoffGrip.gravel })
  drive(road, 2, gas)
  drive(gravel, 2, gas, runoffGrip.gravel)
  const fraction = gravel.speed / road.speed
  assert.ok(fraction > .55 && fraction < .8, 'gravel launch relative to asphalt: ' + fraction)

  const distances = {}
  for (const [surface, grip] of Object.entries({ asphalt: 1, ...runoffGrip })) {
    const car = launch(100, model)
    const patch = { surface, grip }
    car.tireContacts.fill(patch)
    const start = car.z
    // Stop at the first standstill, before a held brake selects reverse.
    for (let tick = 0; tick < 12 / dt && car.speed; tick++) car.step(dt, { brake: 1 }, grip)
    assert.equal(car.speed, 0)
    distances[surface] = start - car.z
    if (surface === 'asphalt') continue
    for (const side of [-1, 1]) {
      const split = launch(68, model)
      split.tireContacts = side > 0 ? [patch, null, patch, null] : [null, patch, null, patch]
      drive(split, .5, {}, (1 + grip) / 2)
      assert.ok(split.vx * side > .04 && split.yawRate * side < 0)
    }
  }
  assert.ok(distances.grass > distances.asphalt * 1.5)
  assert.ok(distances.gravel > distances.asphalt * 1.2 && distances.gravel < distances.asphalt * 1.5)
})

// Exercise both the uniform grip input and the circuit's actual tire contacts.
for (const [model, surface, grip] of [
  [spec, null, .46], [spec, null, .55], [spec, 'grass', runoffGrip.grass],
  ...CARS.map(model => [model, 'gravel', runoffGrip.gravel]),
]) {
  test(`${model.id} builds speed in a held turn on ${surface || grip + ' grip'} without stalling or spinning`, () => {
    for (const wetness of [0, 1]) for (const tc of [false, true]) {
      const car = new Vehicle(model)
      car.tc = tc
      car.wetness = wetness
      car.reset()
      if (surface) car.tireContacts.fill({ surface, grip })
      let peak = 0
      for (let tick = 1; tick <= 8 / dt; tick++) {
        car.step(dt, { ...gas, steer: 1 }, grip)
        peak = Math.max(peak, kph(car))
        assert.ok(kph(car) > peak - 2)
        // More grip allows tighter circles at speed. Still reject a spin.
        assert.ok(Math.abs(car.yawRate) < (surface === 'gravel' ? 1.15 : 1))
      }
      const cornerSpeed = kph(car)
      const spinning = surface === 'gravel' && !tc && model.drivetrain === 'RWD'
      assert.ok(cornerSpeed > (spinning ? 18 : wetness ? 23 : 30))
      drive(car, 3, gas, grip)
      assert.ok(kph(car) > cornerSpeed + 15)
      assert.ok(Math.abs(car.driftAngle) < .05)
    }
  })
}

test('wheelspin can reach the limiter on low grip well before the road speed limit', () => {
  const car = new Vehicle(spec)
  car.manual = true
  car.tc = false
  drive(car, 2, gas, .46)
  const before = kph(car)
  let cuts = 0
  for (let i = 0; i < 2 / dt; i++) {
    const cutting = car.limiterCut
    car.step(dt, gas, .46)
    if (!cutting && car.limiterCut) cuts++
    assert.ok(car.roadRpm(1) < spec.redline * .75 && car.rpm <= spec.redline)
  }
  assert.ok(cuts >= 10 && kph(car) > before + 15)
  drive(car, .5, {}, .46)
  assert.ok(!car.limiterCut && car.limiterPhase < 0)
  car.reset()
  assert.equal(car.rpm, spec.idleRpm)
})

test('loose ground slows a coasting car and permits continued acceleration with partial steering', () => {
  const road = launch(100)
  drive(road, 2, {})
  for (const grip of [.46, .55]) {
    const car = launch(100)
    drive(car, 2, {}, grip)
    assert.ok(kph(car) < kph(road) - 4)
    car.reset()
    drive(car, 4, { ...gas, steer: -.5 }, grip)
    const before = kph(car)
    drive(car, 4, { ...gas, steer: -.5 }, grip)
    assert.ok(before > 35 && kph(car) > before + 20)
    assert.ok(car.gear >= 2)
  }
})

test('full steering at speed remains tire-limited and responds in both directions', () => {
  for (const steer of [-1, 1]) {
    const car = launch(100)
    drive(car, 1, { ...gas, steer })
    assert.ok(car.speed > 100 / 3.6)
    assert.ok(-car.x * steer > 2.7 && -car.x * steer < 4)
    const heading = Math.atan2(-car.vx, -car.vz)
    assert.ok(heading * steer > .20 && heading * steer < .34)
  }
})
