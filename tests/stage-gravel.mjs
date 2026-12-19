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
    const pos = stones.instanceMatrix.array, before = pos.slice()
    // Emulate GPU updates. Applying only the advertised subranges must be
    // identical to uploading every stone, even when the grid wraps.
    const uploads = [stones.instanceMatrix, stones.instanceColor].map(attr => {
      attr.clearUpdateRanges()
      const copy = attr.array.slice()
      let version = attr.version
      return () => {
        let sent = 0
        if (attr.version !== version) {
          for (const {start, count} of attr.updateRanges) {
            copy.set(attr.array.subarray(start, start + count), start)
            sent += count
          }
          version = attr.version
          attr.clearUpdateRanges()
        }
        return sent < copy.length && copy.every((v, i) => v === attr.array[i])
      }
    })
    // Follow only the stones near the wheel paths so a recycled cell
    // cannot be mistaken for motion. Sweep through the start/finish line.
    const near = []
    for (let i = 12; i < pos.length; i += 16)
      if (Math.abs(pos[i]) < 1.2 && Math.abs(pos[i+2]) < 3) near.push(i)
    let lift = 0, partialUploads = true
    for (let i = 1; i <= 18; i++) {
      update(-3 + i/3, 'max', true)
      for (const upload of uploads) if (!upload()) partialUploads = false
      for (const j of near) lift = Math.max(lift, pos[j+1] - before[j+1])
    }
    const rut = scene.getObjectByName('Displaced dirt')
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
    const geo = rut.geometry
    const pending = [vertices, geo.attributes.uv].every(attr =>
      attr.updateRanges.length === 1 && attr.updateRanges[0].start === 0 &&
      attr.updateRanges[0].count === tread/30 * 12 * attr.itemSize)
    // Follow the whole stage, including a change in graphics settings.
    // Leave the first print at the grid and check it on the next pass.
    const first = vertices.array.slice(0,36)
    const prints = () => scene.children.filter(m => m.name === 'Displaced dirt')
    const count = () => prints().reduce((sum,m) => sum + m.geometry.drawRange.count, 0)
    update(4,'adaptive',true)
    const adaptive = count() > tread && !stones.visible && rut.visible
    for (let s = 4.5; s <= 500; s += .5) update(s,'performance')
    const culled = !rut.visible && prints().some(m => m.visible)
    for (let s = 500.5; s <= track.length; s += .5) update(s,'performance')
    const lap = rut.visible && first.every((v,i) => vertices.array[i] === v)
    const saved = count()
    update(55,'max',false,false)
    const replay = !prints().some(m => m.visible) && stones.count === regular && count() === saved
    update(0,'performance')
    const restored = rut.visible && count() === saved
    for (let s = .5; s <= 2*track.length; s += .5) update(s,'performance')
    const bounded = prints().length <= 64 && pos.every(Number.isFinite) && prints().every(({geometry:g}) =>
      g.drawRange.count <= g.index.count && g.attributes.position.array.every(Number.isFinite) &&
      g.attributes.uv.array.every(Number.isFinite))
    bed.reset()
    update(-3, 'max')
    const clean = !count() && before.every((v,i) => pos[i] === v)
    car.suspension.normal.fill(0)
    car.z -= 1
    bed.update(car, 1/60, 'max', false, true)
    car.suspension.normal.fill(3000)
    update(-1, 'max')
    const airborne = geo.drawRange.count === 0
    // Stop partway through a segment. Each spinning rear tire should
    // leave one scuff without repainting it on subsequent frames.
    update(-.75,'performance')
    car.speed = 0
    const rolling = count()
    for (let i = 0; i < 100; i++) {
      car.rearSpin += .2
      update(-.75,'performance')
    }
    const spin = count() === rolling + 60 && rut.visible && !stones.visible
    update(-.9,'performance')
    const reverse = count() === rolling + 60 + 120
    bed.dispose()
    const desert = layoutFor('bahrain')
    const runoff = movingGravel(scene, desert, undefined, {height:()=>-.032})
    function drive(x,z){
      car.reset(x,z)
      car.suspension.sample(desert, car)
      runoff.update(car,1/60,'adaptive',false,true)
    }
    drive(0,-340)
    drive(0,-341)
    const paved = !count()
    const edge = desert.sample(341).halfWidth + desert.verge.shoulder
    drive(edge,-341)
    drive(edge,-342)
    const split = count() === 60 && prints()[0].geometry.attributes.position.getY(0) < -.02
    drive(0,-343)
    drive(edge,-344)
    const gap = count() === 60
    runoff.dispose()
    // All four tires leave cool, translucent prints beside the wall on
    // Kelo, even at low detail. Max quality must not add desert stones.
    const winter = layoutFor('kelo'), snowBed = movingGravel(scene, winter)
    function onSnow(s,quality,live=true){
      car.reset(-9,-s)
      car.suspension.sample(winter,car)
      snowBed.update(car,1/60,quality,false,live)
    }
    onSnow(20,'performance')
    onSnow(21,'performance')
    const snow = scene.getObjectByName('Compressed snow')
    const packed = snow.visible && snow.geometry.drawRange.count === 120
    const {data,width} = snow.material.map.image
    const center = 4 * (width / 2)
    const blue = data[center+2] > data[center] && data[center+3] > 0 && data[center+3] < 128
    onSnow(22,'max')
    const snowOnly = snow.geometry.drawRange.count === 240 && !scene.getObjectByName('Surface gravel')
    onSnow(23,'max',false)
    const snowReplay = !snow.visible && snow.geometry.drawRange.count === 240
    snowBed.reset()
    onSnow(20,'adaptive')
    const snowReset = !snow.visible && !snow.geometry.drawRange.count
    snowBed.dispose()
    return {light, regular, economy, high, partialUploads, pending, lift, settled, tread, ridge, difference, stopped, bounded, clean, airborne,
      adaptive, culled, lap, replay, restored, spin, reverse, paved, split, gap,
      packed, blue, snowOnly, snowReplay, snowReset, disposed: !scene.children.length}
  })
  assert.ok(result.light && result.regular > 0 && result.economy && result.high > result.regular)
  assert.ok(result.lift > .01 && result.settled > 0 && result.tread > 0 && result.stopped)
  assert.ok(result.ridge < .011 && result.difference > .002)
  for (const [name, value] of Object.entries(result)) if (typeof value === 'boolean') assert.ok(value, name)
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
