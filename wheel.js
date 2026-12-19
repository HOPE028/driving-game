// The phone as a steering wheel. It reads tilt and touches, sends them to
// the game on the computer and shows what comes back.
import { CARS } from './cars.js'
import { CarPlay } from './carplay.js'
import { CarplayPanel } from './carplay-panel.js'
import { layoutFor } from './layout.js'
import { drawDash, revLights } from './wheel-dash.js'
import { Feel } from './wheel-feel.js'
import { Taptic } from './wheel-taptic.js'
import { WheelLink } from './wheel-link.js'
import { codeFrom, keyFrom, keyHash, readCar, readMusic } from './wheel-protocol.js'
import { grip, Settle, wheelAngle, wrap } from './wheel-tilt.js'

const el = id => document.getElementById(id)
const root = document.documentElement
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
const screenAngle = () => ((screen.orientation?.angle ?? window.orientation ?? 0) % 360 + 360) % 360
const naturallyWide = (innerWidth > innerHeight) === (screenAngle() % 180 === 0)

// ---- What the computer tells us -------------------------------------------
const car = {}, target = {}
const track = { id: '', centerline: [] }
let mode = '', paint, delay = null, limiterUntil = 0, newest = -1

// Pages change on the phone alone. Music belongs to the computer.
class RemoteCarPlay extends CarPlay {
  constructor() {
    super()
    this.app = 'dash'
  }
  get notice() { return this.remoteNotice ?? '' }
  open(app) {
    if (app !== 'dash') return super.open(app)
    if (this.app === app) return
    this.app = app
    this.changed()
  }
  dispatch(action, value) {
    if (action === 'home') this.open('home')
    else if (action === 'open') this.open(value)
    else link.send({ type: 'music', do: action, value })
  }
}
const carplay = new RemoteCarPlay()
const panel = new CarplayPanel(el('carplayPanel'), document.createElement('button'), carplay, drawDash)
panel.refresh()
carplay.listen(() => {
  // With in-car apps switched off in settings, only the dash is left.
  if (!carplay.enabled) carplay.open('dash')
  panel.root.classList.toggle('dashOnly', !carplay.enabled)
})

const caps = { garage: ['play', 'Drive'], pause: ['play', 'Resume'], finish: ['garage', 'Garage'] }
function setPause() {
  const [icon, name] = caps[mode] ?? ['pause', 'Pause']
  el('pauseCap').querySelector('use').setAttribute('href', '#' + icon)
  el('pauseCap').querySelector('span').textContent = name
}
let turned = 0
const taptic = new Taptic(() => turned), feel = new Feel(navigator, taptic)
if (!feel.vibrates) el('volumeTip').hidden = false
taptic.attach(document.querySelectorAll('.pad,.cap,.drift'))
function receive(packet) {
  if (packet.type === 'hit' && packet.v > 0 && started) {
    feel.hit(packet.v, performance.now())
    kick(packet.v)
  }
  if (packet.type !== 'state') return
  if (packet.p !== undefined) {
    link.send({ type: 'state', q: packet.p, t: performance.now() })
    delay = packet.ms
    return
  }
  if (!(packet.n > newest)) return
  newest = packet.n
  if (packet.mode !== mode) { mode = packet.mode; setPause() }
  feel.enabled = packet.feel !== 0
  if (packet.m) readMusic(packet.m, carplay)
  const spec = CARS.find(item => item.id === packet.car), { gear } = target
  if (!spec || !packet.c || !readCar(packet.c, target)) return
  // A restart also changes the gear, but from a standstill.
  if (mode === 'drive' && started && car.spec === spec && target.gear !== gear && Math.abs(target.gear - gear) < 3 && Math.abs(target.speed) > 2)
    feel.shift(performance.now())
  paint = packet.paint
  if (packet.track !== track.id) {
    track.id = packet.track
    track.centerline = layoutFor(packet.track).centerline
    Object.assign(car, target)
  }
  if (Math.hypot(target.x - car.x, target.z - car.z) > 40 || car.spec !== spec) Object.assign(car, target)
  if (target.limiterCut) limiterUntil = performance.now() + 130
  car.spec = spec
  car.run = packet.run
}

// The wheel jumps in the driver's hands, further for a harder hit.
const calm = matchMedia('(prefers-reduced-motion: reduce)')
function kick(speed) {
  if (calm.matches) return
  const far = 3 + Math.min(11, speed)
  el('jolt').animate([{ translate: '0' }, { translate: `${-far}px ${far * .6}px` }, { translate: `${far * .6}px ${-far * .4}px` }, { translate: '0' }], { duration: 190, easing: 'ease-out' })
}

// ---- Connection -----------------------------------------------------------
let started = false
const link = new WheelLink({
  packet: receive,
  state(state, detail) {
    if (state === 'live') {
      newest = -1
      tidyAddress()
    }
    if (state === 'live' || state === 'searching') {
      if (!started) showStart()
    } else if (state === 'unpaired' || state === 'replaced' || state === 'refresh') {
      stop()
      if (detail === 'code' && link.key) return link.connect()
      if (state === 'unpaired') {
        el('codeHelp').textContent = detail === 'code' ? 'That code didn’t work. Check it on your computer.'
          : detail ? 'Your computer no longer knows this phone. Type its code to connect again.' : ''
        el('code').value = ''
      }
      step(state === 'unpaired' ? 'code' : state)
    }
    el('codeForm').querySelector('button').disabled = state === 'pairing'
    if (state === 'pairing') el('codeHelp').textContent = 'Connecting'
    el('startHelp').textContent = state === 'live' ? 'Connected to your computer' : 'Looking for your computer. Keep Velocity open on it.'
    if (state !== 'live') delay = null
  },
})

// ---- Setup ----------------------------------------------------------------
function step(name) {
  el('wheel').hidden = name !== 'wheel'
  el('setup').hidden = name === 'wheel'
  for (const section of document.querySelectorAll('[data-step]')) section.hidden = section.dataset.step !== name
}
let skipInstall = false
function showStart() {
  // Safari keeps its bars unless the page opens from the home screen.
  step(apple && !installed && !skipInstall ? 'install' : 'start')
}
el('skipInstall').onclick = () => { skipInstall = true; step('start') }
el('newCode').onclick = () => { link.stop(); link.forget(); link.connect() }
el('reload').onclick = () => location.reload()
el('takeOver').onclick = () => link.connect()
el('code').oninput = event => {
  const digits = event.target.value.replace(/\D/g, '').slice(0, 6)
  event.target.value = digits.length > 3 ? digits.slice(0, 3) + ' ' + digits.slice(3) : digits
  if (digits.length === 6) pair(digits)
}
el('codeForm').onsubmit = event => {
  event.preventDefault()
  const digits = el('code').value.replace(/\D/g, '')
  if (digits.length === 6) pair(digits)
  else el('codeHelp').textContent = 'The code has six digits.'
}
function pair(digits) {
  if (link.state === 'pairing') return
  el('code').blur()
  link.connect(digits)
}

const invite = new URLSearchParams(location.hash.slice(1)).get('race')
el('copyInvite').onclick = async event => {
  const url = new URL('./', location.href)
  url.hash = 'race=' + invite
  try {
    await navigator.clipboard.writeText(url.href)
    event.target.textContent = 'Copied'
  } catch { event.target.textContent = url.href }
}
el('pairInstead').onclick = () => link.connect()

// ---- Full screen ----------------------------------------------------------
async function fillScreen() {
  // Must start inside the tap. iPhones have no such call, see showStart.
  try {
    if (document.fullscreenEnabled && !document.fullscreenElement) await root.requestFullscreen({ navigationUI: 'hide' })
    await screen.orientation.lock?.('landscape')
  } catch { /* The face turns itself instead. */ }
}
let awake
async function stayAwake() {
  try { awake = await navigator.wakeLock?.request('screen') } catch { /* Low battery can refuse. */ }
}
document.addEventListener('fullscreenchange', layout)
el('goFull').onclick = fillScreen

// ---- Steering -------------------------------------------------------------
let hold = screenAngle() % 180 ? screenAngle() : 90
let center = null, reading = null, settle = new Settle(), keys = false, listening = false

async function readMotion() {
  // iPhones ask for permission, and only from inside a tap.
  const sensor = window.DeviceOrientationEvent
  if (!sensor || !isSecureContext) throw Error('This phone has no motion sensor the browser can read.')
  if (sensor.requestPermission && await sensor.requestPermission() !== 'granted')
    throw Error('Velocity needs motion access to steer. Close this page, open it again and choose Allow.')
  if (!listening) window.addEventListener('deviceorientation', event => {
    reading = { beta: event.beta, gamma: event.gamma }
    if (started) steer(event.timeStamp || performance.now())
  })
  listening = true
  for (let i = 0; i < 25 && !Number.isFinite(reading?.beta); i++) await new Promise(resolve => setTimeout(resolve, 100))
  if (!Number.isFinite(reading?.beta)) throw Error('The browser isn’t sharing motion. Allow motion sensors in its site settings.')
}
async function start() {
  el('start').disabled = true
  // All three need this tap, so ask before waiting for any of them.
  const motion = readMotion()
  fillScreen()
  stayAwake()
  feel.unlock()
  try {
    await motion
    keys = false
  } catch (error) {
    el('motionHelp').textContent = error.message
    step('motion')
    return
  } finally { el('start').disabled = false }
  drive()
}
function drive() {
  started = true
  center = null
  settle = new Settle()
  root.classList.toggle('keys', keys)
  document.querySelector(keys ? '.grip.right' : '.grip.left').append(document.querySelector('.brake'))
  if (keys) document.querySelector('.grip.right').append(document.querySelector('.gas'))
  step('wheel')
  layout()
}
function stop() {
  if (!started) return
  started = false
  release()
  awake?.release()
  if (document.fullscreenElement) document.exitFullscreen()
}
el('start').onclick = el('retryMotion').onclick = start
el('useKeys').onclick = () => { keys = true; drive() }

const coach = el('coach')
function steer(now) {
  if (keys) return
  if (center === null) {
    // Follow whichever way up the phone is until it settles.
    const up = grip(reading, naturallyWide)
    if (up !== null && up !== hold && Math.abs(wheelAngle(reading, up)) < 45) { hold = up; layout() }
    const angle = wheelAngle(reading, hold)
    coach.style.setProperty('--lean', clamp(-angle, -90, 90).toFixed(0) + 'deg')
    coach.classList.toggle('steady', Math.abs(angle) <= 25)
    if (settle.step(angle, now)) { center = angle; feel.tick() }
  }
  send()
}
function recenter() {
  if (keys || !reading) return
  hold = grip(reading, naturallyWide) ?? hold
  center = wheelAngle(reading, hold)
  layout()
}

// ---- Touch ----------------------------------------------------------------
const touches = new Map()
let serial = 0, sentAt = 0
const down = name => [...touches.values()].some(touch => touch.node?.dataset.hold === name)

function send() {
  if (!started || !link.live || document.hidden) return
  const now = performance.now()
  // The backup relay has a message limit. Newer readings replace older ones.
  if (link.relayed && now - sentAt < 33 && !send.urgent) return
  send.urgent = false
  sentAt = now
  const angle = center === null || keys ? 0 : wrap(wheelAngle(reading, hold) - center)
  link.send({
    type: 'state', n: serial++, t: Math.round(now * 10) / 10, a: Math.round(angle * 10) / 10,
    s: down('left') - down('right'), g: +down('g'), b: +down('b'), h: +down('h'), l: +down('l'),
  })
}
// Sensors go quiet on some phones when nothing moves. Keep the line warm.
setInterval(() => { if (performance.now() - sentAt >= 30) send() }, 33)

function mark() {
  for (const node of document.querySelectorAll('#face [data-hold]')) node.classList.toggle('held', down(node.dataset.hold))
}
function release() {
  feel.stop()
  for (const touch of touches.values()) { disarm(touch); touch.node?.classList.remove('held') }
  touches.clear()
  mark()
  link.send({ type: 'release' })
}
// Drivers look at the computer, not the phone, so a miss must be harmless.
// It counts as the closest button, and as a pedal when in doubt. Small
// buttons answer a direct press at once, but a touch beside one has to stay
// for a moment. A thumb that slides off one onto a pedal drives.
const pedals = '.pad,.drift,.steerKeys button'
const pads = [...document.querySelectorAll(pedals)]
const others = [...document.querySelectorAll('.cap')]
const inside = 10, hesitate = 300
function nearest(nodes, x, y, reach) {
  let best = null
  for (const node of nodes) {
    const r = node.getBoundingClientRect()
    if (!r.width) continue
    const far = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
    if (far < reach) { best = node; reach = far }
  }
  return best
}
const meant = (x, y) => nearest(pads, x, y, 28) ?? nearest(others, x, y, 60)
function within(pad, x, y) {
  const r = pad.getBoundingClientRect()
  return x > r.left + inside && x < r.right - inside && y > r.top + inside && y < r.bottom - inside
}
function press(touch, node) {
  touch.node = node
  if (!node.matches('.cap')) feel.tick(node.dataset.hold)
  mark()
  send.urgent = true
  send()
}
let tip = '', tipUntil = 0
function hint(text) { tip = text; tipUntil = performance.now() + 1600 }
function arm(touch, cap, wait) {
  touch.cap = cap
  const use = () => {
    cap.classList.remove('arming')
    cap.classList.add('held')
    touch.fired = true
    if (cap.dataset.hold) { feel.tick(); press(touch, cap) } else tap(cap.dataset.tap)
  }
  if (!wait) return use()
  cap.classList.add('arming')
  touch.timer = setTimeout(use, wait)
}
function disarm(touch) {
  clearTimeout(touch.timer)
  touch.cap?.classList.remove('arming', 'held')
  touch.cap = null
}
function tap(name) {
  feel.tick()
  if (name === 'center') recenter()
  else if (name === 'pause' && (mode === 'garage' || mode === 'pause')) link.send({ type: 'do', name: 'start' })
  else link.send({ type: 'do', name })
}

// Page position to a fraction along an element, whichever way it is drawn.
function along(node, x, y) {
  const r = node.getBoundingClientRect()
  const part = turned === 90 ? (y - r.top) / r.height : turned === 180 ? (r.right - x) / r.width
    : turned === 270 ? (r.bottom - y) / r.height : (x - r.left) / r.width
  return clamp(part, 0, 1)
}
const lowered = (dx, dy) => turned === 90 ? -dx : turned === 180 ? -dy : turned === 270 ? dx : dy

// Browsers only make clicks from a single finger, and here one is usually on
// the gas. Work out every touch ourselves, the screen's buttons included.
el('wheel').addEventListener('touchstart', event => {
  // The switch that ticks needs the touch for itself.
  if (!event.target.closest('.taptic')) event.preventDefault()
}, { passive: false })
el('wheel').addEventListener('contextmenu', event => event.preventDefault())
el('wheel').addEventListener('pointerdown', event => {
  const screen = event.target.closest('#display,#line')
  const direct = event.target.closest('[data-hold],[data-tap]')
  const node = direct ?? (screen ? null : meant(event.clientX, event.clientY))
  const touch = { x: event.clientX, y: event.clientY, lastY: 0 }
  touches.set(event.pointerId, touch)
  if (node?.matches('.cap') && mode === 'drive') arm(touch, node, direct ? 0 : hesitate)
  else if (node?.dataset.tap) {
    node.classList.add('held')
    touch.tap = node
    tap(node.dataset.tap)
  } else if (node) {
    press(touch, node)
  } else if (event.pointerType !== 'mouse') {
    touch.seek = event.target.closest('.cpSeek input')
    touch.list = event.target.closest('.cpSongs')
    touch.button = event.target.closest('#carplayPanel [data-do], #line button')
    if (touch.seek) seekTo(touch.seek, event)
  }
})
function seekTo(input, event) {
  input.value = 1000 * along(input, event.clientX, event.clientY)
  input.oninput()
}
el('wheel').addEventListener('pointermove', event => {
  const touch = touches.get(event.pointerId)
  if (!touch) return
  if (touch.seek) return seekTo(touch.seek, event)
  if (touch.node || touch.cap) {
    // A thumb can roll from one pedal, or arrow, straight onto its neighbor.
    // It has to get well inside, so resting near the edge never swaps them.
    const under = document.elementFromPoint(event.clientX, event.clientY)?.closest(pedals)
    const from = touch.cap ? under?.closest('.grip') : touch.node.parentNode
    if (under && under !== touch.node && under.closest('.grip').contains(from) && within(under, event.clientX, event.clientY)) {
      disarm(touch)
      press(touch, under)
    }
    return
  }
  const dy = lowered(event.clientX - touch.x, event.clientY - touch.y)
  if (Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 10) touch.button = null
  if (touch.list && !touch.button) touch.list.scrollTop -= dy - touch.lastY
  touch.lastY = dy
})
function lift(event) {
  const touch = touches.get(event.pointerId)
  if (!touch) return
  touches.delete(event.pointerId)
  feel.wake()
  touch.tap?.classList.remove('held')
  if (touch.cap) {
    if (!touch.fired && event.type === 'pointerup') hint('Hold ' + touch.cap.textContent.trim() + ' to use it')
    disarm(touch)
  }
  if (touch.node) {
    mark()
    send.urgent = true
    send()
  }
  if (touch.seek) {
    touch.seek.onchange()
    panel.dragging = false
  }
  if (event.type === 'pointerup') touch.button?.click()
}
window.addEventListener('pointerup', lift)
window.addEventListener('pointercancel', lift)

// ---- Layout ---------------------------------------------------------------
// Draw for the way the phone is held, not the way the browser turned the
// page. iPhones rotate it in mid-corner unless rotation is locked.
const probe = document.createElement('div')
probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
document.body.append(probe)

function layout() {
  if (!started) return
  turned = ((hold - screenAngle()) % 360 + 360) % 360
  // A desktop window has no angle of its own to correct.
  if (keys && innerWidth > innerHeight) turned = 0
  const upright = turned % 180 === 0
  const w = upright ? innerWidth : innerHeight, h = upright ? innerHeight : innerWidth
  const style = getComputedStyle(probe)
  const insets = ['Top', 'Right', 'Bottom', 'Left'].map(side => parseFloat(style['padding' + side]) || 0)
  const [st, sr, sb, sl] = [0, 1, 2, 3].map(side => insets[(side + turned / 90) % 4])
  const usable = w - sl - sr
  const left = clamp(usable * .22, 122, 270), right = keys ? clamp(usable * .29, 165, 330) : left
  // The shoulders sit a little below the hump that carries the lights.
  const shoulder = st + clamp(h * .05, 14, 40), gap = clamp(h * .036, 9, 22)
  const caps = clamp(h * .21, 66, 120), rev = clamp(h * .062, 20, 36)
  const cx = sl + left + 14, cw = w - cx - sr - right - 14
  for (const [name, value] of Object.entries({ w, h, st, sr, sb, sl, left, right, shoulder, gap, caps, rev, cx, cw }))
    el('face').style.setProperty('--' + name, value + 'px')
  el('face').style.setProperty('--turn', turned + 'deg')
  drawPlate({ w, h, sl, sr, sb, st, cx, cw, shoulder, gap, caps })
  el('goFull').hidden = !document.fullscreenEnabled || !!document.fullscreenElement || installed
}
// A single-seater's outline: a hump for the lights, a shoulder and a grip on each side and cut-outs where the fingers wrap around.
function drawPlate({ w, h, sl, sr, sb, st, cx, cw, shoulder, gap, caps }) {
  const x0 = Math.max(3, sl - 12), x1 = w - Math.max(3, sr - 12), y = shoulder
  const a = cx - 9, b = cx + cw + 9, top = st + 3, foot = h - Math.max(3, sb * .45)
  const notch = Math.min(46, h * .11)
  el('plate').setAttribute('viewBox', `0 0 ${w} ${h}`)
  const plate = `M${a + 12} ${top}H${b - 12}Q${b} ${top} ${b + 4} ${(y + top) / 2}Q${b + 7} ${y} ${b + 26} ${y}H${x1 - 22}Q${x1} ${y} ${x1} ${y + 24}V${foot - 26}Q${x1} ${foot} ${x1 - 26} ${foot}H${b + 16}Q${b + 7} ${foot} ${b + 5} ${foot - 9}L${b - 1} ${foot - notch}Q${b - 4} ${foot - notch - 8} ${b - 7} ${foot - notch}L${b - 10} ${foot - 8}Q${b - 12} ${foot} ${b - 20} ${foot}H${a + 20}Q${a + 12} ${foot} ${a + 10} ${foot - 8}L${a + 7} ${foot - notch}Q${a + 4} ${foot - notch - 8} ${a + 1} ${foot - notch}L${a - 5} ${foot - 9}Q${a - 7} ${foot} ${a - 16} ${foot}H${x0 + 26}Q${x0} ${foot} ${x0} ${foot - 26}V${y + 24}Q${x0} ${y} ${x0 + 22} ${y}H${a - 26}Q${a - 7} ${y} ${a - 4} ${(y + top) / 2}Q${a} ${top} ${a + 12} ${top}z`
  const g = shoulder + gap * 1.5 + caps, round = 22
  const pad = (l, r) => `M${l + round} ${g}H${r - round}Q${r} ${g} ${r} ${g + round}V${foot - 6 - round}Q${r} ${foot - 6} ${r - round} ${foot - 6}H${l + round}Q${l} ${foot - 6} ${l} ${foot - 6 - round}V${g + round}Q${l} ${g} ${l + round} ${g}z`
  for (const node of document.querySelectorAll('[data-shape=plate]')) node.setAttribute('d', plate)
  document.querySelector('[data-shape=grips]').setAttribute('d', pad(x0 + 5, a - 9) + pad(b + 9, x1 - 5))
}
for (const event of ['resize', 'orientationchange']) window.addEventListener(event, layout)
screen.orientation?.addEventListener?.('change', layout)

// ---- Every frame ----------------------------------------------------------
for (let i = 0; i < 15; i++) el('lights').append(document.createElement('i'))
const lamps = [...el('lights').children], line = el('line'), lineText = line.querySelector('span')
let before = 0
function frame(now) {
  requestAnimationFrame(frame)
  link.check(now)
  if (!started) return
  const dt = Math.min(.1, (now - before) / 1000)
  before = now
  if (car.spec) {
    // Updates arrive about twenty times a second. Glide between them.
    const k = 1 - Math.exp(-dt * 18)
    for (const name of ['x', 'z', 'speed', 'steering', 'throttle', 'brake']) car[name] += (target[name] - car[name]) * k
    car.yaw += Math.atan2(Math.sin(target.yaw - car.yaw), Math.cos(target.yaw - car.yaw)) * k
    car.rpm += (target.rpm - car.rpm) * (1 - Math.exp(-dt * 30))
    for (const name of ['gear', 'frontTemp', 'rearTemp', 'damage', 'manual']) car[name] = target[name]
    car.limiterCut = now < limiterUntil && mode === 'drive'
  }
  const colors = link.live && mode === 'drive' ? revLights(car) : []
  lamps.forEach((lamp, i) => {
    const color = colors[i] || ''
    if (lamp.dataset.on === color) return
    lamp.dataset.on = color
    lamp.className = color ? 'on' : ''
    lamp.style.setProperty('--on', color)
  })
  const driving = link.live && mode === 'drive'
  feel.road(driving ? { ...target, revs: target.rpm / (car.spec?.redline ?? 8000), limiterCut: now < limiterUntil } : {}, now)
  if (carplay.playing && link.live) carplay.position += dt
  panel.update(car, track, now, paint)
  const lost = !link.live, centering = !keys && center === null
  coach.hidden = !lost && !centering
  if (!coach.hidden) {
    const [title, text] = lost ? ['Looking for your computer', 'Keep Velocity open on it.']
      : coach.classList.contains('steady') ? ['Hold still', 'Setting this as straight ahead.'] : ['Hold your phone sideways', 'Level it like a steering wheel.']
    if (coach.children[1].textContent !== title) {
      coach.children[1].textContent = title
      coach.children[2].textContent = text
    }
  }
  const ms = Math.round(delay ?? 0)
  const path = link.relayed ? ' ms over the internet' : ' ms'
  const status = now < tipUntil ? tip : lost ? 'Reconnecting' : delay === null ? 'Connected' : ms + path
  if (lineText.textContent !== status) lineText.textContent = status
  line.classList.toggle('live', !lost && ms < 80)
  line.classList.toggle('slow', !lost && ms >= 150)
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return release()
  if (started) stayAwake()
  // Timers stopped while the phone slept, so look again right away.
  if (link.live ? performance.now() - link.heard > 3000 : link.state === 'searching') link.connect()
})
window.addEventListener('pagehide', release)

// ---- Arrival --------------------------------------------------------------
const join = codeFrom(location.search), key = keyFrom(location.hash)
if (key) link.remember(key)
// Used codes have no place in the address. Safari's home screen icon keeps
// whatever address it finds, so leave it the way back to this computer.
function tidyAddress() {
  const saved = apple && !installed && link.key ? keyHash(link.key) : ''
  history.replaceState(null, '', location.pathname + saved)
}
if (!join && !invite) tidyAddress()
if (!apple) {
  const manifest = document.createElement('link')
  manifest.rel = 'manifest'
  manifest.href = 'wheel.webmanifest'
  document.head.append(manifest)
}
if (/^\d{6}$/.test(invite)) step('invite')
else link.connect(join)
requestAnimationFrame(frame)
