import assert from 'node:assert/strict'

// Pass a fresh Playwright page at the game URL. Observe the camera actually
// drawn to the screen, excluding the existing mirror and reflection passes.
export async function lookBehindTest(page) {
  await page.waitForSelector('#drive')
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    let game
    Driving.prototype.step = function(dt,input) {
      step.call(this,dt,input)
      const installed = !!game
      game = this
      if (installed) return
      const {world} = this
      const after = world.scene.onAfterRender
      world.scene.onAfterRender = function(renderer,scene,camera,...rest) {
        after.call(this,renderer,scene,camera,...rest)
        if (renderer.getRenderTarget()) return
        const {car,view,cockpit} = game
        const m = camera.matrixWorld.elements
        window.screenView = {
          forward:camera===world.camera, visible:view.root.visible,
          alignment:m[8]*Math.sin(car.yaw)+m[10]*Math.cos(car.yaw),
          aspect:camera.aspect, speed:car.speed, cockpit,
        }
      }
    }
  })
  const check = async (behind,camera) => {
    const frame = await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve({
      ...window.screenView,
      pressed:document.querySelector('#rearButton').getAttribute('aria-pressed'),
      saved:JSON.parse(localStorage.getItem('apex.prefs.2')).camera,
      aspectRatio:innerWidth/innerHeight,
    }))))
    assert.equal(frame.forward,!behind)
    assert.equal(frame.visible,!behind)
    assert.ok(behind ? frame.alignment<-.98 : frame.alignment>.9)
    assert.equal(frame.aspect,frame.aspectRatio)
    assert.equal(frame.cockpit,camera==='cockpit')
    assert.equal(frame.saved,camera)
    assert.equal(frame.pressed,String(behind))
  }
  const key = page.keyboard
  const count = await page.locator('#cars option').count()
  for (let i=0;i<count;i++) {
    if (i) {
      // Return to chase through both additional views and prove a rear
      // glance never changes the driver's chosen camera.
      for(const angle of ['hood','high','chase']){
        await key.press('c')
        await key.down('v')
        await check(true,angle)
        await key.up('v')
        await check(false,angle)
      }
      await key.press('p')
      await page.click('#pausePanel [data-action=garage]')
      await page.selectOption('#cars',String(i))
      await page.waitForSelector('#drive',{timeout:60000})
      assert.equal(await page.inputValue('#cars'),String(i))
    }
    await page.click('#drive')
    await key.down('v')
    await check(true,'chase')
    await key.down('w')
    await page.waitForFunction(() => window.screenView.speed>3)
    await key.up('v')
    await check(false,'chase')
    await key.press('c')
    await key.down('v')
    await key.down('v') // key repeat
    await check(true,'cockpit')
    await key.up('w')
    await key.up('v')
    await check(false,'cockpit')
  }

  await page.hover('#rearButton')
  await page.mouse.down()
  await page.mouse.move(20,20)
  await check(true,'cockpit')
  await page.mouse.up()
  await check(false,'cockpit')
  await key.down('v')
  await key.press('p')
  await key.press('p')
  await key.down('v') // a repeat after pause must not revive the hold
  await check(false,'cockpit')
  await key.up('v')

  await key.press('p')
  await page.click('#pausePanel [data-open=settings]')
  assert.equal(await page.locator('#lookBehind option').evaluateAll(options =>
    options.some(o => 'WASDCHMPR'.includes(o.value))),false)
  await page.selectOption('#lookBehind','K')
  await page.reload()
  await page.waitForSelector('#drive')
  assert.equal(await page.inputValue('#shiftUp'),'V')
  for (const id of ['#lookBehindKey','#lookBehindTip']) assert.equal(await page.textContent(id),'K')
  await page.click('#drive')
  await key.down('k')
  await page.waitForSelector('#rearButton[aria-pressed=true]')
  await key.press('r')
  await page.waitForSelector('#rearButton[aria-pressed=false]')
  await key.up('k')
}
