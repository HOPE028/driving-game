import assert from 'node:assert/strict'

// Optional integration probe on a page with the game's import map. Exercise
// the actual scene and buffers without advancing the local player's clock.
export async function stageGravelTest(page) {
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const {layoutFor} = await import('./layout.js')
    const {movingGravel} = await import('./stage-gravel.js')
    const {CARS} = await import('./cars.js')
    const {Vehicle} = await import('./physics.js')
    const scene = new T.Scene(), track = layoutFor('mesa'), detail = {value:true}
    const bed = movingGravel(scene, track, detail)
    const car = new Vehicle(CARS[0])
    car.speed = 20
    const update = (s, quality, economy = false, live = true) => {
      const p = track.sample(s)
      car.x = p.x
      car.z = p.z
      car.yaw = p.yaw
      car.suspension.sample(track, car)
      bed.update(car, 1/60, quality, economy, live)
    }
    update(-3, 'performance')
    const light = scene.children.length === 0 && !detail.value
    update(-3, 'adaptive')
    const stones = scene.getObjectByName('Surface gravel')
    const regular = stones.count
    update(-3, 'adaptive', true)
    const economy = !stones.visible && !detail.value
    update(-3, 'max', true)
    const high = stones.count
    const rut = scene.getObjectByName('Displaced dirt')
    const pos = stones.instanceMatrix.array, before = pos.slice()
    // Follow only the stones near the wheel paths so a recycled cell
    // cannot be mistaken for motion. Sweep through the start/finish line.
    const near = []
    for (let i = 12; i < pos.length; i += 16)
      if (Math.abs(pos[i]) < 1.2 && Math.abs(pos[i+2]) < 3) near.push(i)
    let lift = 0
    for (let i = 1; i <= 18; i++) {
      update(-3 + i/3, 'max', true)
      for (const j of near) lift = Math.max(lift, pos[j+1] - before[j+1])
    }
    const tread = rut.geometry.drawRange.count
    // Straight pass on the level grid. Both sides should break up and
    // stay close to the road even when the prints overlap.
    const vertices = rut.geometry.attributes.position
    let ridge = 0, difference = 0
    for (let i = 0; i < tread/30*12; i += 6) {
      const a = vertices.getY(i+1), b = vertices.getY(i+4)
      ridge = Math.max(ridge, a, b)
      difference = Math.max(difference, Math.abs(a-b))
    }
    for (let i = 0; i < 40; i++) update(3, 'max')
    const settled = near.filter(i => Math.abs(pos[i] - before[i]) > .01 &&
      Math.abs(pos[i+1] - before[i+1]) < .001).length
    const stopped = tread === rut.geometry.drawRange.count
    for (let i = 1; i < 220; i++) update(3 + i*2, 'max')
    const geo = rut.geometry
    const bounded = geo.drawRange.count === geo.index.count && pos.every(Number.isFinite) &&
      geo.attributes.position.array.every(Number.isFinite) && geo.attributes.uv.array.every(Number.isFinite)
    bed.reset()
    update(-3, 'max')
    const clean = !geo.drawRange.count && before.every((v,i) => pos[i] === v)
    car.suspension.normal.fill(0)
    car.z -= 1
    bed.update(car, 1/60, 'max', false, true)
    update(-1, 'max')
    const airborne = geo.drawRange.count === 0
    update(-3, 'max', false, false)
    const replay = !rut.visible && stones.count === regular
    bed.dispose()
    return {light, regular, economy, high, lift, settled, tread, ridge, difference, stopped, bounded, clean, airborne, replay,
      disposed: !scene.children.length}
  })
  assert.ok(result.light && result.regular > 0 && result.economy && result.high > result.regular)
  assert.ok(result.lift > .01 && result.settled > 0 && result.tread > 0 && result.stopped)
  assert.ok(result.ridge < .011 && result.difference > .002)
  assert.ok(result.bounded && result.clean && result.airborne && result.replay && result.disposed)
  return result
}

// Node 24 can also run this probe without a browser or additional packages.
if (import.meta.main) {
  const {registerHooks} = await import('node:module')
  const hook = registerHooks({resolve(id, context, next) {
    if (id === 'three') return next(new URL('../vendor/three.module.min.js', import.meta.url).href, context)
    if (context.parentURL === import.meta.url && id.startsWith('./'))
      return next(new URL('../'+id, import.meta.url).href, context)
    return next(id, context)
  }})
  try {
    console.log(await stageGravelTest({evaluate: fn => fn()}))
  } finally {
    hook.deregister()
  }
}
