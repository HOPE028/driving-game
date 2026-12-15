// Optional two-driver relay for trusted private networks. No cloud account,
// npm dependencies, persistent room state or access to the user's Downloads.
import {createServer} from 'node:http'
import {randomBytes, randomInt} from 'node:crypto'
import {createReadStream, readFileSync, realpathSync} from 'node:fs'
import {extname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {networkInterfaces} from 'node:os'
import {CARS} from './cars.js'

const root = realpathSync(fileURLToPath(new URL('.', import.meta.url)))
const html = readFileSync(resolve(root, 'index.html'), 'utf8').replace('<head>', '<head>\n<meta name="apex-lobby">')
const types = {'.css':'text/css', '.js':'text/javascript', '.glb':'model/gltf-binary', '.md':'text/plain; charset=utf-8'}
const allowed = new Set([
  'CREDITS.md', 'VEHICLES.md', 'MULTIPLAYER.md', 'style.css', 'controls.css', 'race-menu.css',
  'vendor/three.core.min.js','vendor/three.module.min.js','vendor/loaders/GLTFLoader.js',
  'vendor/utils/SkeletonUtils.js','vendor/utils/BufferGeometryUtils.js',
  ...['afterfire','audio','audio-nodes','cars','circuit','controls','driving','effects','exhaust','lap-records',
    'layout','main','motion','multiplayer','optics','physics','race-link','race-menu','race',
    'scenery','session','showroom','supplied-car','supplied-wheels','surface-audio','tire-plume',
    'vehicle-view','wet-weather'].map(name => name+'.js'),
  ...CARS.map(car=>car.model.replace(/^\.\//,'')).filter(path=>/^(?:models\/)?[\w.-]+\.glb$/.test(path))
])
const localAddress = ip => /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.)/.test(ip)
const finish = (res, status) => res.writeHead(status).end()

function serve(path, res) {
  if (!path || path === 'index.html') {
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}).end(html)
    return
  }
  if (!allowed.has(path)) return finish(res, 404)
  const file = resolve(root, path)
  try {
    if (realpathSync(file) !== file) return finish(res, 404)
  } catch { return finish(res, 404) }
  res.setHeader('Content-Type', types[extname(file)])
  const stream = createReadStream(file)
  stream.on('error', () => res.destroy())
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

function roomCode() {
  // Keep leading zeroes. The six digits select a room, while the separate
  // random seat ID is required for every packet sent to the other player.
  return String(randomInt(1_000_000)).padStart(6,'0')
}

export function lobbyServer() {
  const rooms = new Map()
  const players = new Map()
  function leave(code) {
    const room = rooms.get(code)
    if (!room) return
    rooms.delete(code)
    clearTimeout(room.timer)
    for (const player of room.players) {
      players.delete(player.id)
      player.stream.end()
    }
  }
  function open(code, stream) {
    if (code === null) {
      if (rooms.size >= 32) return finish(stream, 503)
      do { code = roomCode() } while (rooms.has(code))
      rooms.set(code, {players:[], timer:setTimeout(() => leave(code),300000).unref()})
    } else if (typeof code !== 'string' || !/^[0-9]{6}$/.test(code)) {
      return finish(stream, 400)
    }
    const room = rooms.get(code)
    if (!room) return finish(stream, 404)
    if (room.players.length >= 2) return finish(stream, 409)
    const id = randomBytes(24).toString('hex')
    const player = {id, stream, room, code, last:Date.now(), tokens:100}
    room.players.push(player)
    players.set(id,player)
    stream.once('close', () => {
      if (rooms.get(code) === room) leave(code)
    })
    stream.writeHead(200, {'Content-Type':'application/x-ndjson', 'X-Accel-Buffering':'no'})
    stream.write(JSON.stringify({room:code,id})+'\n')
    if (room.players.length === 2) {
      clearTimeout(room.timer)
      for (const seat of room.players) seat.stream.write('{"paired":true}\n')
    }
  }
  function send({id, packet}, res) {
    const from = players.get(id)
    const to = from?.room.players.find(seat => seat !== from)
    if (!to || !packet || typeof packet.type !== 'string') return finish(res, 400)
    const t = Date.now()
    from.tokens = Math.min(100,from.tokens + (t-from.last)*.05)
    from.last = t
    if (from.tokens < 1) return finish(res, 429)
    from.tokens--
    if (to.stream.writableLength > 65536) {
      leave(from.code)
      return finish(res, 408)
    }
    to.stream.write(JSON.stringify({packet})+'\n')
    finish(res,204)
  }
  const server = createServer((req,res) => {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    const host = req.headers.host
    const {remoteAddress,localAddress:ip,localPort} = req.socket
    if (!localAddress(remoteAddress) || ![ip+':'+localPort, 'localhost:'+localPort].includes(host))
      return finish(res,403)
    const path = req.url.split('?')[0].slice(1)
    if (req.method === 'GET' || req.method === 'HEAD') return serve(path,res)
    if (req.method !== 'POST' || req.headers.origin !== 'http://' + host ||
        req.headers['content-type'] !== 'application/json') return finish(res,403)
    if (!['_race/open','_race/send'].includes(path)) return finish(res,404)
    const length = Number(req.headers['content-length'])
    if (!(length > 0 && length <= 2048)) return finish(res,413)
    let body = ''
    req.setEncoding('utf8')
    req.on('data', d => { body += d })
    req.on('end', () => {
      let data
      try { data = JSON.parse(body) } catch { return finish(res,400) }
      if (!data || typeof data !== 'object') return finish(res,400)
      if (path === '_race/open') open(data.room,res)
      else send(data,res)
    })
  })
  server.on('close', () => { for (const code of rooms.keys()) leave(code) })
  return server
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lan = process.argv.includes('--lan')
  const port = Number(process.env.PORT || 8086)
  const server = lobbyServer()
  server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
    const url = ip => 'http://' + ip + ':' + server.address().port + '/'
    console.log('Local lobby at', url('127.0.0.1'))
    if (lan) {
      for (const item of Object.values(networkInterfaces()).flat()) {
        if (!item.internal && item.family === 'IPv4' && localAddress(item.address))
          console.log('Share on trusted LAN',url(item.address))
      }
    }
  })
}
