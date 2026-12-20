import { CARS, garageCars } from '../cars.js'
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
        const {pose:{car},view,cockpit} = game
        const m = camera.matrixWorld.elements
        const s = Math.sin(car.yaw), c = Math.cos(car.yaw)
        const nose = view.root.position.clone().set(0,car.spec.height/2,-car.spec.length/2)
          .applyMatrix4(view.root.matrixWorld)
        const ahead = (nose.x-camera.position.x)*s+(nose.z-camera.position.z)*c
        nose.project(camera)
        window.screenView = {
          forward:camera===world.camera, visible:view.root.visible,
          // Compare horizontal headings independently of high chase's tilt.
          alignment:(m[8]*s+m[10]*c)/Math.hypot(m[8],m[10]),
          ahead, height:camera.position.y-view.root.position.y,
          noseInFrame:Math.max(Math.abs(nose.x),Math.abs(nose.y),Math.abs(nose.z))<1,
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
    const exterior = camera==='chase'||camera==='high'
    assert.equal(frame.visible,!behind||exterior)
    if (behind && exterior) {
      assert.ok(frame.ahead>0,`${camera} rear camera must be in front of the car`)
      assert.ok(frame.noseInFrame,`${camera} must show the front of the car`)
    }
    assert.ok(behind ? frame.alignment<-.98 : frame.alignment>.9)
    assert.equal(frame.aspect,frame.aspectRatio)
    assert.equal(frame.cockpit,camera==='cockpit')
    assert.equal(frame.saved,camera)
    assert.equal(frame.pressed,String(behind))
    return frame
  }
  const key = page.keyboard
  const cars = page.locator('#carOptions [data-car]')
  const count = await cars.count()
  for (let i=0;i<count;i++) {
    if (i) {
      await key.press('p')
      await page.click('#pausePanel [data-action=garage]')
      await page.click('#cars')
      await cars.nth(i).click()
      await page.waitForSelector('#drive',{timeout:60000})
      assert.equal(await page.getAttribute('#cars','value'),String(CARS.indexOf(garageCars[i])))
    }
    await page.click('#drive')
    await key.down('v')
    const chase = await check(true,'chase')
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
    // C must change the rear shot immediately, even with V still held.
    let previous = 'cockpit'
    for (const angle of ['hood','high','chase']) {
      await key.down('v')
      await check(true,previous)
      await key.press('c')
      const rear = await check(true,angle)
      if (angle==='high') assert.ok(rear.height>chase.height)
      await key.up('v')
      await check(false,angle)
      previous = angle
    }
  }

  await key.press('c')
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
  await page.click('#skipWheel', {timeout:90000})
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
