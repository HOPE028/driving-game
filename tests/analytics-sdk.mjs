// Offline privacy integration. Use an existing Playwright + Chrome and supply
// the approved 1.467.2 CDN assets as a local directory. Never use a live token.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const {chromium} = createRequire(import.meta.url)('playwright')
const site = 'https://hope028.github.io/driving-game/'
const assets = 'https://us-assets.i.posthog.com'
const api = 'https://us.i.posthog.com'
const google = 'https://www.googletagmanager.com'
const dir = process.argv[2]
assert.ok(dir, 'Supply a local directory of approved SDK files')
const manifest = JSON.parse(readFileSync(join(dir,'integrity.json')))
assert.equal(manifest.version, '1.467.2')
const app = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
function verified(file) {
  assert.match(file, /^[a-z0-9-]+\.js$/)
  const code = readFileSync(join(dir,file))
  const hash = 'sha384-' + createHash('sha384').update(code).digest('base64')
  assert.equal(hash, manifest.files[file])
  return code
}
const core = verified('array.js')
assert.ok(app('analytics.js').includes(manifest.files['array.js']), 'Unexpected SDK integrity pin')
const html = app('index.html').replace(/posthogToken: '[^']*'/, "posthogToken: 'phc_test'")
assert.ok(html.includes("posthogToken: 'phc_test'"))

// The recorder can gzip full DOM snapshots and individual mutation lists
// inside an already compressed request. Fail on undecodable data.
function inspect(body) {
  if (body[0] === 31 && body[1] === 139) body = gunzipSync(body)
  let text = body.toString('utf8')
  if (text.startsWith('data=')) text = Buffer.from(new URLSearchParams(text).get('data'),'base64').toString()
  return JSON.parse(text, (key, value) => {
    if (typeof value === 'string' && value.startsWith('\x1f\x8b')) {
      return JSON.parse(gunzipSync(Buffer.from(value, 'latin1')))
    }
    return value
  })
}

const marker = 'VelPrivateProbe'
function populate() {
  const lobby = document.createElement('section')
  lobby.id = 'lobbyPanel'
  document.body.append(lobby)
  for (const id of ['profilePanel','driverLabel','worldPanel','lobbyPanel','pairCode','phonePanel',
    'settingsPanel','hud','hardware','soundMixer','pausePanel','timesPanel','replay']) {
    const privateChild = document.createElement('span')
    privateChild.id = 'VelPrivateProbe' + id
    privateChild.textContent = 'VelPrivateProbeName'
    privateChild.title = 'VelPrivateProbeTitle'
    document.getElementById(id).append(privateChild)
  }
  for (const id of ['loginName','loginPassword','profileName']) {
    const input = document.getElementById(id)
    input.value = 'VelPrivateProbeInput'
    input.setAttribute('value',input.value)
  }
}

async function fixture(browser, {record=false, suffix='', saved, fail=false, referrer, delay} = {}) {
  const context = await browser.newContext({serviceWorkers:'block'})
  const page = await context.newPage()
  const requests = [], events = [], errors = []
  const cfg = {sessionRecording:record ? {endpoint:'/s/', sampleRate:1, minimumDurationMilliseconds:0,
    consoleLogRecordingEnabled:true, recordCanvas:false, networkPayloadCapture:{recordHeaders:false,recordBody:false}}
    : false, capturePerformance:true, autocapture_opt_out:false, hasFeatureFlags:true,
    supportedCompression:['gzip-js','base64']}
  if (saved) await page.addInitScript(p => localStorage['velocity.analytics'] ??= p, saved)
  page.on('pageerror', err => errors.push(err.message))
  await context.routeWebSocket('**/*', socket => { errors.push('Unexpected socket'); socket.close() })
  await context.route('**/*', async route => {
    const request = route.request()
    const {origin, pathname} = new URL(request.url())
    const js = body => route.fulfill({contentType:'text/javascript', body, headers:{'access-control-allow-origin':'*'}})
    const json = (value, status=200) => route.fulfill({json:value, status, headers:{'access-control-allow-origin':'*'}})
    try {
      if (origin === new URL(site).origin) {
        if (pathname === '/driving-game/') return route.fulfill({contentType:'text/html',body:html})
        if (pathname === '/driving-game/main.js') return js('(' + populate.toString() + ')()')
        if (/^\/driving-game\/(analytics|visit-features|visit-privacy)\.js$/.test(pathname)) {
          // PostHog suppresses automated browsers by default. Use its E2E
          // setting exclusively in this offline, fake-token test fixture.
          return js(app(pathname.split('/').pop()).replace('api_host: host,', 'api_host: host, opt_out_useragent_filter:true,'))
        }
        return route.fulfill({status:204})
      }
      requests.push(pathname)
      const raw = request.postDataBuffer()
      const data = raw && inspect(raw)
      for (const str of [request.url(), JSON.stringify(await request.allHeaders()), JSON.stringify(data) || '']) {
        if (str.includes(marker)) errors.push('Private marker in ' + pathname)
      }
      if (origin === google && pathname === '/gtag/js') return js('')
      if (origin === assets && pathname === '/array/phc_test/config') return json(cfg)
      if (origin === assets && pathname.startsWith('/static/1.467.2/')) {
        const file = pathname.split('/').pop()
        if (file === 'array.js' && delay) await delay
        return js(file === 'array.js' ? core : verified(file))
      }
      if (origin === api && pathname === '/flags/') {
        assert.equal(data.token, 'phc_test')
        return json({flags:{},featureFlags:{}})
      }
      if (origin === api && pathname === '/api/surveys/') return json({surveys:[]})
      if (origin === api && ['/e/', '/i/v0/e/', '/s/', '/capture/'].includes(pathname)) {
        events.push(...(data.batch || (Array.isArray(data) ? data : [data])))
        return json({status:1},fail && fail(events.at(-1)) ? 503 : 200)
      }
      errors.push('Unexpected request ' + origin + pathname)
    } catch (e) { errors.push(e.message.slice(0,150)) }
    await route.abort()
  })
  await page.goto(site + suffix, {referer:referrer})
  await page.waitForFunction(()=>!document.getElementById('visitPrivacy').hidden,null,{timeout:6000})
  return {page,context,requests,events,errors}
}

async function waitFor(test, description) {
  const deadline = Date.now() + 10000
  while (!test()) {
    assert.ok(Date.now() < deadline, description)
    await new Promise(resolve => setTimeout(resolve, 50))
  }
}

async function checkStorage(page) {
  const state = await page.evaluate(() => ({
    local:Object.keys(localStorage).filter(k=>!['velocity.analytics', '__ph_opt_in_out_phc_test',
      '__ph_opt_in_out_phc_test_out_at'].includes(k)),
    session:Object.keys(sessionStorage),
    cookies:!!document.cookie,
    privateData:[localStorage,sessionStorage].some(store => JSON.stringify(store).includes('VelPrivateProbe'))
  }))
  assert.deepEqual(state, {local:[],session:[],cookies:false,privateData:false})
}

const toggle = page => page.evaluate(()=>document.getElementById('visitToggle').click())
const play = page => page.evaluate(()=>window.dispatchEvent(new Event('velocity:play-start')))

async function checkBlocked(browser) {
  for (const options of [{saved:'decline'}, {suffix:'?v=ipad1&name='+marker},
    {suffix:'#race='+marker}, {referrer:site+'private?name='+marker}]) {
    const {page,context,requests,errors} = await fixture(browser,options)
    await play(page)
    await checkStorage(page)
    assert.deepEqual(errors, [])
    assert.deepEqual(requests, [])
    assert.equal(await page.evaluate(()=>window.posthog), undefined)
    await context.close()
  }
  let release
  const delay = new Promise(resolve => { release = resolve })
  const {page,context,requests,errors} = await fixture(browser,{delay})
  await waitFor(()=>requests.some(p=>p.endsWith('array.js')), 'Expected pending script')
  await play(page)
  await toggle(page)
  release()
  await page.waitForFunction(()=>window.posthog !== undefined, null, {timeout:5000})
  assert.equal(requests.length, 2)
  assert.deepEqual(errors, [])
  await checkStorage(page)
  await context.close()
  console.log('Decline, private query, invite, private referrer and late SDK passed.')
}

async function checkCapture(browser, record) {
  const {page,context,events,requests,errors} = await fixture(browser,{record,suffix:'?v=ipad1'})
  const hits = name => events.filter(e=>e.event===name)
  await waitFor(()=>hits('$pageview').length && requests.includes('/flags/'), 'Expected initial pageview and flags')
  if (record) await page.waitForFunction(()=>window.posthog?.sessionRecording?.started, null, {timeout:6000})
  await page.locator('#driverButton').click()
  await page.locator('#cars').click()
  await page.evaluate(async ()=>{
    document.querySelector('#driverLabel').textContent='VelPrivateProbeChanged'
    document.querySelector('#loginName').dispatchEvent(new Event('input',{bubbles:true}))
    document.querySelector('#profilePanel').setAttribute('title','VelPrivateProbeTitle')
    console.log('VelPrivateProbeConsole')
    await fetch('./test?name=VelPrivateProbeURL', {method:'POST',body:'VelPrivateProbeBody'})
  })
  await play(page)
  await play(page)
  await waitFor(()=>hits('game_started').length && hits('$autocapture').length, 'Expected drive and garage click')
  assert.equal(hits('game_started').length, 1)
  assert.equal(hits('$pageview').length, 1)
  assert.equal(hits('$autocapture').length, 1)
  const view = hits('$pageview')[0].properties
  assert.equal(view.token, 'phc_test')
  assert.equal(view.$current_url, site)
  assert.equal(view.$geoip_disable, true)
  assert.equal(view.$process_person_profile, false)
  assert.match(view.distinct_id, /^[a-f0-9-]{36}$/i)
  if (record) {
    await waitFor(()=>hits('$snapshot').length, 'Expected recorder flush')
    const chunks = hits('$snapshot').flatMap(e=>e.properties.$snapshot_data)
    assert.ok(chunks.some(s=>s.type===2 && s.data.node?.childNodes?.length), 'Missing decoded DOM')
    assert.ok(chunks.some(s=>s.type===3), 'No incremental snapshot')
  } else {
    assert.equal(requests.some(p=>p.includes('recorder') || p==='/s/'), false)
  }
  assert.deepEqual(errors, [])
  const other = await context.newPage()
  await other.goto(site+'?private='+marker)
  const before = requests.length
  await other.evaluate(()=>localStorage.setItem('velocity.analytics','decline'))
  await page.waitForFunction(()=>!document.getElementById('visitToggle').checked, null, {timeout:5000})
  assert.equal(await page.evaluate(()=>window.posthog.has_opted_out_capturing()), true)
  await checkStorage(page)
  await play(page)
  await page.evaluate(()=>window.posthog.capture('$pageview'))
  await page.reload()
  await page.waitForFunction(()=>!document.getElementById('visitPrivacy').hidden)
  assert.equal(await page.evaluate(()=>window.posthog), undefined)
  assert.deepEqual(requests.slice(before), [])
  await checkStorage(page)
  await toggle(page)
  await waitFor(()=>hits('$pageview').length===2, 'No pageview after explicit re-enable')
  assert.equal(hits('game_started').length, 1)
  assert.deepEqual(errors, [])
  await context.close()
  console.log('Pageview, click, drive, cross-tab withdrawal, reload and re-enable passed. Replay fixture', record)
}

async function checkRetries(browser, reenable) {
  const {page,context,events,requests,errors} = await fixture(browser,{fail:e=>e.event==='game_started'})
  await waitFor(()=>events.some(e=>e.event==='$pageview') && requests.includes('/flags/'), 'No event to retry')
  await play(page)
  await waitFor(()=>events.some(e=>e.event==='game_started'), 'No drive to retry')
  const before = requests.length
  await toggle(page)
  assert.deepEqual(requests.slice(before), [])
  await checkStorage(page)
  if (reenable) {
    await toggle(page)
    await page.locator('#cars').click()
    await waitFor(()=>events.some(e=>e.event==='$autocapture'), 'Re-enabled transport failed')
  }
  // Span two SDK retry polling ticks, then exercise its page-hide flush.
  await page.waitForTimeout(7500)
  if (reenable) await toggle(page)
  await page.reload()
  await page.waitForFunction(()=>!document.getElementById('visitPrivacy').hidden)
  if (!reenable) assert.deepEqual(requests.slice(before), [])
  assert.equal(events.filter(e=>e.event==='game_started').length, 1, 'Pre-withdrawal event retried')
  assert.equal(events.filter(e=>e.event==='$pageview').length, 1, 'Duplicate view after re-enable')
  await checkStorage(page)
  assert.deepEqual(errors, [])
  await context.close()
  console.log('HTTP 503 retry and page-hide withdrawal passed. Immediate re-enable', reenable)
}

const lock = join(process.platform === 'darwin' ? '/private/tmp' : tmpdir(), 'velocity-chrome.lock')
const owner = 'analytics-sdk ' + process.pid + ' ' + randomUUID()
mkdirSync(lock)
writeFileSync(join(lock,'owner'), owner, {flag:'wx'})
let browser
try {
  browser = await chromium.launch({channel:'chrome', headless:true, chromiumSandbox:true, args:[
    '--disable-background-networking','--disable-component-update','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND'
  ]})
  await checkBlocked(browser)
  await checkCapture(browser, false)
  await checkCapture(browser, true)
  await checkRetries(browser, false)
  await checkRetries(browser, true)
} finally {
  await browser?.close()
  if (readFileSync(join(lock,'owner'),'utf8') === owner) {
    unlinkSync(join(lock,'owner'))
    rmdirSync(lock)
  }
}
