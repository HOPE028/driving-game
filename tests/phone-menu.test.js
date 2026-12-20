import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { CARS, garageCars } from '../cars.js'
import { PhoneMenu } from '../phone-menu.js'
import { paths, WheelMenu } from '../wheel-menu.js'
import { menuAction } from '../wheel-protocol.js'
import { drawDash } from '../wheel-dash.js'
import { cityCourse } from '../tracks.js'

const tick = () => new Promise(resolve => setImmediate(resolve))
// A garage whose cars finish loading when the test says so.
function garage(extra = {}) {
  const log = [], waiting = []
  const game = {
    garage: true, loading: false, lobby: false, now: { car: 'r35', track: 'tsukuba', rain: false },
    describe() { return { ...this.now, paints: CARS.map(() => 0), ai: ['normal', 3, false], error: '', lobby: null, online: 0, result: null } },
    setCar(id) {
      log.push('load ' + id)
      this.garage = false; this.loading = true
      return new Promise(resolve => waiting.push((works = true) => {
        if (works) this.now.car = id
        this.garage = true; this.loading = false
        resolve()
      }))
    },
    async setTrack(id) { log.push('track ' + id); this.now.track = id },
    setRain(on) { log.push('rain ' + on); this.now.rain = on },
    async go(kind, code) { log.push(['go', kind, code].filter(Boolean).join(' ')); this.garage = false },
    look(kind, id) { log.push('look ' + id) }, rules(change) { log.push(change) }, paint(...args) { log.push(args) },
    lobbyAction(...args) { log.push(args) }, resume() { log.push('resume') }, restart() {}, again() {},
    ...extra,
  }
  const sent = [], menu = new PhoneMenu(game, packet => sent.push(packet))
  const pick = (name, value) => { const action = menuAction({ do: name, value }); assert.ok(action, name); menu.receive(action) }
  return { game, menu, log, sent, pick, async loaded(works) { waiting.shift()(works); await tick() } }
}

test('the garage starts with F1 and preserves saved car indices', () => {
  assert.equal(garageCars[0].id, 'f1')
  assert.deepEqual(garageCars.slice(1), CARS.filter(car => car.id !== 'f1'))
  assert.equal(CARS[0].id, 'r35')
})

test('phone settings accept only supported controls and values for the active pause', () => {
  const edits = []
  const { game, pick } = garage({ garage: false, paused: true, pauseId: 2, setting: (...args) => edits.push(args) })
  for (const value of [null, [], [2, 'lock'], [0, 'dead', 5], [2, 'dead', 6], [2, 'lock', 61],
    [2, 'tc', 1], [2, 'mapDetail', 'max'], [2, 'shiftUp', 'KeyA'], [2, '__proto__', true],
    [2, 'camera', 'toString'], [2, 'master', 101], [2, 'engine', NaN]]) {
    assert.equal(menuAction({ do: 'setting', value }), null)
  }
  pick('setting', [1, 'dead', 1])
  pick('setting', [2, 'dead', 5])
  pick('setting', [2, 'tc', false])
  game.paused = false
  pick('setting', [2, 'lock', 90])
  assert.deepEqual(edits, [['dead', 5], ['tc', false]])
})

test('the menu accepts only known choices', () => {
  for (const [name, value] of [['car', 'r35'], ['track', 'monaco'], ['mapDetail', 'max'], ['mapDetail', 'performance'], ['paint', ['f1', 6]], ['rain', true], ['laps', 99], ['difficulty', 'pro'],
    ['go', ['drift', 's13']], ['join', ['012345', 'r35']], ['create', 'r35'], ['resume']])
    assert.deepEqual(menuAction({ do: name, value }), [name, value])
  for (const [name, value] of [['car', 'toString'], ['track', 'drift2'], ['mapDetail', 'other'], ['mapDetail', 1], ['paint', ['f1', 7]], ['paint', ['f1', '0']], ['rain', 1], ['laps', 0], ['laps', 2.5], ['laps', 100],
    ['difficulty', 'x'], ['go', 'solo'], ['go', ['solo', 'x']], ['join', ['12345', 'r35']], ['create', null], ['constructor', 1], ['__proto__', 1], [{}, 1], [undefined, 1]])
    assert.equal(menuAction({ do: name, value }), null, String(name))
})

test('only the newest car loads next, and the race waits for it', async () => {
  const { log, pick, loaded, game } = garage()
  pick('car', 'laferrari')
  pick('car', 'countach')
  pick('car', 'f1')
  pick('track', 'monza')
  pick('go', ['solo', 'f1'])
  assert.deepEqual(log, ['load laferrari'])
  await loaded()
  assert.deepEqual(log, ['load laferrari', 'load f1'])
  await loaded()
  assert.deepEqual(log.slice(2), ['track monza', 'go solo'])
  assert.equal(game.now.car, 'f1')
})

test('a car that fails to load never starts a race in another one', async () => {
  const { log, pick, loaded, menu } = garage()
  pick('car', 'countach')
  pick('go', ['ai', 'countach'])
  await loaded(false)
  assert.deepEqual(log, ['load countach'])
  assert.equal(menu.describe().car, 'r35')
  assert.equal(menu.busy, false)
  pick('go', ['ai', 'r35'])
  assert.equal(log.at(-1), 'go ai')
})

test('choices wait for loading that began on the computer and are dropped once a race runs', async () => {
  const { log, pick, menu, game } = garage()
  game.garage = false; game.loading = true
  pick('track', 'eifel')
  menu.update(0, 'a')
  assert.deepEqual(log, [])
  game.garage = true; game.loading = false
  menu.update(200, 'a')
  await tick()
  assert.deepEqual(log, ['track eifel'])
  game.garage = false; game.loading = true
  pick('track', 'monza')
  game.loading = false
  menu.update(400, 'a')
  assert.equal(menu.busy, false)
  pick('car', 'f1')
  assert.deepEqual(log, ['track eifel'])
})

test('an open lobby keeps its car and track', () => {
  const { log, pick } = garage({ lobby: true })
  pick('car', 'f1')
  pick('paint', ['r35', 1])
  pick('track', 'monza')
  pick('go', ['solo', 'r35'])
  assert.deepEqual(log, [])
  pick('laps', 5)
  pick('race')
  assert.deepEqual(log, [['laps', 5], ['race', undefined]])
})

test('returning from a race and leaving the lobby are separate commands', () => {
  const { game, log, pick } = garage({ garage: false, exit() { log.push('return'); this.garage = this.lobby = true } })
  pick('leave')
  assert.deepEqual(log, [])
  pick('garage')
  assert.deepEqual(log, ['return'])
  pick('leave')
  assert.deepEqual(log, ['return', ['leave', undefined]])
})

test('the wheel returns to the same lobby whichever update arrives first', () => {
  const { game } = garage()
  for (const host of [0, 1]) for (const menuFirst of [false, true]) {
    const wheel = Object.assign(Object.create(WheelMenu.prototype), {
      step: 'mode', kind: 'solo', look: {}, browsed: {}, code: '012345', confirm: { hidden: true }, render() {},
    })
    const lobby = { host, setup: 0, drivers: [[0, 'r35', 0], [1, 'f1', 0]] }
    const waiting = { ...game.describe(), lobby }
    wheel.receive(waiting)
    assert.equal(wheel.code, '')
    for (let round = 0; round < 2; round++) {
      wheel.receive({ ...game.describe(), online: 1 })
      if (menuFirst) wheel.receive(waiting)
      wheel.returned()
      if (!menuFirst) wheel.receive(waiting)
      assert.equal(wheel.step, 'lobby')
      assert.equal(wheel.kind, host ? 'create' : 'join')
      assert.equal(wheel.room, lobby)
    }
    wheel.receive(game.describe())
    assert.equal(wheel.step, 'mode')
  }
})

test('the phone hears about a change once, and again after it reconnects', () => {
  const { sent, menu, game } = garage()
  menu.update(0, '')
  assert.equal(sent.length, 0)
  menu.update(0, 'a')
  menu.update(200, 'a')
  assert.equal(sent.length, 1)
  game.now.track = 'bahrain'
  menu.update(400, 'a')
  assert.equal(sent.at(-1).track, 'bahrain')
  menu.update(500, '')
  menu.update(520, 'a')
  assert.equal(sent.length, 3)
})

test('a full lobby fits the backup relay', () => {
  const long = 'x'.repeat(160), drivers = CARS.slice(0, 3).map((car, seat) => [seat, car.id, 6])
  const { sent, menu, game } = garage(), plain = game.describe.bind(game)
  game.describe = () => ({ ...plain(), error: long, result: [long, 1], lobby: { setup: 0, host: 1, code: '123456', text: long, error: long, edit: 1, start: 1, me: 0, track: 'tsukuba', laps: 99, contact: true, rain: true, drivers } })
  menu.update(0, 'a')
  assert.ok(JSON.stringify(sent[0]).length < 2000)
})

test('city touring, drift and joining skip the track', () => {
  assert.ok(paths.solo.includes('track') && paths.ai.includes('track') && paths.create.includes('track'))
  assert.ok(!paths.drift.includes('track') && !paths.join.includes('track'))
  assert.deepEqual(paths.city, ['mode', 'car', 'race'])
  assert.equal(menuAction({ do: 'track', value: 'city' }), null)
  assert.equal(menuAction({ do: 'lookTrack', value: 'city' }), null)
})

test('city touring waits for the selected car and keeps the garage circuit', async () => {
  const { game, log, pick, loaded } = garage()
  pick('car', 's13')
  pick('go', ['city', 's13'])
  assert.deepEqual(log, ['load s13'])
  await loaded()
  assert.deepEqual(log, ['load s13', 'go city'])
  assert.equal(game.now.track, 'tsukuba')
})

test('the phone dash shows the trip from rest and restores lap fields on return to racing', () => {
  const labels = []
  const context = {
    clearRect() { labels.length = 0 }, fillText(text) { labels.push(text) },
    measureText(text) { return { width: String(text).length * 8 } },
    beginPath() {}, roundRect() {}, fill() {}, fillRect() {}
  }
  const draw = run => drawDash(context, { w: 500, h: 350 }, { spec: CARS[0], gear: 1, speed: 0, run })
  for (const [trip, distance] of [[0, '0 m'], [936, '936 m'], [1780, '1.78 km']]) {
    draw({ trip })
    assert.ok(labels.includes('Trip') && labels.includes(distance) && labels.includes(cityCourse.name))
    assert.ok(!labels.includes('Lap time') && !labels.includes('Lap') && !labels.includes('Best'))
  }
  draw({ lap: 1, time: 1200 })
  assert.ok(labels.includes('Lap time') && !labels.includes('Trip'))
})

test('every car has a small phone copy that keeps its credit', () => {
  for (const { id, model } of CARS) {
    const read = path => {
      const bytes = readFileSync(new URL('../' + path, import.meta.url))
      return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
    }
    const path = `models/phone/${id}.glb`, copy = read(path), source = read(model)
    assert.ok(statSync(new URL('../' + path, import.meta.url)).size < 1.6e6, path)
    assert.ok(existsSync(new URL(`../previews/phone/${id}.webp`, import.meta.url)))
    for (const key of ['author', 'license', 'source', 'title']) assert.equal(copy.asset.extras[key], source.asset.extras[key], `${id} ${key}`)
    assert.ok(copy.materials.some(material => material.name === 'Paint'), id + ' paint')
  }
})

test('a phone can choose map detail before driving, including during car loading', async () => {
  const { game, log, pick, menu, loaded } = garage({
    async setTrack(id, detail) {
      log.push([id, detail])
      this.now.track = id
      this.now.mapDetail = detail
    },
  })
  game.now.mapDetail = 'performance'
  pick('car', 'f1')
  pick('mapDetail', 'max')
  pick('track', 'bahrain')
  assert.equal(menu.describe().mapDetail, 'max')
  await loaded()
  assert.deepEqual(log, ['load f1', ['bahrain', 'max']])
  pick('mapDetail', 'performance')
  await tick()
  assert.deepEqual(log.at(-1), ['bahrain', 'performance'])
  game.lobby = true
  pick('mapDetail', 'max')
  assert.equal(menu.describe().mapDetail, 'performance')
})

test('desktop takeover cancels a queued drive while a phone-selected car loads', async () => {
  const { log, pick, loaded, menu } = garage()
  pick('car', 'laferrari')
  pick('go', ['solo', 'laferrari'])
  menu.cancel()
  await loaded()
  assert.deepEqual(log, ['load laferrari'])
  assert.equal(menu.busy, false)
})
