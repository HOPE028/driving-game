import assert from 'node:assert/strict'

// Fresh desktop Playwright page. Freeze the car, but leave the controls,
// camera clock and actual screen render running.
export async function lookAroundTest(page) {
  await page.waitForSelector('#drive',{timeout:60000})
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const {step,render} = Driving.prototype
    Driving.prototype.step = function(dt,input) {
      window.lookInput = [input.steer,input.throttle,input.brake]
      step.call(this,0,input)
    }
    Driving.prototype.render = function(camera=this.world.camera) {
      render.call(this,camera)
      const m = camera.matrixWorld.elements, yaw = this.pose.car.yaw
      window.lookFrame = {
        angle:this.angle, input:window.lookInput,
        active:document.querySelector('#lookAroundButton').getAttribute('aria-pressed'),
        position:camera.position.toArray(), direction:m.slice(8,11),
        right:m[10]*Math.sin(yaw)-m[8]*Math.cos(yaw), up:-m[9],
        forward:m[8]*Math.sin(yaw)+m[10]*Math.cos(yaw),
      }
    }
  })
  const key = page.keyboard
  const frame = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => resolve(window.lookFrame))))
  await page.click('#drive')
  for (const [angle,arrow,axis,sign] of [
    ['chase','ArrowRight','right',1], ['cockpit','ArrowUp','up',1],
    ['hood','ArrowLeft','right',-1], ['high','ArrowDown','up',-1],
  ]) {
    const center = await frame()
    assert.equal(center.angle,angle)
    assert.equal(center.active,'false')
    await key.press('z')
    await key.down(arrow)
    const moving = await frame()
    await key.up(arrow)
    assert.equal(moving.active,'true')
    assert.deepEqual(moving.input,[0,0,0])
    assert.ok((moving[axis]-center[axis])*sign>0,`${arrow} pans in ${angle}`)
    if (angle==='chase'||angle==='high') assert.notDeepEqual(moving.position,center.position)
    else assert.deepEqual(moving.position,center.position)
    if (angle==='chase') {
      await key.down('w')
      await key.down('a')
      const turned = await frame()
      assert.deepEqual(turned.input,[1,1,0])
      await key.up('w')
      await key.up('a')
      await key.down('v')
      assert.ok((await frame()).forward<-.9)
      await key.up('v')
      assert.deepEqual((await frame()).direction,turned.direction)
      await key.press('z')
      const reset = await frame()
      assert.equal(reset.active,'false')
      assert.deepEqual(reset.direction,center.direction)
      assert.deepEqual(reset.position,center.position)
      await key.press('z')
    }
    await key.press('c')
  }
  assert.equal((await frame()).active,'false')

  // Toggling from the HUD leaves the pointer free to click the button again.
  await page.click('#lookAroundButton')
  const {width,height}=page.viewportSize()
  await page.mouse.move(width/2,height/2)
  const start=await frame()
  await page.mouse.move(width/2+80,height/2-60)
  const moved=await frame()
  assert.notDeepEqual(moved.position,start.position)
  assert.ok(moved.up>start.up)
  await page.click('#lookAroundButton')
  assert.equal((await frame()).active,'false')

  await key.press('p')
  await page.click('#pausePanel [data-open=settings]')
  assert.equal(await page.inputValue('#lookAround'),'Z')
  await page.selectOption('#lookAround','V')
  assert.equal(await page.inputValue('#lookBehind'),'Z')
  await page.click('#dismiss')
  await page.click('#pausePanel [data-action=start]')
  await key.press('v')
  assert.equal((await frame()).active,'true')
  await key.press('p')
  await key.press('p')
  assert.equal((await frame()).active,'false')
}
