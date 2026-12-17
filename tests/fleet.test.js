import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { Vehicle, engineTorque } from '../physics.js'

const dt = 1 / 120
const specs = Object.fromEntries(CARS.map(spec => [spec.id, spec]))
const gas = { throttle: 1 }

// Standing start on level dry pavement, pre-warmed tires and automatic shifts.
for (const [id, wheels, speeds, to100, to200, vmax] of [
  ['laferrari', 'RWD', 7, 3, 7, 352],
  ['countach', 'AWD', 7, 2.8, 8.6, 355],
  ['aventador', 'AWD', 7, 2.8, 8.6, 352],
  ['gt3rs', 'RWD', 7, 3.2, 10.6, 296],
  ['s13', 'RWD', 5, 3.8, 11, 255],
]) {
  const spec = specs[id]
  test(id + ' pulls through ' + speeds + ' gears to its speed range', () => {
    const car = new Vehicle(spec)
    const gears = new Set()
    let s100, s200
    for (let tick = 1; tick <= 64 / dt; tick++) {
      car.step(dt, gas)
      gears.add(car.gear)
      assert.ok(car.rpm > 0 && car.rpm <= spec.redline)
      if (car.speed * 3.6 >= 100) s100 ??= tick * dt
      if (car.speed * 3.6 >= 200) s200 ??= tick * dt
    }
    assert.deepEqual([...gears], Array.from({ length: speeds }, (_, i) => i + 1))
    assert.ok(Math.abs(s100 - to100) < .25, '0–100 in ' + s100)
    assert.ok(Math.abs(s200 - to200) < .6, '0–200 in ' + s200)
    assert.ok(Math.abs(car.speed * 3.6 - vmax) < 2)
    const watts = engineTorque(spec, spec.powerRpm) * spec.powerRpm * Math.PI / 30
    const rearMotor = spec.motor?.rearReduction ? spec.motor.powerKw * 1000 : 0
    assert.ok(Math.abs((watts + rearMotor) / 745.7 - spec.horsepower) < 2)
  })

  test(id + ' applies traction and engine braking to the ' + wheels + ' driveline', () => {
    const car = new Vehicle(spec)
    assert.equal(spec.drivetrain, wheels)
    car.tc = false
    let front = 0, rear = 0
    for (let tick = 0; tick < 120; tick++) {
      car.step(dt, gas, .37)
      front = Math.max(front, car.frontSlip)
      rear = Math.max(rear, car.rearSlip)
      if (wheels === 'RWD') assert.equal(car.frontShare, 0)
    }
    assert.ok(rear > .5)
    assert.equal(front > .5, wheels === 'AWD')
    car.reset()
    car.manual = true
    car.gear = 3
    car.speed = car.forwardSpeed = 40
    car.vz = -40
    for (let i = 0; i < 30; i++) car.step(dt, {})
    assert.ok(car.engineBrakeForce > 0)
    assert.equal(car.frontShare > 0, wheels === 'AWD')
  })
}

test('the two hybrid motors assist on different sides of the gearbox', () => {
  const ferrari = specs.laferrari
  const v12 = { ...ferrari, motor: null }
  for (const rpm of [3000, 9000]) {
    const extra = engineTorque(ferrari, rpm) - engineTorque(v12, rpm)
    assert.ok(extra > 100 && extra * rpm * Math.PI / 30 <= 120001)
  }
  const car = new Vehicle(specs.countach)
  let filled = false
  for (let i = 0; i < 6 / dt; i++) {
    car.step(dt, gas)
    if (car.shifting && car.gear === 2 && car.motorForce > 0 && car.frontShare < .05) filled = true
  }
  assert.ok(filled)
  assert.ok(car.speed * 3.6 > 140)
  assert.equal(car.motorForce, 0)
})

test('steerable rear axles countersteer slowly and follow the fronts at speed', () => {
  for (const spec of CARS) {
    const car = new Vehicle(spec)
    const active = ['countach', 'aventador', 'gt3rs'].includes(spec.id)
    for (const speed of [5, 40]) {
      car.reset()
      car.speed = car.forwardSpeed = speed
      car.vz = -speed
      for (let i = 0; i < 30; i++) car.step(dt, { steer: .4 })
      const direction = Math.sign(car.steering * car.rearSteering)
      assert.equal(direction, active ? (speed > 20 ? 1 : -1) : 0)
    }
  }
})

test('active aero opens on a straight and closes again under braking', () => {
  for (const spec of [specs.laferrari, specs.aventador, specs.gt3rs]) {
    const car = new Vehicle(spec)
    car.gear = 4
    car.speed = car.forwardSpeed = 50
    car.vz = -50
    for (let i = 0; i < 60; i++) car.step(dt, gas)
    assert.ok(car.aeroOpen > .9)
    for (let i = 0; i < 30; i++) car.step(dt, { brake: 1 })
    assert.ok(car.aeroOpen < .1)
  }
})
