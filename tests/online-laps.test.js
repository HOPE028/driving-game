import test from 'node:test'
import assert from 'node:assert/strict'
import { boardKey, rules, switches } from '../lap-conditions.js'
import { localDatabase } from '../online/local-db.mjs'
import worker from '../online/worker.js'

const ORIGIN = 'https://velocity.test'
const setup = {
  track:'tsukuba', car:'r35', rain:false, tc:true, abs:true,
  steeringAssist:true, manual:false, damageEnabled:true, drivingLine:false
}

function service(t) {
  const DB = localDatabase()
  t.after(() => DB.close())
  const password = crypto.randomUUID()

  function request(action, driver, body, options = {}) {
    const {origin = ORIGIN, method = 'POST', headers, raw} = options
    return worker.fetch(new Request(origin + '/api/velocity/' + action, {
      method, body: method === 'GET' ? undefined : raw ?? JSON.stringify(body),
      headers: {origin, 'content-type':'application/json', 'x-velocity':'1', cookie:driver?.cookie ?? '', ...headers}
    }), {DB, ORIGIN})
  }

  async function post(action, driver, body = {}, status = 200) {
    const res = await request(action, driver, body)
    assert.equal(res.status, status, action + ' returned ' + res.status)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    const result = await res.json()
    if (status !== 200) assert.deepEqual(Object.keys(result), ['error'])
    return result
  }

  async function sign(name, action = 'register') {
    const res = await request(action, null, {name, password})
    assert.equal(res.status, 200)
    assert.equal((await res.json()).name, name)
    return {name, cookie:res.headers.get('set-cookie').split(';')[0]}
  }

  async function start(driver, conditions = setup, age = 180000) {
    const {id} = await post('start', driver, {rules, setup:conditions, expectedName:driver.name})
    // Simulate passage of time only inside this test's in-memory database.
    if (age) await DB.prepare('UPDATE attempts SET started=? WHERE id=?').bind(Date.now()-age, id).run()
    return {rules, setup:conditions, id, ticks:9000, valid:true, clean:true}
  }

  async function lap(driver, ticks, clean = true, conditions = setup) {
    const body = await start(driver, conditions)
    assert.deepEqual(await post('finish', driver, {...body, ticks, clean}), {clean})
  }
  const board = (driver, conditions = setup) => post('board', driver, {rules, setup:conditions})
  return {DB, request, post, sign, start, lap, board, password}
}

test('API requires same-origin JSON POSTs, bounds the body and fails closed', async t => {
  const {request} = service(t)
  for (const [options, status] of [
    [{method:'GET'}, 405],
    [{origin:'https://other.test'}, 403],
    [{headers:{origin:'https://other.test'}}, 403],
    [{headers:{origin:'https://hope028.github.io','x-velocity-session':'embedded'}}, 403],
    [{headers:{'x-velocity-session':'temporary','x-velocity':''}}, 403],
    [{headers:{'x-velocity-session':'unknown'}}, 403],
    [{headers:{'x-velocity-session':''}}, 403],
    [{headers:{'x-velocity':''}}, 403],
    [{headers:{'content-type':'text/plain'}}, 415],
    [{raw:'{bad'}, 400], [{raw:'[]'}, 400], [{raw:'null'}, 400],
    [{raw:' '.repeat(2049)}, 413], [{headers:{'content-length':'4096'}}, 413]
  ]) {
    const res = await request('session', null, {}, options)
    assert.equal(res.status, status)
    assert.equal(res.headers.has('access-control-allow-origin'), false)
    assert.equal(res.headers.get('cache-control'), 'no-store')
  }
})

test('embedded sessions use a separate partitioned cookie without replacing the first-party login', async t => {
  const {request, sign, post, password} = service(t)
  const first = await sign('Driver_A')
  const headers = {'x-velocity-session':'embedded'}
  const user = {name:'Driver_B', password}
  const res = await request('register', first, user, {headers})
  assert.deepEqual(await res.json(), {name:user.name})
  const cookie = res.headers.get('set-cookie')
  assert.match(cookie, /^__Host-velocity-pages=[a-f0-9]{64}; Max-Age=604800; Path=\/; HttpOnly; SameSite=None; Secure; Partitioned$/)
  const both = {cookie:first.cookie + '; ' + cookie.split(';')[0]}
  const session = async driver => (await request('session', driver, {}, {headers})).json()
  assert.deepEqual(await session(first), {name:null})
  assert.equal((await session(both)).name, user.name)
  assert.equal((await post('session', both)).name, first.name)
  const out = await request('logout', both, {}, {headers})
  assert.deepEqual(await out.json(), {name:null})
  assert.match(out.headers.get('set-cookie'), /^__Host-velocity-pages=; Max-Age=0; Path=\/; HttpOnly; SameSite=None; Secure; Partitioned$/)
  assert.deepEqual(await session(both), {name:null})
  assert.equal((await post('session', both)).name, first.name)
})

test('temporary sessions ignore cookies, expire within two hours, rotate on login and revoke on logout', async t => {
  const {DB, request, sign, post, password} = service(t)
  const first = await sign('Driver_A')
  const user = {name:'Driver_B', password}
  async function temporary(action, token, body = {}) {
    const headers = {'x-velocity-session':'temporary'}
    if (token) headers.authorization = 'Bearer ' + token
    const response = await request(action, first, body, {headers})
    assert.equal(response.status, 200)
    assert.equal(response.headers.has('set-cookie'), false)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return response.json()
  }
  const {name, token} = await temporary('register', null, user)
  assert.equal(name, user.name)
  assert.match(token, /^[a-f0-9]{64}$/)
  const row = await DB.prepare('SELECT hash, expires FROM sessions ORDER BY expires LIMIT 1').first()
  assert.notEqual(row.hash, token)
  assert.ok(row.expires > Date.now() && row.expires <= Date.now() + 7200000)
  assert.deepEqual(await temporary('session'), {name:null})
  assert.deepEqual(await temporary('session', first.cookie.split('=')[1]), {name:null})
  assert.deepEqual(await post('session', {cookie:'__Host-velocity=' + token}), {name:null})
  assert.deepEqual(await temporary('session', token), {name, avatar:0, stats:{laps:0, clean:0, cars:0, tracks:0}})
  const next = await temporary('login', token, user)
  assert.match(next.token, /^[a-f0-9]{64}$/)
  assert.deepEqual(await temporary('session', token), {name:null})
  assert.equal((await temporary('session', next.token)).name, name)
  assert.deepEqual(await temporary('logout', next.token), {name:null})
  assert.deepEqual(await temporary('session', next.token), {name:null})
  assert.equal((await post('session', first)).name, first.name)
})

test('guests can read only public records and cannot submit, including under a claimed name', async t => {
  const {post, sign, start, board} = service(t)
  const a = await sign('Driver_A')
  const lap = await start(a)
  assert.deepEqual(await post('session'), {name:null})
  await post('start', null, {rules, setup, expectedName:a.name}, 401)
  await post('finish', null, lap, 401)
  await post('start', a, {rules, setup, expectedName:'Another'}, 401)
  await post('finish', a, {...lap, clean:false})
  assert.deepEqual(await board(), {name:null, own:null, rows:[]})
  assert.deepEqual((await board(a)).own, {personal:9000, ranked:null, place:null})
})

test('renaming a profile keeps lap ownership, updates public identity and changes the login name', async t => {
  const {sign, post, lap, board, password} = service(t)
  const a = await sign('Driver_A'), b = await sign('Driver_B')
  await lap(a, 9000)
  const change = {name:'Driver_C', avatar:7, expectedName:a.name}
  await post('profile', null, change, 401)
  await post('profile', b, change, 401)
  await post('profile', a, {...change, name:b.name.toLowerCase()}, 409)
  for (const name of ['---', '<b>', 'r3t4rd', 'a\u200Bbcd'])
    await post('profile', a, {...change, name}, 400)
  for (const avatar of [-1, 8, 1.5, '1', 'https://other.test/pic.png'])
    await post('profile', a, {...change, avatar}, 400)
  assert.deepEqual(await post('profile', a, change), {name:change.name, avatar:7})
  await post('profile', a, change, 401) // stale tab
  await post('login', null, {name:a.name, password}, 401)
  const fresh = await sign(change.name, 'login')
  assert.deepEqual(await post('session', fresh), {
    name:change.name, avatar:7, stats:{laps:1, clean:1, cars:1, tracks:1}
  })
  assert.deepEqual((await board()).rows, [{name:change.name, avatar:7, place:1, ticks:9000}])
  assert.equal((await board(fresh)).own.personal, 9000)
  assert.equal((await board(b)).own, null)
})

test('private personal bests stay separate from ranked bests and equal ticks share a place', async t => {
  const {sign, lap, board, post} = service(t)
  const b = await sign('Driver_B'), c = await sign('Driver_C'), a = await sign('Driver_A')
  await lap(b, 8800, false)
  await lap(b, 9900)
  await lap(b, 9000)
  await lap(b, 9500)
  await lap(b, 8500, false)
  await lap(c, 9001)
  await lap(a, 9000)
  const rows = [
    {name:a.name, avatar:0, place:1, ticks:9000},
    {name:b.name, avatar:0, place:1, ticks:9000},
    {name:c.name, avatar:0, place:3, ticks:9001}
  ]
  assert.deepEqual(await board(), {name:null, rows, own:null})
  assert.deepEqual(await board(b), {name:b.name, rows, own:{personal:8500, ranked:9000, place:1}})
  assert.deepEqual((await board(c)).own, {personal:9001, ranked:9001, place:3})
  assert.deepEqual((await post('session', b)).stats, {laps:5, clean:3, tracks:1, cars:1})
})

test('public rows are bounded, while the driver can see their own rank beyond the top 20', async t => {
  const {DB, sign, lap, board} = service(t)
  const player = await sign('Driver_X')
  await lap(player, 9000)
  // Fill the leaderboard directly with synthetic lower times, no real logins.
  for (let i = 1; i <= 21; i++) {
    const {id} = await DB.prepare("INSERT INTO players(name,salt,password_hash) VALUES (?,'','') RETURNING id")
      .bind('Fixture_' + i).first()
    await DB.prepare('INSERT INTO records(player,board,track,car,laps,clean,personal,ranked) VALUES (?,?,?,?,1,1,?,?)')
      .bind(id, boardKey(setup), setup.track, setup.car, 8000+i, 8000+i).run()
  }
  const {rows, own} = await board(player)
  assert.equal(rows.length, 20)
  assert.equal(rows.at(-1).ticks, 8020)
  assert.deepEqual(own, {personal:9000, ranked:9000, place:22})
})

test('each track, car, weather and assist combination has its own best and counts toward stats', async t => {
  const {sign, lap, board, post} = service(t)
  const a = await sign('Driver_A')
  const setups = [setup, {...setup, track:'mesa'}, {...setup, track:'kelo'}, {...setup, car:'f1'},
    ...Object.keys(switches).map(key => ({...setup, [key]:!setup[key]}))]
  for (const [i, conditions] of setups.entries()) {
    assert.deepEqual((await board(a, conditions)).rows, [])
    await lap(a, 14000+i, true, conditions)
  }
  for (const [i, conditions] of setups.entries()) {
    const {own, rows} = await board(a, conditions)
    assert.equal(own.personal, 14000+i)
    assert.equal(rows[0].ticks, 14000+i)
  }
  assert.deepEqual((await post('session', a)).stats, {laps:setups.length, clean:setups.length, tracks:3, cars:2})
})

test('invalid or outdated setups, race and drift fields, identity overrides and malformed finishes fail', async t => {
  const {sign, post, start, board} = service(t)
  const a = await sign('Driver_A')
  const begin = {rules, setup, expectedName:a.name}
  await post('start', a, {...begin, rules:rules+1}, 400)
  for (const change of [
    {car:'unknown'}, {track:'drift'}, {track:'city'}, {track:'unknown'}, {duel:true},
    {mode:'race'}, {tc:0}, {abs:undefined}, {rain:'false'}, {manual:null}
  ]) await post('start', a, {...begin, setup:{...setup, ...change}}, 400)
  const lap = await start(a)
  for (const change of [
    {player:1}, {name:'Another'}, {rules:rules-1}, {duel:true}, {valid:false}, {valid:1},
    {clean:undefined}, {clean:1}, {clean:'true'}, {ticks:'9000'}, {ticks:9000.5}, {ticks:0},
    {ticks:2044}, {ticks:432001}, {id:null}, {id:'missing'}, {setup:null}
  ]) await post('finish', a, {...lap, ...change}, 400)
  assert.equal((await board(a)).own, null)
})

test('attempts require the original session, setup, server start and plausible elapsed time', async t => {
  const {sign, start, post, board} = service(t)
  const a = await sign('Driver_A'), b = await sign('Driver_B'), other = await sign(a.name, 'login')
  const lap = await start(a)
  await post('finish', b, lap, 409)
  await post('finish', other, lap, 409)
  await post('finish', a, {...lap, id:crypto.randomUUID()}, 409)
  await post('finish', a, {...lap, setup:{...setup, tc:false}}, 409)
  await post('finish', a, await start(a, setup, 0), 409)
  await post('finish', a, await start(a, setup, 3601000), 409)
  assert.equal((await board(a)).own, null)
  assert.equal((await board(b)).own, null)
})

test('concurrent retries consume one attempt once and distinct laps retain both minima', async t => {
  const {request, sign, start, post, board} = service(t)
  const a = await sign('Driver_A')
  const body = await start(a)
  const replies = await Promise.all([request('finish', a, body), request('finish', a, body)])
  assert.deepEqual(replies.map(r => r.status).sort(), [200, 409])
  await post('finish', a, body, 409)
  const laps = await Promise.all([start(a), start(a), start(a)])
  await Promise.all(laps.map((lap, i) => post('finish', a, {...lap, ticks:8100+i, clean:i !== 0})))
  assert.deepEqual((await board(a)).own, {personal:8100, ranked:8101, place:1})
  assert.deepEqual((await post('session', a)).stats, {laps:4, clean:3, tracks:1, cars:1})
})

test('start and finish rate limits apply independently to each player', async t => {
  const {sign, post, start, lap} = service(t)
  const a = await sign('Driver_A'), b = await sign('Driver_B')
  const first = await start(a)
  for (let i = 1; i < 30; i++) await start(a)
  await post('start', a, {rules, setup, expectedName:a.name}, 429)
  await post('finish', a, first)
  for (let i = 1; i < 30; i++) await post('finish', a, first, 409)
  await post('finish', a, first, 429)
  await lap(b, 9000)
})

test('logout abandons a lap and session expiry revokes access to private results', async t => {
  const {DB, sign, start, lap, post, board} = service(t)
  const a = await sign('Driver_A')
  await lap(a, 8400, false)
  const pending = await start(a)
  await post('logout', a)
  await post('finish', a, pending, 401)
  const fresh = await sign(a.name, 'login')
  await post('finish', fresh, pending, 409)
  assert.equal((await board(fresh)).own.personal, 8400)
  const next = await start(fresh)
  await DB.prepare('UPDATE sessions SET expires=?').bind(Date.now()-1).run()
  await post('finish', fresh, next, 401)
  assert.deepEqual(await post('session', fresh), {name:null})
  assert.deepEqual(await board(fresh), {name:null, own:null, rows:[]})
})
