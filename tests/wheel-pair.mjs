// A real second browser context, with only the phone sensor simulated.
// The local signaling fixture never contacts the public pairing service.
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))

export async function wheelPage(browser, site, signal, { relay = false, guided = false, portrait = false, errors = [] } = {}) {
  const viewport = portrait ? { width: 390, height: 844 } : { width: 844, height: 390 }
  const phone = await browser.newPage({ viewport, hasTouch: true })
  phone.on('pageerror', error => errors.push(error.message))
  await signal(phone, relay)
  await phone.route('**/*', route => {
    const url = route.request().url()
    const path = resolve(root, new URL(url).pathname.slice(1))
    return url.startsWith(site) && path.startsWith(root) ? route.fulfill({ path }) : route.abort()
  })
  await phone.addInitScript(guided => {
    if (!guided) localStorage.setItem('velocity.grip.v1', JSON.stringify({ lock: 90, dead: 1, center: 0, feel: true }))
    window.turn = 0
    const wide = (innerWidth > innerHeight) === (screen.orientation.angle % 180 === 0)
    setInterval(() => {
      const angle = window.waving ? 24 * Math.sin(performance.now() / 350) : window.turn
      if (window.pitch) {
        const rad = Math.PI / 180, tilt = window.pitch * rad, a = angle * rad
        const right = Math.sin(a) * Math.cos(tilt), top = Math.cos(a) * Math.cos(tilt)
        const [x, y] = wide ? [right, top] : [top, -right]
        dispatchEvent(Object.assign(new Event('deviceorientation'), {
          beta: Math.asin(y) / rad, gamma: Math.atan2(-x, Math.sin(tilt)) / rad,
        }))
      } else if (window.gravityOnly) {
        const a = angle * Math.PI / 180
        const [x, y] = wide ? [Math.sin(a), Math.cos(a)] : [Math.cos(a), -Math.sin(a)]
        dispatchEvent(Object.assign(new Event('devicemotion'), {
          accelerationIncludingGravity: { x: x * 9.81, y: y * 9.81, z: 0 },
        }))
      } else dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: wide ? 90 - angle : -angle, gamma: -90 }))
    }, 1000 / 60)
  }, guided)
  return phone
}

export async function pair(game, phone, site, guided = false) {
  await game.waitForFunction(() => /^\d{6}$/.test(document.querySelector('#startCode').textContent.replace(/\s/g, '')))
  const code = (await game.textContent('#startCode')).replace(/\s/g, '')
  await phone.goto(site + 'steering.html?join=' + code)
  await phone.waitForFunction(() => document.querySelector('#startHelp').textContent.startsWith('Connected'))
  if (guided) await phone.evaluate(() => { window.pitch = 35 })
  await phone.click('#start')
  if (guided) {
    await game.waitForSelector('#guideTilt')
    await game.waitForFunction(() => document.querySelector('#guideTitle').textContent === 'Tilt the top toward you' &&
      document.querySelector('#guideValue').textContent === '35° from upright' &&
      document.querySelector('#guideHint').textContent.includes('30°'))
    await phone.evaluate(() => { window.pitch = -35 })
    await game.waitForFunction(() => document.querySelector('#guideTitle').textContent === 'Tilt the top away from you')
    await phone.evaluate(() => { window.pitch = 30; window.turn = 34 })
    await game.waitForFunction(() => document.querySelector('#guideTitle').textContent === 'Level both hands' &&
      document.querySelector('#guideArrow').dataset.direction === 'right')
    await phone.evaluate(() => { window.turn = 0 })
    await game.waitForFunction(() => document.querySelector('#guideTitle').textContent === 'Turn right')
    for (const [angle, pitch, arrow, step] of [[-20, 25, 'right', 1], [-47, -29, 'left', 2], [48, 31, 'right', 3], [-49, 28, 'left', 4]]) {
      await phone.evaluate(([a, p]) => { window.turn = a; window.pitch = p }, [angle, pitch])
      await game.waitForFunction(([a, direction, n]) =>
        document.querySelector('#guideTitle').textContent === 'Turn ' + direction &&
        document.querySelector('#guideStep').textContent.endsWith('Turn ' + n + ' of 4') &&
        document.querySelector('#guideArrow').dataset.direction === direction &&
        document.querySelector('#guideWheel').style.transform === 'rotate(' + -a + 'deg)', [angle, arrow, step])
      await game.waitForSelector('#guideArrow')
      if (step === 1) await game.waitForFunction(() =>
        document.querySelector('#guideValue').textContent === '20° / 45°' &&
        document.querySelector('#guideProgress i').style.transform === 'scaleX(0.44)')
    }
    await phone.evaluate(() => { window.turn = 49 })
    await game.waitForSelector('#practice')
    await phone.evaluate(() => { window.turn = 0; window.pitch = 0 })
    await phone.tap('.gas') // Out of order should not skip the brake lesson.
    for (const pedal of ['brake', 'drift', 'gas']) {
      await game.waitForSelector('#practice .' + pedal + '.target')
      await phone.tap('.' + pedal + '.target')
    }
    await phone.tap('#lockDown')
    await phone.tap('#deadDown')
    await phone.waitForFunction(() => document.querySelector('#lockValue').value === '55°' && document.querySelector('#deadValue').value === '4°')
    await phone.tap('#phoneReset')
    await phone.waitForFunction(() => document.querySelector('#lockValue').value === '60°' && document.querySelector('#deadValue').value === '5°')
    await phone.tap('#phoneSave')
  }
  await phone.waitForSelector('#pits')
  await game.waitForFunction(() => document.querySelector('#addWheel').textContent.includes('F8'))
}

// Count input at the point where the game reads it, before the scripted
// lap driver supplies its own trajectory. Keep only one window of timings.
export async function measureWheel() {
  const { PhoneWheel } = await import('./phone-wheel.js')
  const { apply } = PhoneWheel.prototype
  let frames = 0, missing = 0, turns = 0, last = 0
  const ages = []
  PhoneWheel.prototype.apply = function (input, now, lock) {
    const rear = apply.call(this, input, now, lock)
    frames++
    if (!this.owned || !this.input.packet || now >= this.input.expires) missing++
    else {
      ages.push(now - this.input.arrived)
      if (last * input.steer < 0) turns++
      if (input.steer) last = input.steer
    }
    return rear
  }
  window.wheelStats = () => {
    ages.sort((a, b) => a - b)
    const sample = { frames, missing, turns, arrivalToReadP95: +ages[Math.floor(.95 * ages.length)]?.toFixed(1) }
    frames = missing = turns = ages.length = 0
    return sample
  }
}
