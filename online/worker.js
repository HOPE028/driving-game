import { ApiError } from './errors.js'
import { authenticate, currentPlayer, throttle } from './auth.js'
import { boardKey, rules } from '../lap-conditions.js'
import { layoutFor } from '../layout.js'
import { driverName, validAvatar, nameHelp } from '../driver-profile.js'

const api = '/api/velocity/'
const maxBody = 2048
const hour = 3600000

function reply(body, status = 200, cookie) {
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin'
  }
  if (cookie) headers['Set-Cookie'] = cookie
  return Response.json(body, {status, headers})
}

function fields(body, keys) {
  if (Object.keys(body).length !== keys.length || !keys.every(k => Object.hasOwn(body, k)))
    throw new ApiError(400, 'Unexpected request fields.')
}

async function payload(request) {
  if (request.headers.get('content-type') !== 'application/json')
    throw new ApiError(415, 'Send JSON.')
  if (Number(request.headers.get('content-length')) > maxBody)
    throw new ApiError(413, 'Request too large.')
  const reader = request.body?.getReader()
  if (reader) {
    const bytes = new Uint8Array(maxBody)
    let length = 0
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (length + value.length > maxBody) {
        reader.cancel().catch(() => {})
        throw new ApiError(413, 'Request too large.')
      }
      bytes.set(value, length)
      length += value.length
    }
    try {
      const body = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0, length)))
      if (body && typeof body === 'object' && !Array.isArray(body)) return body
    } catch {}
  }
  throw new ApiError(400, 'Invalid JSON.')
}

async function profile(db, player) {
  if (!player) return {name:null}
  const stats = await db.prepare(`
    SELECT COALESCE(SUM(laps),0) AS laps, COALESCE(SUM(clean),0) AS clean,
           COUNT(DISTINCT track) AS tracks, COUNT(DISTINCT car) AS cars
    FROM records WHERE player=?`).bind(player.id).first()
  return {name: player.name, avatar:player.avatar, stats}
}

async function editProfile(db, player, body) {
  if (!player || body.expectedName !== player.name) throw new ApiError(401, 'Reopen your profile.')
  fields(body, ['name','avatar','expectedName'])
  const name = driverName(body.name)
  if (!name) throw new ApiError(400, nameHelp)
  if (!validAvatar(body.avatar)) throw new ApiError(400, 'Choose a driver picture.')
  await throttle(db, 'edit:' + player.id, 10, 300)
  const updated = await db.prepare(`
    UPDATE OR IGNORE players SET name=?, avatar=?
    WHERE id=? AND name=? AND EXISTS (
      SELECT 1 FROM sessions WHERE hash=? AND player=players.id AND expires>?)
    RETURNING name, avatar`)
    .bind(name, body.avatar, player.id, player.name, player.hash, Date.now()).first()
  if (!updated) throw new ApiError(409, 'Name unavailable or profile changed. Try again.')
  return updated
}

async function board(db, key, player) {
  // Equal ticks share a rank. Break display ties by name. Include the
  // signed-in driver's own result even when outside the first 20.
  const [top, own] = await db.batch([
    db.prepare(`
      SELECT name, avatar, ranked AS ticks, RANK() OVER (ORDER BY ranked) AS place
      FROM records JOIN players ON players.id=player
      WHERE board=? AND ranked IS NOT NULL
      ORDER BY ranked, name LIMIT 20`).bind(key),
    db.prepare(`
      SELECT personal, ranked,
        CASE WHEN ranked IS NOT NULL THEN 1+(
          SELECT COUNT(*) FROM records b WHERE b.board=a.board AND b.ranked<a.ranked
        ) END AS place
      FROM records a WHERE player=? AND board=?`).bind(player?.id ?? null, key)
  ])
  // Existing accounts may predate a change in moderation rules.
  const rows = top.results.map(row => ({...row, name:driverName(row.name) ?? 'Driver'}))
  return {name:player?.name ?? null, rows, own:own.results[0] ?? null}
}

async function begin(db, player, key) {
  await throttle(db, 'start:' + player.id, 30, 60)
  const now = Date.now(), id = crypto.randomUUID()
  const [, inserted] = await db.batch([
    db.prepare('DELETE FROM attempts WHERE started < ?').bind(now - hour),
    db.prepare(`INSERT INTO attempts(id, session, board, started)
      SELECT ?, hash, ?, ? FROM sessions WHERE hash=? AND expires>?`)
      .bind(id, key, now, player.hash, now)
  ])
  if (!inserted.meta.changes) throw new ApiError(401, 'Sign in again.')
  return {id}
}

async function finish(db, player, key, body) {
  const { id, ticks, valid, clean, setup } = body
  if (typeof id !== 'string' || id.length !== 36 || valid !== true ||
      typeof clean !== 'boolean' || !Number.isSafeInteger(ticks) ||
      ticks < layoutFor(setup.track).length || ticks > 120 * 3600)
    throw new ApiError(400, 'Invalid lap.')
  await throttle(db, 'finish:' + player.id, 30, 60)
  const now = Date.now()
  // 120 ticks/s. Reject averages above 120 m/s and finishes that beat
  // wall time by over 5s (start latency). Pausing or a slow PC is fine.
  // The setup, line crossing, surface and wall checks still rely on the
  // client. This is a plausibility check, not authoritative simulation.
  const [saved] = await db.batch([
    db.prepare(`
      INSERT INTO records(player, board, track, car, laps, clean, personal, ranked)
      SELECT player, board, ?, ?, 1, ?, ?, ?
      FROM attempts JOIN sessions ON session=hash
      WHERE id=? AND session=? AND board=? AND expires>? AND started BETWEEN ? AND ?
      ON CONFLICT(player,board) DO UPDATE SET
        laps=laps+1, clean=clean+excluded.clean, personal=MIN(personal,excluded.personal),
        ranked=CASE WHEN ranked IS NULL OR excluded.ranked<ranked THEN excluded.ranked ELSE ranked END`)
      .bind(setup.track, setup.car, +clean, ticks, clean ? ticks : null,
        id, player.hash, key, now, now-hour, now+5000-Math.floor(ticks*1000/120)),
    db.prepare('DELETE FROM attempts WHERE id=? AND session=?').bind(id, player.hash)
  ])
  if (!saved.meta.changes) throw new ApiError(409, 'Lap expired, already submitted or inconsistent.')
  return {clean}
}

async function handle(request, { DB:db, ORIGIN }) {
  const url = new URL(request.url)
  if (!url.pathname.startsWith(api)) throw new ApiError(404, 'Unknown endpoint.')
  if (request.method !== 'POST') throw new ApiError(405, 'POST required.')
  // A dedicated same-origin host, no CORS, and a custom header even on
  // reads. Never trust an origin derived solely from the request.
  if (url.origin !== ORIGIN || request.headers.get('origin') !== ORIGIN ||
      (url.protocol !== 'https:' && url.hostname !== '127.0.0.1') ||
      request.headers.get('x-velocity') !== '1')
    throw new ApiError(403, 'Use the game on its configured host.')
  const action = url.pathname.slice(api.length)
  const body = await payload(request)
  if (['register', 'login', 'logout'].includes(action)) {
    const {name, cookie, token} = await authenticate(action, body, request, db)
    return reply(token ? {name, token} : {name}, 200, cookie)
  }
  const player = await currentPlayer(request, db)
  if (action === 'profile') return reply(await editProfile(db, player, body))
  if (action === 'session') {
    fields(body, [])
    return reply(await profile(db, player))
  }
  if (!['board','start','finish'].includes(action)) throw new ApiError(404, 'Unknown endpoint.')
  fields(body, action === 'finish' ? ['setup','rules','id','ticks','valid','clean'] :
    action === 'start' ? ['setup','rules','expectedName'] : ['setup','rules'])
  const key = boardKey(body.setup)
  if (!key || body.rules !== rules) throw new ApiError(400, 'Invalid setup or outdated rules. Reload the game.')
  if (action === 'board') return reply(await board(db, key, player))
  if (!player) throw new ApiError(401, 'Sign in again.')
  if (action === 'start') {
    // Guard against another tab switching accounts. Only the session
    // authenticates the request and selects the database owner.
    if (body.expectedName !== player.name) throw new ApiError(401, 'Account changed. Reopen your profile.')
    return reply(await begin(db, player, key))
  }
  return reply(await finish(db, player, key, body))
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env) }
    catch (error) {
      if (error instanceof ApiError) return reply({error:error.message}, error.status)
      return reply({error:'Online service unavailable.'}, 503)
    }
  }
}
