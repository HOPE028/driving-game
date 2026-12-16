import assert from 'node:assert/strict'

// Pass a fresh touch-enabled Chromium page and a local game URL. Simulate the
// sensor while exercising real touch capture and the game's physics input.
export async function mobileTest(page,url) {
  const size = (width,height) => page.setViewportSize({width,height})
  await size(390,844)
  await page.addInitScript(() => {
    window.permission = 'granted'
    DeviceOrientationEvent.requestPermission = async () => window.permission
  })
  await page.goto(url)
  await page.waitForSelector('#rotateDevice[open]')
  await size(844,390)
  await page.waitForSelector('#rotateDevice',{state:'hidden'})
  await page.waitForSelector('#drive')
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    Driving.prototype.step = function(dt,input) {
      window.sample = input
      step.call(this,dt,input)
    }
  })
  const tilt = beta => page.evaluate(beta => {
    window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta,gamma:50}))
  },beta)
  const check = expected => page.waitForFunction(values =>
    Object.entries(values).every(([key,value]) => window.sample?.[key] === value),expected)
  await page.tap('#drive')
  await page.tap('#setCenter')
  await page.waitForSelector('#setCenter:disabled')
  await tilt(4)
  await check({steer:0})
  await tilt(-30)
  await check({steer:1})
  await tilt(34)
  await check({steer:-1})
  await page.tap('#hud [data-steering]')
  await page.tap('#setCenter')
  await check({steer:0})
  assert.equal(await page.isVisible('[data-control=left]'),false)

  const cdp = await page.context().newCDPSession(page)
  const point = async (control,id) => {
    const {x,y,width,height} = await page.locator('[data-control='+control+']').boundingBox()
    return {id,x:x+width/2,y:y+height/2}
  }
  const touch = (type,...touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const gas = await point('throttle',1), drift = await point('handbrake',2)
  await touch('touchStart',gas)
  await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>8)
  await touch('touchStart',gas,drift)
  await check({throttle:1,handbrake:1})
  await touch('touchCancel')
  await check({throttle:0,handbrake:0})
  await page.emulateMedia({reducedMotion:'reduce'})
  await touch('touchStart',await point('brake',3))
  await check({brake:1})
  assert.equal(await page.locator('[data-control=brake].held').evaluate(b=>getComputedStyle(b).transform),'none')
  await page.emulateMedia({reducedMotion:null})
  await size(390,844)
  await page.waitForSelector('#rotateDevice[open]')
  assert.equal(await page.locator('.touch .held').count(),0)
  const time = await page.innerText('#time')
  await page.waitForTimeout(250)
  assert.equal(await page.innerText('#time'),time)
  await touch('touchEnd')
  await size(844,390)
  await check({brake:0,steer:0})
  await page.tap('#hud [data-steering]')
  await page.tap('#useArrows')
  await touch('touchStart',await point('right',4))
  await check({steer:-1})
  await touch('touchEnd')
  await check({steer:0})

  await size(1180,820)
  await page.evaluate(()=>window.permission='denied')
  await page.tap('#hud [data-steering]')
  await page.tap('#setCenter')
  await page.waitForSelector('#setCenter:text("Try again")')
  await page.tap('#useArrows')
  await touch('touchStart',await point('left',5))
  await check({steer:1})
  await touch('touchEnd')
  await check({steer:0})
  await cdp.detach()
}
