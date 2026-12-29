// The computer's side of the phone steering wheel (steering.html): pairing, the newest
// input and the numbers for the phone's screen. The phone's page is wheel.js.
import { DirectLink } from './race-link.js'
import { ClockMatch, PhoneInput, actions, admit, cityLoadDeadline, isKey, lostAfter, menuAction, musicAction, namespace, newKey, packMusic, roomFor, validGuide, validTuning, validView } from './wheel-protocol.js'

const store = 'velocity.wheel.v1'
// Past this the arms drawn in the F1 car would twist.
const furthestTurn = 130
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

// One meeting point on the connection service. A phone that is already
// driving has its own connection, so losing the service must not drop it.
class Meeting {
  constructor(owner, room) {
    this.owner = owner
    this.room = room
    this.byCode = !room
    this.code = ''
    this.start()
  }
  async start() {
    for (let delay = 1500; !this.closed; delay = Math.min(15000, delay * 1.6)) {
      const link = this.link = this.owner.makeLink({
        open() {},
        packet: (packet, seat) => this.owner.packet(this, packet, seat),
        left: seat => this.owner.left(this, seat),
        lost: () => this.signalLost(),
      }, { namespace, room: this.room })
      try {
        this.code = await link.open(true)
        if (this.closed) return
        this.ready = true
        this.owner.changed()
        return
      } catch {
        link.close()
        this.ready = false
        this.owner.changed()
        await wait(delay)
      }
    }
  }
  async signalLost() {
    if (this.closed || this.renewing) return
    this.renewing = true
    this.ready = false
    this.owner.changed()
    const { link } = this
    for (let delay = 1500; !this.closed; delay = Math.min(15000, delay * 1.6)) {
      await wait(delay)
      if (this.closed) break
      link.disconnectSignal()
      try {
        if (await link.register(namespace + (this.room ?? this.code))) {
          this.ready = true
          break
        }
      } catch { /* Offline. Try again after a longer wait. */ }
    }
    this.renewing = false
    if (!this.closed) this.owner.changed()
  }
  // Turn new phones away and keep the one that is driving.
  detach() {
    this.closed = true
    this.link.lock()
  }
  close() {
    this.closed = true
    this.link?.close()
  }
}

export class PhoneWheel {
  constructor({ onAction, onPick = () => {}, onControl = () => {}, onTuning = () => {}, onView = () => {}, music, changed = () => {}, storage = globalThis.localStorage,
    makeLink = (events, options) => new DirectLink(events, options) }) {
    Object.assign(this, { onAction, onPick, onControl, onTuning, onView, music, changed, storage, makeLink })
    this.input = new PhoneInput()
    this.owned = false
    this.guide = null
    this.seat = null
    this.heard = -Infinity
    this.nextPing = this.nextState = 0
    let saved
    try { saved = JSON.parse(storage.getItem(store)) } catch { /* Pair again. */ }
    this.key = isKey(saved?.key) ? saved.key : newKey()
    this.paired = isKey(saved?.key) && saved.paired === true
  }
  get connected() { return !!this.seat }
  // Below a second the pedals let go. Beyond it, the phone is gone.
  quiet(now) { return now - this.heard }
  get delay() { return this.input.delay }
  get relayed() { return !!this.seat && this.seat.meeting.link.peers.get(this.seat.id)?.route === 'relay' }
  get code() { return this.card?.ready ? this.card.code : '' }

  save() {
    try { this.storage.setItem(store, JSON.stringify({ key: this.key, paired: this.paired })) } catch { /* This session only. */ }
  }
  // A remembered phone has its own meeting point, independent of the card.
  resume() { if (this.paired) this.listen() }
  async listen() {
    if (this.home) return
    const { key } = this, home = this.home = { close() { this.closed = true } }
    const room = await roomFor(key)
    if (!home.closed && this.home === home) this.home = new Meeting(this, room)
  }
  // Typed codes work only while the pairing card is open.
  openCard() {
    this.resume()
    this.card ??= new Meeting(this)
  }
  closeCard() {
    const { card } = this
    if (!card) return
    this.card = null
    // A phone that typed the code is still driving through this connection.
    if (this.seat?.meeting === card) card.detach()
    else card.close()
  }
  forget() {
    const driver = this.seat?.meeting
    this.send({ type: 'forget' })
    this.leave()
    const { card, home } = this
    this.used = false
    // Let the message out before closing the connections it travels on.
    setTimeout(() => { for (const meeting of [driver, card, home]) meeting?.close() }, 250)
    this.card = this.home = null
    this.key = newKey()
    this.paired = false
    try { this.storage.removeItem(store) } catch { /* Nothing was saved. */ }
    this.changed()
  }
  desktop() {
    if (this.seat) this.blocked = this.seat.phone
    this.control(false)
    this.used = false
    this.send({ type: 'control', active: 0 })
  }
  control(active) {
    this.input.release()
    const guiding = !!this.guide
    this.guide = null
    if (this.owned === active) {
      if (guiding) this.changed()
      return
    }
    this.owned = active
    this.onControl(active)
    this.changed()
  }
  leave() {
    this.seat = null
    this.control(false)
    this.heard = -Infinity
    this.input.clear()
  }

  send(packet) {
    const { seat } = this
    if (seat) seat.meeting.link.send(packet, seat.id)
  }
  mine(meeting, id) { return this.seat?.meeting === meeting && this.seat.id === id }
  left(meeting, id) {
    const driver = this.mine(meeting, id)
    if (driver) this.leave()
    // Its pairing card has gone, so nobody else can arrive here.
    if (meeting !== this.card && meeting !== this.home && this.seat?.meeting !== meeting) meeting.close()
    if (driver) this.changed()
  }
  packet(meeting, packet, id) {
    const now = performance.now()
    if (packet.type === 'hello') return this.hello(meeting, packet, id)
    if (!this.mine(meeting, id) || packet.id !== this.seat.phone) return
    if (packet.type !== 'state') {
      if (!Number.isSafeInteger(packet.command) || packet.command <= this.command) return
      this.command = packet.command
    }
    this.heard = now
    if (packet.type === 'state' && packet.q !== undefined) {
      if (Number.isFinite(packet.q) && packet.q === this.ping) {
        this.input.clock.add(packet.q, packet.t, now)
        this.ping = null
      }
      return
    }
    // Only an ordered message may open setup. Late preview frames must
    // never reopen it after activation or become driving inputs.
    if (packet.type === 'guide' || packet.type === 'state' && packet.guide) {
      if (!validGuide(packet.guide) || !Number.isSafeInteger(packet.n) || packet.n < 0) return
      if (this.guide ? packet.n <= this.guide.n : packet.type === 'state') return
      const opening = !this.guide
      this.guide = { ...packet.guide, n: packet.n }
      if (opening) {
        this.input.release(packet.n)
        this.changed()
      }
      return
    }
    if (packet.type === 'activate' && validTuning(packet) && Number.isSafeInteger(packet.n) && packet.n >= 0) {
      if (this.blocked === packet.id && packet.resume) return this.desktop()
      this.blocked = null
      this.arrows = packet.arrows === true
      this.feel = packet.feel !== false
      this.lock = packet.lock
      this.dead = packet.dead
      this.control(true)
      this.input.release(packet.n)
      this.onTuning(this.lock)
      this.send({ type: 'control', active: 1 })
      return
    }
    if (!this.owned || this.guide) return
    if (packet.type === 'view' || packet.type === 'state' && packet.view) {
      const { view } = packet
      if (view && validView(view) && view.n > this.lastView) {
        this.lastView = view.n
        this.onView(view)
      }
    } else if (packet.type === 'state' || packet.type === 'edge') {
      this.input.receive(packet, now)
    } else if (packet.type === 'release') {
      if (Number.isSafeInteger(packet.n)) this.input.release(packet.n)
    } else if (packet.type === 'do' && actions.has(packet.name)) this.onAction(packet.name)
    else if (packet.type === 'pick') {
      const pick = menuAction(packet)
      if (pick) this.onPick(pick)
    } else if (packet.type === 'music') {
      const music = musicAction(packet, this.music.songs.length)
      if (music) this.music.dispatch(...music)
    }
  }
  hello(meeting, packet, id) {
    if (this.mine(meeting, id)) return
    const { link } = meeting, answer = admit(packet, { key: this.key, byCode: meeting.byCode })
    if (answer !== 'welcome') {
      link.send({ type: answer }, id)
      setTimeout(() => link.drop(id), 400)
      return
    }
    if (!isKey(packet.id)) return link.drop(id)
    const old = this.seat, same = !!old && isKey(packet.id) && old.phone === packet.id
    // A phone looking for a faster path must not take over from another.
    if (packet.better && !same) return link.drop(id)
    if (same) {
      this.input.clock = new ClockMatch()
      this.input.delay = null
      this.input.jitter = 0
    }
    else {
      this.leave()
      this.command = 0
      this.lastView = -1
    }
    if (old) {
      if (!same) old.meeting.link.send({ type: 'replaced' }, old.id)
      setTimeout(() => old.meeting.link.drop(old.id), 250)
    }
    this.seat = { meeting, id, phone: packet.id }
    this.heard = performance.now()
    this.nextPing = this.nextState = 0
    this.paired = true
    this.save()
    this.send({ type: 'welcome', key: this.key })
    // Be ready for this phone to come back without a code.
    this.listen()
    this.changed()
  }

  // The held pedals and the steering angle, or nothing at all once the
  // phone has been silent for a moment.
  sample(now, lock) { return this.input.sample(now, this.lock ?? lock, this.dead) }
  // How far the driver has turned the phone, for the wheel on screen. The
  // front tires turn less and less with speed, so they can't show it.
  hands(now) {
    const { input } = this
    if (!this.owned || !input.packet || input.packet.s || now >= input.expires) return null
    return Math.max(-furthestTurn, Math.min(furthestTurn, input.angle(now))) * Math.PI / 180
  }
  apply(input, now, lock) {
    if (!this.owned) return false
    const phone = this.sample(now, lock)
    Object.assign(input, { steer: phone.steer, throttle: phone.throttle, brake: phone.brake,
      handbrake: phone.handbrake, analogSteer: true, directWheel: false, steerResponse: phoneResponse })
    if (phone.horn) input.horn = true
    if (phone.cruise) input.cruise = true
    return phone.lookBehind
  }

  // Once per frame. `describe` is only called when an update is due.
  update(now, describe) {
    const { seat } = this
    if (!seat) return
    if (this.quiet(now) > 8000 && now > (seat.loadingUntil ?? 0)) return seat.meeting.link.drop(seat.id)
    const { relayed } = this
    if (now >= this.nextPing) {
      this.ping = now
      this.nextPing = now + (this.input.clock.ready ? 500 : 160)
      this.send({ type: 'state', p: now, ms: Math.round(this.delay ?? 0) })
    }
    if (now >= this.nextState) {
      this.nextState = now + (relayed ? 110 : 45)
      const state = describe()
      // Give the wheel a chance to answer the first update after a
      // blocked frame. Input expiry and the lost-control pause stay live.
      seat.loadingUntil = cityLoadDeadline(state, this.heard) ||
        Math.min(seat.loadingUntil ?? 0, now + lostAfter)
      this.send({ type: 'state', n: now, ...state, m: packMusic(this.music) })
    }
  }
  // Let the driver feel a knock. Scraping along a wall reports many, so a
  // new one has to be stronger or come a moment later.
  hit(speed) {
    const now = performance.now()
    if (!this.owned || speed < .5) return
    if (now - this.hitAt < 130 && speed < this.hitSpeed * 1.4) return
    this.hitAt = now
    this.hitSpeed = speed
    this.send({ type: 'hit', v: Math.round(speed * 10) / 10 })
  }
  // Arm only during a drive, including when coasting with no pedals down.
  watch(now, driving) {
    if (!driving) this.used = false
    else if (this.owned && !this.used) {
      this.used = true
      this.began = now
    }
  }
  dropped(now) {
    if (!this.used || this.owned && Math.min(this.input.quiet(now), now - this.began) <= lostAfter) return false
    this.used = false
    return true
  }
}

// Reaches 90% of a turn in about 40 ms, where a key press takes 320. The driver's hands already
// move smoothly, so the car only needs to follow them.
export const phoneResponse = 8

// Where the QR code points. Phones share their tilt only with HTTPS pages.
export function phonePage() {
  const override = document.querySelector('meta[name="velocity-phone-url"]')?.content
  if (override) return override
  if (location.protocol === 'https:') return new URL('steering', location.origin + location.pathname).href
  return 'https://hope028.github.io/driving-game/steering'
}
