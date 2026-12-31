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
        angle:this.angle, input:window.lookInput, normal:camera===this.world.camera,
        active:document.querySelector('#lookAroundButton').getAttribute('aria-pressed'),
        position:camera.position.toArray(), direction:m.slice(8,11),
        right:m[10]*Math.sin(yaw)-m[8]*Math.cos(yaw), up:-m[9],
        forward:m[8]*Math.sin(yaw)+m[10]*Math.cos(yaw),
      }
      // Record every released frame, even if the browser finishes the
      // transition before Playwright can read its first sample.
      const {active,normal,direction} = window.lookFrame
      if (active==='true') window.returnSteps = []
      else if (!normal) window.returnSteps?.push(direction)
    }
  })
  const key = page.keyboard
  const frame = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => resolve(window.lookFrame))))
  const checkReturn = async (center,turned) => {
    assert.equal(await page.getAttribute('#lookAroundButton','aria-pressed'),'false')
    await page.waitForFunction(() => window.lookFrame.normal)
    const [reset,steps] = await page.evaluate(() => [window.lookFrame,window.returnSteps])
    const distance = dir => Math.hypot(...dir.map((v,i) => v-center.direction[i]))
    const start = distance(turned.direction)
    assert.ok(steps.some(dir => distance(dir)>0 && distance(dir)<start),`smooth return in ${center.angle}`)
    assert.deepEqual(reset.direction,center.direction)
    assert.deepEqual(reset.position,center.position)
  }
  await page.click('#drive')
  await page.waitForSelector('#hud')
  for (const [angle,arrow,axis,sign] of [
    ['chase','ArrowRight','right',1], ['cockpit','ArrowUp','up',1],
    ['hood','ArrowLeft','right',-1], ['high','ArrowDown','up',-1],
  ]) {
    const center = await frame()
    assert.equal(center.angle,angle)
    assert.equal(center.active,'false')
    await key.down('z')
    await key.down(arrow)
    const moving = await frame()
    await key.up(arrow)
    assert.equal(moving.active,'true')
    assert.deepEqual(moving.input,[0,0,0])
    assert.ok((moving[axis]-center[axis])*sign>0,`${arrow} pans in ${angle}`)
    if (angle==='chase'||angle==='high') assert.notDeepEqual(moving.position,center.position)
    else assert.deepEqual(moving.position,center.position)
    const turned = await frame()
    assert.equal(turned.active,'true')
    if (angle==='chase') {
      await key.down('w')
      await key.down('a')
      assert.deepEqual((await frame()).input,[1,1,0])
      await key.up('w')
      await key.up('a')
      await key.down('v')
      assert.ok((await frame()).forward<-.9)
      await key.up('v')
      assert.deepEqual((await frame()).direction,turned.direction)
    }
    await key.up('z')
    await checkReturn(center,turned)
    await key.press('c')
  }

  // Drag outside the HUD button to exercise pointer capture and release.
  const start = await frame()
  const button = page.locator('#lookAroundButton')
  await button.hover()
  const {x,y} = await button.boundingBox()
  await page.mouse.down()
  await page.mouse.move(x-80,y+90)
  const moved = await frame()
  assert.equal(moved.active,'true')
  assert.notDeepEqual(moved.position,start.position)
  assert.ok(moved.up<start.up)
  await page.mouse.up()
  await checkReturn(start,moved)

  await key.press('p')
  await page.click('#pausePanel [data-open=settings]')
  await page.click('#controlsTab')
  assert.equal(await page.inputValue('#lookAround'),'Z')
  await page.selectOption('#lookAround','V')
  assert.equal(await page.inputValue('#lookBehind'),'Z')
  await page.click('#dismiss')
  await page.click('#pausePanel [data-action=start]')
  await key.down('v')
  assert.equal((await frame()).active,'true')
  await key.press('p')
  await key.press('p')
  assert.equal((await frame()).active,'false')
  await key.up('v')

  await key.press('p')
  await page.click('#pausePanel [data-open=settings]')
  await page.click('#displayTab')
  assert.equal(await page.inputValue('#lookAroundMode'),'hold')
  await page.selectOption('#lookAroundMode','toggle')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('apex.prefs.2')).lookAroundMode),'toggle')
  await page.click('#dismiss')
  await page.click('#pausePanel [data-action=start]')
  const center = await frame()
  await key.press('v')
  assert.equal((await frame()).active,'true')
  await key.down('ArrowUp')
  assert.ok((await frame()).up>center.up)
  await key.up('ArrowUp')
  const turned = await frame()
  await key.press('v')
  await checkReturn(center,turned)
}
