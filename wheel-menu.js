// Setting up a race on the phone: mode, car, track, then a summary or the
// lobby. The computer keeps the choices. This shows them and asks for changes.
import { CARS, garageCars } from './cars.js'
import { finishes } from './finishes.js'
import { layoutFor } from './layout.js'
import { outline, skyline } from './track-art.js'
import { cityCourse, driftCourse, formatLength, trackInfo, tracks } from './tracks.js'
import { difficulties } from './wheel-protocol.js'

// Touring and drift have dedicated venues. The host picks the track
// for anyone joining a multiplayer race.
export const paths = {
  solo: ['mode', 'car', 'track', 'race'],
  ai: ['mode', 'car', 'track', 'race'],
  drift: ['mode', 'car', 'race'],
  city: ['mode', 'car', 'race'],
  create: ['mode', 'car', 'track', 'lobby'],
  join: ['mode', 'car', 'lobby'],
}
const kindNames = { solo: 'Solo drive', ai: 'AI race', drift: 'Drift', city: cityCourse.layout, create: 'Multiplayer', join: 'Multiplayer' }
const stepNames = { mode: 'Mode', car: 'Car', track: 'Track', race: 'Race', lobby: 'Lobby' }
const capital = word => word[0].toUpperCase() + word.slice(1)
const store = 'velocity.phone.menu'

const icon = (paths, box = '0 0 24 24') => `<svg viewBox="${box}" aria-hidden="true">${paths}</svg>`
const art = {
  solo: icon('<path d="M12 4A10 10 0 0 0 3.3 19h4.2v-2.2H4.6A7.8 7.8 0 0 1 11 6.3V9h2V6.3a7.8 7.8 0 0 1 6.4 10.5h-2.9V19h4.2A10 10 0 0 0 12 4zM15.8 9.6l-4.9 4.2a1.8 1.8 0 1 0 2.4 2.5z"/>'),
  ai: icon('<path d="M4 2h2v20H4zM7 3h13v11H7zm3.2 0v2.8H7v2.7h3.2v2.8H7V14h3.2v-2.7h3.3V14h3.2v-2.7H20V8.5h-3.3V5.8H20V3h-3.3v2.8h-3.2V3z" fill-rule="evenodd"/>'),
  drift: icon('<use href="#wc-drift"/>', '0 0 32 28'),
  city: icon('<path fill-rule="evenodd" d="M2 21V9h6V4h3V2h2v2h3v9h6v8zM4 11v2h2v-2zm0 4v2h2v-2zm6-8v2h4V7zm0 4v2h4v-2zm0 4v6h4v-6zm8 0v2h2v-2z"/>'),
  multi: icon('<path d="M8 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM1 19c0-4 3-6.5 7-6.5s7 2.5 7 6.5zM16.5 5a3 3 0 1 1 0 6 3 3 0 0 1-1-.2 5.4 5.4 0 0 0 0-5.6 3 3 0 0 1 1-.2zM16.8 19c0-2.6-1-4.7-2.7-6.1 4.5-1 8.9 1.2 8.9 6.1z"/>'),
  sun: icon('<path d="M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM11 1.5h2v4h-2zM11 18.5h2v4h-2zM1.5 11h4v2h-4zM18.5 11h4v2h-4zM4 5.4 5.4 4l2.9 2.9-1.4 1.4zM15.7 17.1l1.4-1.4L20 18.6 18.6 20zM4 18.6l2.9-2.9 1.4 1.4L5.4 20zM15.7 6.9 18.6 4 20 5.4l-2.9 2.9z"/>'),
  rain: icon('<path d="M7 15a5 5 0 0 1-.5-10A6.5 6.5 0 0 1 19 6.7 4.2 4.2 0 0 1 18.5 15zM7.5 17h2l-1.5 5H6zM12 17h2l-1.5 5h-2zM16.5 17h2L17 22h-2z"/>'),
}
const arrows = ['Previous', 'Next'].map((name, i) => `<button class="pArrow" data-browse="${i * 2 - 1}" aria-label="${name}">${icon('<path d="M15 4 5 12l10 8z"/>')}</button>`).join('')
const choices = (name, options) => `<div class="pChoice" data-choice="${name}">${options.map(([value, label]) => `<button data-set="${value}">${label}</button>`).join('')}</div>`
const stepper = '<div class="pLaps"><button data-laps="-1" aria-label="Fewer laps">−</button><b data-p="laps"></b><button data-laps="1" aria-label="More laps">+</button></div>'
const weather = choices('rain', [['false', art.sun + 'Clear'], ['true', art.rain + 'Rain']])
const contact = choices('contact', [['false', 'Off'], ['true', 'On']])

export class WheelMenu {
  constructor(root, { send, tick, turned, view, pose }) {
    Object.assign(this, { root, send, tick, turned, view, pose })
    this.step = 'mode'
    this.kind = 'solo'
    try { const { kind } = JSON.parse(localStorage.getItem(store)); if (paths[kind]) this.kind = kind } catch { /* First visit. */ }
    this.look = { car: garageCars[0].id, track: tracks[0].id }
    this.browsed = {}
    this.code = ''
    this.maps = new Map()
    root.innerHTML = `
      <div class="pBrand brand"><i></i>VELOCITY</div>
      <div class="pTools"><button id="editWheel">Wheel settings</button><button id="undoWheel" hidden>Undo</button></div>
      <nav class="pRail" aria-label="Drive setup"></nav>
      <div class="pStage">
        <section data-page="mode" class="pModes" aria-label="Mode">
          <button data-kind="solo">${art.solo}<b>Solo drive</b><span>Chase your best lap</span></button>
          <button data-kind="ai">${art.ai}<b>AI race</b><span>Six rivals in your car</span></button>
          <button data-kind="drift">${art.drift}<b>Drift</b><span>${driftCourse.name}</span></button>
          <button data-kind="city">${art.city}<b>${cityCourse.layout}</b><span>${cityCourse.name}</span></button>
          <div class="pMulti">${art.multi}<b>Multiplayer</b><p><button data-kind="create">Create</button><button data-kind="join">Join</button></p></div>
        </section>
        <section data-page="car" class="pCar" aria-label="Car">
          <header><h2 data-p="carName"></h2><span data-p="carSpecs"></span></header>
          <div class="pSlot" data-slot="car"></div>${arrows}
          <footer><div class="pPaints">${finishes.map(([name, color], i) => `<button data-paint="${i}" aria-label="${name}" style="--paint:${color}"></button>`).join('')}</div><span data-p="paintName"></span></footer>
        </section>
        <section data-page="track" class="pTrack" aria-label="Track">
          <header><h2 data-p="trackName"></h2><span data-p="trackSpecs"></span></header>
          <div class="pCard"></div>${arrows}
          <footer>${weather}</footer>
        </section>
        <section data-page="race" class="pRace" aria-label="Summary">
          <div class="pSlot" data-slot="race"></div>
          <div class="pRaceBar">
            <button class="pCourse" data-step="track"><span class="pMap"></span><b data-p="trackShort"></b></button>
            ${weather}
          </div>
          <div class="pRivals" data-ai>
            <span>Rivals</span>${choices('difficulty', difficulties.map(name => [name, capital(name)]))}
            <span>Laps</span>${stepper}<span>Contact</span>${contact}
          </div>
        </section>
        <section data-page="lobby" class="pLobby" aria-label="Lobby">
          <div class="pEnter"><h2>Lobby code</h2><output data-p="code"></output><div class="pKeys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(key => key === '' ? '<i></i>' : `<button data-key="${key}"${key === '⌫' ? ' aria-label="Delete"' : ''}>${key}</button>`).join('')}</div></div>
          <div class="pRoom">
            <div class="pCode"><span>Lobby code</span><strong data-p="room"></strong></div>
            <ol class="pDrivers"></ol>
            <dl><dt>Track</dt><dd><b data-p="roomTrack"></b></dd><dt>Laps</dt><dd>${stepper}</dd><dt>Contact</dt><dd>${contact}<b data-p="contact"></b></dd></dl>
          </div>
        </section>
        <footer class="pDetail" hidden>
          <span>Map detail</span>
          ${choices('mapDetail', [['performance', 'Performance'], ['max', 'Max Max Max']])}
        </footer>
        <p class="pNote" role="status"></p>
      </div>
      <button class="pLeave">Leave lobby</button>
      <button class="pGo primary"><span></span>${icon('<path d="M9 4l10 8-10 8z"/>')}</button>
      <div class="pConfirm" role="alertdialog" aria-labelledby="closeLobbyTitle" aria-describedby="closeLobbyText" hidden>
        <h2 id="closeLobbyTitle">Close the lobby?</h2>
        <p id="closeLobbyText">All drivers will disconnect and any race in progress will end.</p>
        <div><button data-cancel>Stay in lobby</button><button data-close>Close lobby</button></div>
      </div>`
    const all = selector => [...root.querySelectorAll(selector)]
    this.pages = all('[data-page]')
    this.labels = all('[data-p]')
    this.groups = all('[data-choice]')
    const one = selector => root.querySelector(selector)
    this.confirm = one('.pConfirm')
    this.parts = { detail: one('.pDetail'), rail: one('.pRail'), card: one('.pCard'), note: one('.pNote'), go: one('.pGo'), leave: one('.pLeave'), map: one('.pMap'), course: one('.pCourse'), drivers: one('.pDrivers'), enter: one('.pEnter'), room: one('.pRoom'), code: one('.pCode') }
    root.addEventListener('click', event => this.click(event))
    root.addEventListener('contextmenu', event => event.preventDefault())
    this.serial = 0
    this.swipes()
  }

  // ---- What the computer says ----------------------------------------------
  receive(menu) {
    if (!CARS.some(car => car.id === menu.car) || !trackInfo(menu.track) || !Array.isArray(menu.paints) || !Array.isArray(menu.ai)) return
    const before = this.menu
    this.menu = menu
    // Follow a change made on the computer, unless the driver is in the
    // middle of looking at something else here.
    for (const name of ['car', 'track']) {
      if (before && before[name] === menu[name]) continue
      if (!this.browsed[name] || this.step !== name) this.look[name] = menu[name]
    }
    const room = this.room
    if (!room?.host || room.drivers.length < 2) this.confirmClose(false)
    if (room) {
      this.kind = room.host ? 'create' : 'join'
      this.step = 'lobby'
      if (room.drivers.length) this.code = ''
    } else if (before?.lobby && !before.lobby.setup && !menu.online && !menu.lobby?.error) {
      // Leaving on the computer also closes the room on the phone.
      this.step = 'mode'
    }
    // That car didn't load. Go back to choosing one, away from Drive.
    if (menu.error && !menu.mapError && menu.error !== before?.error) {
      this.look.car = menu.car
      this.browsed.car = false
      if (!this.room) this.step = 'car'
    }
    if (!menu.busy || menu.lobby) this.sent = ''
    this.render()
  }
  get room() { return this.menu?.lobby && !this.menu.lobby.setup ? this.menu.lobby : null }
  // Back from a run, the next one is a single tap away.
  returned() {
    const path = paths[this.kind]
    // The reliable menu and the wheel's live state can arrive in either order.
    this.step = this.room ? 'lobby' : path.at(-1) === 'lobby' ? 'mode' : 'race'
    this.code = this.sent = ''
    this.render()
  }

  // ---- What the driver does ------------------------------------------------
  pick(name, value) { this.send(name, value) }
  // Leaving the car or the track settles on it, and the computer loads it.
  settle() {
    const name = this.step
    if (name !== 'car' && name !== 'track') return
    clearTimeout(this.following)
    if (this.browsed[name] || this.look[name] !== this.menu?.[name]) this.pick(name, this.look[name])
    if (name === 'car') this.syncView(true)
    this.browsed[name] = false
  }
  open(step) {
    this.settle()
    this.step = step
    this.render()
  }
  choose(kind) {
    this.kind = kind
    try { localStorage.setItem(store, JSON.stringify({ kind })) } catch { /* This visit only. */ }
    this.open('car')
  }
  browse(offset) {
    const name = this.step, list = name === 'car' ? garageCars : tracks
    const at = list.findIndex(item => item.id === this.look[name])
    this.look[name] = list[(at + offset + list.length) % list.length].id
    this.browsed[name] = true
    this.slide = offset
    // The computer's picker comes along once the driver pauses on one.
    clearTimeout(this.following)
    this.following = setTimeout(() => {
      this.pick(name === 'car' ? 'car' : 'lookTrack', this.look[name])
      if (name === 'car') this.syncView(true)
    }, 160)
    this.render()
  }
  forward() {
    const path = paths[this.kind], next = path[path.indexOf(this.step) + 1]
    if (next) {
      this.open(next)
      if (this.kind === 'create' && next === 'lobby') this.launch('create', this.look.car)
    } else if (this.step === 'race') this.launch('go', [this.kind, this.look.car])
    else if (this.room) this.pick('race')
    else if (this.kind === 'create') this.launch('create', this.look.car)
    else if (this.code.length === 6) this.launch('join', [this.code, this.look.car])
  }
  launch(name, value) {
    this.sent = name
    this.pick(name, value)
    this.render()
  }
  confirmClose(open) {
    if (this.confirm.hidden === !open) return
    this.confirm.hidden = !open
    for (const child of this.root.children) if (child !== this.confirm) child.inert = open
    if (open) this.confirm.querySelector('[data-cancel]').focus()
    else if (this.visible && this.room) this.parts.leave.focus()
  }
  click(event) {
    const button = event.target.closest('button')
    if (!button || button.disabled || !this.menu || button.matches('.pTools button')) return
    const { kind, step, browse, paint, set, laps, key } = button.dataset
    this.tick()
    if (button.hasAttribute('data-cancel')) return this.confirmClose(false)
    if (button === this.parts.leave || button.hasAttribute('data-close')) {
      if (!this.room) return
      if (this.room.host && this.room.drivers.length > 1 && this.confirm.hidden) return this.confirmClose(true)
      this.confirmClose(false)
      this.pick('leave')
    } else if (kind) this.choose(kind)
    else if (step) this.open(step)
    else if (browse) this.browse(Number(browse))
    else if (button === this.parts.go) this.forward()
    else if (paint) {
      this.menu.paints[CARS.findIndex(car => car.id === this.look.car)] = Number(paint)
      this.pick('paint', [this.look.car, Number(paint)])
    } else if (set) {
      const { choice } = button.parentNode.dataset
      const value = choice === 'difficulty' || choice === 'mapDetail' ? set : set === 'true'
      if (choice === 'rain' || choice === 'mapDetail') this.menu[choice] = value
      else if (this.room) this.room.contact = value
      else this.menu.ai[choice === 'difficulty' ? 0 : 2] = value
      this.pick(choice, value)
    } else if (laps) {
      const now = this.room ? this.room.laps : this.menu.ai[1], next = Math.min(99, Math.max(1, now + Number(laps)))
      if (this.room) this.room.laps = next
      else this.menu.ai[1] = next
      this.pick('laps', next)
    } else if (key) this.code = key === '⌫' ? this.code.slice(0, -1) : (this.code + key).slice(0, 6)
    this.render()
  }
  syncView(final) {
    if (!this.visible || !this.live || !this.view.id || this.view.id !== this.look.car) return
    const now = performance.now()
    if (!final && now - this.sentView < 1000 / 30) return
    this.sentView = now
    this.pose({ n: ++this.serial, car: this.view.id, yaw: this.view.angle,
      elevation: this.view.elevation, zoom: this.view.zoom }, final)
  }
  // Only track cards flick. One finger orbits the showroom, two zoom it.
  swipes() {
    const fingers = new Map()
    let lastTap, moved
    const point = e => {
      const x = e.clientX, y = e.clientY, turn = this.turned()
      return turn === 90 ? [y, -x] : turn === 180 ? [-x, -y] : turn === 270 ? [-y, x] : [x, y]
    }
    const distance = ([x, y], [a, b]) => Math.hypot(x - a, y - b)
    this.root.addEventListener('pointerdown', e => {
      const area = e.target.closest('.pSlot,.pCard')
      if (!area || e.target.closest('button') || fingers.size >= (this.step === 'track' ? 1 : 2)) return
      moved = !!fingers.size
      fingers.set(e.pointerId, { start: point(e), pos: point(e), at: e.timeStamp, step: this.step })
      area.setPointerCapture(e.pointerId)
    })
    this.root.addEventListener('pointermove', e => {
      const finger = fingers.get(e.pointerId)
      if (!finger || finger.step !== this.step) return
      const p = point(e), prev = finger.pos
      if (distance(p, finger.start) > 5) moved = true
      if (this.step === 'track') this.parts.card.style.translate = (p[0] - finger.start[0]) * .6 + 'px'
      else if (moved) {
        const other = [...fingers.values()].find(item => item !== finger)
        if (other) this.view.move(0, 0, (distance(prev, other.pos) - distance(p, other.pos)) * .003)
        else this.view.move(p[0] - prev[0], p[1] - prev[1], 0)
        this.syncView(false)
      }
      finger.pos = p
    })
    const end = e => {
      const finger = fingers.get(e.pointerId)
      if (!finger) return
      fingers.delete(e.pointerId)
      this.parts.card.style.translate = ''
      if (fingers.size || finger.step !== this.step || !this.visible) return
      const p = point(e), up = e.type === 'pointerup'
      if (this.step === 'track') {
        const far = p[0] - finger.start[0]
        if (up && Math.abs(far) > 45) { this.tick(); this.browse(far < 0 ? 1 : -1) }
      } else {
        const tap = up && !moved && e.timeStamp - finger.at < 300
        if (tap && lastTap && e.timeStamp - lastTap.at < 350 && distance(p, lastTap.p) < 30) {
          this.view.reset()
          lastTap = null
        } else lastTap = tap ? { at: e.timeStamp, p } : null
        this.syncView(true)
      }
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(type, end)
  }

  // ---- Drawing -------------------------------------------------------------
  map(id) {
    if (!this.maps.has(id)) {
      const track = layoutFor(id), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.classList.add('trackPreview')
      svg.innerHTML = '<path/><g class="startLine"><polyline/><polyline/></g>'
      outline(svg, track)
      this.maps.set(id, { svg, length: formatLength(track.length) })
    }
    return this.maps.get(id)
  }
  say(name, value) {
    for (const node of this.labels) if (node.dataset.p === name && node.textContent !== value) node.textContent = value
  }
  show(visible, live) {
    if (this.visible === visible && this.live === live) return
    this.visible = visible
    this.live = live
    if (!visible || !live) this.confirmClose(false)
    this.root.hidden = !visible
    this.render()
  }
  render() {
    if (!this.visible) { clearTimeout(this.following); return this.view.close() }
    const { root, parts, menu, room, kind, step, look } = this, path = paths[kind]
    const spec = CARS.find(car => car.id === look.car), info = trackInfo(look.track)
    const paint = menu?.paints[CARS.indexOf(spec)] ?? 0, [paintName, color] = finishes[paint] ?? finishes[0]
    const course = kind === 'city' ? cityCourse : kind === 'drift' ? driftCourse : info
    const fixed = !path.includes('track')
    root.dataset.step = step
    for (const page of this.pages) page.hidden = page.dataset.page !== step

    const said = { mode: kindNames[kind], car: spec.displayName, track: info.short, race: 'Summary',
      lobby: room ? room.host ? 'Host' : 'Guest' : kind === 'join' ? 'Join' : 'Create' }
    const rail = path.map((name, i) => `<button data-step="${name}"${name === step ? ' aria-current="step"' : ''}${room ? ' disabled' : ''}><i>${i + 1}</i><span><small>${fixed && name === 'race' ? 'Drive' : stepNames[name]}</small><b>${i <= path.indexOf(step) || this.seen ? said[name] : '–'}</b></span></button>`).join('')
    if (step === path.at(-1)) this.seen = true
    if (this.railed !== rail) parts.rail.innerHTML = this.railed = rail

    for (const b of root.querySelectorAll('[data-kind]')) b.setAttribute('aria-pressed', b.dataset.kind === kind)
    this.say('carName', spec.displayName)
    this.say('carSpecs', [spec.horsepower + ' HP', spec.drivetrain, (spec.topSpeedLabel ?? spec.topSpeedKph) + ' km/h'].join('   '))
    this.say('paintName', paintName)
    for (const b of root.querySelectorAll('[data-paint]')) b.setAttribute('aria-pressed', Number(b.dataset.paint) === paint)
    parts.course.disabled = fixed
    this.say('trackName', course.name)
    this.say('trackShort', kind === 'city' ? course.name : course.short ?? course.name)
    if (step === 'track') {
      const { svg, length } = this.map(info.id)
      this.say('trackSpecs', [info.country, length, info.character].join('   '))
      if (parts.card.dataset.circuit !== info.id) {
        parts.card.dataset.circuit = info.id
        parts.card.innerHTML = `<span class="landscape"><svg class="skyline" aria-hidden="true" viewBox="0 0 320 180" preserveAspectRatio="none">${skyline[info.id] ?? ''}</svg></span>`
        parts.card.firstChild.append(svg)
        this.enter(parts.card)
      }
    }
    if (step === 'race' && parts.map.dataset.map !== course.id) {
      parts.map.dataset.map = course.id
      parts.map.replaceChildren(...fixed ? [] : [this.map(info.id).svg.cloneNode(true)])
    }

    const [difficulty, aiLaps, aiContact] = menu?.ai ?? ['normal', 3, false]
    parts.detail.hidden = step !== 'mode' || !menu?.mapDetail
    const now = { rain: menu?.rain, mapDetail: menu?.mapDetail, difficulty, contact: room ? room.contact : aiContact }
    for (const group of this.groups) for (const b of group.children) b.setAttribute('aria-pressed', b.dataset.set === String(now[group.dataset.choice]))
    this.say('laps', String((room ? room.laps : aiLaps) ?? '–'))
    for (const node of root.querySelectorAll('[data-ai]')) node.hidden = kind !== 'ai'

    if (step === 'lobby') this.drawLobby(room)
    const slot = root.querySelector(`[data-slot="${step}"]`)
    this.view.show(slot && menu ? { slot, car: spec, color, paint, slide: this.slide } : null)
    this.slide = 0
    this.drawActions()
  }
  enter(node) {
    if (this.slide && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      node.animate([{ transform: `translateX(${this.slide * 22}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.2,.8,.3,1)' })
  }
  drawLobby(room) {
    const { parts, kind } = this
    parts.enter.hidden = kind !== 'join' || !!room || this.sent === 'join'
    parts.room.hidden = !room
    this.say('code', (this.code + '······').slice(0, 6).replace(/(...)/, '$1 '))
    if (!room) return
    parts.code.hidden = !room.code
    this.say('room', room.code.replace(/(...)/, '$1 '))
    this.say('roomTrack', room.track ? trackInfo(room.track)?.name + (room.rain === null ? '' : room.rain ? ', rain' : ', clear') : 'Chosen by host')
    this.say('contact', room.edit ? '' : room.contact === null ? 'Chosen by host' : room.contact ? 'On' : 'Off')
    parts.room.classList.toggle('guest', !room.edit)
    const rows = [0, 1, 2].map(i => {
      const driver = room.drivers[i], row = document.createElement('li')
      if (!driver) { row.className = 'empty'; row.textContent = 'Open seat'; return row }
      const [seat, car, paint] = driver, dot = document.createElement('i'), name = document.createElement('b')
      dot.style.background = finishes[paint]?.[1] ?? '#888'
      name.textContent = CARS.find(item => item.id === car)?.displayName ?? 'Unknown car'
      row.append(dot, name, seat === room.me ? 'You' : seat === 0 ? 'Host' : 'Friend')
      return row
    })
    parts.drivers.replaceChildren(...rows)
  }
  drawActions() {
    const { parts, menu, room, kind, step, live } = this, { go, note, leave } = parts
    const waiting = !!this.sent || !!menu?.going
    let label = 'Next', ready = !!menu && live
    if (step === 'race') label = waiting ? 'Loading' : kind === 'ai' ? 'Start race' : 'Drive'
    else if (step === 'lobby') {
      if (room) [label, ready] = ['Start race', ready && !!room.start]
      else if (kind === 'create') label = waiting ? 'Creating' : 'Create lobby'
      else [label, ready] = [waiting ? 'Joining' : 'Join', ready && this.code.length === 6]
    }
    const last = step === 'race' || step === 'lobby'
    go.firstElementChild.textContent = label
    go.disabled = !ready || last && waiting && !room
    go.hidden = !!room && !room.host
    leave.hidden = !room
    leave.disabled = !live
    leave.textContent = room?.host && room.drivers.length > 1 ? 'Close lobby' : 'Leave lobby'
    const text = !live ? 'Looking for your computer. Keep Velocity open on it.' : !menu ? 'Connecting'
      : room ? room.error || room.text : menu.lobby?.error && step === 'lobby' && !waiting ? menu.lobby.error
      : menu.mapError ? 'Max unavailable. Using Performance.'
      : menu.error || (menu.busy && step !== 'mode' ? 'Loading on your computer' : step === 'car' ? 'Drag to orbit · Pinch to zoom · Double-tap to reset' : '')
    if (note.textContent !== text) note.textContent = text
    note.classList.toggle('bad', !live || !!(room ? room.error : menu?.error || step === 'lobby' && menu?.lobby?.error && !waiting))
  }
}
