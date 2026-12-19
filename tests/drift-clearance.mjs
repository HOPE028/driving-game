import assert from 'node:assert/strict'

// Optional Playwright regression. Use a fresh page at the garage. Brake on
// the steep inside line where the Aventador's front trim cut into the road.
export async function driftClearanceTest(page) {
  await page.click('#cars')
  await page.click('#carOptions [data-car="aventador"]')
  await page.waitForSelector('#drift')
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    Driving.prototype.step = function(dt, input) {
      if (this.world.track.id === 'drift') {
        Driving.prototype.step = step
        window.driftGame = this
      }
      step.call(this, dt, input)
    }
  })
  await page.click('#drift')
  if (await page.locator('body.mobile').count()) await page.tap('#useArrows')
  await page.waitForFunction(() => window.driftGame)
  const result = await page.evaluate(async () => {
    const {Vector3, Raycaster} = await import('three')
    const {stepSize} = await import('./session.js')
    const game = window.driftGame
    delete window.driftGame
    const {car, trial, view, ride, world:{track, scene}} = game
    const p = track.sample(1000)
    trial.reset()
    car.reset(p.x-14.8*p.nx, p.z-14.8*p.nz, p.yaw)
    car.speed = car.forwardSpeed = 18
    car.vx = 18*p.nz
    car.vz = -18*p.nx
    car.gear = 2
    car.rpm = car.roadRpm(2)
    trial.road = track.locate(car.x, car.z)
    ride.followYaw = p.yaw
    game.accumulator = 0
    game.step(36.5*stepSize, {brake:1})
    view.root.updateMatrixWorld(true)

    // Find the lowest body vertex relative to the local surface, then
    // independently raycast the rendered asphalt directly underneath it.
    const point = new Vector3(), lowest = new Vector3()
    let gap = Infinity
    view.root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.name.startsWith('Body_')) return
      const positions = mesh.geometry.attributes.position
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)
        if (point.y > trial.road.baseY + .6) continue
        const dy = point.y - track.locate(point.x, point.z, trial.road.index, true).baseY
        if (dy < gap) { gap = dy; lowest.copy(point) }
      }
    })
    const ray = new Raycaster(lowest.clone().setY(50), new Vector3(0,-1,0))
    const [hit] = ray.intersectObject(scene.getObjectByName('Asphalt'))
    return {id:car.spec.id, station:trial.road.s, grip:car.surfaceGrip, gap,
      clearance:lowest.y-hit.point.y, liveGrade:trial.road.grade}
  })
  assert.equal(result.id, 'aventador')
  assert.ok(result.station > 1006 && result.station < 1008)
  assert.equal(result.grip, 1)
  assert.ok(Math.abs(result.liveGrade - .10084) < .0001)
  assert.ok(result.gap > .02 && result.clearance > .02, JSON.stringify(result))
  return result
}
