import assert from 'node:assert/strict'
import { minimapTest } from './minimap.mjs'
import { chooseDrift, chooseTrack } from './track-menu.mjs'
import { chooseWeather } from './weather.mjs'
import { driftCourse, trackInfo } from '../tracks.js'

// Start in the garage with a fresh profile. Exercise the same setting from
// both menus and check the live car after a reload and a mid-run change.
export async function countersteerTest(page) {
  const settings = '#garage [data-open="settings"]'
  await page.click(settings)
  await page.click('#assistsTab')
  assert.equal(await page.isChecked('#steeringAssist'), true)
  await page.uncheck('#steeringAssist')
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await page.click(settings)
  await page.click('#assistsTab')
  assert.equal(await page.isChecked('#steeringAssist'), false)
  assert.ok(await page.isChecked('#abs') && await page.isChecked('#tc'))
  await page.click('#dismiss')
  await chooseDrift(page)
  await page.click('#drive')
  await page.waitForSelector('#driftHint')
  assert.match(await page.innerText('#driftTip'), /catch the slide/)
  const key = page.keyboard
  await key.down('a')
  await key.down('w')
  await page.waitForFunction(() => parseInt(document.querySelector('#angle').textContent) > 40)
  await page.waitForFunction(() => +document.querySelector('#donuts').textContent >= 1, null, {timeout: 60000})
  assert.ok(Number(await page.innerText('#chain')) < 25)
  await key.up('w')
  await key.up('a')
  await key.press('Escape')
  await page.click('#pausePanel [data-open="settings"]')
  await page.click('#assistsTab')
  await page.check('#steeringAssist')
  assert.match(await page.textContent('#driftTip'), /Lift off/)
  await page.click('#dismiss')
  await page.click('#pausePanel [data-action="reset"]')
  await page.waitForSelector('#driftHint')
  assert.match(await page.innerText('#driftTip'), /Lift off/)
  await key.down('a')
  await key.down('w')
  await page.waitForFunction(() => +document.querySelector('#chain').textContent >= 28, null, {timeout: 60000})
  const angle = parseInt(await page.innerText('#angle'))
  assert.ok(angle > 18 && angle < 32)
  await key.up('w')
  await key.up('a')
}

// Fresh Playwright page at the game URL. Drive with the ordinary keyboard
// controls and observe the displayed counters, including across a full turn.
export async function driftTest(page, { rain = false } = {}) {
  const errors = []
  const report = error => errors.push(error.message)
  page.on('pageerror', report)
  await page.waitForSelector('#drive', {timeout: 60000})
  const {track, mapDetail} = await page.evaluate(() => {
    const {track, mapDetail} = JSON.parse(localStorage.getItem('apex.prefs.2'))
    return {track, mapDetail}
  })
  if (rain) await chooseWeather(page, 'rain')
  await chooseDrift(page)
  assert.equal(await page.textContent('#drive span:visible'), 'Drift')
  await page.click('#drive')
  await page.waitForSelector('#driftHud')
  await minimapTest(page)
  assert.equal(await page.isVisible('#startCue'), false)
  assert.equal(await page.isVisible('#lapHud'), false)
  assert.equal(await page.innerText('#speed'), '0')
  assert.equal(await page.innerText('#driftZone'), 'Donut pad')

  const key = page.keyboard
  await key.down('d')
  await key.down('w')
  const redline = await page.evaluate(async () => {
    const { CARS } = await import('./cars.js')
    return CARS[document.querySelector('#cars').value].redline
  })
  await page.waitForFunction(limit => +document.querySelector('#rpm').textContent > limit &&
    +document.querySelector('#speed').textContent < 25, Math.min(6500, redline * .93))
  await page.waitForFunction(() => +document.querySelector('#donuts').textContent > 0, null, {timeout: 60000})
  assert.equal(await page.innerText('#gearNum'), '1')
  assert.ok(Number(await page.innerText('#chain')) > 50)
  assert.equal(await page.innerText('#damage'), 'DMG 0%')
  await key.up('w')
  await key.up('d')
  await key.press('Escape')
  await page.waitForSelector('#pausePanel')
  assert.equal(await page.isVisible('#pausePanel [data-open="times"]'), false)
  await page.click('#watchReplay')
  await page.waitForSelector('#replayName')
  assert.match(await page.innerText('#replayName'), /Drift/)
  await key.press('Escape')
  await page.click('#pausePanel [data-action="reset"]')
  await page.waitForSelector('#driftHud')
  assert.equal(await page.innerText('#donuts'), '0')
  assert.equal(await page.innerText('#bestChain'), '0 m')
  await key.press('Escape')
  await page.click('#pausePanel [data-action="garage"]')
  await page.waitForSelector('#drive')
  assert.equal(await page.textContent('#chooseTrack [data-track-name]'), driftCourse.name)
  assert.equal(await page.textContent('#drive span:visible'), 'Drift')
  await chooseTrack(page, track, mapDetail)
  assert.equal(await page.textContent('#chooseTrack [data-track-name]'), trackInfo(track).name)
  await page.click('#drive')
  await page.waitForSelector('#startCue')
  assert.equal(await page.isVisible('#driftHud'), false)
  assert.equal(await page.isVisible('#lapHud'), true)
  page.off('pageerror', report)
  assert.deepEqual(errors, [])
}
