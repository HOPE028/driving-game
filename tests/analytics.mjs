import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {readFile} from 'node:fs/promises'
import {driftTest} from './drift.mjs'

// Pass a fresh Playwright page. Simulate the published URL entirely from
// disk, including both SDKs. Never send test hits or join a room.
export async function analyticsTest(page) {
  const site = 'https://hope028.github.io/driving-game/'
  const id = 'G-ESY1LLC47K'
  const tag = 'https://www.googletagmanager.com/gtag/js?id=' + id
  const sdk = 'https://us-assets.i.posthog.com/static/1.467.2/array.js'
  const root = fileURLToPath(new URL('../', import.meta.url))
  const html = (await readFile(resolve(root, 'index.html'), 'utf8'))
    .replace(/posthogToken: '[^']*'/, "posthogToken: 'phc_test'")
  const mockSdk = `
    window.posthog = {
      hits: [], inits: 0, out: false,
      init(token, config) {
        if (token !== 'phc_test') throw new Error('Unexpected configuration')
        this.inits++
        this.config = config
        if (config.capture_pageview === true) this.capture('$pageview')
        return this
      },
      onFeatureFlags(callback) { callback(['velocity-drive-label']); return () => {} },
      getFeatureFlag() { return 'test' },
      getActiveMatchingSurveys(callback) {
        callback([{type:'api', id:crypto.randomUUID(), questions:[
          {id:crypto.randomUUID(), type:'rating', scale:5, question:'How would you rate Velocity?'}
        ]}])
      },
      capture(event, props = {}) {
        const result = this.config.before_send({event, properties: {
          ...props, $current_url: location.href, $referrer: document.referrer, username: 'private'
        }})
        if (result) this.hits.push(result)
      },
      set_config(changes) { Object.assign(this.config, changes) },
      has_opted_out_capturing() { return this.out },
      opt_in_capturing() { this.out = false },
      opt_out_capturing() { this.out = true },
      shutdown() { this.stopped = true },
      stopSessionRecording() { this.stopped = true }
    }
  `
  // Keep the browser's integrity check active for the exact bytes served by the mock.
  const mockIntegrity = 'sha384-' + createHash('sha384').update(mockSdk).digest('base64')
  const loader = await readFile(resolve(root, 'analytics.js'), 'utf8')
  const mockLoader = loader.replace(/const sdkIntegrity = 'sha384-[A-Za-z0-9+/]{64}'/,
    `const sdkIntegrity = '${mockIntegrity}'`)
  assert.notEqual(mockLoader, loader, 'Expected a pinned PostHog script in analytics.js')
  const requests = [], scripts = [], errors = []
  let block = false
  // Use the standard performance circuit and a drift-capable car on all reloads.
  await page.addInitScript(() => {
    if (window !== top) return
    localStorage['apex.prefs.2'] ??= JSON.stringify({track:'tsukuba',car:0,mapDetail:'performance',graphics:'performance'})
  })
  page.on('pageerror', error => errors.push(error.message))
  await page.routeWebSocket('**/*', socket => socket.close())
  await page.route('**/*', async route => {
    const request = route.request(), url = request.url()
    // The guest profile must still work when the account service is blocked.
    if (url.split('?')[0] === 'https://velocity-records.yaypasha.workers.dev/account')
      return route.abort('blockedbyclient')
    if (url === sdk) {
      scripts.push(await request.allHeaders())
      return route.fulfill({contentType:'text/javascript', headers:{'access-control-allow-origin':'*'}, body:mockSdk})
    }
    if (url === tag) {
      requests.push(await request.allHeaders())
      if (block) return route.abort('blockedbyclient')
      return route.fulfill({contentType:'text/javascript', body:'window.tagHash = location.hash; window.tagLoaded = true'})
    }
    if (url.startsWith(site)) {
      if (new URL(url).pathname === '/driving-game/') return route.fulfill({contentType:'text/html', body:html})
      const path = resolve(root, new URL(url).pathname.slice('/driving-game/'.length) || 'index.html')
      if (path === resolve(root, 'analytics.js')) return route.fulfill({contentType:'text/javascript', body:mockLoader})
      if (path.startsWith(root)) return route.fulfill({path})
    }
    errors.push('Unexpected request ' + url)
    await route.abort()
  })

  async function check(total, expectedInits = 1) {
    if (total) await page.waitForFunction(() => window.posthog?.inits)
    const queue = await page.evaluate(() => Array.from(window.dataLayer || [], args => Array.from(args)))
    assert.deepEqual(errors, [])
    assert.equal(requests.length, total)
    assert.equal(scripts.length, total)
    for (const headers of [...requests, ...scripts]) assert.equal(headers.referer, undefined)
    if (!total) return assert.deepEqual(queue, [])
    assert.equal(await page.getAttribute(`script[src="${sdk}"]`, 'integrity'), mockIntegrity)
    const {hits,inits} = await page.evaluate(() => ({hits:posthog.hits,inits:posthog.inits}))
    assert.equal(inits, expectedInits)
    assert.equal(hits[0].event, '$pageview')
    assert.equal(hits[0].properties.$current_url, site)
    assert.doesNotMatch(JSON.stringify(hits), /LocalTrackProbe|private|012345|example\.invalid/i)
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
    assert.doesNotMatch(JSON.stringify(queue), /LocalTrackProbe|private|012345|example\.invalid/i)
  }

  await page.goto(site + '?v=ipad1')
  await page.waitForFunction(() => window.tagLoaded)
  await check(1)
  assert.equal(await page.textContent('#driveLabel'), 'Start')
  assert.equal(await page.locator('#visitChoice').count(), 0)
  assert.equal(await page.evaluate(() => localStorage.getItem('velocity.analytics')), null)
  await page.click('#skipWheel')
  await page.click('#driverButton')
  assert.equal(await page.textContent('#profileHeading'), 'Create account')
  assert.equal(await page.locator('#loginPassword, #profilePanel a, #worldPanel a').count(), 0)
  await page.click('[data-access=guest]')
  await page.fill('#profileName','LocalTrackProbe')
  await page.click('#saveDriver')
  await page.waitForSelector('#driverLabel:has-text("LocalTrackProbe")')
  // Opening the garage mixer moves the controls out of the protected settings panel.
  await page.click('#dismiss')
  await page.click('#garage [popovertarget=soundMixer]')
  await page.waitForSelector('#soundMixer #volumeControls')
  // Check real DOM ancestry too, as new garage buttons and lobby rows are
  // assembled in JS. The mock cannot validate the SDK's encoded snapshots.
  const exposed = await page.evaluate(() => {
    const {session_recording:rec, autocapture:auto} = posthog.config
    return ['driverButton','driverLabel','profilePanel','profileName','accountFrame',
      'worldPanel','worldStatus','timesPanel','wheelStart','lobbyPanel','lobbyYou','quickMatch','joinQueue','quickRival','hud','rivals',
      'controlsPanel','hardware','pausePanel','soundMixer','volumeControls','result','view','cityMap'].filter(id => {
      const node = document.getElementById(id)
      return !node?.closest(rec.blockSelector) || !node.closest(auto.css_selector_ignorelist.join(',')) ||
        node.closest(auto.css_selector_allowlist.join(','))
    })
  })
  assert.deepEqual(exposed, [])
  await page.click('#soundMixer [popovertargetaction=hide]')
  assert.deepEqual(await page.evaluate(() => posthog.hits.map(hit => hit.event)), ['$pageview'])
  await page.click('#chooseTrack')
  await page.click('[data-circuit=city]')
  await page.click('#cityStart')
  assert.equal(await page.textContent('#drive span:visible'), 'Drive City')
  await page.click('#drive')
  await page.waitForSelector('#hud.touring #cityHud', {timeout:90000})
  assert.equal(await page.isVisible('#lapHud'), false)
  assert.equal(await page.isVisible('#worldStatus'), false)
  assert.deepEqual(await page.evaluate(() => posthog.hits.map(hit => hit.event)), ['$pageview','game_started'])
  await page.keyboard.press('Escape')
  await page.waitForSelector('#pausePanel')
  assert.equal(await page.isVisible('#pausePanel [data-open=times]'), false)
  await page.click('#pausePanel [data-open=settings]')
  const toggle = page.getByRole('checkbox', {name:'Game analytics'})
  assert.ok(await toggle.isChecked())
  assert.equal(await page.isVisible('#visitInfo'),false)
  await page.click('#aboutVisits')
  assert.equal(await page.getAttribute('#aboutVisits','aria-expanded'),'true')
  assert.ok(await page.isVisible('#visitInfo'))
  await page.click('#aboutVisits')
  assert.ok(await toggle.isChecked())
  await toggle.press('Space')
  assert.equal(await page.textContent('#driveLabel'), 'Drive')
  assert.equal(await page.isVisible('#visitSurvey'), false)
  assert.equal(await page.evaluate(id => window['ga-disable-' + id], id), true)
  assert.ok(await page.evaluate(() => posthog.out && posthog.stopped && posthog.config.disable_persistence))
  await page.evaluate(() => posthog.capture('$pageleave'))
  assert.equal(await page.evaluate(() => posthog.hits.length), 2)
  assert.equal(await page.evaluate(() => localStorage.getItem('velocity.analytics')), 'decline')
  assert.equal(await page.evaluate(() => 'visitToggle' in JSON.parse(localStorage.getItem('apex.prefs.2'))), false)
  await check(1)

  // Start counting from the opted-out reload. No tag should load until re-enabled.
  requests.length = scripts.length = 0
  await page.reload()
  await page.click('#skipWheel')
  await page.click('#garage [data-open=settings]')
  assert.equal(await toggle.isChecked(), false)
  assert.equal(await page.evaluate(() => window.posthog), undefined)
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
  await check(1)
  await toggle.uncheck()
  assert.equal(await page.evaluate(id => window['ga-disable-' + id], id), true)
  await toggle.check()
  assert.equal(await page.evaluate(id => window['ga-disable-' + id], id), false)
  assert.ok(await page.evaluate(() => !posthog.out && !posthog.config.disable_persistence))
  assert.equal(await page.evaluate(() => localStorage.getItem('velocity.analytics')), 'allow')
  await check(1, 2)
  if (size) await page.setViewportSize(size)

  await page.click('#visitSurvey summary')
  await page.waitForFunction(() => posthog.hits.some(hit => hit.event === 'survey shown'))
  await page.getByRole('button', {name:'4', exact:true}).click()
  await page.waitForSelector('#visitThanks')
  assert.equal(await page.evaluate(() => posthog.hits.at(-1).event), 'survey sent')
  await page.click('#dismiss')
  // Only a trusted public garage click may contribute to the heatmap.
  await page.evaluate(() => {
    window.points = []
    window.addEventListener('click', e => points.push({x:e.clientX,y:e.clientY,type:'click',attr:'private'}), true)
  })
  await page.click('#driverButton')
  await page.click('[data-access=guest]')
  await page.click('#profileName')
  await page.click('#dismiss')
  await page.click('#cars')
  await page.click('#dismiss')
  const heatmap = await page.evaluate(() => {
    const event = posthog.config.before_send({event:'$$heatmap',properties:{
      $heatmap_data:{'https://private.invalid/?token=private':[...points,{type:'mousemove',x:99,y:99}]}
    }})
    return event?.properties.$heatmap_data
  })
  assert.equal(heatmap?.[site]?.length, 1)
  assert.doesNotMatch(JSON.stringify(heatmap), /private|mousemove/)
  await check(1, 2)

  // Third-party code must never see arbitrary URL credentials, even with saved allow.
  const referer = 'https://hope028.github.io/private?email=test%40example.invalid'
  await page.goto(site + '?token=private', {referer})
  await page.waitForFunction(() => !document.getElementById('visitPrivacy').hidden)
  assert.equal(await page.evaluate(() => document.referrer), referer)
  assert.equal(requests.length, 1)
  assert.equal(scripts.length, 1)
  // Keep the invite visible until the preference is restored, even on fast machines.
  let resume
  const loading = new Promise(resolve => { resume = resolve })
  const delayCar = async route => { await loading; await route.fallback() }
  await page.route('**/*.glb*', delayCar)
  await page.goto(site + '?v=lobby1#race=012345')
  try {
    await page.waitForFunction(() => !document.getElementById('visitPrivacy').hidden)
    assert.equal(await page.evaluate(() => location.hash), '#race=012345')
    assert.equal(await page.evaluate(() => window.dataLayer), undefined)
    assert.equal(requests.length, 1)
    assert.equal(scripts.length, 1)
  } finally {
    resume()
    await page.unroute('**/*.glb*', delayCar)
  }
  await page.click('#skipWheel')
  await page.waitForSelector('#lobbyPanel')
  await page.waitForFunction(() => window.tagLoaded && !location.hash)
  assert.equal(await page.evaluate(() => window.tagHash), '')
  await check(2)

  block = true
  const failed = page.waitForEvent('requestfailed', request => request.url() === tag)
  await page.reload()
  await failed
  await page.click('#skipWheel')
  await driftTest(page)
  await check(3)
  assert.deepEqual(await page.evaluate(() => posthog.hits.map(hit => hit.event)), ['$pageview','game_started'])
}
