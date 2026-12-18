import assert from 'node:assert/strict'

// Optional Playwright check on a page at the game URL. Exercise the real
// Silvia rig independently of frame rate and the garage's selected car.
export async function wheelspinTest(page) {
  const result = await page.evaluate(async () => {
    const { CARS } = await import('./cars.js')
    const { Vehicle } = await import('./physics.js')
    const { loadVehicle } = await import('./vehicle-view.js')
    const { layoutFor } = await import('./layout.js')
    const { TimeTrial, stepSize: dt } = await import('./session.js')
    const { RenderPose } = await import('./motion.js')
    const spec = CARS.find(c => c.id === 's13')
    const view = await loadVehicle(spec)
    const car = new Vehicle(spec, view.wheelCenters)
    const track = layoutFor('bahrain')
    const run = new TimeTrial(car, track)
    // Nose across the edge of the straight, both driven tires in gravel.
    car.reset(8.6, -350, Math.PI/2)
    run.road = track.locate(car.x, car.z)
    car.manual = true
    car.tc = false
    const pose = new RenderPose(car)
    view.driving(true)
    const meshes = ['FR','FL','RR','RL'].flatMap(corner => {
      const hub = view.model.getObjectByName('Hub' + corner)
      return ['Rim','Tire'].map(role => {
        const mesh = hub.getObjectByName('Wheel' + corner + '_' + role)
        return { hub, mesh, field: corner[0] === 'F' ? 'frontSpin' : 'rearSpin', last: 0 }
      })
    })
    let maxError = 0
    const rates = {}
    for (let tick = 0; tick < 120 && !car.limiterCut; tick++) {
      pose.capture(car)
      run.step({ throttle: 1, steer: 1 })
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
    view.dispose()
    return { gear: car.gear, rpm: car.rpm, speed: car.speed, limiter: car.limiterCut,
      surfaces: car.tireContacts.map(p => p?.surface ?? 'asphalt'),
      front: (car.frontSpin - pose.previous.frontSpin)/dt,
      rear: (car.rearSpin - pose.previous.rearSpin)/dt, rates, maxError }
  })
  assert.equal(result.gear, 1)
  assert.ok(result.limiter && result.speed < 2)
  assert.deepEqual(result.surfaces, ['asphalt', 'asphalt', 'gravel', 'gravel'])
  assert.ok(result.front > 0 && result.rear > 9 * result.front)
  assert.ok(result.maxError < 1e-8, JSON.stringify(result))
  return result
}
