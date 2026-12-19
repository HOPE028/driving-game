import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Vehicle } from '../physics.js'
import { CARS as cars } from '../cars.js'
import { Feel, hitPattern, loadLevel } from '../wheel-feel.js'
import { grip, lockRange, Settle, wheelAngle, wheelSteer } from '../wheel-tilt.js'
import { ClockMatch, PhoneInput, admit, codeFrom, foresight, isKey, joinLink, keyFrom, keyHash, musicAction,
  newKey, packCar, packMusic, readCar, readMusic, roomFor, silence, version } from '../wheel-protocol.js'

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
      if (t > 3500) { sum += ((predict ? p.angle(t) : p.packet.a) - hand(t)) ** 2; count++ }
    }
    return Math.sqrt(sum / count)
  }
  assert.ok(run(true) < .5 * run(false))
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
    rearTemp: 91, damage: .25, brake: 0, throttle: 1, manual: true, limiterCut: false, ax: 9.81, ay: 29.43 }
  const there = {}
  assert.equal(readCar(JSON.parse(JSON.stringify(packCar(car))), there), true)
  near(there.speed, car.speed); near(there.load, 3.16); assert.equal(there.gear, 4); assert.equal(there.manual, true)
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

test('harder hits and higher loads feel stronger, and settings turn them off', () => {
  assert.ok(hitPattern(12)[0] > hitPattern(3)[0])
  assert.equal(loadLevel(.4), 0)
  assert.ok(loadLevel(4) > 2 * loadLevel(1))
  const asked = [], feel = new Feel({ vibrate: x => asked.push(x) })
  feel.load(3, 0); feel.load(3, 50); feel.load(3, 100)
  assert.equal(asked.length, 2)
  feel.hit(10, 150)
  feel.load(3, 200)
  assert.equal(asked.length, 3, 'cornering must not cut a hit short')
  feel.enabled = false
  feel.hit(10, 5000); feel.load(3, 6000)
  assert.equal(asked.length, 3)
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

test('both pages load the same version of every shared module', () => {
  const entries = file => JSON.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8')
    .match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports
  const game = entries('index.html'), wheel = entries('steering.html')
  for (const [name, url] of Object.entries(wheel)) if (game[name]) assert.equal(url, game[name], name)
})
test('the LAN server offers everything the steering page loads', () => {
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
})
