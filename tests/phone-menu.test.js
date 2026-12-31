import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { CARS, garageCars } from '../cars.js'
import { PhoneMenu } from '../phone-menu.js'
import { paths, WheelMenu } from '../wheel-menu.js'
import { menuAction } from '../wheel-protocol.js'
import { drivingSettings } from '../wheel-options.js'
import { drawDash } from '../wheel-dash.js'
import { cityCourse } from '../tracks.js'

const tick = () => new Promise(resolve => setImmediate(resolve))
// A garage whose cars finish loading when the test says so.
function garage(extra = {}) {
  const log = [], waiting = []
  const game = {
    garage: true, loading: false, lobby: false, now: { car: 'r35', track: 'tsukuba', rain: false },
    describe() { return { ...this.now, paints: CARS.map(() => 0), ai: ['normal', 3, false, false], error: '', lobby: null, online: 0, result: null } },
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
  assert.deepEqual(garageCars.slice(0, 2).map(car => car.id), ['f1', 'batmobile'])
  assert.deepEqual(garageCars.slice(2), CARS.filter(car => !['f1', 'batmobile'].includes(car.id)))
  assert.equal(CARS[9].id, 'batmobile')
  assert.equal(CARS[0].id, 'r35')
})

test('phone settings accept only supported controls and values for the active pause', () => {
  const edits = []
  const { game, pick } = garage({ garage: false, paused: true, pauseId: 2, setting: (...args) => edits.push(args) })
  for (const value of [null, [], [2, 'lock'], [0, 'dead', 5], [2, 'dead', 6], [2, 'lock', 61],
    [2, 'tc', 1], [2, 'crashSimulator', 1], [2, 'dramaticMode', 'on'], [2, 'mapDetail', 'max'], [2, 'shiftUp', 'KeyA'], [2, '__proto__', true],
    [2, 'camera', 'toString'], [2, 'master', 101], [2, 'engine', NaN]]) {
    assert.equal(menuAction({ do: 'setting', value }), null)
  }
  pick('setting', [1, 'dead', 1])
  pick('setting', [2, 'dead', 5])
  pick('setting', [2, 'tc', false])
  pick('setting', [2, 'crashSimulator', true])
  pick('setting', [2, 'dramaticMode', false])
  game.paused = false
  pick('setting', [2, 'lock', 90])
  pick('setting', [2, 'dramaticMode', true])
  assert.deepEqual(edits, [['dead', 5], ['tc', false], ['crashSimulator', true], ['dramaticMode', false]])
})

test('phone Assists follow the active race rule without changing solo preferences', () => {
  const prefs = { volumes: {}, damageEnabled: false, crashSimulator: false }
  for (const multiplayer of [true, false]) for (const raceCrash of [true, false]) {
    const { values, locked } = drivingSettings(2, prefs, {}, { duel: true, raceCrash, multiplayer })
    assert.equal(values.crashSimulator, raceCrash)
    assert.equal(values.damageEnabled, multiplayer || raceCrash)
    assert.ok(locked.includes('crashSimulator'))
    assert.equal(locked.includes('damageEnabled'), multiplayer || raceCrash)
  }
  const solo = drivingSettings(3, prefs, {}, { duel: false })
  assert.deepEqual(solo.locked, [])
  assert.equal(solo.values.damageEnabled, false)
  assert.equal(solo.values.crashSimulator, false)
})

test('phone display settings offer the saved exposure and reject unknown motion blur values', () => {
  const edits = []
  const { pick } = garage({ garage: false, paused: true, pauseId: 4, setting: (...args) => edits.push(args) })
  for (const motionBlur of ['off', 'natural', 'strong']) {
    const { values } = drivingSettings(4, { volumes: {}, motionBlur }, {}, {})
    assert.equal(values.motionBlur, motionBlur)
    pick('setting', [4, 'motionBlur', motionBlur])
  }
  assert.deepEqual(edits, [['motionBlur', 'off'], ['motionBlur', 'natural'], ['motionBlur', 'strong']])
  for (const invalid of [undefined, null, true, 1, 'auto', 'toString', ['strong']]) {
    assert.equal(menuAction({ do: 'setting', value: [4, 'motionBlur', invalid] }), null)
  }
})

test('only the multiplayer host can change the crash rule on the results screen', () => {
  const { game, log, pick } = garage({ garage: false, rematchCrash: value => log.push(value) })
  assert.equal(menuAction({ do: 'rematchCrash', value: 'on' }), null)
  pick('rematchCrash', true)
  game.canSetRematch = true
  pick('rematchCrash', false)
  game.canSetRematch = false
  pick('rematchCrash', true)
  assert.deepEqual(log, [false])
})

test('the phone can edit and confirm an AI rematch only while setup is open', () => {
  const { game, log, pick } = garage({ garage: false, editRace: (...args) => log.push(args) })
  pick('startAgain')
  pick('laps', 4)
  game.choosingRace = true
  pick('laps', 1)
  pick('difficulty', 'hard')
  pick('crashSimulator', true)
  pick('contact', false)
  pick('rematchCrash', true)
  pick('track', 'monza')
  pick('cancelAgain')
  pick('startAgain')
  game.choosingRace = false
  pick('cancelAgain')
  assert.deepEqual(log, [['laps', 1], ['difficulty', 'hard'], ['crashSimulator', true],
    ['contact', false], ['cancelAgain', undefined], ['startAgain', undefined]])
})

test('phone repair is scoped to the current pause and separate from restart', () => {
  const { game, log, pick } = garage({ garage: false, paused: true, pauseId: 3,
    repair: () => log.push('repair'), restart: () => log.push('restart') })
  for (const id of [null, true, '3', 0, -2, 3.5]) assert.equal(menuAction({ do: 'repair', value: id }), null)
  pick('repair', 2)
  pick('repair', 3)
  pick('restart')
  game.paused = false
  pick('repair', 3)
  assert.deepEqual(log, ['repair', 'restart'])
})

test('the menu accepts only known choices', () => {
  for (const [name, value] of [['car', 'r35'], ['track', 'monaco'], ['mapDetail', 'max'], ['mapDetail', 'performance'], ['paint', ['f1', 6]], ['rain', true], ['laps', 99], ['difficulty', 'pro'],
    ['lobbyCar', ['f1', 6]], ['lobbyTrack', ['monza', true]], ['crashSimulator', true], ['crashSimulator', false],
    ['go', ['drift', 's13']], ['join', ['012345', 'r35']], ['create', 'r35'], ['resume']])
    assert.deepEqual(menuAction({ do: name, value }), [name, value])
  for (const [name, value] of [['car', 'toString'], ['track', 'drift2'], ['mapDetail', 'other'], ['mapDetail', 1], ['paint', ['f1', 7]], ['paint', ['f1', '0']], ['rain', 1], ['laps', 0], ['laps', 2.5], ['laps', 100],
    ['lobbyCar', ['f1', 7]], ['lobbyCar', ['other', 0]], ['lobbyCar', ['f1', 0, 1]], ['lobbyTrack', ['monza', 'true']], ['lobbyTrack', ['city', false]], ['lobbyTrack', ['drift', true]], ['crashSimulator', 'off'],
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

test('only explicit lobby choices change the room, and late choices never change the garage', () => {
  const { game, log, pick } = garage({ lobby: true })
  pick('car', 'f1')
  pick('paint', ['r35', 1])
  pick('track', 'monza')
  pick('rain', true)
  pick('go', ['solo', 'r35'])
  pick('create', 'r35')
  assert.deepEqual(log, [])
  pick('lobbyCar', ['r35', 3])
  pick('lobbyTrack', ['monza', false])
  pick('laps', 5)
  pick('contact', true)
  pick('race')
  game.lobby = false
  pick('lobbyCar', ['f1', 3])
  pick('lobbyTrack', ['monaco', true])
  assert.deepEqual(log, [['lobbyCar', ['r35', 3]], ['lobbyTrack', ['monza', false]], ['laps', 5], ['contact', true], ['race', undefined]])
})

function wheelMenu(send) {
  return Object.assign(Object.create(WheelMenu.prototype), {
    step: 'mode', kind: 'solo', look: {}, browsed: {}, code: '012345', confirm: { hidden: true }, render() {}, live: true, send,
  })
}

test('quick match waits for the chosen car and explicit queue entry without changing the garage circuit', async () => {
  const { game, log, pick, loaded } = garage(), wheel = wheelMenu(pick)
  game.now.track = 'monza'
  game.now.rain = true
  wheel.receive({ ...game.describe(), quick: 0 })
  wheel.choose('quick')
  wheel.look.car = 's13'
  wheel.forward()
  assert.equal(wheel.step, 'lobby')
  assert.deepEqual(log, ['load s13'])
  wheel.forward()
  assert.deepEqual(log, ['load s13'])
  await loaded()
  assert.deepEqual(log, ['load s13', 'go quick'])
  assert.deepEqual(game.now, { car: 's13', track: 'monza', rain: true })
  for (const value of [['quick'], ['quick', 'unknown'], ['quick', 'r35', 'monza']])
    assert.equal(menuAction({ do: 'go', value }), null)
})

test('quick match mirrors either seat, with cancellation and no manual start or lobby edits', () => {
  for (const host of [0, 1]) {
    const { game, log, pick } = garage({ lobby: true }), wheel = wheelMenu(pick)
    const lobby = { setup: 0, quick: 1, host, me: 1 - host, text: 'Searching…', drivers: [] }
    const update = () => wheel.receive({ ...game.describe(), quick: 0, lobby })
    wheel.tick = () => {}
    const leave = { dataset: {}, matches: () => false, hasAttribute: () => false }
    wheel.parts = { leave, go: { firstElementChild: {} }, note: { classList: { toggle() {} } } }
    update()
    wheel.drawActions()
    assert.equal(wheel.kind, 'quick')
    assert.equal(wheel.step, 'lobby')
    assert.equal(wheel.parts.note.textContent, lobby.text)
    assert.equal(leave.textContent, 'Cancel search')
    Object.assign(lobby, { drivers: [[0, 'f1', 2], [1, 'r35', 0]], text: 'Loading cars…' })
    update()
    wheel.drawActions()
    assert.ok(wheel.parts.go.hidden && !leave.hidden)
    assert.equal(leave.textContent, 'Leave match')
    assert.ok(!wheel.roomRail().includes('data-edit'))
    wheel.edit('car')
    wheel.forward()
    assert.deepEqual(log, [])
    wheel.click({ target: { closest: () => leave } })
    assert.deepEqual(log, [['leave', undefined]])
    wheel.receive({ ...game.describe(), quick: 0 })
    assert.equal(wheel.step, 'mode')
    wheel.receive(game.describe()) // An older computer cannot start a match.
    assert.equal(wheel.kind, 'solo')
  }
})

test('the phone edits Crash simulator independently of contact in AI setup and as lobby host', () => {
  const { game, log, pick } = garage(), wheel = wheelMenu(pick)
  wheel.tick = () => {}
  const button = { dataset: { set: 'true' }, matches: () => false, hasAttribute: () => false,
    parentNode: { dataset: { choice: 'crashSimulator' } } }
  const press = () => wheel.click({ target: { closest: () => button } })
  wheel.parts = {}
  wheel.receive(game.describe())
  press()
  assert.deepEqual(wheel.menu.ai.slice(2), [false, true])
  game.lobby = true
  const lobby = { edit: 1, host: 1, contact: false, crashSimulator: false, drivers: [] }
  wheel.receive({ ...game.describe(), lobby })
  press()
  assert.ok(lobby.crashSimulator && !lobby.contact)
  for (const [host, edit] of [[0, 1], [1, 0]]) {
    wheel.receive({ ...game.describe(), lobby: { ...lobby, host, edit } })
    press()
  }
  assert.deepEqual(log, [{ aiCrashSimulator: true }, ['crashSimulator', true]])
})

test('lobby previews stay on the wheel until Apply, even when the roster updates', () => {
  const { game, log, pick } = garage({ lobby: true }), wheel = wheelMenu(pick)
  const lobby = { host: 1, editCar: 1, editRules: 1, start: 1, me: 0, track: 'monza', rain: true, drivers: [[0, 'r35', 3]] }
  const update = () => wheel.receive({ ...game.describe(), lobby })
  update()
  wheel.edit('car')
  assert.equal(wheel.change, null)
  wheel.browse(-1)
  assert.equal(wheel.following, undefined)
  wheel.forward()
  wheel.finishEdit(false)
  assert.equal(wheel.step, 'lobby')
  assert.deepEqual(log, [])
  wheel.edit('car')
  wheel.browse(-2) // GT-R past Batmobile to F1
  wheel.draft.paints[CARS.findIndex(car => car.id === 'f1')] = 6
  lobby.drivers.push([1, 's13', 1])
  update()
  assert.deepEqual(wheel.change, ['lobbyCar', ['f1', 6]])
  wheel.finishEdit(true)
  wheel.forward() // No start while waiting for acknowledgement.
  assert.deepEqual(log, [['lobbyCar', ['f1', 6]]])
  update()
  wheel.edit('track')
  assert.equal(wheel.change, null)
  assert.equal(wheel.draft.track, 'monza')
  wheel.browse(-1)
  wheel.draft.rain = false
  assert.equal(wheel.following, undefined)
  wheel.finishEdit(true)
  assert.deepEqual(log, [['lobbyCar', ['f1', 6]], ['lobbyTrack', ['tsukuba', false]]])
  assert.deepEqual(wheel.look, { car: 'r35', track: 'tsukuba' })
})

test('a newer choice on the computer invalidates a conflicting phone preview', () => {
  const { game, log, pick } = garage({ lobby: true }), wheel = wheelMenu(pick)
  const lobby = { host: 1, editCar: 1, editRules: 1, me: 0, track: 'monza', rain: false, drivers: [[0, 'r35', 0]] }
  for (const [step, change] of [['car', { drivers: [[0, 'r35', 1]] }], ['track', { rain: true }]]) {
    wheel.receive({ ...game.describe(), lobby })
    wheel.edit(step)
    wheel.browse(-1)
    wheel.receive({ ...game.describe(), lobby: { ...lobby, ...change } })
    wheel.finishEdit(true)
    assert.equal(wheel.step, 'lobby')
    assert.deepEqual(log, [])
  }
})

test('guests can edit their own car only, and countdown or race entry discards the draft', () => {
  const { game, log, pick } = garage({ lobby: true }), wheel = wheelMenu(pick)
  const lobby = { host: 0, editCar: 1, editRules: 1, me: 1, track: 'monza', rain: false, drivers: [[0, 'r35', 3], [1, 'f1', 2]] }
  const waiting = { ...game.describe(), lobby }
  wheel.receive(waiting)
  assert.equal(wheel.canEdit('track'), false)
  assert.ok(!wheel.roomRail().includes('data-edit="track"'))
  wheel.edit('car')
  assert.equal(wheel.draft.car, 'f1')
  assert.equal(wheel.change, null)
  wheel.browse(1)
  wheel.finishEdit(true)
  for (const next of [{ ...waiting, lobby: { ...lobby, editCar: 0 } }, { ...game.describe(), online: 1 }]) {
    wheel.receive(waiting)
    wheel.edit('car')
    wheel.browse(1)
    wheel.receive(next)
    assert.equal(wheel.step, 'lobby')
    assert.equal(wheel.draft, null)
    wheel.finishEdit(true)
    wheel.forward()
  }
  assert.deepEqual(log, [['lobbyCar', ['batmobile', 0]]])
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
    const wheel = wheelMenu()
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
  game.describe = () => ({ ...plain(), error: long, result: [long, 1], lobby: { setup: 0, host: 1, code: '123456', text: long, error: long, edit: 1, editCar: 1, editRules: 1, start: 1, me: 0, track: 'tsukuba', laps: 99, contact: true, rain: true, drivers } })
  menu.update(0, 'a')
  assert.ok(JSON.stringify(sent[0]).length < 2000)
})

test('city touring, drift and joining skip the track', () => {
  assert.ok(paths.solo.includes('track') && paths.ai.includes('track') && paths.create.includes('track'))
  assert.ok(!paths.drift.includes('track') && !paths.join.includes('track'))
  assert.deepEqual(paths.city, ['mode', 'car', 'race'])
  for (const value of ['city', 'gotham']) {
    assert.equal(menuAction({ do: 'track', value }), null)
    assert.equal(menuAction({ do: 'lookTrack', value }), null)
  }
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

test('city choices stay on the wheel until Drive, even if the chosen car is still loading', async () => {
  const args = []
  const { game, menu, pick, loaded } = garage({ go(...values) { args.push(values) } })
  const city = { district:'central', traffic:'normal', rain:false, night:false, ultra:false }
  const wheel = wheelMenu(pick)
  wheel.receive({ ...game.describe(), city })
  wheel.choose('city')
  wheel.look.car = 's13'
  wheel.forward()
  assert.equal(wheel.step,'race')
  const change = { district:'hinoki', traffic:'rush', rain:true, night:true, ultra:true }
  Object.assign(wheel.city, change)
  wheel.receive({ ...menu.describe(), city })
  assert.deepEqual(wheel.city, change)
  assert.equal(city.traffic,'normal')
  wheel.forward()
  assert.equal(args.length,0)
  await loaded()
  assert.deepEqual(args,[['city',undefined,change]])
  assert.equal(game.now.rain,false)
  assert.equal(game.now.track,'tsukuba')
})

test('only a complete, valid city choice can follow a city start request', () => {
  const setup = { district:'inari', traffic:'empty', night:true, rain:true }
  const go = (options,kind='city') => menuAction({ do:'go', value:[kind,'f1',options] })
  assert.ok(go(setup))
  assert.ok(go({ ...setup, ultra:true }))
  const night = { district:'gotham', traffic:'rush', night:false, rain:true, ultra:true }
  assert.ok(menuAction({ do:'go', value:['city', 'batmobile', night] }))
  assert.equal(go({ ...setup, ultra:'yes' }),null)
  for (const bad of [null, [], {}, { ...setup, district:'bahrain' }, { ...setup, rain:0 },
    { ...setup, night:'false' }, { ...setup, traffic:'unknown' }, { ...setup, track:'city' },
    { ...setup, spawn:{x:0,z:0} }]) assert.equal(go(bad),null)
  for (const other of ['drift','ai','solo']) assert.equal(go(setup,other),null)
})

test('the phone dash shows the trip from rest and restores lap fields on return to racing', () => {
  const labels = []
  const context = {
    clearRect() { labels.length = 0 }, fillText(text) { labels.push(text) },
    measureText(text) { return { width: String(text).length * 8 } },
    beginPath() {}, roundRect() {}, fill() {}, fillRect() {}
  }
  const draw = (run, trackId) => drawDash(context, { w: 500, h: 350 }, { spec: CARS[0], gear: 1, speed: 0, run, trackId })
  for (const [trip, distance] of [[0, '0 m'], [936, '936 m'], [1780, '1.78 km']]) {
    draw({ trip })
    assert.ok(labels.includes('Trip') && labels.includes(distance) && labels.includes(cityCourse.name))
    assert.ok(!labels.includes('Lap time') && !labels.includes('Lap') && !labels.includes('Best'))
  }
  draw({ trip: 0 }, 'gotham')
  assert.ok(labels.includes('Gotham City'))
  draw({ lap: 1, time: 1200 })
  assert.ok(labels.includes('Lap time') && !labels.includes('Trip'))
})

test('compressed phone copies keep their credit and paint material', () => {
  for (const { id, model } of CARS) {
    assert.ok(existsSync(new URL(`../previews/phone/${id}.webp`, import.meta.url)))
    if (id === 'batmobile') continue // The original geometry prefix is checked in damage-fleet.mjs.
    const read = path => {
      const bytes = readFileSync(new URL('../' + path, import.meta.url))
      return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
    }
    const path = `models/phone/${id}.glb`, copy = read(path), source = read(model)
    assert.ok(statSync(new URL('../' + path, import.meta.url)).size < 1.6e6, path)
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
