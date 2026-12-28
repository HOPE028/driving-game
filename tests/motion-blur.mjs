import assert from 'node:assert/strict'

// Run on the GT-R, on a clear Tsukuba approach. Repeat the very same draw
// without advancing time. The second exposure has zero camera movement.
export async function motionBlurTest(page) {
  await page.emulateMedia({reducedMotion: 'reduce'})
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
    const {renderer} = game.world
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
    function compare(setting) {
      game.motionBlur = setting
      game.step(1/60, {})
      game.render()
      game.step(1/60, {})
      return difference(draw(), draw())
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
    return {off: compare('off'), natural: compare('natural'), strong: compare('strong'), wheels: wheels()}
  })
  const calm = await sample()
  assert.deepEqual(calm.strong, [0,0,0], 'Reduced motion leaves the image sharp')
  assert.deepEqual(calm.wheels, [0,0,0], 'Reduced motion also disables wheel blur')
  await page.emulateMedia({reducedMotion: 'no-preference'})
  const active = await sample()
  assert.deepEqual(active.off, [0,0,0], 'Motion blur can be switched off')
  for (const [road, car, below] of [active.natural, active.strong]) {
    assert.ok(road > .3 && below > .3, 'Passing road blurs at the edge and below the bumper')
    assert.ok(car < .1, 'Bodywork remains sharp')
  }
  const [front, rear, door] = active.wheels
  assert.ok(front > .5 && rear > .5, 'Both spinning rims blur in the side view')
  assert.ok(door < .1, 'Door stays sharp next to the blurred wheels')
  return active
}
