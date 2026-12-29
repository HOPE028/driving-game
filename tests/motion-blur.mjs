import assert from 'node:assert/strict'

// Run the GT-R on a clear Tsukuba or Gotham approach. Repeat the same draw
// without advancing time. The second exposure has zero camera movement.
export async function motionBlurTest(page, gotham = false) {
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await page.waitForSelector('#drive', {timeout: 60000})
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    Driving.prototype.step = function(...args) {
      window.blurGame = this
      Driving.prototype.step = step
      return step.apply(this, args)
    }
  })
  await page.click('#drive')
  await page.waitForFunction(() => window.blurGame)
  const sample = () => page.evaluate(() => {
    const game = window.blurGame
    const {renderer, track} = game.world
    // A city trip starts parked. Give it a rolling start in its own lane.
    if (track.id === 'gotham') {
      const car = game.car
      car.speed = car.forwardSpeed = 15
      car.vx = -Math.sin(car.yaw)*car.speed
      car.vz = -Math.cos(car.yaw)*car.speed
    }
    const gl = renderer.getContext()
    const {width, height} = renderer.domElement
    const w = Math.floor(width * .075), h = Math.floor(height * .04)
    function read(x, y) {
      const pixels = new Uint8Array(w*h*4)
      gl.readPixels(Math.floor(width*x), Math.floor(height*y), w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    function draw() {
      game.render()
      return [read(.12,.07), read(.46,.31), read(.46,.04)]
    }
    function difference(moving, still) {
      if (gl.isContextLost() || gl.getError()) throw Error('WebGL error during exposure')
      return moving.map((region, i) => {
        let difference = 0
        for (let j = 0; j < region.length; j++) difference += Math.abs(region[j] - still[i][j])
        return difference / (w*h*3)
      })
    }
    function movingFrame() {
      game.step(1/60, {})
      return difference(draw(), draw())
    }
    function compare() {
      game.step(1/60, {})
      game.render()
      return movingFrame()
    }
    function wheels() {
      const {camera} = game.world, {root} = game.view
      game.motionBlur = 'natural'
      // Follow the car from the side. The front and rear rims turn
      // against a door panel which stays fixed relative to this camera.
      function side() {
        game.step(1/60, {})
        camera.fov = 36
        camera.position.copy(root.localToWorld(root.position.clone().set(5.55, .82, .28)))
        camera.lookAt(root.localToWorld(root.position.clone().set(0, .73, 0)))
        camera.updateProjectionMatrix()
      }
      function drawSide() {
        game.render()
        return [read(.717, .355), read(.214, .35), read(.46, .5)]
      }
      side()
      game.render()
      side()
      return difference(drawSide(), drawSide())
    }
    // Measure the startup choice before changing anything. A selected
    // menu option alone does not guarantee that the renderer uses it.
    const initial = game.motionBlur
    const natural = compare()
    game.motionBlur = 'off'
    const off = compare()
    game.motionBlur = 'strong'
    const strong = compare()
    const automatic = {}
    if (track.id === 'gotham') {
      const {userData} = game.world.scene
      const original = userData.quality
      game.motionBlur = initial
      try {
        // Read the first moving frame after each resize. A warm-up draw
        // would hide an exposure reset and a one-frame flash of sharp road.
        userData.quality = {level: 3, width: Math.round(width*5/6), height: Math.round(height*5/6)}
        automatic.reduced = movingFrame()
        userData.quality = {level: 4, width: Math.round(width*2/3), height: Math.round(height*2/3)}
        automatic.recovery = movingFrame()
        game.motionBlur = 'strong'
        automatic.recoveryStrong = compare()
        game.motionBlur = 'off'
        automatic.recoveryOff = compare()
        game.motionBlur = initial
        automatic.sustained = compare()
        userData.quality = {level: 2, width: Math.round(width*.9), height: Math.round(height*.9)}
        automatic.restored = movingFrame()
      } finally {
        userData.quality = original
        game.motionBlur = initial
      }
    }
    const rims = wheels()
    game.motionBlur = initial
    return {initial, natural, off, strong, ...automatic, wheels: rims, track: track.id, graphics: game.graphics}
  })
  const active = await sample()
  assert.equal(active.initial, 'natural', 'A profile without a blur setting starts on Natural')
  assert.equal(active.track, gotham ? 'gotham' : 'tsukuba')
  await page.emulateMedia({reducedMotion: 'reduce'})
  const calm = await sample()
  assert.equal(calm.initial, 'natural')
  assert.deepEqual(calm.natural, [0,0,0], 'Reduced motion suppresses the default exposure')
  assert.deepEqual(calm.strong, [0,0,0], 'Reduced motion leaves the image sharp')
  assert.deepEqual(calm.wheels, [0,0,0], 'Reduced motion also disables wheel blur')
  assert.deepEqual(active.off, [0,0,0], 'Motion blur can be switched off')
  const exposures = [active.natural, active.strong]
  if (gotham) {
    for (const tier of ['reduced', 'recovery', 'recoveryStrong', 'sustained', 'restored']) {
      exposures.push(active[tier])
      assert.deepEqual(calm[tier], [0,0,0], 'Reduced motion stays sharp through ' + tier)
    }
    assert.deepEqual(active.recoveryOff, [0,0,0], 'Off stays sharp in Recovery')
  }
  for (const [road, car, below] of exposures) {
    assert.ok(road > .3 && below > .3, 'Passing road blurs at the edge and below the bumper')
    assert.ok(car < .1, 'Bodywork remains sharp')
  }
  const [front, rear, door] = active.wheels
  if (active.graphics === 'performance') {
    assert.deepEqual(active.wheels, [0,0,0], 'The lighter pass skips rim rotation')
  } else assert.ok(front > .5 && rear > .5, 'Both spinning rims blur in the side view')
  assert.ok(door < .1, 'Door stays sharp next to the blurred wheels')
  return active
}
