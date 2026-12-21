import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { authenticate, currentPlayer, throttle } from '../online/auth.js'
import { localDatabase } from '../online/local-db.mjs'

function setup(t) {
  const db = localDatabase()
  t.after(() => db.close())
  return db
}

const origin = 'https://velocity.test'
const request = (cookie = '', url = origin) => new Request(url, { headers: { cookie } })
const driver = () => ({ name: 'Velocity_42-X', password: randomBytes(16).toString('hex') })
const pair = login => login.cookie.split(';')[0]

test('registration hashes credentials and sessions, reauthentication rotates and logout revokes', async t => {
  const db = setup(t)
  const credentials = driver()
  const first = await authenticate('register', credentials, request(), db)
  assert.deepEqual(Object.keys(first).sort(), ['cookie', 'name'])
  assert.equal(first.name, credentials.name)
  assert.match(first.cookie, /^__Host-velocity=[a-f0-9]{64}; Max-Age=604800; Path=\/; HttpOnly; SameSite=Lax; Secure$/)
  const original = request('unrelated=foo; ' + pair(first) + '; test=bar')
  const player = await currentPlayer(original, db)
  assert.equal(player.name, credentials.name)
  assert.equal(player.avatar, 0)
  assert.match(player.hash, /^[a-f0-9]{64}$/)
  assert.ok(!first.cookie.includes(player.hash))
  assert.equal(await currentPlayer(request('__Host-velocity=' + player.hash), db), null)

  await authenticate('register', {...credentials, name: 'AnotherTest'}, request(), db)
  const { results: [a,b] } = await db.prepare('SELECT * FROM players ORDER BY id').all()
  assert.equal(a.id, player.id)
  assert.notEqual(a.salt, b.salt)
  assert.notEqual(a.password_hash, b.password_hash)
  assert.ok(!JSON.stringify([a,b]).includes(credentials.password))

  const otherCase = {...credentials, name: credentials.name.toLowerCase()}
  await assert.rejects(authenticate('register', otherCase, original, db), {status:409})
  for (const invalid of [{...credentials, name:'missing'}, {...credentials, password:driver().password}])
    await assert.rejects(authenticate('login', invalid, original, db),
      {status:401, message:'Incorrect driver name or password.'})
  assert.deepEqual(await currentPlayer(original, db), player)

  const next = await authenticate('login', otherCase, original, db)
  assert.equal(next.name, credentials.name)
  assert.notEqual(pair(first), pair(next))
  assert.equal(await currentPlayer(original, db), null)
  const fresh = request(pair(next))
  assert.equal((await currentPlayer(fresh, db)).id, player.id)
  const logout = await authenticate('logout', {}, fresh, db)
  assert.equal(logout.name, null)
  assert.match(logout.cookie, /^__Host-velocity=; Max-Age=0;/)
  assert.equal(await currentPlayer(fresh, db), null)
})

test('loopback-only development cookies are distinct and the server enforces expiry', async t => {
  const db = setup(t)
  const local = 'http://127.0.0.1:8088'
  const user = driver()
  await assert.rejects(authenticate('register', user, request('', 'http://velocity.test'), db), {status:403})
  for (const mode of ['embedded', 'temporary']) {
    const req = new Request(local, {headers:{'x-velocity-session':mode}})
    await assert.rejects(authenticate('register', user, req, db), {status:403})
  }
  const first = await authenticate('register', user, request('', local), db)
  assert.match(first.cookie, /^velocity-local=/)
  assert.doesNotMatch(first.cookie, /Secure/)
  assert.equal(await currentPlayer(request(pair(first)), db), null)
  const session = request(pair(first), local)
  assert.equal((await currentPlayer(session, db)).name, user.name)
  await db.prepare('UPDATE sessions SET expires = ?').bind(Date.now()).run()
  assert.equal(await currentPlayer(session, db), null)
})

test('registration and login accept 8–128 Unicode code points', async t => {
  const db = setup(t)
  for (const length of [8, 128]) {
    const user = {name:'Driver_' + length, password:'🔥'.repeat(length)}
    for (const action of ['register', 'login'])
      assert.equal((await authenticate(action, user, request(), db)).name, user.name)
  }
})

test('rejects malformed usernames, passwords and extra fields before touching the database', async () => {
  const user = driver()
  for (const name of [null, [], '<x>', 'xx', 'x'.repeat(21), 'a b', 'ok!\n', 'Føø', 'F4GG_0T', '---'])
    await assert.rejects(authenticate('register', {...user, name}, request()), {status:400})
  for (const password of [null, 1, [], 'x'.repeat(7), 'x'.repeat(129), '🔥'.repeat(7), 'x'.repeat(8)+'\udfff'])
    for (const action of ['register', 'login'])
      await assert.rejects(authenticate(action, {...user, password}, request()),
        {status:400, message:'Use a password with 8–128 characters.'})
  for (const body of [null, [], {...user, id: 1}, {...user, extra: true}])
    await assert.rejects(authenticate('login', body, request()), {status:400})
  await assert.rejects(authenticate('logout', {id: 1}, request()), {status:400})
})

test('login keeps working after a name is excluded from public profiles', async t => {
  const db = setup(t)
  const user = driver()
  const first = await authenticate('register', {...user, name:'  Ｔｅｓｔ-５ '}, request(), db)
  assert.equal(first.name, 'Test-5')
  await db.prepare('UPDATE players SET name = ?, avatar = 3').bind('a--').run()
  const old = await authenticate('login', {...user, name:'a--'}, request(), db)
  assert.equal((await currentPlayer(request(pair(old)), db)).avatar, 3)
})

test('rate limits cap concurrent attempts, isolate buckets and expire', async t => {
  const db = setup(t)
  const results = await Promise.allSettled(Array.from({length:8}, () => throttle(db, 'test', 2, 30)))
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 2)
  assert.equal(results.filter(r => r.reason?.status === 429).length, 6)
  await throttle(db, 'another', 2, 30)
  await db.prepare('UPDATE rate_limits SET expires = ?').bind(Date.now()).run()
  await throttle(db, 'test', 2, 30)
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM rate_limits').first('n'), 1)
})

test('login enforces both IP and case-insensitive name limits', async t => {
  const db = setup(t)
  const user = driver()
  await throttle(db, 'login:' + user.name.toLowerCase(), 1, 300)
  await db.prepare('UPDATE rate_limits SET attempts = 10').run()
  await assert.rejects(authenticate('login', user, request(), db), {status:429})
  await db.prepare('UPDATE rate_limits SET attempts = 20').run()
  await assert.rejects(authenticate('login', {...user, name:'NewDriver'}, request(), db), {status:429})
  await assert.rejects(authenticate('register', user, request(), db), {status:429})
})
