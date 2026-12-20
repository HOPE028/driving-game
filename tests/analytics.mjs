import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {driftTest} from './drift.mjs'

// Pass a fresh Playwright page. Simulate the published URL entirely from
// disk, including a stand-in for gtag.js. Never send test hits or join a room.
export async function analyticsTest(page) {
  const site = 'https://hope028.github.io/driving-game/'
  const id = 'G-ESY1LLC47K'
  const tag = 'https://www.googletagmanager.com/gtag/js?id=' + id
  const root = fileURLToPath(new URL('../', import.meta.url))
  const requests = [], errors = []
  let block = false
  page.on('pageerror', error => errors.push(error.message))
  await page.routeWebSocket('**/*', socket => socket.close())
  await page.route('**/*', async route => {
    const request = route.request(), url = request.url()
    if (url === tag) {
      requests.push(await request.allHeaders())
      if (block) return route.abort('blockedbyclient')
      return route.fulfill({contentType:'text/javascript', body:'window.tagHash = location.hash; window.tagLoaded = true'})
    }
    if (url.startsWith(site)) {
      const path = resolve(root, new URL(url).pathname.slice('/driving-game/'.length) || 'index.html')
      if (path.startsWith(root)) return route.fulfill({path})
    }
    errors.push('Unexpected request ' + url)
    await route.abort()
  })

  async function check(total) {
    const queue = await page.evaluate(() => Array.from(window.dataLayer || [], args => Array.from(args)))
    assert.deepEqual(errors, [])
    assert.equal(requests.length, total)
    for (const headers of requests) assert.equal(headers.referer, undefined)
    if (!total) return assert.deepEqual(queue, [])
    // A single config sends the standard page view. No manual events.
    assert.deepEqual(queue.map(args => args[0]), ['consent', 'js', 'config'])
    assert.deepEqual(queue[0].slice(1), ['default', {
      analytics_storage:'granted', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'
    }])
    const [, destination, fields] = queue[2]
    assert.equal(destination, id)
    assert.notEqual(fields.send_page_view, false)
    assert.equal(fields.page_location, site)
    assert.equal(fields.page_title, 'Velocity – Race to Win')
    assert.equal(fields.page_referrer, '')
    assert.equal(fields.ignore_referrer, true)
    assert.equal(fields.cookie_path, '/driving-game/')
    assert.equal(fields.cookie_expires, 0)
    assert.equal(fields.allow_google_signals, false)
    assert.equal(fields.allow_ad_personalization_signals, false)
    assert.doesNotMatch(JSON.stringify(queue), /private|012345|example\.invalid/i)
  }

  await page.goto(site)
  await page.waitForFunction(() => window.tagLoaded)
  await check(1)
  assert.equal(await page.locator('#visitChoice').count(), 0)
  assert.equal(await page.evaluate(() => localStorage.getItem('velocity.analytics')), null)
  await page.click('#skipWheel')
  await page.click('#garage [data-open=settings]')
  const toggle = page.getByRole('checkbox', {name:'Google Analytics'})
  assert.ok(await toggle.isChecked())
  await toggle.press('Space')
  assert.equal(await page.evaluate(id => window['ga-disable-' + id], id), true)
  assert.equal(await page.evaluate(() => localStorage.getItem('velocity.analytics')), 'decline')
  assert.equal(await page.evaluate(() => 'visitToggle' in JSON.parse(localStorage.getItem('apex.prefs.2'))), false)
  await check(1)

  // Start counting from the opted-out reload. No tag should load until re-enabled.
  requests.length = 0
  await page.reload()
  await page.click('#skipWheel')
  await page.click('#garage [data-open=settings]')
  assert.equal(await toggle.isChecked(), false)
  await check(0)
  // On short screens the public privacy notice must not squeeze out the
  // active tab. Reach its toggle, then switch tabs without a stale offset.
  const size = page.viewportSize()
  await page.setViewportSize({width:568, height:320})
  await page.click('#displayTab')
  await page.selectOption('#cameraFeel', 'fun')
  await page.selectOption('#rivalDetail', 'quality')
  await toggle.scrollIntoViewIfNeeded()
  await page.click('#controlsTab')
  assert.ok(await page.evaluate(() => {
    const content = document.getElementById('settingsContent')
    // Phone and controller settings now precede keyboard steering.
    const slider = document.querySelector('#settingsControls input[type=range]').getBoundingClientRect()
    const box = content.getBoundingClientRect()
    return content.scrollTop === 0 && slider.height > 0 && slider.top >= box.top && slider.bottom <= box.bottom
  }))
  await page.locator('#steeringSensitivity').click({trial:true})
  await check(0)
  await toggle.check()
  await page.waitForFunction(() => window.tagLoaded)
  await toggle.uncheck()
  assert.equal(await page.evaluate(id => window['ga-disable-' + id], id), true)
  await toggle.check()
  assert.equal(await page.evaluate(id => window['ga-disable-' + id], id), false)
  assert.equal(await page.evaluate(() => localStorage.getItem('velocity.analytics')), 'allow')
  await check(1)
  if (size) await page.setViewportSize(size)

  const referer = 'https://hope028.github.io/private?email=test%40example.invalid'
  // Keep the invite visible until the preference is restored, even on fast machines.
  let resume
  const loading = new Promise(resolve => { resume = resolve })
  const delayCar = async route => { await loading; await route.fallback() }
  await page.route('**/*.glb*', delayCar)
  await page.goto(site + '?v=rivals2&utm_source=private#race=012345', {referer})
  try {
    await page.waitForFunction(() => !document.getElementById('visitPrivacy').hidden)
    assert.equal(await page.evaluate(() => location.hash), '#race=012345')
    assert.equal(await page.evaluate(() => window.dataLayer), undefined)
    assert.equal(requests.length, 1)
  } finally {
    resume()
    await page.unroute('**/*.glb*', delayCar)
  }
  await page.click('#skipWheel')
  await page.waitForSelector('#lobbyPanel')
  await page.waitForFunction(() => window.tagLoaded && !location.hash)
  assert.equal(await page.evaluate(() => window.tagHash), '')
  assert.equal(await page.evaluate(() => document.referrer), referer)
  await check(2)

  block = true
  const failed = page.waitForEvent('requestfailed', request => request.url() === tag)
  await page.reload()
  await failed
  await page.click('#skipWheel')
  await driftTest(page)
  await check(3)
}
