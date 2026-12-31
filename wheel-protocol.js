// What a phone and a computer say to each other, checked at both ends. No
// DOM or sockets here.
import { validSetting } from './wheel-options.js'
import { CARS } from './cars.js'
import { finishes } from './finishes.js'
import { trackInfo } from './tracks.js'
import { validCitySetup } from './city-starts.js'
import { defaultDead, practiceTurns, wheelSteer } from './wheel-tilt.js'

// Raise this when the messages change. Mismatched pages ask for a refresh.
export const version = 10
export const namespace = 'velocity-wheel-v1-'
export const actions = new Set(['start', 'pause', 'camera', 'rocket', 'recover'])
const music = new Set(['toggle', 'next', 'previous', 'shuffle', 'song', 'seek'])

const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
export const isKey = key => typeof key === 'string' && /^[0-9a-f]{32}$/.test(key)
export const newKey = () => hex(crypto.getRandomValues(new Uint8Array(16)))
// The meeting point is public, so derive it from the key and never reveal
// the key itself to the connection service.
export async function roomFor(key) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(namespace + key))
  return hex(new Uint8Array(digest)).slice(0, 32)
}

// The QR code carries the same six digits as the card, which stop working
// when it closes. The lasting key only ever travels once the phone is in.
export function joinLink(page, code) {
  const url = new URL(page)
  url.search = new URLSearchParams({ join: code })
  return url.href
}
export function codeFrom(search) {
  const code = new URLSearchParams(search).get('join')
  return /^\d{6}$/.test(code) ? code : null
}
// An iPhone saves the page's address with its home screen icon. A fragment
// never leaves the phone, so the icon can carry the key.
export const keyHash = key => '#wheel=' + key
export function keyFrom(hash) {
  const key = new URLSearchParams(String(hash).replace(/^#/, '')).get('wheel')
  return isKey(key) ? key : null
}

// Only a phone with the key, or one that typed the code on screen, may drive.
export function admit(packet, { key, byCode }) {
  if (packet?.type !== 'hello') return 'ignore'
  if (packet.v !== version) return 'refresh'
  return byCode || packet.key === key ? 'welcome' : 'denied'
}

export function musicAction(packet, songs) {
  const { do: name, value } = packet
  if (!music.has(name)) return null
  if (name === 'song') return Number.isInteger(value) && value >= 0 && value < songs ? [name, value] : null
  if (name === 'seek') return value >= 0 && value <= 1 ? [name, value] : null
  return [name]
}

// What the phone's menu may ask for, and what each request has to carry.
export const difficulties = ['easy', 'normal', 'hard', 'pro']
const isCar = id => CARS.some(car => car.id === id)
const isPaint = n => Number.isInteger(n) && !!finishes[n]
const paintedCar = pair => Array.isArray(pair) && pair.length === 2 && isCar(pair[0]) && isPaint(pair[1])
const always = () => true
const picks = {
  setting: validSetting,
  car: isCar, lookCar: isCar,
  track: id => !!trackInfo(id), lookTrack: id => !!trackInfo(id),
  mapDetail: value => value === 'max' || value === 'performance',
  paint: paintedCar, lobbyCar: paintedCar,
  lobbyTrack: pair => Array.isArray(pair) && pair.length === 2 && !!trackInfo(pair[0]) && typeof pair[1] === 'boolean',
  rain: on => typeof on === 'boolean', contact: on => typeof on === 'boolean',
  crashSimulator: on => typeof on === 'boolean',
  rematchCrash: on => typeof on === 'boolean',
  startAgain: always, cancelAgain: always,
  repair: pause => Number.isSafeInteger(pause) && pause > 0,
  laps: n => Number.isInteger(n) && n >= 1 && n <= 99,
  difficulty: name => difficulties.includes(name),
  // Starting names the car on the phone, so it can never be another one.
  go: pair => Array.isArray(pair) && isCar(pair[1]) && (
    pair.length === 2 && ['solo', 'ai', 'drift', 'city', 'quick'].includes(pair[0]) ||
    pair.length === 3 && pair[0] === 'city' && validCitySetup(pair[2])),
  join: pair => Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string' && /^\d{6}$/.test(pair[0]) && isCar(pair[1]),
  create: isCar, race: always, leave: always, again: always, resume: always, restart: always, garage: always,
}
export function menuAction({ do: name, value }) {
  return typeof name === 'string' && Object.hasOwn(picks, name) && picks[name](value) ? [name, value] : null
}

// Two devices have unrelated clocks. The quickest round trip gives the best
// estimate of the difference, since it had the least time to be lopsided.
export class ClockMatch {
  constructor() { this.samples = [] }
  add(sent, theirs, now) {
    const trip = now - sent
    if (!(trip >= 0) || !Number.isFinite(theirs)) return
    const offset = theirs - (sent + now) / 2
    // A phone's clock can stop while it sleeps. Start over when it jumps.
    if (this.ready && Math.abs(offset - this.best.offset) > trip + this.best.trip + 50) this.samples = []
    this.samples.push({ trip, offset })
    if (this.samples.length > 20) this.samples.shift()
  }
  get ready() { return this.samples.length > 0 }
  get best() { return this.samples.reduce((a, b) => b.trip < a.trip ? b : a) }
  // How long ago the other device took a reading stamped with its own clock.
  age(stamp, now) {
    if (!this.ready) return 0
    return Math.max(0, now + this.best.offset - stamp)
  }
}

// Cold shader compilation can block both directions while the wheel is
// parked. Bound the wait even if the computer never finishes loading.
export function cityLoadDeadline(state, heard) {
  return state.mode === 'loading' && state.track === 'gotham' ? heard + 45000 : 0
}

export const silence = 250, lostAfter = 1000
export const foresight = 50, maxLead = 5
export function validView({ car, yaw, elevation, zoom, n }) {
  return isCar(car) && Number.isSafeInteger(n) && n >= 0 &&
    [yaw, elevation, zoom].every(Number.isFinite) && Math.abs(yaw) <= Math.PI &&
    elevation >= .051 && elevation <= .77 && zoom >= .8 && zoom <= 1.26
}
export function validGuide(g) {
  return !!g && validTuning(g) && typeof g.feel === 'boolean' &&
    ['center', 'left', 'right', 'pedals', 'review'].includes(g.stage) &&
    Number.isFinite(g.turn) && Math.abs(g.turn) <= 180 &&
    Number.isFinite(g.pitch) && Math.abs(g.pitch) <= 90 &&
    Number.isInteger(g.progress) && g.progress >= 0 && g.progress <= 100 &&
    Number.isInteger(g.pedals) && g.pedals >= 0 && g.pedals <= 7 &&
    (g.showCar === undefined || typeof g.showCar === 'boolean') &&
    Number.isInteger(g.turnIndex) && g.turnIndex >= 0 && g.turnIndex <= practiceTurns.length &&
    (g.stage !== 'left' && g.stage !== 'right' || practiceTurns[g.turnIndex] === g.stage)
}

export function validTuning({ lock, dead }) {
  return Number.isInteger(lock) && lock >= 30 && lock <= 130 && lock % 5 === 0 &&
    Number.isInteger(dead) && dead >= 1 && dead <= 5
}

const idle = Object.freeze({ steer: 0, throttle: 0, brake: 0, handbrake: 0, lookBehind: false })
const pressed = x => x === 1 ? 1 : 0

// Keep only the newest reading from the phone. Let go of everything when the
// readings stop, so a lost connection never leaves the gas pressed.
export class PhoneInput {
  constructor() { this.clear() }
  clear() {
    this.clock = new ClockMatch()
    this.last = -1
    this.packet = null
    this.arrived = -Infinity
    this.delay = null
    this.frame = 16
    this.jitter = 0
    this.release()
  }
  receive(packet, now) {
    const { n, t, a, s, at = t } = packet
    if (!Number.isSafeInteger(n) || n <= this.last || !Number.isFinite(t) || t < 0 ||
        !Number.isFinite(at) || at < 0 || at > t || !Number.isFinite(a) || Math.abs(a) > 180) return false
    const age = this.clock.age(t, now)
    if (age >= silence) return false
    this.last = n
    if (this.clock.ready) {
      const change = age - (this.delay ?? age)
      this.jitter += (Math.abs(change) - this.jitter) * .15
      this.delay = (this.delay ?? age) + change * .1
    }
    // Keepalive and pedal changes can repeat a sensor reading. Neither
    // should look like a sudden stop followed by a faster turn.
    const dt = at - this.stamp
    if (!this.packet || dt > 0) {
      const velocity = this.packet && dt < 120 ? (a - this.packet.a) / dt : 0
      // Require two readings in the same direction before leading. Cut
      // the forecast immediately on a reversal or a stationary sensor.
      if (velocity * this.previousVelocity <= 0 || Math.abs(velocity) < .008) this.rate = 0
      else if (!this.rate || Math.abs(velocity) < Math.abs(this.rate)) this.rate = velocity
      else this.rate += (velocity - this.rate) * (1 - Math.exp(-dt / 18))
      this.previousVelocity = velocity
      this.stamp = at
      this.captured = now - age - (t - at)
    }
    this.packet = { a: dt <= 0 && this.packet ? this.packet.a : a,
      s: s === 1 || s === -1 ? s : 0, g: pressed(packet.g), b: pressed(packet.b),
      h: pressed(packet.h), l: pressed(packet.l), o: pressed(packet.o), u: pressed(packet.u) }
    this.arrived = now
    this.expires = now + silence - age
    return true
  }
  release(n = this.last) {
    if (!Number.isSafeInteger(n) || n < this.last) return
    this.last = n
    this.packet = null
    this.rate = this.previousVelocity = 0
    this.stamp = -Infinity
  }
  angle(now) {
    const { a } = this.packet
    const age = Math.max(0, now - this.captured)
    const confidence = Math.max(0, 1 - this.jitter / 45) * Math.max(0, Math.min(1, (120 - age) / 50))
    const delta = this.rate * Math.min(foresight, age + this.frame)
    const predicted = a + Math.max(-maxLead, Math.min(maxLead, delta)) * confidence
    return predicted * a <= 0 ? 0 : predicted
  }
  quiet(now) { return now - this.arrived }
  sample(now, lock, dead = defaultDead) {
    const p = this.packet
    if (!p || now >= this.expires) return idle
    return {
      steer: p.s || (Math.abs(p.a) <= dead ? 0 : wheelSteer(this.angle(now), lock, dead)),
      throttle: p.g, brake: p.b, handbrake: p.h, lookBehind: p.l === 1,
      ...(p.o === 1 ? { horn: true } : {}),
      ...(p.u === 1 ? { cruise: true } : {}),
    }
  }
}

// Numbers for the screen on the wheel. Short lists of rounded values keep
// each update well under the connection's size limit.
const round = (x, places = 0) => {
  const k = 10 ** places
  return Number.isFinite(x) ? Math.round(x * k) / k : 0
}
const gauges = ['x', 'z', 'yaw', 'speed', 'rpm', 'gear', 'steering', 'frontTemp', 'rearTemp', 'damage', 'brake', 'throttle']
// What the driver feels. See wheel-feel.js.
const senses = ['kerb', 'rough', 'soft', 'slow']
const places = [1, 1, 3, 2, 0, 0, 3, 0, 0, 2, 2, 2]
// What the tires roll on, by wheel: loose stones, or something soft.
const ground = { gravel: [1, 0], dirt: [.5, 0], grass: [0, 1], snow: [0, 1] }
export function packCar(car, kerb = car.kerbLoad) {
  let rough = 0, soft = 0
  if (!car.suspension?.airborne) for (const patch of car.tireContacts ?? []) {
    const [stones, give] = ground[patch?.surface] ?? [0, 0]
    rough += stones / 4
    soft += give / 4
  }
  // Slowing down, in g, whichever way the car is rolling.
  const slow = Math.max(0, -(car.ax || 0) * Math.sign(car.forwardSpeed ?? car.speed)) / 9.81
  return [...gauges.map((name, i) => round(car[name], places[i])), +!!car.manual, +!!car.limiterCut, round(kerb, 2),
    round(rough, 2), round(soft, 2), round(slow, 2)]
}
export function readCar(values, car) {
  if (!Array.isArray(values) || values.length !== gauges.length + 2 + senses.length || !values.every(Number.isFinite)) return false
  gauges.forEach((name, i) => { car[name] = values[i] })
  car.manual = values[gauges.length] === 1
  car.limiterCut = values[gauges.length + 1] === 1
  senses.forEach((name, i) => { car[name] = values[gauges.length + 2 + i] })
  return true
}

// The song plays on the computer. The phone only mirrors what is on.
export const packMusic = state => [+state.enabled, state.index, +state.playing, +state.shuffle,
  round(state.position, 1), round(state.duration, 1), state.notice]
export function readMusic(values, state) {
  if (!Array.isArray(values) || values.length !== 7) return false
  const [enabled, index, playing, shuffle, position, length, notice] = values
  if (!state.songs[index] || !Number.isFinite(position) || !(length > 0) || typeof notice !== 'string') return false
  const was = [state.enabled, state.index, state.playing, state.shuffle, state.notice].join()
  state.enabled = enabled === 1
  state.index = index
  state.playing = playing === 1
  state.shuffle = shuffle === 1
  state.position = position
  state.length = length
  state.remoteNotice = notice.slice(0, 80)
  if (was !== [state.enabled, state.index, state.playing, state.shuffle, state.notice].join()) state.changed()
  return true
}
