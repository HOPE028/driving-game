// Chrome with local signaling and a canvas camera. Only the game's own QR
// pixels cross into the scanner, so the non-native reader is exercised too.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { localSignaling } from './local-signaling.mjs'
import { wheelPage } from './wheel-pair.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const root = fileURLToPath(new URL('../', import.meta.url))
const site = 'https://127.0.0.1/'

function homeScreen() {
  Object.defineProperty(navigator, 'standalone', { value: true })
  Object.defineProperty(navigator, 'userAgent', { value: 'iPhone' })
  delete window.BarcodeDetector
  window.cameraRequests = window.motionRequests = 0
  DeviceOrientationEvent.requestPermission = async () => {
    window.motionRequests++
    return 'granted'
  }
  navigator.mediaDevices.getUserMedia = async ({ video, audio }) => {
    window.cameraRequests++
    if (!video || audio) throw Error('Expected video only')
    if (!window.allowCamera) throw new DOMException('', 'NotAllowedError')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 640
    const stream = canvas.captureStream(15)
    window.track = stream.getVideoTracks()[0]
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 640, 640)
    window.showCard = ({ size, path }) => {
      const scale = Math.floor(480 / size)
      const qr = new Path2D(path)
      ctx.translate(320, 320)
      ctx.scale(scale, scale)
      ctx.translate(4 - size / 2, 4 - size / 2)
      ctx.fillStyle = '#05070a'
      // Keep sending frames if the encoder drops the first one.
      const timer = setInterval(() => {
        if (stream.active) ctx.fill(qr)
        else clearInterval(timer)
      }, 80)
    }
    return stream
  }
}

// Sample the actual CSS rotation around the long edge. Both directions
// should end at the same vertical target without turning the wheel.
async function checkTilt(page, selector, sign) {
  const phone = page.locator(selector + ' .tiltPhone')
  await phone.waitFor()
  const [start, end] = await phone.evaluate(node => {
    const [animation] = node.getAnimations()
    animation.pause()
    return [.12, .75].map(fraction => {
      animation.currentTime = fraction * animation.effect.getTiming().duration
      const matrix = new DOMMatrix(getComputedStyle(node).transform)
      return [Math.sign(matrix.m23), matrix.m11, matrix.m22]
    })
  })
  assert.equal(start[0], sign)
  assert.equal(start[1], 1)
  assert.deepEqual(end, [0, 1, 1])
}

try {
  const signal = localSignaling(), errors = []
  const game = await browser.newPage()
  game.on('pageerror', error => errors.push(error.message))
  await signal(game)
  await game.route('**/*', route => {
    const url = route.request().url()
    const path = resolve(root, new URL(url).pathname.slice(1) || 'index.html')
    return url.startsWith(site) && path.startsWith(root) ? route.fulfill({ path }) : route.abort()
  })
  await game.goto(site)
  await game.waitForFunction(() => /^\d{6}$/.test(document.querySelector('#startCode').textContent.replace(/\s/g, '')))
  const code = (await game.textContent('#startCode')).replace(/\s/g, '')
  const phone = await wheelPage(browser, site, signal, { guided: true, errors })
  await phone.addInitScript(homeScreen)
  await phone.goto(site + 'steering.html')

  // A first visit with denied camera access still pairs by six digits.
  await phone.tap('[data-step=code] [data-scan]')
  await phone.waitForFunction(() => document.querySelector('#scanStatus').textContent.includes('blocked'))
  assert.equal(await phone.evaluate(() => window.cameraRequests), 1)
  await phone.tap('#typeCode')
  // A valid scan can fail before the game even receives a request.
  await phone.evaluate(() => {
    const Socket = window.WebSocket
    window.WebSocket = class {
      constructor() {
        window.WebSocket = Socket
        throw Error('Signaling unavailable')
      }
    }
  })
  await phone.fill('#code', code)
  await phone.waitForFunction(() => document.querySelector('#codeHelp').textContent.includes('internet connection'))
  assert.equal(await phone.isEnabled('[data-step=code] [data-scan]'), true)
  const otherCode = code === '000000' ? '000001' : '000000'
  await phone.fill('#code', otherCode)
  await phone.waitForFunction(() => document.querySelector('#codeHelp').textContent.includes('No game answered'))
  await phone.fill('#code', code)
  await phone.waitForSelector('#start')
  await game.waitForSelector('#pairReady')
  await checkTilt(phone, '#startTilt', 1)

  // A failed scan for another computer offers a way back to this one.
  await phone.tap('#newCode')
  await phone.fill('#code', otherCode)
  await phone.waitForFunction(() => document.querySelector('#codeHelp').textContent.includes('No game answered'))
  await phone.getByRole('button', { name: 'Reconnect to saved game' }).tap()
  await phone.waitForFunction(() => document.querySelector('#startHelp').textContent.includes('Connected'))

  // Launch with a stale remembered game. Centering cannot progress while
  // searching, even if the phone stays level for the full settling time.
  await phone.evaluate(() => localStorage.setItem('velocity.phone.v1', JSON.stringify({ key: '0'.repeat(32) })))
  await phone.reload()
  await phone.waitForSelector('[data-step=start] [data-scan]')
  await phone.tap('#start')
  const scan = phone.locator('#training').getByRole('button', { name: 'Scan QR code' })
  await scan.waitFor()
  await phone.waitForTimeout(850)
  assert.equal(await phone.evaluate(() => window.cameraRequests), 0)
  await phone.tap('#manualPair')
  await phone.waitForSelector('#code')
  await phone.tap('#backToGuide')
  await phone.evaluate(() => { window.allowCamera = true; window.pitch = 35 })
  await scan.tap()
  await phone.waitForFunction(() => document.querySelector('#scanVideo').readyState >= 2)
  await phone.tap('#cancelScan')
  await phone.waitForFunction(() => window.track.readyState === 'ended')

  await scan.tap()
  await phone.waitForFunction(() => document.querySelector('#scanVideo').readyState >= 2)
  await game.waitForSelector('#pairCode .wcCode:not(.waiting)')
  const card = await game.locator('#pairCode .wcCode').evaluate(svg => ({
    size: svg.viewBox.baseVal.width, path: svg.querySelector('path').getAttribute('d'),
  }))
  await phone.evaluate(card => window.showCard(card), card)
  await phone.waitForSelector('#scanner', { state: 'hidden' })
  await game.waitForSelector('#guideTilt')
  await game.waitForFunction(() => document.querySelector('#guideValue').textContent === '35° from upright')
  assert.equal(await phone.isVisible('#scanner'), false)
  assert.deepEqual(await phone.evaluate(() => [window.track.readyState, window.motionRequests, window.cameraRequests]),
    ['ended', 1, 2])
  for (const [pitch, sign] of [[35, 1], [-35, -1]]) {
    await phone.evaluate(p => { window.pitch = p }, pitch)
    const title = sign > 0 ? 'Tilt the top toward you' : 'Tilt the top away from you'
    await game.waitForFunction(text => document.querySelector('#guideTitle').textContent === text, title)
    await phone.waitForFunction(text => document.querySelector('#tTitle').textContent === text, title)
    await checkTilt(game, '#guideTilt', sign)
    await checkTilt(phone, '#phoneTilt', sign)
  }
  await phone.emulateMedia({ reducedMotion: 'reduce' })
  await phone.waitForFunction(() => !document.querySelector('#phoneTilt .tiltPhone').getAnimations().length)
  await phone.evaluate(() => { window.pitch = 30 })
  await game.waitForFunction(() => document.querySelector('#guideTitle').textContent === 'Turn right')
  assert.equal(await phone.isVisible('#phoneTilt'), false)

  // A native detector must ignore unrelated codes and release the camera
  // on backgrounding without disturbing the current game.
  await phone.evaluate(() => {
    window.BarcodeDetector = class {
      async detect() { return [{ rawValue: 'https://other.invalid/steering?join=012345' }] }
    }
  })
  await scan.tap()
  await phone.waitForFunction(() => document.querySelector('#scanStatus').textContent.includes('Use the Velocity'))
  await phone.evaluate(() => dispatchEvent(new Event('pagehide')))
  assert.equal(await phone.evaluate(() => window.track.readyState), 'ended')
  assert.equal(await phone.isVisible('#scanner'), false)
  await phone.evaluate(() => { window.turn = -48 })
  await game.waitForFunction(() => document.querySelector('#guideTitle').textContent === 'Turn left')
  assert.deepEqual(errors, [])
  console.log('Home-screen scanning, cancellation, manual fallback and rotation setup passed')
} finally {
  await browser.close()
}
