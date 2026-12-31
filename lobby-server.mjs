// Optional three-driver relay for trusted private networks. No cloud account,
// npm dependencies, persistent room state or access to the user's Downloads.
import {createServer} from 'node:http'
import {randomBytes, randomInt} from 'node:crypto'
import {createReadStream, readFileSync, realpathSync, statSync} from 'node:fs'
import {extname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {networkInterfaces} from 'node:os'
import {CARS} from './cars.js'
import {images as monacoImages} from './monaco-textures.js'
import {artwork} from './max-textures.js'
import {songs} from './songs.js'

const root = realpathSync(fileURLToPath(new URL('.', import.meta.url)))
// The QR code for a phone wheel opens the public site. Set PHONE_URL to an
// HTTPS address of this server to try the wheel page from this copy.
function phonePage() {
  const { PHONE_URL } = process.env
  if (!PHONE_URL) return ''
  const url = new URL('steering', PHONE_URL)
  if (url.protocol !== 'https:') throw Error('PHONE_URL must start with https://')
  return '\n<meta name="velocity-phone-url" content="' + url.href.replace(/[&"<]/g, c => '&#' + c.charCodeAt(0) + ';') + '">'
}
export function gamePage(meta) {
  // Only GitHub Pages uses this loader. Keep the tag and its configuration
  // out of the LAN server and account builds, even when Pages is configured.
  return readFileSync(resolve(root, 'index.html'), 'utf8')
    .replace(/<script type="module" id="publicAnalytics">[\s\S]*?<\/script>/, '')
    .replace('<head>', () => '<head>\n' + meta)
}
const types = {'.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript', '.svg':'image/svg+xml', '.png':'image/png', '.webmanifest':'application/manifest+json', '.glb':'model/gltf-binary', '.bin':'application/octet-stream', '.woff2':'font/woff2', '.webp':'image/webp', '.jpg':'image/jpeg', '.mp3':'audio/mpeg'}
export const allowed = new Set([
  'steering.html', 'LICENSE', 'vendor/LICENSE',
  'records-ui.js', 'online-laps.js', 'lap-conditions.js', 'driver-profile.js', 'records.css',
  'account.js', 'pages-account.js', 'account-frame.js',
  'CREDITS.md', 'VEHICLES.md', 'MULTIPLAYER.md', 'WHEEL.md', 'velocity.css', 'style.css', 'controls.css', 'wheel-card.css', 'wheel-face.css', 'wheel-rim.svg', 'wheel.css', 'wheel-menu.css', 'wheel.webmanifest', 'wheel-icon-180.png', 'wheel-icon-512.png', 'vendor/qrcode.mjs', 'vendor/qrcode-LICENSE', 'vendor/vibration-LICENSE', 'vendor/titillium-web/700.woff2', 'vendor/titillium-web/900.woff2', 'vendor/titillium-web/LICENSE', 'race-menu.css', 'tracks.css',
  'practice.css', 'crash.css', 'pace.css', 'replay.css', 'ai-race.css', 'drift.css', 'city.css', 'car-menu.css', 'car-menu.js',
  'music/crowd-murmur.mp3','music/crowd-applause.mp3','music/crowd-cheer.mp3',
  'music/gotham-panic.mp3','music/gotham-shout.mp3','music/gotham-gasp.mp3',
  'music/gotham-grunt.mp3','music/gotham-hurt.mp3','music/gotham-reports.mp3',
  'music/gotham-alarm.mp3','music/gotham-fright.mp3','music/gotham-shriek.mp3','music/gotham-breath.mp3',
  'batmobile.js','batmobile-intakes.js','batmobile-cabin.js','batmobile-phone.js','jet-score.js','music/jet-ignition.mp3',
  ...CARS.flatMap(car=>['previews/'+car.id+'.webp','previews/phone/'+car.id+'.webp']),
  'models/county/atelier.bin','models/county/borough.bin',
  'models/county/marlowe.bin','models/county/freight.bin',
  'models/county/tubeWorks.bin','models/county/harborMill.bin',
  'models/county/parkBank.bin',
  'models/gotham.bin','models/county/gasoline.bin','models/county/printshop.bin',
  ...['yellow-taxi','suv','estate-car','delivery-van','family-minivan','family-sedan','light-helicopter',
    'patrol-sedan','fire-engine','ambulance','gas-carrier','utility-vans']
    .map(name=>'models/gotham/'+name+'.glb'),
  ...['middle-aged-man','woman-in-casual-clothes','man-in-winter-jacket','realistic-young-black-woman',
    'young-man-in-white-t-shirt','young-woman-in-white-t-shirt','man-with-afro','realistic-young-indian-woman',
    'man-in-denim-jacket','athlete-in-tracksuit','business-woman','man-in-t-shirt']
    .map(name=>'models/gotham/people/'+name+'.glb'),
  ...CARS.filter(car=>car.rig!=='batmobile').map(car=>'models/phone/'+car.id+'.glb'),
  'carplay.css', 'vendor/carplay-dashboard-LICENSE', 'vendor/meshoptimizer-LICENSE',
  ...Object.values(artwork).map(file=>'textures/tracks/'+file),
  'textures/county/bays.webp','textures/county/bays-4k.webp',
  ...Object.values(monacoImages).map(file=>'textures/monaco/'+file),
  'vendor/three.core.min.js','vendor/three.module.min.js','vendor/loaders/GLTFLoader.js',
  'vendor/utils/meshopt_decoder.module.js','vendor/utils/SkeletonUtils.js','vendor/utils/BufferGeometryUtils.js',
  ...['afterfire','audio','audio-nodes','body-damage','buffer-updates','cars','circuit','circuit-cover','corner-practice','line-driver','practice-view','controls','drift-layout','drift-scenery','driving','effects','exhaust','impact-audio','lap-records',
    'layout','camera-controls','main','motion','multiplayer','optics','physics','race-link','race-relay','race-menu','race','rival-motion','standings','routes','tracks','track-menu','landmarks',
    'scenery','scenery-culling','session','showroom','supplied-car','supplied-s13','supplied-sti','supplied-raptor','supplied-f1','formula-physics','formula-wheel','raptor-wheels','raptor-mesh','raptor-cabin','driver-cabin','supplied-wheels','surface-audio','surface-detail','suspension','tire-plume',
    'ai-drivers','ai-race','ai-view','rival-detail','cameras','eifel-scenery','eifel','garage-stats',
    'city-layout','city-traffic','city-tour','city-world','city-vehicles','city-fleet-detail','city-panels','paint-wear','vehicle-shell','city-scenery','city-art','city-roads','city-hud',
    'gotham-block-map','gotham-lane-map','gotham-atlas','gotham-facades','gotham-glass','gotham-haze','gotham-interiors','gotham-joinery','gotham-rooftops','gotham-roofworks','gotham-crowns','gotham-profiles','gotham-design','gotham-retail','gotham-yard-signs','gotham-loading','gotham-fronts','gotham-sidewalk','gotham-masonry','gotham-posters','gotham-lobby-art','gotham-public-art','gotham-regalia','gotham-shop-art','gotham-bowery','gotham-bowery-art','gotham-produce','gotham-nightclub','gotham-theatre','gotham-civic','gotham-avenues','gotham-courts','gotham-freight','gotham-terminal','gotham-terminal-art','gotham-stockyards','gotham-asphalt','gotham-factories','gotham-courtyard-art','gotham-parking','gotham-borders','gotham-greens','gotham-fleet','gotham-photos','gotham-stops','gotham-bus-art','gotham-shelters','gotham-bodywork','gotham-liveries','gotham-parked','gotham-bays','gotham-finish','gotham-stone','gotham-financial','gotham-portals','gotham-towers','gotham-transit','gotham-parkland','gotham-lanes','gotham-ornament','gotham-heritage','gotham-narrows','gotham-manor','gotham-mile','gotham-marina','gotham-east','gotham-yards','gotham-shoreline','gotham-goodwin','gotham-blocks','gotham-boroughs','gotham-coast','gotham-wharves','gotham-esplanade','gotham-seawall','gotham-shipping','gotham-freighters','gotham-county',
    'gotham-freeways','gotham-gantries','gotham-news','gotham-directions','gotham-lettering','gotham-geography','gotham-crossings','gotham-walk','gotham-junctions','gotham-landmarks','gotham-lots',
    'gotham-network','gotham-addresses','gotham-corners','gotham-mews','gotham-state','gotham-vault','gotham-brick','gotham-forks','gotham-pavement','gotham-viaduct','gotham-underpass','gotham-rain','gotham-bridges','gotham-spans','gotham-trails','gotham-lakes','gotham-gardens','gotham-arch','gotham-skyline','gotham-stream','gotham-detail','gotham-ironwork','gotham-cornice','gotham-trim',
    'gotham-surface','gotham-traffic','gotham-reflections','gotham-basin','gotham-water','gotham-water-grid','gotham-visibility','gotham-world',
    'gotham-layout','gotham-buildings','gotham-expressway','gotham-art','gotham-broadcast','gotham-scenery','gotham-streets',
    'gotham-models','gotham-motors','gotham-motor-finish','gotham-motor-trim',
    'gotham-responders','gotham-coachbuilder',
    'gotham-work-vans',
    'gotham-local',
    'gotham-garage',
    'gotham-carrier',
    'gotham-trucks','gotham-haulage','gotham-truck-art','gotham-dispatch','gotham-tanker','gotham-wreckage','gotham-running-lights',
    'gotham-incidents','gotham-chase-route','gotham-audio','gotham-response','gotham-burst','gotham-fragments','gotham-sailing','gotham-barriers',
    'gotham-people','gotham-characters','gotham-crowd','gotham-footpaths','gotham-walking','gotham-falls',
    'gotham-crimes','gotham-disguise',
    'gotham-skeleton','gotham-accessories','gotham-signal','gotham-patrols','gotham-helicopters','gotham-airframe','gotham-searchlight',
    'gotham-architecture','gotham-bay','gotham-bay-art','gotham-river','gotham-river-art','gotham-signs','gotham-chart','gotham-parks','gotham-harbor','gotham-lamplight','gotham-optics','gotham-lamps','gotham-pylons','gotham-highway','gotham-light','gotham-rail','city-deck',
    'city-starts','city-menu','city-optics','city-daylight','city-routes','city-route-art','city-landmarks','city-country','city-port','city-wheels','impact-physics','city-props','fixture-motion','pole-physics','city-debris',
    'city-guide','city-drives','city-waypoint','city-junctions','city-rejoin','city-audio','city-horn','city-rain',
    'city-signals','city-cruise',
    'city-sidewalks','city-people','city-trees','tree-contact','city-old-town','city-summits','city-barriers',
    'atmospheric-light','motion-blur','surface-light','erosion','wave-light','night-lighting','headlights','road-lamps','street-lights','race-intro','race-intro-lights','light-sequence','race-finish',
    'monaco','monaco-scenery','monaco-city','monaco-crowd','monaco-harbour','monaco-audio',
    'max-common','max-textures','max-maps','max-plants','max-leaves','max-surfaces','max-structures','max-landscape',
    'max-paddock','max-circuits','max-eifel','max-stages','max-kirisame','max-life','max-verges',
    'pacing','scene-scale','graphics','monaco-max','monaco-textures','monaco-light','monaco-surfaces','monaco-portier','monaco-hills',
    'monaco-post','monaco-water','monaco-yachts','monaco-spectators','monaco-reflections',
    'monaco-architecture','monaco-gardens','monaco-spray',
    'crash-damage','crash-hud','crash-recovery','part-visuals',
    'driving-line','driving-line-plan',
    'stages','stage-road','stage-gravel','aggregate','stage-landscape','stage-surfaces',
    'lamborghini-cabin','lamborghini-cluster','lamborghini-wheel',
    'raptor-display','sti-instruments',
    'carplay','carplay-draw','carplay-layout','carplay-panel','carplay-screen','songs','stereo',
    'silvia-cabin','silvia-cluster','silvia-loading',
    'lobby-music','model-loading','observation-wheel','pace-hud','pace-reference','pace','race-contact','rain-audio',
    'replay-controls','replay','terraces','trackside','vegetation','vehicle-contact','vehicle-geometry','vehicle-images',
    'shadow-clip','shadow-target','shadow-profile','shadow-ground','sun-glints','vehicle-shadow','vehicle-view','wet-weather','phone-wheel','phone-menu','finishes','track-art','wheel-menu','wheel-car','wheel-stage','reflections','wheel-card','wheel-protocol','wheel-tilt','wheel-profile','wheel-options','wheel-settings','settings-presets','wheel-face','wheel-guide','wheel-setup','wheel-dash','wheel-feel','wheel-taptic','wheel-link','wheel-scan','wheel-qr','wheel'].map(name => name+'.js'),
  ...CARS.flatMap(car=>[car.model,car.cabin]).filter(Boolean)
    .map(url=>url.replace(/^\.\//,'')).filter(path=>/^(?:models\/)?[\w.-]+\.glb$/.test(path)),
  ...songs.map(song => song.file.replace(/^\.\//,''))
])
const localAddress = ip => /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.)/.test(ip)
const finish = (res, status) => res.writeHead(status).end()

export function serve(path, res, range, html) {
  // GitHub Pages serves this page without its extension too.
  if (path === 'steering') path += '.html'
  if (!path || path === 'index.html') {
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}).end(html)
    return
  }
  if (!allowed.has(path)) return finish(res, 404)
  const file = resolve(root, path)
  try {
    if (realpathSync(file) !== file) return finish(res, 404)
  } catch { return finish(res, 404) }
  res.setHeader('Content-Type', types[extname(file)] ?? 'text/plain; charset=utf-8')
  // The Raptor, F1 and Silvia cockpit can request just the GLB sections they need.
  // Safari needs ranges to play a song, and every browser needs them to seek.
  let slice
  const song = path.endsWith('.mp3')
  if (song) res.setHeader('Accept-Ranges', 'bytes')
  const match = (song || path.endsWith('.glb')) && range?.match(song ? /^bytes=(\d+)-(\d*)$/ : /^bytes=(\d+)-(\d+)$/)
  if (match) {
    const size = statSync(file).size
    const start = Number(match[1]), end = Math.min(size - 1, match[2] ? Number(match[2]) : size - 1)
    if (start > end) {
      res.setHeader('Content-Range', 'bytes */' + size)
      return finish(res,416)
    }
    res.writeHead(206, {'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end-start+1})
    slice = {start,end}
  }
  const stream = createReadStream(file,slice)
  stream.on('error', () => res.destroy())
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

function roomCode() {
  // Keep leading zeroes. The six digits select a room, while the separate
  // random seat ID is required for every packet a driver sends.
  return String(randomInt(1_000_000)).padStart(6,'0')
}

export function lobbyServer() {
  const html = gamePage('<meta name="apex-lobby">' + phonePage())
  const rooms = new Map()
  const players = new Map()
  let waiting = null
  const expire = code => setTimeout(() => leave(code),300000).unref()
  function leave(code) {
    const room = rooms.get(code)
    if (!room) return
    if (waiting === code) waiting = null
    rooms.delete(code)
    clearTimeout(room.timer)
    for (const player of room.seats.values()) {
      players.delete(player.id)
      player.stream.end()
    }
  }
  function remove(player) {
    const {code,room,seat,serial} = player
    if (rooms.get(code) !== room || room.seats.get(seat) !== player) return
    if (seat === 0) return leave(code)
    players.delete(player.id)
    room.seats.delete(seat)
    player.stream.end()
    if (room.seats.size === 1 && !room.locked) room.timer = expire(code)
    write(room.seats.get(0),{left:seat,serial})
  }
  function write(player,message) {
    if (player.stream.writableLength > 65536) return remove(player)
    player.stream.write(JSON.stringify(message)+'\n')
  }
  function open(code, stream, quick=false) {
    const host = code === null
    if (host) {
      if (rooms.size >= 32) return finish(stream, 503)
      if (quick) {
        // A server-local key cannot be entered or guessed as a private code.
        code = waiting = Symbol('quick')
      } else {
        do { code = roomCode() } while (rooms.has(code))
      }
      rooms.set(code, {seats:new Map(), serial:0, timer:expire(code)})
    } else if (!quick && (typeof code !== 'string' || !/^[0-9]{6}$/.test(code))) {
      return finish(stream, 400)
    }
    const room = rooms.get(code)
    if (!room) return finish(stream, 404)
    if (room.locked || room.seats.size >= (quick ? 2 : 3)) return finish(stream, 409)
    // Consume the slot synchronously, before either client hears about the pair.
    if (quick && !host) waiting = null
    const seat = host ? 0 : room.seats.has(1) ? 2 : 1
    // The host sends to a particular occupant, never a reusable seat alone.
    // Old in-flight packets cannot reach a replacement in the same seat.
    const serial = ++room.serial
    const id = randomBytes(24).toString('hex')
    const player = {id, stream, room, seat, serial, code, last:Date.now(), tokens:160}
    room.seats.set(seat,player)
    players.set(id,player)
    stream.once('close', () => remove(player))
    stream.writeHead(200, {'Content-Type':'application/x-ndjson', 'X-Accel-Buffering':'no'})
    write(player,quick ? {host,id,motionBatch:host} : {room:code,id,motionBatch:host})
    if (!host) {
      clearTimeout(room.timer)
      write(player,{joined:0})
      write(room.seats.get(0),{joined:seat,serial})
    }
  }
  const recipients = to => Array.isArray(to) && to.length<=2 && to.every(Number.isSafeInteger)
  function send({id,packet,to,action,motion}, res) {
    const from = players.get(id)
    if (!from) return finish(res,400)
    const {room,seat} = from
    if (motion!==undefined) {
      // A host may drain several waiting driver updates in one POST.
      // Validate the whole request before forwarding the first packet.
      if (seat!==0 || packet!==undefined || to!==undefined || action!==undefined ||
          !Array.isArray(motion) || motion.length<2 || motion.length>3 ||
          !motion.every(m=>m?.packet?.type==='state' && !m.packet.finished &&
            m.action===undefined && recipients(m.to))) return finish(res,400)
    }
    const cost = motion?.length ?? 1
    const t = Date.now()
    from.tokens = Math.min(160,from.tokens + (t-from.last)*(seat === 0 ? .12 : .05))
    from.last = t
    if (from.tokens < cost) return finish(res,429)
    from.tokens -= cost
    const isPacket = packet && typeof packet.type === 'string'
    if (seat !== 0) {
      if (!isPacket || to !== undefined || action !== undefined) return finish(res,400)
      // The sender is derived from the private seat ID, never from the JSON.
      write(room.seats.get(0),{packet,from:seat,serial:from.serial})
    } else {
      if (!motion) {
        if (!recipients(to)) return finish(res,400)
        if (action === 'unlock') {
          if (to.length || packet !== undefined) return finish(res,400)
          // A lone host may still be finishing a long race. The empty
          // lobby countdown starts when invitations reopen.
          if (room.locked && room.seats.size === 1) {
            clearTimeout(room.timer)
            room.timer = expire(from.code)
          }
          room.locked = false
          return finish(res,204)
        }
        if (action === 'lock' && waiting === from.code) return finish(res,400)
        if (action === 'lock') room.locked = true
        else if (action !== 'drop' && (action !== undefined || !isPacket)) return finish(res,400)
      }
      for (const message of motion ?? [{to,packet}]) {
        for (const guest of room.seats.values()) {
          if (guest.seat === 0) continue
          const selected = message.to.includes(guest.serial)
          // Discard a guest who joined between the host's click and the lock
          // reaching the server. Already seated drivers remain in the race.
          if (action === 'lock' && !selected || action === 'drop' && selected) remove(guest)
          else if (selected && (motion || isPacket)) write(guest,{packet:message.packet,from:0})
        }
      }
    }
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
    if (req.method === 'GET' || req.method === 'HEAD') return serve(path,res,req.headers.range,html)
    if (req.method !== 'POST' || req.headers.origin !== 'http://' + host ||
        req.headers['content-type'] !== 'application/json') return finish(res,403)
    if (!['_race/open','_race/match','_race/send'].includes(path)) return finish(res,404)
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
      else if (path === '_race/match') open(waiting,res,true)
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
