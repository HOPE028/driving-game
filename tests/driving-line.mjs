import assert from 'node:assert/strict'
import {chooseWeather} from './weather.mjs'
import {chooseDrift} from './track-menu.mjs'

// Optional single-page browser check. Start with fresh storage at the local
// game URL. Observe the main render pass before the aid is hidden again.
export async function drivingLineTest(page, shot = async () => {}) {
  const click = selector => page.click(selector)
  const pause = () => click('#hud [data-action=pause]')
  const resume = () => click('#pausePanel [data-action=start]')
  const garage = () => click('#pausePanel [data-action=garage]')
  const pref = () => page.evaluate(() => JSON.parse(localStorage.getItem('apex.prefs.2')).drivingLine)
  const settings = async parent => {
    await click(parent+' [data-open=settings]')
    await click('#assistsTab')
    await page.locator('#settingsAssists #drivingLine').scrollIntoViewIfNeeded()
  }
  await page.waitForSelector('#drive')
  await settings('#garage')
  assert.equal(await page.isChecked('#drivingLine'),false)
  await click('#drivingLine')
  assert.equal(await pref(),true)
  assert.ok(await page.isChecked('#damageEnabled'))
  await click('#displayTab')
  await page.selectOption('#cameraFeel','fun')
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await page.waitForSelector('#drive')
  assert.equal(await page.isChecked('#drivingLine'),true)
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    const test = window.lineTest = {leak:false}
    Driving.prototype.step = function(dt,input) {
      step.call(this, test.freeze ? 0 : dt, input)
      if (test.game===this) return
      test.game = this
      const {world} = this
      const after = world.scene.onAfterRender
      world.scene.onAfterRender = function(renderer,scene,camera,...args) {
        after.call(this,renderer,scene,camera,...args)
        const lines = scene.children.filter(m => m.name==='Suggested driving line')
        const visible = lines.some(m => m.visible)
        if (renderer.getRenderTarget() || camera!==world.camera || document.body.dataset.mode!=='drive') {
          if (visible) test.leak=true
        }
        if (renderer.getRenderTarget()) return
        test.frame = {visible, count:lines.length, angle:camera===world.camera ? test.game.angle : 'rear',
          mode:document.body.dataset.mode, drift:!!test.game.trial.drift, ai:!!test.game.field}
      }
    }
  })
  const wait = expected => page.waitForFunction(expected =>
    Object.entries(expected).every(([k,v]) => window.lineTest.frame?.[k]===v),expected)
  await click('#drive')
  await wait({mode:'drive',visible:true,count:1,angle:'chase'})
  // Park on approach for comparable screenshots at a controlled speed.
  await page.evaluate(() => {
    const {car,trial,ride,pose} = lineTest.game
    lineTest.freeze = true
    car.reset(0,-120)
    car.speed = car.forwardSpeed = 35
    car.vz = -35
    trial.road = trial.track.locate(car.x,car.z)
    trial.approachTicks = 1000
    trial.sampleTires()
    ride.followYaw = car.yaw
    pose.capture(car,ride)
  })
  for (const angle of ['chase','cockpit','hood','high']) {
    if (angle!=='chase') await click('#hud [data-action=camera]')
    await wait({visible:true,count:1,angle})
    await shot(angle)
  }
  await page.keyboard.down('v')
  await wait({visible:false,angle:'rear'})
  await page.keyboard.up('v')
  await wait({visible:true,angle:'high'})
  await pause()
  await settings('#pausePanel')
  await click('#drivingLine')
  assert.equal(await pref(),false)
  await click('#dismiss')
  await resume()
  await wait({visible:false,count:0})
  await shot('off')
  await pause()
  await settings('#pausePanel')
  await click('#drivingLine')
  await click('#dismiss')
  await resume()
  await wait({visible:true,count:1})
  await page.evaluate(() => {
    const {trial,car,pose,ride} = lineTest.game
    trial.reset()
    for (let i=0; i<120; i++) trial.step({throttle:1})
    pose.capture(car,ride)
    lineTest.freeze=false
  })
  await pause()
  await click('#watchReplay')
  await wait({mode:'replay',visible:false})
  await click('#exitReplay')
  await resume()
  await wait({mode:'drive',visible:true,count:1})
  await pause()
  await garage()
  await chooseWeather(page,'rain')
  await click('#aiRace')
  await click('#aiStart')
  await wait({ai:true,visible:true,count:1})
  assert.ok(await page.evaluate(() => {
    const {world,detail,cameraFeel} = lineTest.game
    return cameraFeel==='fun' && detail.eye===world.camera.position &&
      world.rival.grid.every(r => r.lod.level)
  }))
  await shot('wet-ai')
  await pause()
  await garage()
  await chooseDrift(page)
  await click('#drive')
  await wait({drift:true,visible:false,count:0})
  assert.equal(await page.evaluate(() => lineTest.leak),false)
}
