// The phone as a steering wheel. It reads tilt and touches, sends them to
// the game on the computer and shows what comes back.
import { CARS } from './cars.js'
import { CarPlay } from './carplay.js'
import { CarplayPanel } from './carplay-panel.js'
import { layoutFor } from './layout.js'
import { county } from './gotham-county.js'
import { drawDash, revLights } from './wheel-dash.js'
import { appBridge, Feel } from './wheel-feel.js'
import { Taptic } from './wheel-taptic.js'
import { CarView } from './wheel-car.js'
import { WheelLink } from './wheel-link.js'
import { WheelScanner } from './wheel-scan.js'
import { DrivingSettings, resetLabel } from './wheel-settings.js'
import { WheelMenu } from './wheel-menu.js'
import { cityLoadDeadline, codeFrom, difficulties, keyFrom, keyHash, readCar, readMusic, validTuning } from './wheel-protocol.js'
import { Coaching, loadProfile, saveProfile, defaults } from './wheel-profile.js'
import { buildFace, buildTilt } from './wheel-face.js'
import { WheelSetup } from './wheel-setup.js'
import { gravityReading, grip, lean, pitch, upright, wheelAngle, wrap } from './wheel-tilt.js'

const el = id => document.getElementById(id)
const root = document.documentElement
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)
const app = appBridge()
const installed = !!app || navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
const screenAngle = () => ((screen.orientation?.angle ?? window.orientation ?? 0) % 360 + 360) % 360
const naturallyWide = (innerWidth > innerHeight) === (screenAngle() % 180 === 0)

// ---- What the computer tells us -------------------------------------------
const car = {}, target = {}
let track = { id: '', centerline: [] }
let loadingUntil = 0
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
buildFace(el('jolt'))
buildTilt(el('startTilt'))
panel.refresh()
carplay.listen(() => {
  // With in-car apps switched off in settings, only the dash is left.
  if (!carplay.enabled) carplay.open('dash')
  panel.root.classList.toggle('dashOnly', !carplay.enabled)
})

const caps = { pause: ['play', 'Resume'], finish: ['garage', 'Garage'] }
const onlineCaps = { drive: ['menu', 'Menu'], pause: ['play', 'Drive'], finish: ['rear', 'Lobby'] }
// Before a race the phone is a menu. In one, it is the wheel.
const choosing = () => mode === 'garage' || mode === 'loading' || !mode
let race = null, active = false, allowFeel = true, preview = false
let profile = loadProfile(), undo = null
const coaching = new Coaching()
function suggest() {
  if (!profile || keys) return
  coaching.endRun()
  const proposal = coaching.suggest(profile)
  if (!proposal) return
  const node = el('advice'), field = Object.keys(proposal.change)[0]
  node.hidden = false
  node.firstElementChild.textContent = proposal.reason + ' ' + +profile[field].toFixed(1) + '° → ' + +proposal.change[field].toFixed(1) + '°'
  el('keepAdvice').onclick = () => { coaching.reset(); node.hidden = true }
  el('applyAdvice').onclick = () => {
    if (!choosing()) return
    undo = profile
    configure({ ...profile, ...proposal.change })
    el('undoWheel').hidden = false
  }
}
function setMode(next) {
  const before = choosing()
  mode = next
  if (started) release()
  if (before !== choosing()) {
    el('advice').hidden = true
    if (before) layout()
    else { menu.returned(); suggest() }
  }
  showMode()
}
function showMode() {
  const online = !!race?.online, quick = !!race?.quick
  const connected = started && active && link.live && !setup.active
  const [icon, name] = (online && !(quick && mode === 'finish') ? onlineCaps : caps)[mode] ?? ['pause', 'Pause']
  el('pauseCap').querySelector('use').setAttribute('href', '#wc-' + icon)
  el('pauseCap').querySelector('span').textContent = name
  el('face').classList.toggle('choosing', choosing())
  el('face').classList.toggle('parked', mode !== 'drive')
  menu.show(started && active && choosing() && !setup.active, link.live)
  if (!connected || mode !== 'pause') drivingSettings.close()
  const repair = el('driveRepair')
  repair.hidden = !(connected && mode === 'drive' && !race?.settings && race?.repair)
  if (!repair.hidden) repair.querySelector('small').textContent = race.repair
  const exit = ['garage', online && !quick ? 'Back to lobby' : 'Back to garage']
  const next = quick ? 'Find new match' : online ? 'Rematch' : race?.result?.[0]?.startsWith('Drive over') ? 'Drive again' : 'Race again'
  const rematch = race?.rematchCrash
  const [title, ...buttons] = {
    // Mode and menu arrive separately. Don't put Restart under a finger
    // while the game is still telling us whether Reset car is available.
    pause: !race?.settings ? ['Paused'] : [online ? 'Race still running' : 'Paused', ['resume', online ? 'Keep driving' : 'Resume'],
      ...(race.settings.resetCar ? [['repair', 'Reset car', race.settings.pause]] : []),
      ...(online ? [] : [['restart', 'Restart']]), ['settings', 'Driving settings'],
      ...(keys ? [['rotation', 'Enable rotation']] : []), exit],
    finish: [race?.result?.[0] || 'Finished',
      ...(race?.result?.[1] ? [['again', next]] : []),
      ...(typeof rematch === 'boolean' ? [['rematchCrash', 'Crash simulator · ' + (rematch ? 'On' : 'Off'), !rematch]] : []), exit],
    replay: ['Replay on the game screen', ['garage', 'Exit replay']],
  }[mode] ?? ['']
  el('stopped').hidden = !title
  const again = mode === 'finish' && race?.raceAgain
  const text = JSON.stringify([title, buttons, again])
  if (showMode.text === text) return
  showMode.text = text
  if (again) return showRaceAgain(again)
  el('stopped').replaceChildren(Object.assign(document.createElement('b'), { textContent: title }), ...buttons.map(([name, label, value], index) => {
    const button = Object.assign(document.createElement('button'), { textContent: label })
    button.onclick = () => {
      feel.tick()
      if (name === 'rotation') return start()
      if (name === 'settings') return drivingSettings.open(online, quick)
      pick(name, value)
    }
    if (name === 'settings') button.id = 'pauseSettings'
    if (name === 'rotation') button.id = 'pauseRotation'
    if (name === 'repair') {
      button.id = 'pauseRepair'
      button.className = 'resetCar'
      button.innerHTML = resetLabel
    }
    if (name === 'rematchCrash') {
      button.id = 'rematchCrash'
      button.setAttribute('aria-pressed', String(rematch))
    }
    if (index === 0) button.className = 'primary'
    return button
  }))
}
// Keep the buttons in place while the game echoes edits from either screen.
function showRaceAgain([difficulty, laps, contact, simulator]) {
  const panel = el('stopped')
  if (!el('againLaps')) panel.innerHTML = `
    <b>Race again</b>
    <button id="againLess" aria-label="Fewer laps">−</button>
    <output id="againLaps"></output>
    <button id="againMore" aria-label="More laps">+</button>
    ${difficulties.map(level => `<button data-level="${level}">${level[0].toUpperCase() + level.slice(1)}</button>`).join('')}
    <button id="againContact">Contact · <span></span></button>
    <button id="againCrash">Crash simulator · <span></span></button>
    <button id="cancelAgain">Cancel</button>
    <button id="startAgain" class="primary">Start race</button>`
  const send = (name, value) => () => { feel.tick(); pick(name, value) }
  el('againLaps').value = laps + (laps === 1 ? ' lap' : ' laps')
  el('againLess').disabled = laps <= 1
  el('againMore').disabled = laps >= 99
  el('againLess').onclick = send('laps', laps - 1)
  el('againMore').onclick = send('laps', laps + 1)
  for (const button of panel.querySelectorAll('[data-level]')) {
    button.setAttribute('aria-pressed', String(button.dataset.level === difficulty))
    button.onclick = send('difficulty', button.dataset.level)
  }
  for (const [button, name, on] of [[el('againContact'), 'contact', contact], [el('againCrash'), 'crashSimulator', simulator]]) {
    button.setAttribute('aria-pressed', String(on))
    button.querySelector('span').textContent = on ? 'On' : 'Off'
    button.onclick = send(name, !on)
  }
  el('cancelAgain').onclick = send('cancelAgain')
  el('startAgain').onclick = send('startAgain')
}
const pick = (name, value) => link.send({ type: 'pick', do: name, value })
let turned = 0
const taptic = new Taptic(() => turned), feel = new Feel(navigator, taptic, app)
if (!app) taptic.attach(document.querySelectorAll('.pad,.drift'))
const drivingSettings = new DrivingSettings(el('driveSettings'), pick, () => feel.tick())
const menu = new WheelMenu(el('pits'), { send: pick, tick: () => feel.tick(), turned: () => turned, view: new CarView(), pose: (view, final) => link.send({ type: final ? 'view' : 'state', view }) })
// The game decides when a burst starts and when it is ready again.
let rocketStatus
function showRocket(seconds, spool) {
  const status = spool ? 'Spin ' + spool : seconds
  if (rocketStatus === status) return
  const active = !!spool || seconds > 0
  rocketStatus = status
  const cap = el('auxCap'), rocket = Number.isFinite(seconds)
  cap.dataset.tap = rocket ? 'rocket' : 'center'
  cap.querySelector('use').setAttribute('href', rocket ? '#wc-rocket' : '#wc-level')
  cap.querySelector('span').textContent = !rocket ? 'Recenter' : active ? 'Stop ' + (spool || seconds) + 's' :
    seconds < 0 ? -seconds + ' s' : 'Rocket'
  cap.classList.toggle('firing', seconds > 0)
  cap.classList.toggle('cooling', seconds < 0)
  cap.setAttribute('aria-label', active ? 'Stop rocket' : rocket ? 'Rocket' : 'Recenter')
}
function receive(packet) {
  if (packet.type === 'control') {
    active = packet.active === 1
    if (!active) {
      stop()
      step('start')
      el('startHelp').textContent = 'Desktop controls active. Tap Start with rotation to drive here.'
    } else {
      showMode()
      send(true)
    }
    return
  }
  if (packet.type === 'setup' && started && !keys) {
    if (packet.action === 'edit' && active && choosing() && !setup.active) el('editWheel').click()
    return
  }
  if (packet.type === 'tuning' && active && validTuning(packet)) {
    if (profile) {
      profile = { ...profile, lock: packet.lock, dead: packet.dead }
      if (typeof packet.feel === 'boolean') profile.feel = packet.feel
      saveProfile(profile)
      coaching.reset()
      feedback()
    }
    return
  }
  if (packet.type === 'menu') {
    race = packet
    drivingSettings.receive(packet.settings)
    menu.receive(packet)
    return showMode()
  }
  if (packet.type === 'recovery') return hint(packet.repaired ? 'Car repaired' : 'No room nearby · Try again')
  if (packet.type === 'hit' && packet.v > 0 && started && active && !suspended) {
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
  loadingUntil = cityLoadDeadline(packet, link.heard)
  if (packet.mode !== mode) setMode(packet.mode)
  preview = packet.preview === 1
  allowFeel = packet.feel !== 0
  feedback()
  if (packet.m) readMusic(packet.m, carplay)
  const spec = CARS.find(item => item.id === packet.car), { gear } = target
  if (!spec || !packet.c || !readCar(packet.c, target)) return
  // A restart also changes the gear, but from a standstill.
  if (mode === 'drive' && started && car.spec === spec && target.gear !== gear && Math.abs(target.gear - gear) < 3 && Math.abs(target.speed) > 2)
    feel.shift(performance.now())
  paint = packet.paint
  const onCounty = packet.track === 'gotham' && packet.county === 1
  if (packet.track !== track.id || onCounty !== (track === county)) {
    track = onCounty ? county : layoutFor(packet.track)
    el('face').querySelector('.cityPedals').hidden = track.id !== 'city' && track.id !== 'gotham'
    Object.assign(car, target)
  }
  if (Math.hypot(target.x - car.x, target.z - car.z) > 40 || car.spec !== spec) Object.assign(car, target)
  if (target.limiterCut) limiterUntil = performance.now() + 130
  showRocket(spec.rocket && packet.rocket, spec.rocket && packet.spool)
  car.spec = spec
  car.trackId = track.id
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
let started = false, enteringCode = false
const link = new WheelLink({
  packet: receive,
  state(state, detail) {
    let codeError = ''
    if (state === 'live') {
      scanner.close()
      el('code').value = ''
      newest = -1
      loadingUntil = 0
      tidyAddress()
      if (started && setup.active) {
        step('wheel')
        setup.sync(performance.now(), true)
      } else if (started) activate(true)
    }
    if (state === 'live' || state === 'searching') {
      if (!started && (!enteringCode || state === 'live')) showStart()
    } else if (state === 'unpaired' || state === 'replaced' || state === 'refresh') {
      if (state === 'unpaired') {
        codeError = detail === 'expired' ? 'No game answered that code. Keep the pairing screen open and scan the current code.'
          : detail === 'connection' ? 'Couldn’t reach the game. Check your internet connection, refresh both screens and scan again.'
          : detail ? 'This phone is no longer paired. Enter the code on the game screen to reconnect.' : ''
        el('code').value = ''
      }
      // A new scan may be for a different game. Let the player choose
      // whether to reconnect to the previous one after a failed attempt.
      const saved = state === 'unpaired' && !!link.key
      if (!saved || !started) stop()
      step(state === 'unpaired' ? 'code' : state, saved)
    }
    const pairing = state === 'pairing'
    if (pairing && !started && !enteringCode) step('code')
    for (const button of document.querySelectorAll('[data-scan],#codeForm button,#manualPair,#backToGuide')) button.disabled = pairing
    document.querySelector('[data-step=start] [data-scan]').hidden = link.live
    el('startTips').hidden = !link.live
    el('training').classList.toggle('waiting', !link.live)
    el('codeHelp').textContent = pairing ? 'Connecting…' : codeError
    el('pairNotice').textContent = pairing ? 'Connecting…' : 'Looking for your game'
    el('startHelp').textContent = link.live ? 'Connected to your game' : 'Looking for your game. Keep Velocity open.'
    if (state !== 'live') {
      delay = null
      if (started) release()
    }
    if (started) showMode()
  },
})

// ---- Setup ----------------------------------------------------------------
function step(name, manual = false) {
  enteringCode = manual
  el('backToGuide').hidden = !enteringCode || !link.key
  el('backToGuide').textContent = link.state === 'unpaired' ? 'Reconnect to saved game' : 'Back to wheel setup'
  el('wheel').hidden = name !== 'wheel'
  el('setup').hidden = name === 'wheel'
  for (const section of document.querySelectorAll('#setup [data-step]')) section.hidden = section.dataset.step !== name
}
let skipInstall = false
function showStart() {
  // Safari keeps its bars unless the page opens from the home screen.
  step(apple && !installed && !skipInstall ? 'install' : 'start')
}
el('skipInstall').onclick = () => { skipInstall = true; step('start') }
el('newCode').onclick = () => link.end('unpaired')
function enterCode() {
  step('code', true)
  el('code').focus()
}
el('backToGuide').onclick = () => {
  if (started) step('wheel')
  else showStart()
  if (link.state === 'unpaired') link.connect()
}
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
let center = null, reading = null, captured = 0, keys = false
let motionSession
function feedback() {
  const enabled = allowFeel && profile?.feel !== false
  if (feel.enabled === enabled) return
  if (feel.enabled && !enabled) feel.stop()
  feel.enabled = enabled
  root.classList.toggle('silent', !enabled)
}
function activate(resume = false) {
  const { lock, dead, feel } = profile ?? defaults
  link.send({ type: 'activate', lock, dead, feel, arrows: keys, resume, n: serial++ })
}
function configure(p) {
  profile = p
  center = p.center
  saveProfile(p)
  coaching.reset()
  el('advice').hidden = true
  feedback()
  activate()
  showMode()
}
const setup = new WheelSetup(configure, () => feel.tick(), (guide, reliable) => {
  link.send({ type: reliable ? 'guide' : 'state', n: serial++, guide })
})
const scanner = new WheelScanner(pair, enterCode)
el('manualPair').onclick = enterCode
el('editWheel').onclick = () => {
  if (!choosing()) return
  if (keys) return start()
  el('advice').hidden = el('undoWheel').hidden = true
  setup.open(profile, true)
  showMode()
}
el('undoWheel').onclick = () => {
  if (undo && choosing()) configure(undo)
  el('undoWheel').hidden = true
}

async function readMotion(signal) {
  if (!isSecureContext) throw Error('Open the HTTPS wheel link from the garage QR code to use rotation.')
  const orientation = window.DeviceOrientationEvent, motion = window.DeviceMotionEvent
  if (!orientation && !motion) throw Error('Open the wheel in a browser that supports motion sensors.')
  // Ask inside the tap, before any other action can consume it.
  const sensor = orientation?.requestPermission ? orientation : motion
  if (sensor?.requestPermission && await sensor.requestPermission() !== 'granted')
    throw Error('Allow motion access for this site, then retry rotation. If the prompt is blocked, reopen the wheel in your phone’s browser.')
  if (signal.aborted) return

  let source = ''
  const accept = (event, value) => {
    if (source && event.type !== source) return
    const now = performance.now()
    const stamp = event.timeStamp > 0 && event.timeStamp <= now ? event.timeStamp : now
    if (stamp < captured || now - stamp >= 250) return
    source = event.type
    captured = stamp
    reading = value
    if (started && !keys && !document.hidden) steer(stamp)
  }
  const orient = event => {
    if (Number.isFinite(event.beta) && Number.isFinite(event.gamma))
      accept(event, { beta: event.beta, gamma: event.gamma })
  }
  for (const type of ['deviceorientation', 'deviceorientationabsolute'])
    window.addEventListener(type, orient, { signal })

  // Prefer orientation. If unavailable, use gravity for the entire session
  // so the wheel never changes coordinate systems during a corner.
  const begin = performance.now()
  const accelerate = event => {
    if (source && source !== 'devicemotion') return
    const gravity = gravityReading(event.accelerationIncludingGravity, apple)
    if (gravity && performance.now() - begin >= 350) accept(event, gravity)
  }
  window.addEventListener('devicemotion', accelerate, { signal })
  for (let i = 0; i < 60 && !reading && !signal.aborted; i++)
    await new Promise(resolve => setTimeout(resolve, 50))
  if (signal.aborted) return
  if (!reading) throw Error('No rotation readings yet. Allow motion sensors for this site, move the phone slightly and retry.')
  if (source === 'devicemotion') {
    window.removeEventListener('deviceorientation', orient)
    window.removeEventListener('deviceorientationabsolute', orient)
  } else window.removeEventListener('devicemotion', accelerate)
}

async function start() {
  motionSession?.abort()
  const session = motionSession = new AbortController()
  const buttons = ['start', 'retryMotion', 'useKeys', 'editWheel', 'pauseRotation'].map(el).filter(Boolean)
  for (const button of buttons) button.disabled = true
  if (started) release()
  reading = null
  const motion = readMotion(session.signal)
  if (!started) {
    fillScreen()
    stayAwake()
  }
  try {
    await motion
    if (session.signal.aborted) return
  } catch (error) {
    if (session.signal.aborted) return
    session.abort()
    el('motionHelp').textContent = error.message
    step('motion')
    return
  } finally {
    if (session === motionSession) for (const button of buttons) button.disabled = false
  }
  drive()
}
function drive(steering = 'rotation') {
  keys = steering === 'arrows'
  started = true
  center = null
  el('editWheel').textContent = keys ? 'Enable rotation' : 'Wheel settings'
  feedback()
  if (!keys) { setup.open(profile); steer(captured) }
  else activate()
  root.classList.toggle('keys', keys)
  // Both pedals stay anchored. Backup arrows occupy Drift's usual spot.
  document.querySelector(keys ? '.wheelGrip.right' : '.wheelGrip.left').prepend(document.querySelector('.drift'))
  step('wheel')
  layout()
  showMode()
}
function stop() {
  scanner.close()
  motionSession?.abort()
  if (!started) return
  started = active = false
  setup.close()
  drivingSettings.close()
  el('advice').hidden = true
  menu.show(false, false)
  release()
  awake?.release()
  if (document.fullscreenElement) document.exitFullscreen()
}
el('start').onclick = el('retryMotion').onclick = start
el('useKeys').onclick = () => {
  motionSession?.abort()
  fillScreen()
  stayAwake()
  drive('arrows')
}

const coach = el('coach')
function steer(now) {
  if (keys) return
  if (setup.active) {
    // A saved pairing can still be searching when rotation starts. Pointing
    // the camera at the game must not count as centering or a practice turn.
    if (scanner.active || enteringCode || !link.live) setup.session.still.since = null
    if (scanner.active || enteringCode) return
    if (setup.session.stage === 'center') {
      const up = grip(reading, naturallyWide)
      if (up !== null && up !== hold && Math.abs(wheelAngle(reading, up)) < 45) { hold = up; layout() }
    }
    if (link.live) setup.update(wheelAngle(reading, hold), pitch(reading), now)
    return
  }
  if (!active) return
  send()
  if (mode === 'drive' && profile && Math.abs(target.speed) > 3 && lean(reading) < 25) coaching.observe(angle(), now, profile)
}
function recenter() {
  if (keys || !reading || !upright(lean(reading)) || Math.abs(wheelAngle(reading, hold)) > 25)
    return hint('Level the wheel and hold it upright')
  center = wheelAngle(reading, hold)
  profile = { ...profile, center }
  saveProfile(profile)
  coaching.reset()
  hint('Wheel centered')
  send(true)
}

// ---- Touch ----------------------------------------------------------------
const touches = new Map()
let rear = false
function setRear(on) {
  rear = on
  el('rearCap').setAttribute('aria-pressed', String(on))
  el('rearCap').querySelector('span').textContent = on ? 'Forward' : 'Rear'
}
let serial = 0, sentAt = 0
function down(name) {
  for (const touch of touches.values()) if (touch.node?.dataset.hold === name) return true
  return false
}

const angle = () => center === null || keys ? 0 : wrap(wheelAngle(reading, hold) - center)
let pending, suspended = false
function send(urgent = false) {
  if (!started || !active || !link.live || document.hidden || suspended || setup.active || mode !== 'drive' && !preview) return
  const now = performance.now()
  const wait = (link.relayed ? 1000 / 30 : 1000 / 120) - (now - sentAt)
  // Sample when the slot opens, never queue a series of old events.
  if (!urgent && wait > .25) {
    pending ??= setTimeout(() => { pending = null; send() }, Math.ceil(wait))
    return
  }
  clearTimeout(pending)
  pending = null
  sentAt = now
  link.send({
    type: urgent ? 'edge' : 'state', n: serial++, t: now, at: keys ? now : captured, a: Math.round(angle() * 10) / 10,
    s: down('left') - down('right'), g: +down('g'), b: +down('b'), h: +down('h'), l: +rear,
    ...(down('horn') ? { o: 1 } : {}),
    ...(down('cruise') ? { u: 1 } : {}),
  })
}
// Some sensors only fire when the driver moves.
setInterval(() => { if (performance.now() - sentAt >= 30) send() }, 16)

function mark() {
  for (const node of document.querySelectorAll('#face [data-hold]')) node.classList.toggle('held', down(node.dataset.hold))
}
function release() {
  clearTimeout(pending)
  pending = null
  for (const touch of touches.values()) touch.cap?.classList.remove('held')
  touches.clear()
  if (rear) setRear(false)
  mark()
  link.send({ type: 'release', n: serial++ })
  feel.stop()
}
// Only driving inputs benefit from forgiving hit targets.
const pedals = '.pad,.drift,.steerKeys button'
const pads = [...document.querySelectorAll(pedals)]
const inside = 10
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
const meant = (x, y) => mode === 'drive' ? nearest(pads, x, y, 28) : null
function within(pad, x, y) {
  const r = pad.getBoundingClientRect()
  return x > r.left + inside && x < r.right - inside && y > r.top + inside && y < r.bottom - inside
}
function press(touch, node) {
  touch.node = node
  send(true)
  mark()
  feel.tick(node.dataset.hold)
}
let tip = '', tipUntil = 0
function hint(text) { tip = text; tipUntil = performance.now() + 1600 }
function tap(name) {
  if (name === 'rocket' && rocketStatus < 0) return
  feel.tick()
  if (name === 'rear' || (name === 'camera' && rear)) {
    setRear(!rear)
    send(true)
    if (name === 'rear') return
  }
  if (name === 'center') recenter()
  else if (name === 'pause' && mode === 'pause') pick('resume')
  else if (name === 'pause' && mode !== 'drive') pick('garage')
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
  // Reset also works as a second touch while a thumb rests on a pedal.
  if (event.target.closest('.resetCar') ||
      !event.target.closest('.taptic,#pits,#driveSettings,#training,#advice,#pauseRotation')) event.preventDefault()
}, { passive: false })
el('wheel').addEventListener('contextmenu', event => event.preventDefault())
el('wheel').addEventListener('pointerdown', event => {
  const reset = event.target.closest('.resetCar')
  if (!link.live || suspended || (!reset && event.target.closest('#pauseRotation,#driveSettings'))) return
  if (setup.active) return setup.practice(event.target.closest('[data-hold]')?.dataset.hold)
  if (!active) return
  if (choosing()) return
  const screen = event.target.closest('#display')
  const direct = event.target.closest(mode === 'drive' ? '[data-hold],[data-tap]' : '[data-tap]')
  const node = direct ?? (screen ? null : meant(event.clientX, event.clientY))
  const touch = { x: event.clientX, y: event.clientY, lastY: 0 }
  touches.set(event.pointerId, touch)
  if (node?.dataset.tap) {
    if ((mode === 'drive' || node.id === 'pauseCap') && !node.classList.contains('held')) {
      touch.cap = node
      node.classList.add('held')
    }
  } else if (node) {
    press(touch, node)
  } else if (event.pointerType !== 'mouse') {
    touch.seek = event.target.closest('.cpSeek input')
    touch.list = event.target.closest('.cpSongs')
    touch.button = reset ?? event.target.closest('#stopped button, #carplayPanel [data-do], #line button')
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
  if (touch.cap) {
    const r = touch.cap.getBoundingClientRect()
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) {
      touch.cap.classList.remove('held')
      touch.cap = null
      const pedal = meant(event.clientX, event.clientY)
      if (pedal) press(touch, pedal)
      else touches.delete(event.pointerId)
    }
    return
  }
  if (touch.seek) return seekTo(touch.seek, event)
  if (touch.node) {
    // A thumb can roll from one pedal, or arrow, straight onto its neighbor.
    // It has to get well inside, so resting near the edge never swaps them.
    const under = document.elementFromPoint(event.clientX, event.clientY)?.closest(pedals)
    const from = touch.node.parentNode
    const canSlide = !from.classList.contains('cityPedals') && (!keys || from.classList.contains('steerKeys'))
    if (canSlide && under && under !== touch.node && under.parentNode === from && within(under, event.clientX, event.clientY)) {
      press(touch, under)
    }
    return
  }
  const dy = lowered(event.clientX - touch.x, event.clientY - touch.y)
  if (touch.button?.classList.contains('resetCar')) {
    if (!touch.button.contains(document.elementFromPoint(event.clientX, event.clientY))) touch.button = null
  } else if (Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 10) touch.button = null
  if (touch.list && !touch.button) touch.list.scrollTop -= dy - touch.lastY
  touch.lastY = dy
})
function lift(event) {
  const touch = touches.get(event.pointerId)
  if (!touch) return
  touches.delete(event.pointerId)
  if (touch.cap) {
    const cap = touch.cap
    cap.classList.remove('held')
    if (event.type === 'pointerup' && link.live && !suspended &&
        cap.contains(document.elementFromPoint(event.clientX, event.clientY))) tap(cap.dataset.tap)
  }
  if (touch.node) {
    send(true)
    mark()
  }
  if (touch.seek) {
    touch.seek.onchange()
    panel.dragging = false
  }
  if (event.type === 'pointerup') touch.button?.click()
}
// Keyboard and assistive technology clicks have no preceding pointer release.
el('wheel').addEventListener('click', event => {
  const cap = event.target.closest('[data-tap]')
  if (!setup.active && cap && !event.detail && active && link.live && !suspended && (mode === 'drive' || cap.id === 'pauseCap')) tap(cap.dataset.tap)
})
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
  if (keys) turned = innerWidth > innerHeight ? 0 : 90
  const upright = turned % 180 === 0
  const viewport = window.visualViewport
  const width = Math.round(viewport?.width ?? innerWidth), height = Math.round(viewport?.height ?? innerHeight)
  const w = upright ? width : height, h = upright ? height : width
  const style = getComputedStyle(probe)
  const insets = ['Top', 'Right', 'Bottom', 'Left'].map(side => parseFloat(style['padding' + side]) || 0)
  const [st, sr, sb, sl] = [0, 1, 2, 3].map(side => insets[(side + turned / 90) % 4])
  // Portrait Safari can reserve space below the viewport and blur above
  // it. Balance the grips relative to the glass, accounting for that strip.
  const portrait = !upright && height > width
  const status = portrait && (sl || sr || apple && !installed) ? Math.min(96, w * .12) : 0
  const bottom = portrait ? clamp(screen.height - height, 0, status) : 0
  const margin = Math.max(sl, sr, status)
  const left = turned === 270 ? Math.max(sl, margin - bottom) : margin
  const right = turned === 90 ? Math.max(sr, margin - bottom) : margin
  const u = Math.min((h - st - sb) / 360, h / 390, (w - left - right) / 760, 1.7)
  const top = Math.max(st, 16 * u)
  const sizes = {
    x: Math.round((viewport?.offsetLeft ?? 0) + (width - w) / 2),
    y: Math.round((viewport?.offsetTop ?? 0) + (height - h) / 2),
    w, h, u, st: top, sr: Math.max(right, 24 * u), sb: Math.max(sb, 16 * u), sl: Math.max(left, 24 * u),
    body: top + 44 * u, left: 140 * u, right: 140 * u,
  }
  for (const [name, value] of Object.entries(sizes)) el('face').style.setProperty('--' + name, value + 'px')
  el('face').style.setProperty('--turn', turned + 'deg')
  el('goFull').hidden = !document.fullscreenEnabled || !!document.fullscreenElement || installed
}
for (const event of ['resize', 'orientationchange']) window.addEventListener(event, layout)
screen.orientation?.addEventListener?.('change', layout)
for (const event of ['resize', 'scroll']) window.visualViewport?.addEventListener(event, layout)
document.addEventListener('fullscreenchange', layout)

// ---- Every frame ----------------------------------------------------------
const lamps = [...el('lights').children], line = el('line'), lineText = line.querySelector('span')
let before = 0, drawnAngle
function frame(now) {
  requestAnimationFrame(frame)
  if (now >= loadingUntil) link.check(now)
  // Some sensors stop dispatching while held steady. A recent reading
  // can finish the neutral check, but cannot stand in for a new turn.
  if (started && setup.active && setup.session.stage === 'center' && !document.hidden &&
      reading && now - captured > 50 && now - captured < 1000) steer(now)
  if (started && setup.active && link.live && !document.hidden) setup.sync(now)
  if (!started || choosing() || setup.active || !active) return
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
  const driving = link.live && !suspended && !document.hidden && mode === 'drive'
  feel.road(driving ? { ...target, pace: Math.abs(target.speed) * 3.6 / (car.spec?.topSpeedKph ?? Infinity) } : {}, now)
  if (carplay.playing && link.live) carplay.position += dt
  panel.update(car, track, now, paint)
  const lost = !link.live || suspended
  coach.hidden = !lost
  if (lost) {
    coach.children[1].textContent = suspended ? 'Wheel inactive' : 'Looking for your game'
    coach.children[2].textContent = suspended ? 'Return to this screen to steer.' : 'Keep Velocity open on your iPad or computer.'
  }
  const ms = Math.round(delay ?? 0)
  const path = link.relayed ? ' ms · Relay' : ' ms · Direct'
  const status = now < tipUntil ? tip : lost ? 'Reconnecting' : delay === null ? 'Connected' : (keys ? 'Backup arrows' : 'Rotation') + ' · ' + ms + path
  if (lineText.textContent !== status) lineText.textContent = status
  line.classList.toggle('live', !lost && ms < 80)
  line.classList.toggle('slow', !lost && ms >= 150)
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return release()
  if (started) { layout(); stayAwake() }
  // Timers stopped while the phone slept, so look again right away.
  if (link.live ? performance.now() - link.heard > 3000 : link.state === 'searching') link.connect()
})
window.addEventListener('blur', () => { suspended = true; release() })
window.addEventListener('focus', () => { suspended = false })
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
