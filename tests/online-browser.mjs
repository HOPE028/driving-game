// Optional. Uses an existing Playwright + Chrome. No live site, saved
// profiles, third-party services, persistent test accounts or storage.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { once } from 'node:events'
import { mkdirSync, writeFileSync, readFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { localDatabase } from '../online/local-db.mjs'
import { localServer } from '../online/local-server.mjs'
import worker from '../online/worker.js'
import { lobbyServer } from '../lobby-server.mjs'
import { analyticsTest } from './analytics.mjs'
import { raceCoastTest } from './multiplayer.mjs'
import { controls } from './lap-driver.js'

const {chromium} = createRequire(import.meta.url)('playwright')
let db, site, browser, server
const errors = []
const password = crypto.randomUUID().slice(0, 8)
const api = page => page.waitForResponse(r => r.url() === site + 'api/velocity/finish')
const legacy = JSON.stringify({time:50, frames:[1,2,3]})

const production = process.argv.includes('--production-assets')
function pagePolicy(path) {
  const section = readFileSync('online/dist/_headers', 'utf8').split('\n' + path + '\n')[1]?.split(/\n\//)[0]
  const policy = section?.match(/Content-Security-Policy: (.+)/)?.[1]
  assert.ok(policy, 'Missing CSP for ' + path)
  return {'Content-Security-Policy':policy}
}

async function open(staticOnly = false, link = '') {
  const page = await browser.newPage({serviceWorkers:'block',viewport:{width:1280,height:800}})
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', event => {
    if (event.type() === 'error' && event.text().includes('Content Security Policy')) errors.push('CSP error')
  })
  await page.addInitScript({content: 'window.control = ' + controls.toString()})
  await page.routeWebSocket('**/*', socket => socket.close())
  await page.route('**/*', async route => {
    const url = route.request().url()
    if (!url.startsWith(site)) return route.abort()
    if (staticOnly && url === site) return route.fulfill({path:'index.html'})
    if (production && !staticOnly && !url.startsWith(site + 'api/')) {
      const file = new URL(url).pathname.slice(1) || 'index.html'
      const headers = file === 'index.html' ? pagePolicy('/') : {}
      return route.fulfill({path:'online/dist/' + file, headers})
    }
    if (staticOnly && url.startsWith(site + 'api/')) errors.push('API call on static host')
    return route.continue()
  })
  if (!staticOnly) await page.addInitScript(legacy => {
    if (!localStorage.getItem('apex.prefs.2')) {
      localStorage.setItem('apex.prefs.2', JSON.stringify({
        track:'tsukuba', car:0, audio:false, mapDetail:'performance', graphics:'performance'
      }))
      localStorage.setItem('apex.2.r35.tsukuba.dry', legacy)
    }
  }, legacy)
  await page.goto(site + link)
  await page.click('#skipWheel', {timeout:60000})
  return page
}

async function check() {
  const page = await open(false, '#profile')
  const text = selector => page.innerText(selector)
  const until = (selector, value) => page.waitForFunction(([selector, value]) =>
    document.querySelector(selector).textContent.includes(value), [selector, value])
  await page.waitForSelector('#accountForm')
  assert.equal(await text('#profileHeading'), 'Create account')
  assert.equal(new URL(page.url()).hash, '')
  await page.click('[data-access=guest]')
  await page.fill('#profileName', 'R3T4RD')
  await page.click('#saveDriver')
  await until('#profileNotice','respectful')
  await page.fill('#profileName', 'Spitfire')
  await page.click('#saveDriver')
  await until('#driverLabel','Spitfire')
  await page.click('[data-access=register]')
  assert.match(await text('#registerHelp'), /8–128 characters/)
  await page.fill('#loginName','Local_01')
  await page.fill('#loginPassword',password.slice(0, 7))
  await page.click('#accountSubmit')
  await until('#profileNotice','Use a password with 8–128 characters.')
  await page.fill('#loginPassword',password)
  await page.click('#accountSubmit')
  await page.waitForSelector('#accountStats')
  assert.equal(await text('#totalLaps'), '0')
  await page.fill('#profileName','Local_02')
  await page.click('#driverPictures button:nth-child(3)')
  await page.click('#saveDriver')
  await until('#driverLabel','Local_02')
  await page.click('#dismiss')
  await page.click('[data-action=lobby]')
  await until('#lobbyYou','🦊 Local_02')
  await page.click('#dismiss')
  await page.reload()
  await page.click('#skipWheel', {timeout:60000})
  await until('#driverLabel','Local_02')
  assert.equal(await page.evaluate(() => localStorage.getItem('apex.2.r35.tsukuba.dry')), legacy)
  assert.ok(await page.evaluate(secret => !JSON.stringify(localStorage).includes(secret) &&
    !document.cookie.includes('velocity-local'), password))

  // Advance the real solo simulation in this test tab only. Pause at the
  // start line to let the server issue the attempt and adjust the elapsed
  // wall time only in the isolated fixture database.
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    Driving.prototype.step = function() { window.testTrial = this.trial }
    window.advance = () => {
      const trial = window.testTrial, {car,track,lap} = trial
      const approach = trial.approachTicks !== null
      for (let n=0; n<18000; n++) {
        if (trial.lap !== lap || approach && trial.approachTicks === null) return
        if ((window.tick ??= 0) % 12 === 0)
          window.keys = window.control(track,car.x,car.z,car.yaw,car.speed,trial.road.s,false)
        trial.step(window.keys)
        window.tick++
      }
      throw Error('The test driver did not cross the line')
    }
  })
  await page.click('#drive')
  await page.waitForFunction(() => !!window.testTrial)
  const start = page.waitForResponse(site + 'api/velocity/start')
  await page.evaluate(() => window.advance())
  assert.equal((await start).status(), 200)
  await until('#worldStatus','eligible')
  await db.prepare('UPDATE attempts SET started=?').bind(Date.now()-120000).run()
  const finish = api(page)
  await page.evaluate(() => window.advance())
  assert.deepEqual(await (await finish).json(), {clean:true})
  await page.keyboard.press('Escape')
  await page.click('#pausePanel [data-open=times]')
  assert.equal(await text('#timesTable tbody tr:first-child td:nth-child(2)'), '0:50.000')
  await page.click('#timesPanel [data-open=world]')
  await until('#worldTable','Local_02')
  assert.match(await text('#myTimes'), /Clean best/)
  await page.selectOption('#boardFilters select[aria-label="Traction control"]', 'false')
  await until('#boardNotice','No clean laps')
  await page.click('#useSetup')
  await page.waitForSelector('#worldTable')
  await page.click('#worldProfile')
  await until('#cleanLaps','1')
  await page.click('#signOut')
  await until('#driverLabel','Spitfire')
  await page.fill('#loginName','local_02')
  await page.fill('#loginPassword',password)
  await page.click('#accountSubmit')
  await until('#driverLabel','Local_02')
  assert.equal(await text('#totalLaps'),'1')
  await page.context().close()

  const guest = await open(false, '#world')
  await guest.waitForSelector('#worldTable')
  assert.match(await guest.innerText('#worldTable'), /Local_02/)
  assert.equal(await guest.isVisible('#myTimes'), false)
  await guest.route('**/api/velocity/board', route => route.abort())
  await guest.click('#refreshWorld')
  await guest.waitForSelector('#boardNotice:has-text("unavailable")')
  assert.equal(await guest.isVisible('#worldTable'), false)
  await guest.context().close()

  // With no saved preferences, the static game keeps the garage defaults.
  const offline = await open(true)
  await offline.waitForSelector('#drive')
  assert.equal(await offline.textContent('#name'), 'F1')
  assert.equal(await offline.textContent('#chooseTrack [data-track-name]'), 'Monaco')
  assert.equal(await offline.textContent('#detailName'), 'Max Max Max')
  assert.equal(await offline.inputValue('#graphics'), 'max')
  assert.equal(await offline.inputValue('#rivalDetail'), 'quality')
  await offline.click('#driverButton')
  assert.equal(await offline.isVisible('#loginPassword'), false)
  assert.equal(await offline.isVisible('#driverForm'), true)
  await offline.click('#profilePanel [data-open=world]')
  assert.match(await offline.innerText('#boardNotice'), /aren’t enabled/)
  await offline.click('#dismiss')
  await offline.click('#drive')
  await offline.waitForSelector('#hud')
  await offline.context().close()
  assert.deepEqual(errors, [])
  console.log('Online profile, lobby, simulated lap, public board, network failure and static guest and garage default checks passed.')
}

// Simulate both public HTTPS origins from disk. Let Chrome enforce the frame
// boundary and manage cookies, with the actual API backed by disposable SQLite.
async function checkPages() {
  const pages = 'https://hope028.github.io/driving-game/'
  const ORIGIN = 'https://velocity-records.yaypasha.workers.dev'
  const DB = localDatabase()
  const page = await browser.newPage({serviceWorkers:'block', viewport:{width:1280,height:800}})
  const form = page.frameLocator('#accountFrame')
  const policy = pagePolicy('/account')
  assert.match(policy['Content-Security-Policy'], /frame-ancestors https:\/\/hope028\.github\.io(?:;|$)/)
  let blocked = false
  page.on('pageerror', error => errors.push(error.message))
  await page.routeWebSocket('**/*', socket => socket.close())
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.href.startsWith(pages)) return route.fulfill({path:url.pathname.slice('/driving-game/'.length) || 'index.html'})
    if (url.origin !== ORIGIN) return route.abort()
    if (url.pathname === '/account') return route.fulfill({path:'online/dist/account.html', headers:policy})
    if (!url.pathname.startsWith('/api/velocity/')) return route.fulfill({path:'online/dist' + url.pathname})
    const headers = await req.allHeaders()
    assert.equal(headers.origin, ORIGIN)
    assert.equal(headers['x-velocity-session'], blocked ? 'temporary' : 'embedded')
    const response = await worker.fetch(new Request(req.url(), {
      method:req.method(), headers, body:req.postDataBuffer()
    }), {DB, ORIGIN})
    return route.fulfill({status:response.status, headers:Object.fromEntries(response.headers), body:await response.text()})
  })
  await page.addInitScript(({origin, secret}) => {
    if (window !== top) return
    localStorage.setItem('velocity.analytics','decline')
    localStorage.setItem('apex.prefs.2', JSON.stringify({
      car:0, track:'tsukuba', audio:false, mapDetail:'performance', graphics:'performance'
    }))
    window.addEventListener('message', event => {
      if (event.origin !== origin) return
      const text = JSON.stringify(event.data)
      if (text.includes(secret) || /[a-f0-9]{64}/.test(text)) throw Error('Credential exposed to the game')
    })
  }, {origin:ORIGIN, secret:password})

  async function submit() {
    await form.locator('#loginName').fill('PagesDriver')
    await form.locator('#loginPassword').fill(password)
    await form.locator('#accountSubmit').click()
    await page.waitForSelector('#accountStats')
    assert.equal(await page.textContent('#driverLabel'), 'PagesDriver')
    assert.equal(page.url(), pages)
    assert.equal(page.context().pages().length, 1)
  }

  try {
    await page.goto(pages)
    await page.click('#skipWheel', {timeout:60000})
    await page.click('#driverButton')
    assert.equal(await page.textContent('#profileHeading'), 'Create account')
    assert.equal(await page.getAttribute('[data-access=register]', 'aria-pressed'), 'true')
    await form.locator('#registerHelp').waitFor()
    assert.equal(await page.evaluate(() => document.querySelector('#accountFrame').contentDocument), null)
    assert.equal(await page.locator('#loginPassword').count(), 0)
    await page.click('[data-access=guest]')
    await page.waitForSelector('#driverForm')
    await page.click('[data-access=login]')
    await form.locator('#loginPassword[autocomplete=current-password]').waitFor()
    await page.click('#dismiss')
    await page.click('#driverButton')
    await form.locator('#loginPassword[autocomplete=new-password]').waitFor()
    assert.equal(await form.locator('#accountSubmit').textContent(), 'Create account')
    await submit()
    await page.reload()
    await page.click('#skipWheel', {timeout:60000})
    await page.waitForSelector('#driverLabel:has-text("PagesDriver")')
    await page.click('#driverButton')
    await page.click('#profilePanel [data-open=world]')
    await page.waitForSelector('#boardNotice:has-text("No clean laps")')
    await page.click('#worldProfile')
    await page.click('#signOut')
    await page.waitForSelector('#driverLabel:has-text("Sign in")')
    // With third-party storage unavailable, an existing account can still sign in.
    blocked = true
    await page.addInitScript(() => {
      if (window !== top) Object.defineProperty(document, 'cookie', {get:() => '', set:() => {}})
    })
    await page.reload()
    await page.click('#skipWheel', {timeout:60000})
    await page.click('#driverButton')
    await page.click('[data-access=login]')
    await form.locator('#loginPassword[autocomplete=current-password]').waitFor()
    await submit()
    await page.click('#signOut')
    await page.waitForSelector('#driverLabel:has-text("Sign in")')
    assert.deepEqual(errors, [])
    console.log('In-place Pages signup, session restore, leaderboard, logout and storage-blocked login passed.')
  } finally {
    await page.context().close()
    DB.close()
  }
}

// Optional combined pass. Each scenario gets its own contexts and the
// browser lock stays held until every page and loopback server closes.
async function checkIntegration() {
  const mock = await browser.newPage({serviceWorkers:'block', viewport:{width:1100,height:680}, reducedMotion:'reduce'})
  mock.setDefaultTimeout(60000)
  await mock.addInitScript(() => { window.RTCPeerConnection = undefined })
  await analyticsTest(mock)
  await mock.context().close()
  console.log('Mocked providers, city start, private panels, opt-out and invite checks passed.')

  const lan = lobbyServer(), pages = []
  try {
    lan.listen(0,'127.0.0.1')
    await once(lan,'listening')
    const origin = 'http://127.0.0.1:' + lan.address().port + '/'
    for (const [index,name] of ['PilotRed','PilotBlue'].entries()) {
      const page = await browser.newPage({serviceWorkers:'block', viewport:{width:960,height:600}, reducedMotion:'reduce'})
      pages.push(page)
      page.setDefaultTimeout(65000)
      page.on('pageerror', e => errors.push(e.message))
      await page.routeWebSocket('**/*', socket => socket.close())
      await page.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort())
      await page.addInitScript(() => {
        window.RTCPeerConnection = undefined
        localStorage.setItem('apex.prefs.2', JSON.stringify({
          car:0, track:'monaco', audio:false, mapDetail:'performance', graphics:'performance', rivalDetail:'performance'
        }))
      })
      await page.goto(origin)
      await page.click('#skipWheel')
      await page.click('#driverButton')
      await page.fill('#profileName',name)
      await page.click('#driverPictures button:nth-child(' + (index + 3) + ')')
      await page.click('#saveDriver')
      await page.waitForSelector('#driverLabel:has-text("' + name + '")')
      await page.click('#dismiss')
    }
    await raceCoastTest(pages[0], pages[1], ['🦊 PilotRed','🐼 PilotBlue'])
    assert.deepEqual(errors, [])
    console.log('Two-driver loopback race, profiles, coasting, resume and return to lobby passed.')
  } finally {
    await Promise.allSettled(pages.map(page => page.context().close()))
    lan.closeAllConnections()
    lan.close()
  }
}

const lock = (process.platform === 'darwin' ? '/private/tmp' : tmpdir()) + '/velocity-chrome.lock'
const owner = 'online-browser ' + process.pid + ' ' + crypto.randomUUID()
// An existing lock is another worktree's test. Never steal or clean it.
mkdirSync(lock)
writeFileSync(lock + '/owner', owner, {flag:'wx'})
try {
  db = localDatabase()
  server = await localServer(db)
  site = 'http://127.0.0.1:' + server.address().port + '/'
  browser = await chromium.launch({channel:'chrome', headless:true, args:[
    '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
  ]})
  await check()
  if (production) await checkPages()
  if (process.argv.includes('--combined')) await checkIntegration()
} finally {
  await browser?.close()
  if (server) {
    server.close()
    await once(server, 'close')
  }
  db?.close()
  if (readFileSync(lock + '/owner', 'utf8') === owner) {
    unlinkSync(lock + '/owner')
    rmdirSync(lock)
  }
}
