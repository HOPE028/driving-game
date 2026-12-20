// Optional integration test with an existing Miniflare installation.
// From the repository root, run node --test tests/online-worker.mjs.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { garageSetup, rules } from '../lap-conditions.js'

const { Miniflare, convertV4MiniflareOptions } = createRequire(import.meta.url)('miniflare')
const origin = 'https://velocity.test'

test('Worker and D1 register, edit, authenticate, separate personal and ranked laps and revoke', async t => {
  const options = {
    modules: [
      'online/worker', 'online/auth', 'online/errors', 'driver-profile', 'lap-conditions',
      'cars', 'tracks', 'layout', 'routes', 'stages', 'monaco', 'eifel', 'stage-surfaces', 'drift-layout',
      'city-layout', 'vehicle-contact'
    ].map(file => ({type:'ESModule', path:file + '.js'})),
    compatibilityDate:'2026-07-01', compatibilityFlags:['nodejs_compat'],
    d1Databases:['DB'], d1Persist:false, bindings:{ORIGIN:origin},
    cf:false, host:'127.0.0.1', outboundService:() => new Response(null, {status:403})
  }
  const mf = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(options) : options)
  t.after(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  // The current migrations use simple statements and full-line comments.
  for (const file of readdirSync('online').sort().filter(name => /^\d{4}-.+\.sql$/.test(name))) {
    const sql = readFileSync('online/' + file, 'utf8').replace(/^--.*$/gm, '')
    await db.batch(sql.split(';').filter(s => s.trim()).map(s => db.prepare(s)))
  }

  let cookie = ''
  async function post(action, body = {}, status = 200) {
    const response = await mf.dispatchFetch(origin + '/api/velocity/' + action, {
      method:'POST', headers:{'content-type':'application/json', cookie, origin, 'x-velocity':'1'},
      body:JSON.stringify(body)
    })
    const result = await response.json()
    assert.equal(response.status, status, action + ' ' + (result.error ?? ''))
    const session = response.headers.get('set-cookie')
    if (session) {
      assert.match(session, /Secure/)
      cookie = session.split(';')[0]
    }
    return result
  }

  const account = {name:'TestDriver', password:randomBytes(24).toString('hex')}
  await post('register', account)
  assert.equal((await post('session')).name, account.name)
  await post('register', account, 409)
  const profile = {name:'TestPilot', avatar:3, expectedName:account.name}
  await post('profile', {...profile, name:'xX_9F4G12xX'}, 400)
  await post('profile', profile)
  assert.equal((await post('session')).avatar, 3)
  await post('logout')
  assert.equal((await post('session')).name, null)
  await post('login', account, 401)
  await post('login', {...account, name:profile.name})

  const board = {rules, setup:garageSetup('tsukuba', 'r35', {abs:true, tc:true}, false)}
  for (const [clean, ticks] of [[true,8000], [false,7900]]) {
    const {id} = await post('start', {...board, expectedName:profile.name})
    // Advance this disposable fixture through a plausible length of wall time.
    await db.prepare('UPDATE attempts SET started=started-100000 WHERE id=?').bind(id).run()
    const lap = {...board, id, ticks, valid:true, clean}
    await post('finish', lap)
    await post('finish', lap, 409)
  }
  const {rows, own} = await post('board', board)
  assert.deepEqual(own, {personal:7900, ranked:8000, place:1})
  assert.deepEqual(rows, [{name:profile.name, avatar:3, ticks:8000, place:1}])
  assert.deepEqual((await post('session')).stats, {laps:2, clean:1, cars:1, tracks:1})
  const old = cookie
  await post('logout')
  cookie = old
  assert.equal((await post('board', board)).own, null)
  await post('start', {...board, expectedName:profile.name}, 401)
})
