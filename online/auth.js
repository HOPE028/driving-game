import { Buffer } from 'node:buffer'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { ApiError } from './errors.js'
import { driverName, loginName, nameHelp } from '../driver-profile.js'

const lifetime = 7 * 24 * 60 * 60
const digest = text => createHash('sha256').update(text).digest('hex')

// Keep the working set within a Worker isolate. See OWASP Password Storage
// Cheat Sheet, scrypt 16 MiB profile. Always run the KDF, even on a login miss.
function derive(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(password, Buffer.from(salt, 'hex'), 32, { N: 16384, r: 8, p: 5 },
      (error, key) => error ? reject(error) : resolve(key))
  })
}

// One fixed window per key across isolates. The conditional increment and
// expiry cleanup run in a D1 transaction, so concurrent requests share a cap.
export async function throttle(db, key, limit, seconds) {
  const now = Date.now()
  const [, update] = await db.batch([
    db.prepare('DELETE FROM rate_limits WHERE expires <= ?').bind(now),
    db.prepare(`INSERT INTO rate_limits (bucket, attempts, expires) VALUES (?, 1, ?)
      ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1
      WHERE attempts < ? RETURNING attempts`).bind(digest(key), now + seconds * 1000, limit)
  ])
  if (!update.results.length) throw new ApiError(429, 'Too many requests. Try again later.')
}

function session(request) {
  const url = new URL(request.url)
  const local = url.protocol === 'http:' && url.hostname === '127.0.0.1'
  if (!local && url.protocol !== 'https:') throw new ApiError(403, 'Sign in over HTTPS.')
  const name = local ? 'velocity-local' : '__Host-velocity'
  const cookies = (request.headers.get('cookie') ?? '').split(';')
  const entry = cookies.map(c => c.trim()).find(c => c.startsWith(name + '='))
  const token = entry?.slice(name.length + 1) ?? ''
  return {
    hash: /^[a-f0-9]{64}$/.test(token) ? digest(token) : null,
    cookie: value => `${name}=${value}; Max-Age=${value ? lifetime : 0}; Path=/; HttpOnly; SameSite=Lax${local ? '' : '; Secure'}`
  }
}

export async function currentPlayer(request, db) {
  const { hash } = session(request)
  if (!hash) return null
  return db.prepare(`SELECT p.id, p.name, p.avatar, s.hash FROM sessions s
    JOIN players p ON p.id = s.player WHERE s.hash = ? AND s.expires > ?`)
    .bind(hash, Date.now()).first()
}

// The caller checks the request origin, method, JSON type and size.
export async function authenticate(action, body, request, db) {
  const { hash, cookie } = session(request)
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new ApiError(400, 'Invalid account request.')
  if (action === 'logout') {
    if (Object.keys(body).length) throw new ApiError(400, 'Unexpected logout fields.')
    if (hash) await db.prepare('DELETE FROM sessions WHERE hash = ?').bind(hash).run()
    return { name: null, cookie: cookie('') }
  }
  const name = action === 'register' ? driverName(body.name) : loginName(body.name)
  if (!['login', 'register'].includes(action) || Object.keys(body).length !== 2 || !name)
    throw new ApiError(400, nameHelp)
  const { password } = body
  const length = typeof password === 'string' ? [...password].length : 0
  if (length < 15 || length > 128 ||
      /[\ud800-\udfff]/u.test(password))
    throw new ApiError(400, 'Use a password with 15–128 characters.')

  // Only trust the edge-supplied IP. The local adapter uses one shared bucket.
  const ip = request.headers.get('cf-connecting-ip') || 'local'
  await throttle(db, 'auth:' + ip, 20, 300)
  let player
  if (action === 'register') {
    await throttle(db, 'register:' + ip, 5, 3600)
    const salt = randomBytes(16).toString('hex')
    const key = await derive(password, salt)
    player = await db.prepare(`INSERT INTO players (name, salt, password_hash) VALUES (?, ?, ?)
      ON CONFLICT(name) DO NOTHING RETURNING id, name`).bind(name, salt, key.toString('hex')).first()
    if (!player) throw new ApiError(409, 'That driver name is taken.')
  } else {
    await throttle(db, 'login:' + name.toLowerCase(), 10, 300)
    player = await db.prepare('SELECT id, name, salt, password_hash FROM players WHERE name = ?')
      .bind(name).first()
    const key = await derive(password, player?.salt ?? randomBytes(16).toString('hex'))
    if (!player || !timingSafeEqual(key, Buffer.from(player.password_hash, 'hex')))
      throw new ApiError(401, 'Incorrect driver name or password.')
  }

  const token = randomBytes(32).toString('hex')
  const now = Date.now()
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE hash = ? OR expires <= ?').bind(hash, now),
    db.prepare('INSERT INTO sessions (hash, player, expires) VALUES (?, ?, ?)')
      .bind(digest(token), player.id, now + lifetime * 1000)
  ])
  return { name: player.name, cookie: cookie(token) }
}
