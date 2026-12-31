import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { Vehicle } from '../physics.js'
import { CARS as cars } from '../cars.js'
import { PhoneWheel } from '../phone-wheel.js'
import { appBridge, Feel, hitLasts, hitPattern, hitStrength, hitTicks } from '../wheel-feel.js'
import { Effects, read } from '../phone-app/haptics.js'
import { Calibration, Coaching, defaults } from '../wheel-profile.js'
import { WheelLink } from '../wheel-link.js'
import { spacing, Taptic } from '../wheel-taptic.js'
import { gravityReading, grip, lean, pitch, lockRange, Settle, wheelAngle, wheelSteer } from '../wheel-tilt.js'
import { ClockMatch, PhoneInput, admit, cityLoadDeadline, codeFrom, foresight, isKey, joinLink, keyFrom, keyHash, musicAction,
  newKey, validView, validTuning, validGuide, packCar, packMusic, readCar, readMusic, roomFor, silence, version } from '../wheel-protocol.js'

const rad = Math.PI / 180
const near = (a, b, by = .01) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`)
// DeviceOrientation angles for a phone held with `hold` at the top, turned
// left by `turn` and leaned back by `lean` degrees.
function reading(turn, lean, hold) {
  const a = turn * rad, k = Math.cos(lean * rad)
  const right = Math.sin(a) * k, top = Math.cos(a) * k
  const [x, y] = hold === 90 ? [top, -right] : [-top, right]
  const beta = Math.asin(y), gamma = Math.atan2(-x, Math.sin(lean * rad))
  // up() only needs x = -cos(beta) sin(gamma) and y = sin(beta).
  return { beta: beta / rad, gamma: gamma / rad }
}

test('turning the phone steers the same way and amount in both landscape grips', () => {
  for (const hold of [90, 270]) for (const turn of [-80, -30, -5, 0, 5, 30, 80]) {
    const r = reading(turn, 0, hold)
    if (Math.abs(turn) < 80) assert.equal(grip(r), hold)
    near(wheelAngle(r, hold), turn)
  }
})
test('accelerometer-only rotation preserves both landscape grips and rejects missing gravity', () => {
  for (const inverted of [false, true]) for (const hold of [90, 270]) for (const turn of [-70, 0, 70]) {
    const scale = (inverted ? -9.81 : 9.81) * (hold === 90 ? 1 : -1)
    const r = gravityReading({ x: scale * Math.cos(turn * rad), y: -scale * Math.sin(turn * rad), z: 0 }, inverted)
    assert.equal(grip(r), hold)
    near(wheelAngle(r, hold), turn)
    near(lean(r), 0)
  }
  for (const invalid of [null, {}, { x: null, y: 1, z: 2 }, { x: 0, y: 0, z: 0 }])
    assert.equal(gravityReading(invalid), null)
})
test('leaning the phone back does not weaken the steering', () => {
  for (const lean of [20, 45, 60]) near(wheelAngle(reading(30, lean, 90), 90), 30)
})
test('steering carries on past a quarter turn', () => near(wheelAngle(reading(110, 0, 90), 90), 110))
test('a phone lying flat stays steady, and one without a sensor gives nothing', () => {
  assert.ok(Math.abs(wheelAngle({ beta: .4, gamma: -.5 }, 90)) < 2)
  assert.equal(wheelAngle({ beta: null, gamma: null }, 90), null)
})
test('sensitivity sets where full steering is, with a calm middle', () => {
  for (const lock of [lockRange.min, 30, 60, lockRange.max]) {
    assert.equal(wheelSteer(lock, lock), 1)
    assert.equal(wheelSteer(-lock - 40, lock), -1)
    assert.equal(wheelSteer(.8, lock), 0)
    assert.ok(wheelSteer(lock / 2, lock) < .5)
  }
  assert.ok(wheelSteer(15, 20) > 2 * wheelSteer(15, 60))
})
test('the wheel centers itself only when held level and still', () => {
  const s = new Settle()
  assert.equal(s.step(40, 0), false)
  assert.equal(s.step(5, 100), false)
  assert.equal(s.step(12, 600), false)
  assert.equal(s.step(12.5, 1200), false)
  assert.equal(s.step(12, 1400), true)
})

const packet = (n, t, more = {}) => ({ n, t, a: 0, s: 0, g: 0, b: 0, h: 0, l: 0, ...more })
test('old, repeated and malformed readings are ignored', () => {
  const p = new PhoneInput()
  assert.equal(p.receive(packet(5, 0, { g: 1 }), 0), true)
  assert.equal(p.receive(packet(4, 1), 1), false)
  assert.equal(p.receive(packet(5, 1), 1), false)
  assert.equal(p.receive(packet(6, 1, { a: 'left' }), 1), false)
  assert.equal(p.receive(packet(6, NaN), 1), false)
  assert.equal(p.sample(2, 30).throttle, 1)
})
test('a held horn releases on packet expiry, button lift and older phone clients', () => {
  const p = new PhoneInput()
  p.receive(packet(1, 0, { g: 1, o: 1 }), 0)
  assert.equal(p.sample(1, 30).horn, true)
  assert.ok(!p.sample(silence + 1, 30).horn)
  p.receive(packet(2, 30, { o: 0 }), 30)
  assert.ok(!p.sample(31, 30).horn)
  p.receive(packet(3, 40, { o: 1 }), 40)
  assert.equal(p.sample(41, 30).horn, true)
  p.receive(packet(4, 50), 50)
  assert.ok(!p.sample(51, 30).horn)
})
test('the cruise pedal is optional, expires on silence and clears with old phones', () => {
  const p = new PhoneInput()
  p.receive(packet(1, 0, { u: 1 }), 0)
  assert.equal(p.sample(1, 30).cruise, true)
  assert.equal(p.sample(1, 30).throttle, 0)
  assert.ok(!p.sample(silence + 1, 30).cruise)
  p.receive(packet(2, 500, { u: 1, o: 1 }), 500)
  assert.equal(p.sample(501, 30).horn, true)
  assert.equal(p.sample(501, 30).cruise, true)
  p.receive(packet(3, 530), 530)
  assert.ok(!p.sample(531, 30).cruise)
  assert.ok(!p.receive(packet(2, 501, { u: 1 }), 532))
  assert.ok(!p.sample(533, 30).cruise)
})
test('pedals and steering let go when the phone goes quiet', () => {
  const p = new PhoneInput()
  p.receive(packet(1, 0, { g: 1, a: 30 }), 0)
  assert.equal(p.sample(silence - 1, 30).throttle, 1)
  assert.deepEqual(p.sample(silence + 1, 30), { steer: 0, throttle: 0, brake: 0, handbrake: 0, lookBehind: false })
})
test('readings that waited behind a stall never reach the car', () => {
  const p = new PhoneInput()
  p.clock.add(0, 10, 20)
  assert.equal(p.receive(packet(1, 1000, { g: 1 }), 1700), false)
  assert.equal(p.sample(1700, 30).throttle, 0)
})
test('clocks match despite lopsided delays, and again after the phone slept', () => {
  const c = new ClockMatch(), offset = 8000
  for (const [k, there, back] of [[0, 5, 90], [1, 70, 10], [2, 8, 9], [3, 120, 10]])
    c.add(k * 500, k * 500 + there + offset, k * 500 + there + back)
  near(c.best.offset, offset, 1)
  near(c.age(5000 + offset, 5040), 40, 1)
  c.add(9000, 9010 + 3000, 9020)
  near(c.best.offset, 3000, 1)
})
test('prediction cuts the lag of a moving wheel and leaves a still one alone', () => {
  const run = predict => {
    const p = new PhoneInput(), hand = t => 25 * Math.sin(2 * Math.PI * t / 1000), sent = []
    for (let k = 0; k < 5; k++) p.clock.add(k * 500, k * 500 + 40, k * 500 + 80)
    let n = 0, sum = 0, count = 0
    for (let t = 3000; t < 8000; t++) {
      if (t % 16 === 0 && (t / 16) % 3) sent.push([t + 40, packet(n++, t, { a: hand(t) })])
      while (sent[0]?.[0] <= t) p.receive(sent.shift()[1], t)
      if (t > 3500) { sum += ((predict ? p.angle(t) : p.packet.a) - hand(t + 16)) ** 2; count++ }
    }
    return Math.sqrt(sum / count)
  }
  // At 40 ms with a third of samples lost, even a perfect forecast bounded
  // to 5° and the measured side of neutral has at least 3.87° RMS error.
  assert.ok(run(true) < .58 * run(false))
  const p = new PhoneInput()
  for (let n = 0; n < 20; n++) p.receive(packet(n, n * 16, { a: 12 }), n * 16)
  assert.equal(p.angle(304 + foresight), 12)
})

test('a phone gets in with its key or the code on screen', () => {
  const key = newKey(), hello = { type: 'hello', v: version, key }
  assert.ok(isKey(key) && key !== newKey())
  assert.equal(admit(hello, { key }), 'welcome')
  assert.equal(admit({ ...hello, key: newKey() }, { key }), 'denied')
  assert.equal(admit({ ...hello, key: undefined }, { key, byCode: true }), 'welcome')
  assert.equal(admit({ ...hello, v: version + 1 }, { key, byCode: true }), 'refresh')
  assert.equal(admit({ type: 'state' }, { key }), 'ignore')
})
test('the QR code holds only the six digits, and the public room hides the key', async () => {
  const link = joinLink('https://example.com/game/steering', '012345')
  assert.equal(link, 'https://example.com/game/steering?join=012345')
  assert.equal(codeFrom(new URL(link).search), '012345')
  for (const bad of ['', '?join=12345', '?join=1234567', '?join=12a456']) assert.equal(codeFrom(bad), null)
  const key = newKey()
  assert.equal(keyFrom(keyHash(key)), key)
  assert.equal(keyFrom('#wheel=nope'), null)
  assert.notEqual(await roomFor(key), key)
  assert.equal(await roomFor(key), await roomFor(key))
})
test('the phone can only ask for music actions that exist', () => {
  assert.deepEqual(musicAction({ do: 'song', value: 2 }, 8), ['song', 2])
  assert.deepEqual(musicAction({ do: 'seek', value: .5 }, 8), ['seek', .5])
  assert.deepEqual(musicAction({ do: 'next', value: 'x' }, 8), ['next'])
  for (const bad of [{ do: 'song', value: 8 }, { do: 'song', value: 1.5 }, { do: 'seek', value: 2 }, { do: 'seek' }, { do: 'close' }, {}])
    assert.equal(musicAction(bad, 8), null)
})
test('the gauges and the song arrive as they were sent', () => {
  const car = { x: 12.34, z: -5.67, yaw: 1.234, speed: 51.23, rpm: 9001, gear: 4, steering: -.123, frontTemp: 88,
    rearTemp: 91, damage: .25, brake: 0, throttle: 1, manual: true, limiterCut: false, ax: 9.81 }
  const there = {}
  assert.equal(readCar(JSON.parse(JSON.stringify(packCar(car))), there), true)
  near(there.speed, car.speed); assert.equal(there.gear, 4); assert.equal(there.manual, true)
  assert.equal(readCar([1, 2], there), false)
  const state = { enabled: true, index: 1, playing: true, shuffle: false, position: 3.2, duration: 88, notice: '' }
  let changed = 0
  const mirror = { songs: [{}, {}], changed: () => changed++ }
  assert.equal(readMusic(packMusic(state), mirror), true)
  assert.equal(mirror.index, 1); assert.equal(changed, 1)
  assert.equal(readMusic(packMusic({ ...state, position: 4 }), mirror), true)
  assert.equal(changed, 1)
  assert.equal(readMusic(packMusic({ ...state, index: 9 }), mirror), false)
})

test('harder hits feel stronger, and settings turn them off', () => {
  assert.ok(hitPattern(12)[0] > hitPattern(3)[0])
  const asked = [], feel = new Feel({ vibrate: x => asked.push(x) })
  const kerb = t => feel.road({ kerb: 1, speed: 30 }, t)
  kerb(1000); kerb(1050); kerb(1130)
  assert.equal(asked.length, 2)
  feel.hit(10, 1150)
  kerb(1300)
  assert.equal(asked.length, 3, 'a kerb must not cut a hit short')
  feel.enabled = false
  feel.hit(10, 5000); kerb(6000)
  assert.equal(asked.length, 3)
})
test('each surface has its own feel, and asphalt builds with speed', () => {
  const pulses = (state, device = { vibrate: x => asked.push([t, x]) }) => {
    asked = []
    const feel = new Feel(device)
    for (t = 1000; t < 5000; t += 16) feel.road({ speed: 20, ...state }, t)
    return asked
  }
  let asked, t
  const gaps = list => list.slice(1).map(([at], i) => at - list[i][0])
  const spread = list => Math.max(...gaps(list)) - Math.min(...gaps(list))
  const paces = [.05, .25, .5, 1].map(pace => pulses({ pace }))
  for (let i = 1; i < paces.length; i++)
    assert.ok(paces[i].length > paces[i - 1].length && paces[i][0][1] > paces[i - 1][0][1], 'quicker and firmer')
  assert.ok(paces[0].length > 10 && paces[3].length > 2 * paces[0].length)
  assert.deepEqual(pulses({ pace: .5, slow: 1.2, brake: 0 }), paces[2], 'drag is not braking')
  const kerb = pulses({ kerb: .5 }), gravel = pulses({ rough: 1 }), grass = pulses({ soft: 1 })
  assert.ok(spread(kerb) <= 16, 'kerbs keep a beat')
  assert.ok(spread(gravel) > 60, 'gravel does not')
  assert.ok(gravel.length > 1.5 * grass.length)
  assert.ok(Math.min(...kerb.map(x => x[1]), pulses({ slow: .6, brake: 1 })[0][1]) > 1.3 * paces[3][0][1], 'the rest stands out')
  assert.ok(pulses({ slow: 4, brake: 1 })[0][1] > pulses({ slow: .6, brake: 1 })[0][1], 'harder braking is stronger')
  assert.equal(pulses({ rough: 1, kerb: 1, speed: 0 }).length, 0, 'a parked car is still')
  const car = { ...packedCar, forwardSpeed: 30, ax: -19.62, ay: 0, kerbLoad: 0, tireContacts: [{ surface: 'gravel' }, { surface: 'gravel' }, { surface: 'grass' }, { surface: 'asphalt' }] }, there = {}
  assert.ok(readCar(packCar(car), there))
  assert.deepEqual([there.rough, there.soft, there.slow, there.kerb], [.5, .25, 2, 0])
})
test('a gear change skips the beat of the road and nothing else', () => {
  for (const pace of [.1, .4, .9]) {
    let at = [], t
    const feel = new Feel({ vibrate: () => at.push(t) })
    for (t = 1000; t < 4000; t += 16) {
      if (t === 2504) feel.shift(t)
      feel.road({ speed: 20, pace }, t)
    }
    const gaps = at.slice(1).map((x, i) => x - at[i]), beat = gaps[0], longest = Math.max(...gaps)
    assert.equal(gaps.filter(gap => gap > 1.3 * beat).length, 1, 'one gap')
    assert.ok(longest > beat + 150 && longest < beat + 230, `${beat} then ${longest} ms`)
  }
  let kerbs = 0
  const feel = new Feel({ vibrate: () => kerbs++ })
  feel.shift(1000)
  feel.road({ speed: 20, kerb: 1 }, 1010)
  assert.equal(kerbs, 1, 'kerbs carry on')
})
const packedCar = { x: 0, z: 0, yaw: 0, speed: 30, rpm: 5000, gear: 3, steering: 0, frontTemp: 80, rearTemp: 80, damage: 0, brake: 1, throttle: 0 }

// An iPhone's switch ticks when a finger held for 200 ms crosses its middle.
test('an iPhone ticks under a moving thumb, only when there is something to feel', () => {
  const face = { left: 0, top: 0, right: 100, bottom: 200 }
  for (const turned of [0, 90, 180, 270]) {
    const toggle = { style: {}, matches: () => true, offsetWidth: 0, parentNode: { getBoundingClientRect: () => face }, removeAttribute() {} }
    const taptic = new Taptic(() => turned, { navigator: {}, HTMLInputElement: { prototype: { switch: false } } })
    assert.ok(taptic.works)
    const real = performance.now, at = t => { performance.now = () => t }
    const touch = (x, y) => ({ changedTouches: [{ identifier: 7, target: toggle, clientX: x, clientY: y }], targetTouches: [1] })
    const along = (x, y) => turned === 90 ? y : turned === 180 ? 100 - x : turned === 270 ? 200 - y : x
    const right = (x, y) => along(x, y) - parseFloat(toggle.style.cssText.match(/left:(-?[\d.]+)px/)[1]) > 2000
    let ticks = 0, side = false
    const drag = (t, x, y) => { at(t); taptic.move(touch(x, y)); if (right(x, y) !== side) { side = !side; ticks++ } }
    try {
      at(1000); taptic.start(touch(50, 60))
      for (let t = 1016; t < 2000; t += 16) drag(t, 50 + t % 3, 60 + t % 5)
      assert.equal(ticks, 0, 'a drag alone should not tick')
      taptic.ask(5, 2000, 450)
      for (let t = 2000; t < 2400; t += 16) drag(t, 40, 60 + t % 5)
      assert.equal(ticks, 5)
      taptic.ask(1, 3000, 100)
      drag(3200, 40, 61)
      assert.equal(ticks, 5, 'a late tick no longer means anything')
    } finally { performance.now = real }
  }
  assert.ok(hitTicks(14) > hitTicks(2) && hitTicks(0) === 12 && spacing < 8)
  assert.equal(new Taptic(() => 0, { navigator: { vibrate() {} }, HTMLInputElement: { prototype: { switch: false } } }).works, false)
})

function pairing(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const states = []
  let onReconnect
  const reconnecting = new Promise(resolve => { onReconnect = resolve })
  const phone = new WheelLink({ state: (...args) => states.push(args) }, {
    storage: {},
    makeLink: (events, options) => ({
      events, options, peers: new Map(),
      open() { if (options.room) onReconnect(this) },
      send(packet) { this.sent = packet },
      close() { this.closed = true },
    }),
  })
  t.after(() => phone.stop())
  return { phone, states, reconnecting }
}

test('failed scans distinguish expired codes from connection failures and keep the saved pairing', async t => {
  const { phone, states } = pairing(t)
  const key = newKey()
  phone.remember(key)
  await phone.connect('012345')
  phone.link.events.lost('No match', 'expired')
  assert.deepEqual(states.at(-1), ['unpaired', 'expired'])
  await phone.connect('123456')
  phone.link.events.lost('Signaling offline')
  assert.deepEqual(states.at(-1), ['unpaired', 'connection'])
  t.mock.timers.tick(60000)
  assert.equal(phone.link, null)
  assert.equal(phone.key, key)
  await phone.connect()
  assert.equal(phone.link.options.room, await roomFor(key))
})

test('a stalled pairing times out and its late welcome cannot replace a new scan', async t => {
  const { phone, states } = pairing(t)
  await phone.connect('012345')
  const stalled = phone.link
  stalled.events.open()
  t.mock.timers.tick(30000)
  assert.equal(stalled.closed, true)
  assert.deepEqual(states.at(-1), ['unpaired', 'connection'])
  await phone.connect('123456')
  stalled.events.packet({ type: 'welcome', key: newKey() })
  assert.equal(phone.state, 'pairing')
  assert.equal(phone.key, undefined)
})

test('a disconnect after QR pairing retries automatically using the new key', async t => {
  const { phone, states, reconnecting } = pairing(t)
  const key = newKey()
  await phone.connect('012345')
  phone.link.events.open()
  phone.link.events.packet({ type: 'welcome', key })
  t.mock.timers.tick(30000)
  assert.equal(phone.live, true)
  phone.link.events.lost('Relay disconnected')
  assert.deepEqual(states.map(([state]) => state), ['pairing', 'live', 'searching'])
  t.mock.timers.tick(1000)
  const reconnect = await reconnecting
  reconnect.events.open()
  assert.equal(reconnect.options.room, await roomFor(key))
  assert.equal(reconnect.sent.key, key)
})

test('a phone on the relay moves to a direct path without letting go of the gas', async () => {
  const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } }
  const rooms = new Map(), log = []
  let direct = false, seats = 0
  class FakeLink {
    constructor(events, options) { Object.assign(this, { events, options, peers: new Map() }) }
    async open(host, code) {
      if (host) { this.code = '123456'; rooms.set(this.options.room ?? this.code, this); return this.code }
      const there = rooms.get(this.options.room ?? code)
      if (this.options.direct && !direct) { log.push('refused'); throw Error('no direct path') }
      const route = this.options.direct ? 'direct' : 'relay', seat = ++seats
      this.peers.set(0, { route, link: there, seat })
      there.peers.set(seat, { route, link: this })
      this.events.open(0)
    }
    send(packet, seat) {
      for (const [id, peer] of this.peers) {
        if (seat !== undefined && id !== seat) continue
        const copy = JSON.parse(JSON.stringify(packet))
        peer.link.events.packet(copy, peer.seat ?? 0)
      }
    }
    drop(id) { this.peers.delete(id); this.events.left?.(id) }
    close() { this.peers.clear() }
    lock() {}
    disconnectSignal() {}
  }
  const makeLink = (events, options) => new FakeLink(events, options)
  const pc = new PhoneWheel({ onAction() {}, music: { songs: [] }, storage: memory(), makeLink })
  const states = []
  const phone = new WheelLink({ packet() {}, state: s => states.push(s) }, { storage: memory(), makeLink })
  pc.openCard()
  await new Promise(resolve => setTimeout(resolve, 20))
  await phone.connect(pc.code)
  assert.equal(phone.live, true)
  assert.equal(pc.relayed, true)
  phone.send({ type: 'activate', n: 0, lock: 90, dead: 1 })
  phone.send(packet2(1))
  const other = new WheelLink({ packet() {}, state() {} }, { storage: memory(), makeLink })
  function packet2(n) { return { type: 'state', ...packet(n, performance.now(), { g: 1 }) } }
  direct = true
  for (let n = 2, t = performance.now(); performance.now() - t < 2600; n++) {
    phone.send(packet2(n))
    assert.equal(pc.sample(performance.now(), 50).throttle, 1)
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  assert.equal(phone.relayed, false)
  assert.equal(pc.relayed, false)
  assert.deepEqual(states, ['pairing', 'live'], 'the driver should not notice')
  // Another phone looking for a better path must not take the seat.
  other.remember(pc.key)
  const seat = pc.seat
  pc.hello(pc.home, { type: 'hello', v: version, key: pc.key, id: other.id, better: true }, 99)
  assert.equal(pc.seat, seat)
  phone.stop(); other.stop()
})

test('a real wheel turns the car sooner, and keys and sticks keep their feel', () => {
  const steerFor = response => {
    const car = new Vehicle(cars[0])
    const trace = []
    for (let i = 0; i < 24; i++) { car.steer(1 / 120, i < 12 ? 1 : 0, 0, 0, 1, 0, 0, response); trace.push(car.stick) }
    return trace
  }
  const keys = steerFor(1), phone = steerFor(4)
  assert.ok(phone[4] > 2 * keys[4])
  assert.ok(phone[23] < keys[23], 'it should also return to center sooner')
})

// Run the entry script itself, before the game or wheel modules load.
function wheelRedirect(userAgent, platform, maxTouchPoints, coarse) {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
  let destination
  runInNewContext(script, {
    navigator: { userAgent, platform, maxTouchPoints },
    matchMedia: query => ({ matches: coarse && query === '(pointer: coarse)' }),
    location: { hash: '#race=123456', replace: url => { destination = url } },
  })
  return destination
}

test('iPads open the game like laptops, including desktop Safari with or without a trackpad', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15'
  assert.equal(wheelRedirect('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 'iPad', 5, true), undefined)
  assert.equal(wheelRedirect('iPad', '', 5, true), undefined)
  assert.equal(wheelRedirect(mac, 'MacIntel', 5, true), undefined)
  assert.equal(wheelRedirect(mac, 'MacIntel', 5, false), undefined)
  assert.equal(wheelRedirect(mac, '', 5, true), undefined)
  assert.equal(wheelRedirect('Safari', 'MacIntel', 5, true), undefined)
  assert.equal(wheelRedirect(mac, 'MacIntel', 0, false), undefined)
})

test('phones and other touch devices still open the wheel with their race invitation', () => {
  const wheel = 'steering.html#race=123456'
  assert.equal(wheelRedirect('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'iPhone', 5, true), wheel)
  assert.equal(wheelRedirect('iPhone', 'MacIntel', 5, false), wheel)
  assert.equal(wheelRedirect('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 'iPhone', 5, true), wheel)
  assert.equal(wheelRedirect('Mozilla/5.0 (Linux; Android 14)', 'Linux', 5, false), wheel)
  assert.equal(wheelRedirect('Mobile', '', 1, true), wheel)
})

test('both pages load the same version of every shared module', () => {
  const entries = file => JSON.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8')
    .match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports
  const game = entries('index.html'), wheel = entries('steering.html')
  for (const [name, url] of Object.entries(wheel)) if (game[name]) assert.equal(url, game[name], name)
})
test('the LAN server offers the game and steering modules', () => {
  const server = readFileSync(new URL('../lobby-server.mjs', import.meta.url), 'utf8')
  const seen = new Set()
  const visit = file => {
    if (seen.has(file)) return
    seen.add(file)
    const name = file.replace(/\.js$/, '')
    assert.ok(server.includes(`'${file}'`) || server.includes(`'${name}'`) || new RegExp(`\\b${name}\\b`).test(server), file + ' is not allowed')
    const code = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
    for (const [, next] of code.matchAll(/(?:from|import)\s*\(?['"]\.\/([\w/.-]+)['"]/g)) if (!next.startsWith('vendor/')) visit(next)
  }
  visit('wheel.js')
  visit('main.js')
})

// The iPhone app plays what the page names, with no finger involved.
test('the iPhone app is told what to play and nothing else vibrates', () => {
  const sent = [], vibrated = []
  const app = appBridge({ ReactNativeWebView: { postMessage: text => sent.push(text) } })
  const taptic = { works: true, ask() { vibrated.push('tick') }, clear() {} }
  const feel = new Feel({ vibrate: x => vibrated.push(x) }, taptic, app)
  const names = () => sent.map(text => read(text).name)
  const during = (state, until = 4000) => {
    sent.length = 0
    feel.busy = feel.crash = feel.next = feel.nextSpeed = feel.nextKerb = feel.nextStone = 0
    for (let t = 1000; t < until; t += 16) feel.road({ speed: 20, ...state }, t)
    return names()
  }
  for (const [name, state] of Object.entries({
    kerb: { kerb: 1 }, stone: { rough: 1 }, grass: { soft: 1 }, brake: { slow: 3, brake: 1 }, speed: { pace: .95 },
  })) {
    const played = during(state)
    assert.ok(played.length > 3 && played.every(x => x === name), name)
    assert.ok(played.length < 3 * 12, name + ' must not flood the app')
  }
  sent.length = 0
  feel.tick('g'); feel.tick('b'); feel.shift(5000)
  assert.deepEqual(names(), ['press', 'brakePress'])
  sent.length = 0
  feel.hit(14, 6000)
  feel.shift(6100); feel.road({ kerb: 1, speed: 20 }, 6200)
  assert.deepEqual(names(), ['hit'], 'a crash has the phone to itself')
  feel.stop()
  assert.equal(names().at(-1), 'stop')
  sent.length = 0
  feel.enabled = false
  feel.hit(14, 9000); feel.tick('g'); feel.road({ kerb: 1, speed: 20 }, 9950)
  assert.equal(sent.length, 0)
  assert.equal(vibrated.length, 0)
  assert.equal(appBridge({}), null)
})
test('the iPhone app shakes hardest for a crash and ignores anything odd', () => {
  const play = (name, strength) => read(JSON.stringify({ type: 'feel', name, strength }))?.effects
  for (let speed = .5; speed < 30; speed += .5) {
    const strength = hitStrength(speed), effects = play('hit', strength)
    assert.ok(effects.at(-1)[0] < hitLasts(strength) + 120, 'the road waits for the last knock')
    assert.equal(effects[0][1], strength < .2 ? 'heavy' : 'buzz')
  }
  assert.ok(play('hit', 1).length > play('hit', .3).length)
  assert.deepEqual([play('brake', 0), play('brake', .5), play('brake', 1)].map(x => x[0][1]), ['light', 'medium', 'heavy'])
  assert.deepEqual(play('stop', 1), [])
  for (const bad of ['', '{', 'null', '[]', '"hit"', '{"type":"state"}']) assert.equal(read(bad), null)
  for (const [name, strength] of [['nope', 1], ['constructor', 1], ['__proto__', 1], ['hit', 2], ['hit', -1], ['hit', '1'], ['hit', null], ['hit']])
    assert.equal(play(name, strength), undefined, String(name))
})

test('rejected packets never change the estimated delay or the next steering prediction', () => {
  function drive(stall) {
    const p = new PhoneInput()
    p.clock.add(990, 995, 1000)
    p.receive(packet(1, 1000, { a: 0 }), 1010)
    if (stall) assert.equal(p.receive(packet(2, 1050, { a: 5 }), 1580), false)
    p.receive(packet(3, 1575, { a: 10 }), 1585)
    p.receive(packet(4, 1591, { a: 11 }), 1601)
    return [p.delay, p.angle(1601)]
  }
  assert.deepEqual(drive(true), drive(false))
})

test('pitch identifies which way to move the top edge in either grip', () => {
  for (const tilt of [-35, 35]) {
    for (const hold of [90, 270]) near(pitch(reading(5, tilt, hold)), tilt)
    const z = Math.sin(tilt * rad)
    const gravity = gravityReading({ x: 9.81 * Math.cos(tilt * rad), y: 0, z: 9.81 * z })
    near(pitch(gravity), tilt)
    near(lean(gravity), Math.abs(tilt))
  }
})
test('default steering ignores five degrees on either side and reaches full steering at sixty', () => {
  assert.equal(defaults.lock, 60)
  assert.equal(defaults.dead, 5)
  for (const sign of [-1, 1]) {
    assert.equal(wheelSteer(5 * sign), 0)
    assert.equal(wheelSteer(60 * sign), sign)
  }
})
test('guide snapshots require known stages, bounded posture, progress, pedals and tuning', () => {
  const sample = { ...defaults, stage: 'center', pitch: 0, turn: 0, progress: 0, pedals: 0, turnIndex: 0 }
  assert.ok(validGuide(sample))
  for (const input of [{ stage: 'drive' }, { turnIndex: 5 }, { stage: 'left', turnIndex: 0 }, { pitch: NaN }, { turn: 200 }, { progress: -1 }, { pedals: 8 }, { dead: 0 }, { feel: 1 }, { showCar: 1 }]) {
    assert.equal(validGuide({ ...sample, ...input }), false)
  }
})

test('calibration tolerates 30° at center and four alternating 45° turns through changes of pitch', () => {
  for (const hold of [90, 270]) for (const turn of [-80, 0, 80]) near(lean(reading(turn, 38, hold)), 38)
  const s = new Calibration()
  s.step(3, 0, 0)
  s.step(3, 31, 800)
  s.step(3, 30, 810)
  assert.equal(s.stage, 'center')
  s.step(3, 30, 1600)
  assert.equal(s.stage, 'right')
  // Center is 3°. Wrong direction, short turns and nearly flat readings do not count.
  for (const [angle, tilt] of [[52, 24], [-17, 8], [-41, 10], [-50, 80]]) s.step(angle, tilt, 1700)
  assert.equal(s.turnIndex, 0)
  s.step(-42, 32, 1800)
  assert.equal(s.stage, 'left')
  s.step(-50, 2, 1810)
  s.step(47, 20, 1815)
  s.step(50, 75, 1820)
  assert.equal(s.turnIndex, 1)
  s.step(48, 30, 1900)
  assert.equal(s.stage, 'right')
  s.step(-50, 24, 2000)
  assert.equal(s.stage, 'left')
  s.step(55, 25, 2100)
  assert.equal(s.turnIndex, 4)
  assert.equal(s.stage, 'pedals')
  assert.deepEqual(s.profile, { ...defaults, center: 3 })
  const returned = new Calibration(s.profile)
  returned.step(-2, 10, 2200)
  returned.step(-2, 10, 3000)
  assert.equal(returned.stage, 'ready')
  assert.equal(returned.profile.lock, 60)
  assert.equal(returned.profile.center, -2)
  assert.equal(wheelSteer(3, 65, 4), 0)
})

test('coaching needs repeated evidence, proposes bounded changes and never changes live settings', () => {
  const p = Object.freeze({ ...defaults, dead: 3 })
  for (const [input, change] of [
    [() => 4, { center: 1 }], [t => t % 200 ? 4 : -4, { dead: 4 }],
    [t => t % 1000 < 500 ? 95 : 0, { lock: 65 }], [t => t % 1000 < 500 ? 30 : 0, { lock: 55 }],
  ]) {
    const c = new Coaching()
    for (let t = 100; t <= 20000; t += 100) {
      c.observe(input(t), t, p)
      if (t < 14000) assert.equal(c.suggest(p), undefined)
    }
    assert.deepEqual(c.suggest(p)?.change, change)
    c.reset()
    assert.equal(c.suggest(p), undefined)
  }
})

test('a reliable release fences delayed controls, repeated timestamps preserve turn rate and newer state wins', () => {
  const p = new PhoneInput()
  for (let n = 0; n < 3; n++) p.receive(packet(n, n * 16, { a: n * 4, g: 1 }), n * 16)
  const predicted = p.angle(34)
  assert.ok(predicted > 8)
  p.receive(packet(3, 34, { at: 32, a: 8, b: 1 }), 34)
  assert.equal(p.angle(34), predicted)
  assert.equal(p.sample(34).brake, 1)
  p.release(5)
  assert.equal(p.receive(packet(4, 35, { g: 1 }), 40), false)
  assert.equal(p.sample(40).throttle, 0)
  assert.equal(p.receive(packet(6, 42, { at: 43 }), 42), false)
  assert.equal(p.receive(packet(6, 42, { a: 181 }), 42), false)
  p.receive(packet(6, 42, { g: 1 }), 42)
  p.release(5)
  assert.equal(p.sample(44).throttle, 1)
  p.clock.add(0, 20, 40)
  assert.ok(p.receive(packet(7, 60, { g: 1 }), 60 + silence - 1))
  assert.equal(p.sample(60 + silence).throttle, 0)
  assert.equal(p.receive(packet(8, 90), 90 + silence), false)
})

test('prediction stops at the first reversal, never crosses neutral and fades on stale sensors', () => {
  const p = new PhoneInput()
  for (const [n, a] of [10, 6, 2, 6, 10].entries()) {
    p.receive(packet(n, n * 16, { a }), n * 16)
    if (n === 2) assert.equal(p.angle(32), 0)
    if (n === 3) assert.equal(p.angle(48), 6)
  }
  assert.equal(p.angle(100), 15)
  assert.equal(p.angle(200), 10)
})

test('jitter, delay and missing packets keep prediction bounded on direct and relay paths', () => {
  const hand = t => 25 * Math.sin(t * Math.PI / 500)
  for (const [lag, ratio] of [[5,.45],[20,.5],[50,.72],[100,1]]) {
    const p = new PhoneInput(), pending = []
    p.clock.add(0, lag, lag * 2)
    let n = 0, raw = 0, predicted = 0
    for (let t = 0; t < 10000; t++) {
      if (t % 16 === 0 && t / 16 % 3) pending.push({ ...packet(n++, t, { a: hand(t) }), due: t + lag + n % 7 * 1.5 })
      while (pending[0]?.due <= t) p.receive(pending.shift(), t)
      if (t < 1000) continue
      const a = p.angle(t)
      assert.ok(Math.abs(a - p.packet.a) <= 5.001 && a * p.packet.a >= 0)
      predicted += (a - hand(t + 16)) ** 2
      raw += (p.packet.a - hand(t + 16)) ** 2
    }
    assert.ok(Math.sqrt(predicted / raw) < ratio, lag + ' ms')
  }
})

test('only ordered setup can open the guide and stale snapshots cannot rewind it', () => {
  const id = newKey(), meeting = { link: { send() {} } }
  const pc = new PhoneWheel({ storage: {} })
  pc.seat = { meeting, id: 1, phone: id }
  pc.command = 0
  const guide = { ...defaults, stage: 'center', pitch: 0, turn: 0, progress: 0, pedals: 0, turnIndex: 0 }
  const send = body => pc.packet(meeting, { id, guide, ...body }, 1)
  send({ type: 'state', n: 1 })
  assert.equal(pc.guide, null)
  send({ type: 'guide', command: 1, n: 2 })
  assert.equal(pc.guide.n, 2)
  send({ type: 'state', n: 4 })
  send({ type: 'guide', command: 2, n: 3 })
  assert.equal(pc.guide.n, 4)
  send({ type: 'activate', command: 3, n: 5, lock: 60, dead: 3 })
  send({ type: 'state', n: 6 })
  assert.equal(pc.guide, null)
  assert.equal(pc.owned, true)
})

test('Gotham loading keeps a quiet wheel connected without extending pedal or steering input', () => {
  const loading = { mode: 'loading', track: 'gotham' }
  const driving = { mode: 'drive', track: 'gotham' }
  const makeWheel = () => {
    const pc = new PhoneWheel({ music: {}, storage: {} })
    const link = { peers: new Map(), send() {}, drop() { pc.seat = null } }
    pc.seat = { meeting: { link }, id: 1 }
    pc.owned = true
    pc.heard = 100
    return pc
  }
  const pc = makeWheel()
  pc.input.receive(packet(1, 100, { g: 1, a: 65 }), 100)
  pc.update(100, () => loading)
  assert.equal(pc.sample(100, 90).throttle, 1)
  assert.equal(pc.sample(100 + silence, 90).throttle, 0)
  assert.equal(pc.sample(100 + silence, 90).steer, 0)

  // Allow a first reply after shader compilation. Further updates sent
  // by the game cannot stand in for a reply from the controller.
  pc.watch(12100, true)
  pc.update(12100, () => driving)
  pc.update(12700, () => driving)
  assert.equal(pc.connected, true)
  assert.equal(pc.dropped(13101), true)
  pc.update(13101, () => driving)
  assert.equal(pc.connected, false)

  for (const state of [driving, { mode: 'loading', track: 'city' }, { mode: 'loading' }, loading]) {
    const wheel = makeWheel()
    const until = cityLoadDeadline(state, 100)
    assert.equal(until, state === loading ? 45100 : 0)
    wheel.update(100, () => state)
    wheel.update(8101, () => state)
    assert.equal(wheel.connected, state === loading)
    wheel.update(45101, () => state)
    assert.equal(wheel.connected, false)
  }
})

test('only the activated phone owns input, view and commands until deliberate takeover', () => {
  const calls = [], id = newKey(), meeting = { link: { send() {} } }
  const pc = new PhoneWheel({ storage: {}, onAction: name => calls.push(name), onView: view => calls.push(view.n) })
  pc.seat = { meeting, id: 1, phone: id }
  pc.command = 0
  pc.lastView = -1
  const send = body => pc.packet(meeting, { id, ...body }, 1)
  const activate = { type: 'activate', n: 0, lock: 65, dead: 2 }
  send({ ...activate, command: 1, id: newKey() })
  assert.equal(pc.owned, false)
  send({ ...activate, command: 1 })
  assert.equal(pc.owned, true)
  const t = performance.now()
  send({ type: 'edge', command: 2, ...packet(1, t, { b: 1, a: 65 }) })
  const input = { steer: -1, throttle: 1, handbrake: 1 }
  pc.apply(input, t, 90)
  assert.deepEqual([input.steer, input.throttle, input.brake, input.handbrake], [1, 0, 1, 0])
  const view = { n: 3, car: 'r35', yaw: -1, elevation: .3, zoom: 1 }
  send({ type: 'view', command: 3, view })
  send({ type: 'state', view: { ...view, n: 1 } })
  for (const command of [4, 4, 2]) send({ type: 'do', name: 'camera', command })
  assert.deepEqual(calls, [3, 'camera'])
  pc.desktop()
  send({ type: 'do', name: 'pause', command: 5 })
  send({ ...activate, command: 6, resume: true })
  assert.equal(pc.owned, false)
  assert.deepEqual(calls, [3, 'camera'])
  assert.equal(pc.sample(t + 10).brake, 0)
  send({ ...activate, command: 7 })
  pc.watch(t + 20, true)
  assert.equal(pc.dropped(t + 1000), false)
  assert.equal(pc.dropped(t + 1021), true)
  assert.equal(pc.dropped(t + 1022), false)
  for (const invalid of [{ zoom: 0 }, { yaw: Infinity }, { car: 'unknown' }, { elevation: -.1 }, { n: 1.5 }])
    assert.equal(validView({ ...view, ...invalid }), false)
  for (const invalid of [{ lock: 131 }, { dead: 0 }, { lock: 34 }, { dead: 2.5 }])
    assert.equal(validTuning({ ...activate, ...invalid }), false)
})

test('native feedback releases finished timers and cancels queued knocks on impact and stop', () => {
  const timers = new Set(), played = []
  const queue = new Effects(effect => played.push(effect), {
    setTimeout(run) { timers.add(run); return run },
    clearTimeout(run) { timers.delete(run) },
  })
  const play = name => queue.perform(read(JSON.stringify({ type: 'feel', name, strength: 1 })))
  play('brakePress')
  assert.equal(queue.pending.size, 1)
  for (const run of timers) { timers.delete(run); run() }
  assert.deepEqual(played, ['medium', 'medium'])
  assert.equal(queue.pending.size, 0)
  play('brakePress')
  play('hit')
  assert.equal(played.at(-1), 'buzz')
  assert.equal(timers.size, 6)
  play('stop')
  assert.equal(timers.size, 0)
  assert.equal(queue.pending.size, 0)
})
