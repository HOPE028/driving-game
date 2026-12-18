import assert from 'node:assert/strict'

// Optional Playwright check on a page at the game URL. Exercise both rigs
// independently of frame rate and the garage's selected car.
export async function wheelspinTest(page) {
  const result = await page.evaluate(async () => {
    const { CARS } = await import('./cars.js')
    const { Vehicle } = await import('./physics.js')
    const { loadVehicle } = await import('./vehicle-view.js')
    const { layoutFor } = await import('./layout.js')
    const { TimeTrial, stepSize: dt } = await import('./session.js')
    const { RenderPose } = await import('./motion.js')
    const { stageSurfaces } = await import('./stage-surfaces.js')

    function launch(view, run, input, ticks) {
      const { car, track } = run
      run.road = track.locate(car.x, car.z)
      car.manual = true
      const pose = new RenderPose(car)
      view.driving(true)
      const roles = car.spec.id === 'r35' ? ['rim','tire'] : ['Rim','Tire']
      const meshes = ['FR','FL','RR','RL'].flatMap(corner => {
        const hub = view.model.getObjectByName('Hub' + corner)
        return roles.map(role => {
          const mesh = hub.getObjectByName('Wheel' + corner + '_' + role)
          return { hub, mesh, field: corner[0] === 'F' ? 'frontSpin' : 'rearSpin', last: 0 }
        })
      })
      let maxError = 0
      const rates = {}
      for (let tick = 0; tick < ticks && !car.limiterCut; tick++) {
        pose.capture(car)
        run.step(input)
        // Sample between ticks as well as at the end. Measure the actual
        // meshes relative to the hub to remove steering, camber and flex.
        for (const fraction of [.5, 1]) {
          pose.sample(car, car.suspension, fraction)
          view.pose(pose.car, pose.ride, track)
          view.root.updateMatrixWorld(true)
          for (const part of meshes) {
            const { hub, mesh, field } = part
            const local = hub.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
            const angle = Math.atan2(local.elements[6], local.elements[5])
            const change = angle - part.last
            const rate = Math.atan2(Math.sin(change), Math.cos(change)) * 2 / dt
            part.last = angle
            rates[mesh.name] = rate
            maxError = Math.max(maxError, Math.abs(rate - (car[field] - pose.previous[field])/dt))
          }
        }
      }
      return { gear: car.gear, rpm: car.rpm, speed: car.speed, limiter: car.limiterCut,
        surfaces: car.tireContacts.map(p => p?.soil === stageSurfaces.dirt.verge ? 'verge' : p?.surface ?? 'asphalt'),
        front: (car.frontSpin - pose.previous.frontSpin)/dt,
        rear: (car.rearSpin - pose.previous.rearSpin)/dt, rates, maxError }
    }

    const silvia = CARS.find(c => c.id === 's13')
    const view = await loadVehicle(silvia)
    const run = new TimeTrial(new Vehicle(silvia, view.wheelCenters), layoutFor('bahrain'))
    // Nose across the edge of the straight, both driven tires in gravel.
    run.car.reset(8.6, -350, Math.PI/2)
    run.car.tc = false
    const result = launch(view, run, { throttle: 1, steer: 1 }, 120)
    view.dispose()

    const spec = CARS.find(c => c.id === 'r35')
    const gtr = await loadVehicle(spec)
    result.r35 = []
    for (const [id, s, lateral] of [['mesa', 0, 8], ['bahrain', 340, -11]]) {
      const track = layoutFor(id), p = track.sample(s)
      for (const tc of [false, true]) {
        const car = new Vehicle(spec, gtr.wheelCenters)
        const trial = new TimeTrial(car, track)
        car.reset(p.x + lateral*p.nx, p.z + lateral*p.nz, p.yaw)
        car.tc = tc
        const sample = launch(gtr, trial, { throttle: 1 }, .5/dt)
        // The GT-R uses the same rolling radius on both axles. Even the
        // slowest rim or tire must outrun the car after half a second.
        const minTread = Math.min(...Object.values(sample.rates)) * spec.wheelRadius
        result.r35.push({ id, tc, minTread, ...sample })
      }
    }
    gtr.dispose()
    return result
  })
  assert.equal(result.gear, 1)
  assert.ok(result.limiter && result.speed < 2)
  assert.deepEqual(result.surfaces, ['asphalt', 'asphalt', 'gravel', 'gravel'])
  assert.ok(result.front > 0 && result.rear > 9 * result.front)
  assert.ok(result.maxError < 1e-8, JSON.stringify(result))
  for (const launch of result.r35) {
    const info = JSON.stringify(launch)
    assert.equal(launch.gear, 1, info)
    assert.deepEqual(launch.surfaces, Array(4).fill(launch.id === 'mesa' ? 'verge' : 'gravel'), info)
    assert.equal(Object.keys(launch.rates).length, 8, info)
    assert.ok(launch.speed > 0 && launch.minTread > launch.speed, info)
    assert.ok(launch.maxError < 1e-8, info)
  }
  return result
}
