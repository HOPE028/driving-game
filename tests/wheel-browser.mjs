// Requires an existing Playwright installation and Chrome. No external service,
// saved pairings, captures or game instrumentation in production.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { localSignaling } from './local-signaling.mjs'
import { pair, wheelPage } from './wheel-pair.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const root = fileURLToPath(new URL('../', import.meta.url))
const site = 'http://127.0.0.1/'
const browser = await chromium.launch({ channel: 'chrome', headless: true })

async function inspectGame() {
  const { PhoneWheel } = await import('./phone-wheel.js')
  const { PhoneInput } = await import('./wheel-protocol.js')
  const { apply, packet } = PhoneWheel.prototype, { receive } = PhoneInput.prototype
  PhoneWheel.prototype.packet = function (...args) {
    window.wheel = this
    return packet.apply(this, args)
  }
  PhoneInput.prototype.receive = function (state, now) {
    const ok = receive.call(this, state, now)
    if (ok && window.stats && this.clock.ready) {
      stats.age.push(this.clock.age(state.at, now))
      if (stats.last) stats.interval.push(now - stats.last)
      stats.last = now
    }
    return ok
  }
  PhoneWheel.prototype.apply = function (input, ...args) {
    const rear = apply.call(this, input, ...args)
    window.controls = { ...input, rear }
    if (window.stats && this.input.packet) stats.wait.push(performance.now() - this.input.arrived)
    return rear
  }
}

async function center(phone, selector) {
  const b = await phone.locator(selector).boundingBox()
  assert.ok(b, selector)
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

async function garage(game, phone, portrait) {
  await game.evaluate(() => {
    const pose = wheel.onView
    wheel.onView = view => { window.pose = view; pose(view) }
  })
  assert.deepEqual(await game.evaluate(() => [wheel.lock, wheel.dead]), [60, 5])
  if (portrait) await phone.tap('#editWheel')
  else {
    await game.click('#addWheel')
    await game.click('#editController')
  }
  await phone.waitForSelector('#phoneSave')
  await game.waitForSelector('#guideWheel')
  assert.equal(await game.locator('#wheelStart button:visible, #wheelStart input:visible').count(), 0)
  assert.equal(await game.isVisible('#guideCar'), false)
  assert.equal(await game.isVisible('#guideCopy'), false)
  assert.equal(await game.isVisible('#guideArrow'), false)
  await game.waitForSelector('#guideReview')
  assert.equal(await game.textContent('#reviewLock'), '60°')
  assert.equal(await game.textContent('#reviewDead'), '5°')
  assert.match(await game.innerText('.reviewNext'), /phone.*Save settings.*continue/s)
  await phone.evaluate(() => { window.turn = -60 })
  await game.waitForFunction(() => document.querySelector('#guideWheel').style.transform === 'rotate(130deg)')
  assert.equal(await phone.textContent('#steerPreview'), '100% right')
  await phone.tap('#showCar')
  await game.waitForSelector('#guideCar')
  await game.waitForFunction(() => document.querySelector('#guideCar').style.getPropertyValue('--steer') === '32deg')
  await phone.tap('#lockUp')
  await game.waitForFunction(() => parseFloat(document.querySelector('#guideWheel').style.transform.slice(7)) < 130)
  assert.equal(await game.innerText('#reviewLock'), '65°')
  await phone.evaluate(() => { window.turn = 5 })
  await game.waitForFunction(() => document.querySelector('#guideWheel').style.transform === 'rotate(0deg)')
  assert.equal(await phone.isDisabled('#deadUp'), true)
  await phone.tap('#deadDown')
  await game.waitForFunction(() => parseFloat(document.querySelector('#guideWheel').style.transform.slice(7)) < 0)
  assert.equal(await game.innerText('#reviewDead'), '4°')
  await phone.tap('#phoneFeel')
  assert.deepEqual(await game.evaluate(() => [wheel.lock, wheel.dead]), [60, 5])
  assert.equal(await phone.evaluate(() => JSON.parse(localStorage.getItem('velocity.grip.v1')).lock), 60)
  await phone.evaluate(() => { window.turn = 0 })
  await phone.tap('#phoneSave')
  await game.waitForFunction(() => wheel.lock === 65 && wheel.dead === 4)
  assert.equal(await phone.evaluate(() => JSON.parse(localStorage.getItem('velocity.grip.v1')).feel), false)
  if (!portrait) await game.click('#dismiss')
  await phone.tap('[data-kind=solo]')
  await phone.waitForSelector('.pCarView.live')
  assert.equal(await game.textContent('#carNumber'), '01 / 10')
  assert.equal(await game.getAttribute('#carOptions button:first-child', 'data-car'), 'f1')
  const slot = '[data-slot=car]'
  const delta = (x, y) => portrait ? [-y, x] : [x, y]
  const start = await center(phone, slot)
  const { x, y } = start
  await phone.mouse.move(x, y)
  await phone.mouse.down()
  const [dx, dy] = delta(140, 50)
  await phone.mouse.move(x + dx, y + dy, { steps: 8 })
  await phone.mouse.up()
  await game.waitForFunction(() => window.pose?.elevation > .35)
  assert.equal(await game.evaluate(() => pose.car), 'f1', 'flicking should keep the same car')
  const session = await phone.context().newCDPSession(phone)
  const pinch = (type, dx, { x, y } = start) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: dx ? [{ x: x - dx, y }, { x: x + dx, y }] : [],
  })
  await pinch('touchStart', 40)
  await pinch('touchMove', 85)
  await pinch('touchEnd')
  await game.waitForFunction(() => pose.zoom < 1)
  await phone.locator(slot).dblclick()
  await game.waitForFunction(() => pose.zoom === 1 && pose.yaw === -2.36 && pose.elevation === .146)
  await phone.tap('[data-paint="2"]')
  await game.waitForFunction(() => wheel.owned && JSON.parse(localStorage.getItem('apex.prefs.2')).paints.f1 === 2)
  await phone.tap('.pCar [data-browse="1"]')
  await game.waitForFunction(() => pose.car === 'batmobile' && document.querySelector('#carNumber').textContent === '02 / 10')
  await phone.tap('.pCar [data-browse="1"]')
  await game.waitForFunction(() => pose.car === 'r35' && document.querySelector('#cars').value === '0')
  await phone.tap('.pGo')
  await phone.tap('.pGo')
  await phone.waitForSelector('.pRace')
  const summary = await center(phone, '[data-slot=race]')
  assert.ok(summary[portrait ? 'y' : 'x'] > 480, 'Summary car sits to the right of the navigation')
  assert.ok(portrait ? summary.x > 195 : summary.y < 195, 'Car sits above the footer')
  await phone.mouse.move(summary.x, summary.y)
  await phone.mouse.down()
  await phone.mouse.move(summary.x + dx, summary.y + dy, { steps: 6 })
  await phone.mouse.up()
  await game.waitForFunction(() => pose.car === 'r35' && pose.elevation > .35)
  await pinch('touchStart', 40, summary)
  await pinch('touchMove', 85, summary)
  await pinch('touchEnd')
  await game.waitForFunction(() => pose.zoom < 1)
  await phone.locator('[data-slot=race]').dblclick()
  await game.waitForFunction(() => pose.zoom === 1 && pose.yaw === -2.36)
  assert.equal(await phone.locator('.pRace [data-p=paintName], .pRace .pDot').count(), 0)
  await phone.tap('.pRaceBar [data-set=true]')
  await game.waitForFunction(() => JSON.parse(localStorage.getItem('apex.prefs.2')).rain)
  await phone.tap('.pCourse')
  await phone.waitForSelector('.pTrack [data-set=true][aria-pressed=true]')
  await phone.tap('.pGo')
  await phone.tap('.pRaceBar [data-set=false]')
  await game.waitForFunction(() => !JSON.parse(localStorage.getItem('apex.prefs.2')).rain)
  const bottom = await center(phone, '.pGo')
  for (const selector of ['.pCourse', '.pRaceBar .pChoice', '#editWheel']) {
    const pos = await center(phone, selector)
    const axis = portrait ? 'x' : 'y'
    assert.ok(Math.abs(pos[axis] - bottom[axis]) < 8)
  }
  for (const [w, h] of [[667, 375], [844, 390]]) {
    const [width, height] = portrait ? [h, w] : [w, h]
    await phone.setViewportSize({ width, height })
    await phone.waitForFunction(w => document.querySelector('#face').offsetWidth === w, w)
    const rail = await phone.locator('.pRail button, #editWheel').evaluateAll(nodes =>
      nodes.map(n => [n.offsetWidth, n.getBoundingClientRect().x, n.getBoundingClientRect().y]))
    assert.equal(rail.length, 5)
    assert.equal(new Set(rail.map(r => r[0])).size, 1)
    assert.equal(new Set(rail.map(r => r[portrait ? 2 : 1])).size, 1)
    for (const selector of ['.pGo', '#editWheel', '[data-slot=race]']) {
      const { x, y } = await center(phone, selector)
      assert.ok(x > 0 && x < width && y > 0 && y < height)
    }
  }
}

// Measure in wheel coordinates, including when the face rotates inside a
// portrait viewport. Touch tests below check the actual screen coordinates.
async function checkPedals(phone, arrows = false) {
  const layout = await phone.evaluate(() => {
    const face = document.querySelector('#face')
    const brake = face.querySelector('.brake'), gas = face.querySelector('.gas')
    const keys = face.querySelector('.steerKeys')
    return {
      width: face.offsetWidth,
      leftEdge: brake.offsetParent.offsetLeft,
      rightEdge: face.offsetWidth - gas.offsetParent.offsetLeft - gas.offsetWidth,
      brakeRight: brake.offsetParent.offsetLeft + brake.offsetLeft + brake.offsetWidth,
      brakeTop: brake.offsetTop,
      gasLeft: gas.offsetParent.offsetLeft + gas.offsetLeft,
      keysBottom: keys.offsetTop + keys.offsetHeight,
    }
  })
  assert.ok(Math.abs(layout.leftEdge - layout.rightEdge) <= 1, 'The thumb margins match')
  assert.ok(layout.brakeRight < layout.width / 2, 'Brake is on the left')
  assert.ok(layout.gasLeft > layout.width / 2, 'Gas is on the right')
  assert.equal(await phone.isVisible('.steerKeys'), arrows)
  if (arrows) assert.ok(layout.keysBottom < layout.brakeTop, 'Arrows are separate from Brake')
  return layout.brakeTop
}

async function driving(game, phone, relay) {
  await phone.tap('.pGo')
  await game.waitForSelector('#hud')
  await phone.waitForSelector('#pauseCap')
  const brakeTop = await checkPedals(phone)
  if (relay) {
    // Portrait lock with 62 px of browser chrome outside the viewport.
    await phone.evaluate(() => Object.defineProperty(screen, 'height', { configurable: true, value: 874 }))
    await phone.setViewportSize({ width: 402, height: 812 })
    await phone.waitForFunction(() => document.querySelector('#face').offsetWidth === 812)
    const gas = await phone.locator('.gas').boundingBox()
    const { y } = await phone.locator('.brake').boundingBox()
    assert.ok(Math.abs(y - (874 - gas.y - gas.height)) <= 2, 'Grips balance on the physical screen')
    await phone.evaluate(() => delete screen.height)
    await phone.setViewportSize({ width: 390, height: 844 })
    await phone.waitForFunction(() => document.querySelector('#face').offsetWidth === 844)
    assert.ok(y >= 94, 'The left thumb clears the status bar in portrait lock')
  }
  const lamps = await phone.locator('#lights').boundingBox()
  assert.ok((relay ? lamps.height : lamps.width) > 625)
  assert.ok((relay ? lamps.width : lamps.height) >= 23)
  assert.equal(await phone.isVisible('[data-tap=center]'), true)
  await phone.waitForFunction(() => document.querySelector('#line span').textContent.includes('ms'))
  await game.waitForFunction(() => window.controls && wheel.input.clock.ready)
  await game.keyboard.down('w')
  await game.keyboard.press('Escape')
  await game.waitForTimeout(120)
  assert.equal(await game.evaluate(() => controls.throttle), 0)
  await game.keyboard.up('w')
  assert.equal(await game.isVisible('#pausePanel'), false)
  await game.evaluate(() => { window.stats = { age: [], wait: [], interval: [] } })
  await phone.evaluate(() => { window.waving = true })
  await game.waitForFunction(() => controls.steer > .08)
  await game.waitForFunction(() => controls.steer < -.08)
  await phone.waitForTimeout(3000)
  const stats = await game.evaluate(() => {
    const percentiles = values => {
      values.sort((a, b) => a - b)
      return [.5, .95, .99].map(p => +values[Math.floor(values.length * p)].toFixed(2))
    }
    const { age, interval, wait } = window.stats
    window.stats = null
    return { relay: wheel.relayed, readings: age.length, sensorAgeMs: percentiles(age),
      interarrivalMs: percentiles(interval), arrivalToReadMs: percentiles(wait) }
  })
  console.log('Local timing (median, p95, p99)', stats)
  assert.equal(stats.relay, relay)
  assert.ok(stats.readings > (relay ? 55 : 100))
  await phone.evaluate(() => { window.waving = false })
  const touches = await touchControls(phone)
  await touches('touchStart', '.brake', '.gas')
  await game.waitForFunction(() => controls.brake && controls.throttle)
  await touches('touchCancel')
  await game.waitForFunction(() => !controls.brake && !controls.throttle)
  await phone.tap('#rearCap')
  await game.waitForFunction(() => controls.rear)
  await touches('touchStart', '.drift')
  await game.waitForFunction(() => controls.handbrake && controls.rear)
  await touches('touchEnd')
  await game.waitForFunction(() => !controls.handbrake && controls.rear)
  await phone.tap('#rearCap')
  await game.waitForFunction(() => !controls.rear)
  await touches('touchStart', '#pauseCap')
  await touches('touchCancel')
  await touches('touchStart', '#pauseCap')
  await touches('touchMove', '.brake')
  await game.waitForFunction(() => controls.brake)
  await touches('touchEnd')
  await game.waitForFunction(() => !controls.brake)
  assert.equal(await game.isVisible('#pausePanel'), false)
  await touches('touchStart', '.brake', '[data-tap=camera]')
  await game.waitForFunction(() => controls.brake)
  await touches('touchEnd')
  await game.waitForFunction(() => !controls.brake && document.querySelector('#camera').value === 'cockpit')
  await phone.tap('[data-tap=center]')
  await phone.waitForFunction(() => document.querySelector('#line span').textContent === 'Wheel centered')
  assert.equal(await game.inputValue('#camera'), 'cockpit')
  await phone.tap('#rearCap')
  await game.waitForFunction(() => controls.rear)
  await phone.tap('#pauseCap')
  await game.waitForSelector('#pausePanel')
  await phone.waitForSelector('#pauseRepair')
  assert.equal(await phone.getAttribute('#rearCap', 'aria-pressed'), 'false')
  assert.deepEqual(await phone.locator('#stopped button').allTextContents(),
    ['Resume', 'R Reset car', 'Restart', 'Driving settings', 'Back to garage'])
  await phone.tap('#pauseSettings')
  const tab = async name => {
    await phone.tap('[data-group=' + name + ']')
    assert.ok(await phone.isVisible('#driveSettings header .resetCar'))
  }
  const change = (name, option = '[role=switch]') => phone.tap('[data-setting=' + name + '] ' + option)
  assert.equal(await phone.getAttribute('[data-group=Presets]', 'aria-pressed'), 'true')
  await touches('touchStart', '[data-setting=assistPreset] [data-choice=normal]')
  await touches('touchMove', '[data-setting=assistPreset] [data-choice=sport]')
  await touches('touchMove', '[data-setting=assistPreset] [data-choice=expert]')
  await phone.waitForSelector('[data-setting=assistPreset] [data-choice=expert].preview')
  assert.ok(await game.isChecked('#tc'))
  await touches('touchEnd')
  await game.waitForFunction(() => !document.querySelector('#abs').checked && !document.querySelector('#steeringAssist').checked)
  await change('assistPreset', '[data-choice=beginner]')
  await game.waitForFunction(() => document.querySelector('#drivingLine').checked && document.querySelector('#abs').checked)
  await change('assistPreset', '[data-choice=normal]')
  await game.waitForFunction(() => !document.querySelector('#drivingLine').checked)
  await tab('Assists')
  await change('tc')
  await game.waitForFunction(() => !document.querySelector('#tc').checked)
  await change('ghost')
  await game.waitForFunction(() => !document.querySelector('#ghost').checked)
  await tab('Controls')
  await change('lock', '[data-delta="1"]')
  await change('dead', '[data-delta="1"]')
  await change('phoneFeel')
  await game.waitForFunction(() => wheel.lock === 70 && wheel.dead === 5 && wheel.feel)
  await phone.waitForFunction(() => JSON.parse(localStorage.getItem('velocity.grip.v1')).lock === 70)
  await tab('Display')
  await change('camera', '[data-choice=chase]')
  await game.waitForFunction(() => document.querySelector('#camera').value === 'chase')
  for (const option of ['strong', 'off', 'natural']) {
    await change('motionBlur', '[data-choice=' + option + ']')
    await game.waitForFunction(value => document.querySelector('#motionBlur').value === value &&
      JSON.parse(localStorage.getItem('apex.prefs.2')).motionBlur === value, option)
  }
  await change('frameRate')
  await phone.tap('[data-page="1"]')
  await phone.waitForSelector('[data-page="1"]:disabled')
  await change('diagnostics')
  await game.waitForFunction(() => document.querySelector('#diagnostics').checked)
  await change('diagnostics')
  await phone.tap('[data-page="-1"]')
  await phone.waitForSelector('[data-page="-1"]:disabled')
  await tab('Audio')
  await change('master', '[data-delta="-1"]')
  await game.waitForFunction(() => JSON.parse(localStorage.getItem('apex.prefs.2')).volumes.master === 75)
  await phone.tap('#driveSettings [data-back]')
  assert.equal(await game.isVisible('#pausePanel'), true)
  await phone.tap('#pauseSettings')
  await tab('Controls')
  assert.equal(await phone.textContent('[data-setting=dead] output'), '5°')
  await phone.tap('#driveSettings [data-resume]')
  await game.waitForSelector('#pausePanel', { state: 'hidden' })
  await phone.waitForSelector('#face:not(.parked) .gas')
  if (!relay) {
    await phone.tap('#rearCap')
    await game.waitForFunction(() => controls.rear)
    await touches('touchStart', '.gas')
    await game.waitForFunction(() => controls.throttle)
    await phone.evaluate(() => window.dispatchEvent(new Event('blur')))
    await game.waitForFunction(() => !controls.throttle && !controls.rear)
    await touches('touchEnd')
    await game.waitForSelector('#pausePanel')
    await game.waitForSelector('#lostController')
    await phone.evaluate(() => window.dispatchEvent(new Event('focus')))
    await phone.reload()
    await phone.waitForFunction(() => document.querySelector('#startHelp').textContent.startsWith('Connected'))
    await phone.tap('#start')
    await phone.waitForSelector('#stopped button')
    await game.waitForFunction(() => wheel.owned)
    assert.equal(await game.evaluate(() => wheel.lock), 70)
    assert.equal(await game.isVisible('#lostController'), false)
    await phone.tap('#stopped button:first-of-type')
    await game.waitForSelector('#pausePanel', { state: 'hidden' })
  }
  await game.keyboard.press('F8')
  await phone.waitForSelector('#start')
  await game.keyboard.down('w')
  await game.waitForFunction(() => !wheel.owned && controls.throttle === 1)
  await game.keyboard.up('w')
  // A denied permission is the only route to backup arrows in this test.
  // Retrying from pause must restore real rotation without re-pairing.
  assert.equal(await phone.isVisible('#useKeys'), false)
  assert.equal(await phone.locator('#startButtons,#tButtons').count(), 0)
  await phone.evaluate(() => {
    window.motionAllowed = false
    Object.defineProperty(DeviceOrientationEvent, 'requestPermission', {
      value: async () => window.motionAllowed ? 'granted' : 'denied',
    })
  })
  await phone.tap('#start')
  await phone.waitForSelector('#retryMotion')
  assert.equal(await game.evaluate(() => wheel.owned), false)
  await phone.tap('#useKeys')
  await game.waitForFunction(() => wheel.owned)
  await phone.waitForSelector('#face:not(.parked) .steerKeys')
  assert.ok(Math.abs(await checkPedals(phone, true) - brakeTop) <= 1)
  await touches('touchStart', '[data-hold=left]', '.brake')
  await game.waitForFunction(() => controls.steer === 1 && controls.brake && !controls.throttle)
  await touches('touchEnd')
  await game.waitForFunction(() => !controls.brake && !controls.steer)
  await phone.tap('#pauseCap')
  await game.waitForSelector('#pausePanel')
  await phone.waitForSelector('#pauseRotation')
  assert.deepEqual(await phone.locator('#stopped button').allTextContents(),
    ['Resume', 'R Reset car', 'Restart', 'Driving settings', 'Enable rotation', 'Back to garage'])
  await phone.tap('#pauseSettings')
  await tab('Controls')
  assert.equal(await phone.locator('[data-setting=lock] button:disabled, [data-setting=dead] button:disabled').count(), 4)
  await phone.tap('#driveSettings [data-back]')
  await phone.evaluate(() => { window.motionAllowed = true; window.gravityOnly = true })
  await phone.tap('#pauseRotation')
  await phone.waitForSelector('#training')
  await phone.waitForSelector('#training', { state: 'hidden' })
  await phone.waitForSelector('#face:not(.choosing) #stopped button:first-of-type')
  assert.equal(await checkPedals(phone), brakeTop)
  await phone.tap('#stopped button:first-of-type')
  await phone.waitForSelector('#face:not(.parked) .gas')
  for (const turn of [36, -36]) {
    await phone.evaluate(a => { window.turn = a }, turn)
    await game.waitForFunction(a => controls.steer * Math.sign(a) > .2, turn)
    await game.waitForFunction(a => document.querySelector('#liveWheel').style.transform === 'rotate(' + -a + 'deg)', turn)
  }
  await phone.tap('#pauseCap')
  await game.waitForSelector('#pausePanel')
  await phone.getByRole('button', { name: 'Restart', exact: true }).tap()
  await game.waitForSelector('#pausePanel', { state: 'hidden' })
  await phone.waitForSelector('#face:not(.parked) .gas')
  await phone.tap('#pauseCap')
  await game.waitForSelector('#pausePanel')
  await phone.tap('#stopped button:last-of-type')
  await game.waitForSelector('#drive')
}

async function touchControls(phone) {
  const session = await phone.context().newCDPSession(phone)
  return async (type, ...selectors) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: await Promise.all(selectors.map(selector => center(phone, selector))),
  })
}

async function aiRace(game, phone) {
  await phone.tap('.pRail [data-step=mode]')
  await phone.tap('[data-kind=ai]')
  await phone.tap('.pGo')
  await phone.tap('.pGo')
  const rivals = phone.locator('.pRivals')
  const saved = (name, value) => game.waitForFunction(([key, expected]) =>
    JSON.parse(localStorage.getItem('apex.prefs.2'))[key] === expected, [name, value])
  for (const level of ['easy', 'normal', 'hard', 'pro']) {
    const button = rivals.locator('[data-set=' + level + ']')
    await button.tap()
    await saved('aiDifficulty', level)
    assert.equal(await button.getAttribute('aria-pressed'), 'true')
  }
  for (const laps of [2, 3, 4]) {
    await rivals.locator('[data-laps="' + (laps === 2 ? -1 : 1) + '"]').tap()
    await saved('aiLaps', laps)
    assert.equal(await rivals.locator('[data-p=laps]').innerText(), String(laps))
  }
  for (const [rule, pref] of [['contact', 'aiContact'], ['crashSimulator', 'aiCrashSimulator']]) for (const on of [true, false, true]) {
    const button = rivals.locator('[data-choice=' + rule + '] [data-set=' + on + ']')
    await button.tap()
    await saved(pref, on)
    assert.equal(await button.getAttribute('aria-pressed'), 'true')
  }
  await game.evaluate(async () => {
    const { AIRace } = await import('./ai-race.js')
    const step = AIRace.prototype.step
    AIRace.prototype.step = function (...args) {
      window.aiTrial = this.game.trial
      AIRace.prototype.step = step
      return step.apply(this, args)
    }
  })
  await phone.tap('.pGo')
  await game.waitForSelector('body.ai-racing #hud')
  assert.equal(await game.textContent('#resultLaps'), '4 laps · pro')
  await phone.tap('#face:not(.parked) #pauseCap')
  await game.waitForSelector('#pausePanel')
  await phone.tap('#pauseSettings:enabled')
  await phone.tap('[data-group=Assists]')
  for (const name of ['damageEnabled', 'crashSimulator']) {
    const toggle = phone.locator('[data-setting=' + name + '] button')
    assert.ok(await toggle.isDisabled())
    assert.equal(await toggle.getAttribute('aria-checked'), 'true')
  }
  await phone.tap('#driveSettings [data-resume]')
  await game.waitForFunction(() => window.aiTrial?.running)
  await phone.tap('#face:not(.parked) #pauseCap')
  await phone.tap('#pauseSettings:enabled')
  assert.equal(await game.evaluate(() => aiTrial.car.parts.worst), 0)
  const before = await game.evaluate(() => aiTrial.raceDistance)
  await phone.tap('[data-group=Audio]')
  const touches = await touchControls(phone)
  await touches('touchStart', '#driveSettings h2', '[data-setting=resetCar] button')
  await touches('touchEnd')
  await game.waitForFunction(distance => !document.querySelector('#menu').open && aiTrial.raceDistance < distance, before)
  assert.ok(await phone.isHidden('#driveRepair'))
  const crash = () => game.evaluate(() => aiTrial.impact(0, -aiTrial.car.spec.length / 2, 24, 'concrete', 0, { wall: true, nx: 0, nz: -1 }))
  await crash()
  await game.waitForSelector('#repairCar')
  await phone.waitForSelector('#driveRepair')
  assert.equal(await phone.textContent('#driveRepair small'), 'Critical damage')
  const animation = () => phone.locator('#driveRepair').evaluate(node => getComputedStyle(node).animationName)
  assert.equal(await animation(), 'repairPulse')
  await phone.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await animation(), 'none')
  await phone.emulateMedia({ reducedMotion: 'no-preference' })
  await touches('touchStart', '#driveRepair')
  await touches('touchCancel')
  await touches('touchStart', '#driveRepair')
  await touches('touchMove', '#lights')
  await touches('touchEnd')
  await game.waitForTimeout(200)
  assert.ok(await game.evaluate(() => aiTrial.canRepairRace))
  await touches('touchStart', '.brake', '#driveRepair')
  await touches('touchEnd')
  await game.waitForFunction(() => !aiTrial.car.parts.worst && !document.querySelector('#menu').open)
  await phone.waitForFunction(() => document.querySelector('#line span').textContent === 'Car repaired')
  await phone.waitForSelector('#driveRepair', { state: 'hidden' })
  assert.ok(await game.evaluate(() => {
    const distance = aiTrial.raceDistance
    wheel.onAction('recover')
    return aiTrial.raceDistance === distance
  }), 'A late tap cannot move a healthy car')
  await crash()
  await phone.waitForSelector('#driveRepair')
  await phone.tap('#face:not(.parked) #pauseCap')
  await phone.waitForSelector('#driveRepair', { state: 'hidden' })
  await phone.tap('#pauseRepair')
  await game.waitForFunction(() => !aiTrial.car.parts.worst && aiTrial.raceDistance < 0)
  await game.evaluate(() => { aiTrial.lap = aiTrial.raceLaps + 1 })
  const again = phone.getByRole('button', { name: 'Race again', exact: true })
  await again.waitFor()
  assert.deepEqual(await phone.locator('#stopped button').allTextContents(), ['Race again', 'Back to garage'])
  await again.tap()
  await game.waitForSelector('#menu[open] #aiPanel')
  await phone.tap('#againLess')
  await phone.tap('#againCrash[aria-pressed=true]')
  await game.waitForFunction(() => document.querySelector('#aiLaps').value === '3' &&
    document.querySelector('#aiCrashSimulator').value === 'off')
  await phone.tap('#cancelAgain')
  await again.waitFor()
  assert.ok(await game.isVisible('#raceAgain'))
  await saved('aiLaps', 4)
  await saved('aiCrashSimulator', true)
  await again.tap()
  await phone.waitForSelector('#againCrash[aria-pressed=true]')
  assert.equal(await phone.textContent('#againLaps'), '4 laps')
  await game.fill('#aiLaps', '1')
  await phone.waitForSelector('#againLess:disabled')
  await phone.tap('#againMore')
  await phone.tap('#stopped [data-level=hard]')
  await phone.tap('#againContact[aria-pressed=true]')
  await phone.tap('#againCrash[aria-pressed=true]')
  await phone.tap('#startAgain')
  await game.waitForFunction(() => !document.querySelector('#menu').open &&
    document.querySelector('#resultLaps').textContent === '2 laps · hard')
  await saved('aiContact', false)
  await saved('aiCrashSimulator', false)
  await phone.tap('#face:not(.parked) #pauseCap')
  await game.waitForSelector('#pausePanel')
  await phone.tap('#stopped button:last-of-type')
  await game.waitForSelector('#drive')
  await rivals.waitFor()
  assert.equal(await rivals.locator('[data-set=false][aria-pressed=true]').count(), 2)
}

async function editLobby(game, phone) {
  const host = () => game.evaluate(() => {
    const { car, paint, rain } = friend.players.get(0)
    return { car, paint, rain, track: friend.track, code: document.querySelector('#lobbyOutput').value }
  })
  await phone.waitForSelector('#pits[data-step=lobby] .pGo:enabled')
  const before = await host()
  for (const apply of [false, true]) {
    await phone.tap('[data-edit=car]:enabled')
    assert.ok(await phone.isDisabled('[data-apply]'))
    assert.ok(await phone.isHidden('.pLeave'))
    assert.ok(await phone.isHidden('.pGo'))
    await phone.tap('.pCar [data-browse="1"]')
    await phone.tap('.pCar [data-paint="4"]')
    assert.deepEqual(await host(), before)
    await phone.tap(apply ? '[data-apply]:enabled' : '[data-revert]')
  }
  await game.waitForFunction(old => friend.connected && friend.players.get(0).car !== old.car &&
    friend.players.get(0).paint === 4, before, { timeout: 90000 })
  await phone.tap('[data-edit=track]:enabled')
  assert.ok(await phone.isDisabled('[data-apply]'))
  await phone.tap('.pTrack [data-browse="1"]')
  await phone.tap('.pTrack [data-set=' + !before.rain + ']')
  await phone.tap('[data-apply]:enabled')
  await game.waitForFunction(old => friend.connected && friend.track !== old.track &&
    friend.players.get(0).rain !== old.rain, before, { timeout: 90000 })
  await phone.waitForSelector('#pits[data-step=lobby] .pGo:enabled', { timeout: 90000 })
  assert.equal((await host()).code, before.code)
}

async function gotham(game, phone) {
  await phone.tap('[data-kind=city]')
  await phone.tap('.pGo')
  for (const [choice, value] of [['cityMap', 'gotham'], ['cityWeather', 'true'], ['cityTraffic', 'rush'], ['cityUltra', 'true']]) {
    await phone.tap(`[data-choice=${choice}] [data-set=${value}]`)
  }
  const seat = await game.evaluateHandle(() => wheel.seat)
  await phone.tap('.pGo:enabled')
  await phone.waitForSelector('#face:not(.parked) .gas')
  for (const angle of [-35, 35]) {
    await phone.evaluate(value => { window.turn = value }, angle)
    await game.waitForFunction(value => controls.steer * Math.sign(value) > .2, angle)
  }
  // Automatic reconnection can disguise a lost controller at the start.
  assert.ok(await game.evaluate(before => {
    const { cityDrive } = JSON.parse(localStorage.getItem('apex.prefs.2'))
    return wheel.owned && wheel.seat === before && cityDrive.district === 'trigate' &&
      cityDrive.rain && cityDrive.ultra && cityDrive.traffic === 'rush'
  }, seat), 'Keep the paired wheel through the Gotham Plus launch')
  await seat.dispose()
  await phone.tap('#pauseCap')
  await game.waitForSelector('#pausePanel')
  await phone.tap('#stopped button:last-of-type')
  await game.waitForSelector('#drive')
}

async function multiplayer(game, phone) {
  await phone.tap('.pRail [data-step=mode]')
  await phone.tap('[data-kind=create]')
  await phone.tap('.pGo')
  await phone.tap('.pGo')
  await game.waitForSelector('#lobbyOutput')
  // Join through a second real connection, without rendering a second game.
  await game.evaluate(async () => {
    const { Lobby } = await import('./multiplayer.js')
    window.friend = new Lobby()
    await friend.join(document.querySelector('#lobbyOutput').value, { car: 'r35', paint: 0 })
  })
  try {
    for (const epoch of [1, 2]) {
      const enabled = epoch === 1
      await phone.tap('.pRoom [data-choice=crashSimulator] [data-set=' + enabled + ']')
      await game.waitForFunction(value => friend.crashSimulator === value, enabled)
      await phone.tap('#pits[data-step=lobby] .pGo:enabled')
      await game.waitForFunction(n => friend.epoch === n && friend.inRace, epoch)
      await phone.tap('#face:not(.parked) #pauseCap')
      await game.waitForSelector('body.racing #pausePanel')
      await phone.waitForSelector('#pauseSettings:enabled')
      assert.deepEqual(await phone.locator('#stopped button').allTextContents(),
        ['Keep driving', 'Driving settings', 'Back to lobby'])
      if (epoch === 1) {
        await phone.tap('#pauseSettings')
        await phone.tap('[data-group=Assists]')
        assert.ok(await phone.isDisabled('[data-setting=damageEnabled] button'))
        assert.ok(await phone.isDisabled('[data-setting=crashSimulator] button'))
        const before = await game.isChecked('#tc')
        await phone.tap('[data-setting=tc] button')
        await game.waitForFunction(was => document.querySelector('#tc').checked !== was, before)
        await phone.tap('#driveSettings [data-resume]')
        await phone.tap('#face:not(.parked) #pauseCap')
      }
      await phone.tap('#stopped button:last-of-type')
      await game.waitForFunction(() => friend.returned.has(0))
      await phone.waitForSelector('#pits[data-step=lobby] .pRoom')
      assert.ok(await phone.isDisabled('.pGo'))
      await game.evaluate(() => friend.returnToLobby())
      if (epoch === 1) await editLobby(game, phone)
    }
    await phone.waitForSelector('.pGo:enabled')
    await phone.tap('.pLeave')
    await phone.tap('.pConfirm [data-cancel]')
    assert.ok(await game.evaluate(() => friend.connected))
    await phone.tap('.pLeave')
    await phone.tap('.pConfirm [data-close]')
    await game.waitForFunction(() => !friend.link)
    await phone.waitForSelector('.pModes')
  } finally {
    await game.evaluate(() => { friend.close(); delete window.friend })
  }
}

async function quickMatch(game, phone) {
  await phone.tap('[data-kind=quick]')
  await phone.tap('.pGo')
  await phone.waitForSelector('.pQuick')
  assert.equal(await phone.textContent('.pGo span'), 'Join queue')
  await phone.tap('.pGo')
  await phone.waitForSelector('.pLeave')
  assert.ok(await phone.isHidden('.pGo') && await phone.isHidden('.pCode'))
  await game.evaluate(async () => {
    const { Lobby } = await import('./multiplayer.js')
    window.friend = new Lobby()
    await friend.findMatch({ car: 'r35', paint: 0 })
  })
  try {
    await game.waitForFunction(() => friend.inRace, null, { timeout: 90000 })
    await phone.tap('#face:not(.parked) #pauseCap')
    await phone.waitForSelector('#pauseSettings:enabled')
    assert.equal(await phone.textContent('#stopped button:last-of-type'), 'Back to garage')
    await phone.tap('#pauseSettings')
    await phone.tap('[data-group=Assists]')
    assert.equal(await phone.textContent('[data-setting=crashSimulator] small'), 'Off in Quick match.')
    await phone.tap('#driveSettings [data-resume]')
    await game.waitForSelector('#pausePanel', { state: 'hidden' })
    await game.evaluate(() => friend.close())
    await phone.tap('#stopped button:has-text("Find new match")')
    await phone.tap('.pLeave')
    await phone.waitForSelector('.pModes')
  } finally {
    await game.evaluate(() => { friend.close(); delete window.friend })
  }
}

try {
  for (const relay of [false, true]) {
    console.log('Checking', relay ? 'relay and portrait' : 'direct and landscape')
    const signal = localSignaling(), errors = []
    // Skip the flyover so the wheel checks can use the HUD as soon as the grid loads.
    const game = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
    game.on('pageerror', error => errors.push(error.message))
    await signal(game)
    await game.route('**/*', route => {
      const url = route.request().url(), path = resolve(root, new URL(url).pathname.slice(1) || 'index.html')
      return url.startsWith(site) && path.startsWith(root) ? route.fulfill({ path }) : route.abort()
    })
    await game.addInitScript(() => localStorage.setItem('velocity.analytics', 'decline'))
    await game.goto(site)
    await game.waitForSelector('#drive')
    await game.waitForSelector('#wheelStart[open]')
    await game.keyboard.press('Escape')
    await game.mouse.click(8, 8)
    assert.ok(await game.isVisible('#wheelStart'))
    if (!relay) {
      await game.click('#skipWheel')
      assert.equal(await game.isVisible('#wheelStart'), false)
      await game.reload()
      await game.waitForSelector('#wheelStart[open]')
    }
    await game.evaluate(inspectGame)
    const phone = await wheelPage(browser, site, signal, { relay, guided: true, portrait: relay, errors })
    if (relay) {
      const session = await phone.context().newCDPSession(phone)
      await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 62, bottom: 27 } })
    }
    await pair(game, phone, site, true)
    await garage(game, phone, relay)
    console.log('Calibration and garage passed')
    await driving(game, phone, relay)
    await aiRace(game, phone)
    await multiplayer(game, phone)
    await quickMatch(game, phone)
    await gotham(game, phone)
    console.log('Gotham Plus kept the same wheel through loading and steering')
    await phone.evaluate(() => { window.turn = 0 })
    await phone.tap('#editWheel')
    await phone.tap('#phoneAgain')
    await game.waitForSelector('#guideCopy')
    await game.waitForFunction(() => document.querySelector('#guideTitle').textContent === 'Hold the wheel steady')
    await game.waitForSelector('#guideWheel')
    assert.equal(await game.isVisible('#guideReview'), false)
    await game.keyboard.press('Escape')
    await phone.waitForSelector('#start')
    assert.equal(await phone.evaluate(() => JSON.parse(localStorage.getItem('velocity.grip.v1')).lock), 70)
    // Migrate the former automatic 1° setting, but respect an explicit
    // adjustment back to 1° after the driver has tried the new defaults.
    const profiles = await phone.evaluate(async () => {
      const { loadProfile, saveProfile } = await import('./wheel-profile.js')
      const old = { lock: 90, dead: 1, center: 2, feel: false }
      localStorage.setItem('velocity.grip.v1', JSON.stringify(old))
      const migrated = loadProfile()
      saveProfile(old)
      return [migrated, loadProfile()]
    })
    assert.deepEqual(profiles[0], { lock: 60, dead: 5, center: 2, feel: false })
    assert.equal(profiles[1].dead, 1)
    assert.equal(profiles[1].lock, 90)
    assert.deepEqual(errors, [])
    await phone.context().close()
    await game.context().close()
  }
} finally {
  await browser.close()
}
