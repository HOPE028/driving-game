// The computer's side of the phone steering wheel (steering.html): pairing, the newest
// input and the numbers for the phone's screen. The phone's page is wheel.js.
import { DirectLink } from './race-link.js'
import { ClockMatch, PhoneInput, actions, admit, isKey, lostAfter, menuAction, musicAction, namespace, newKey, packMusic, roomFor, silence } from './wheel-protocol.js'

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
  constructor({ onAction, onPick = () => {}, music, changed = () => {}, storage = globalThis.localStorage,
    makeLink = (events, options) => new DirectLink(events, options) }) {
    Object.assign(this, { onAction, onPick, music, changed, storage, makeLink })
    this.input = new PhoneInput()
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
  // Contact the service at startup only for someone who already uses a phone.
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
  leave() {
    this.seat = null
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
    if (!this.mine(meeting, id)) return
    this.heard = now
    if (packet.type === 'state') {
      if (packet.q !== undefined) this.input.clock.add(packet.q, packet.t, now)
      else if (this.input.receive(packet, now) && (packet.g || packet.b)) this.used = true
    } else if (packet.type === 'release') this.input.release()
    else if (packet.type === 'do' && actions.has(packet.name)) this.onAction(packet.name)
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
    const old = this.seat, same = !!old && isKey(packet.id) && old.phone === packet.id
    // A phone looking for a faster path must not take over from another.
    if (packet.better && !same) return link.drop(id)
    if (same) this.input.clock = new ClockMatch()
    else this.leave()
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
  sample(now, lock) { return this.input.sample(now, lock) }
  // How far the driver has turned the phone, for the wheel on screen. The
  // front tires turn less and less with speed, so they can't show it.
  hands(now) {
    const { input } = this
    if (!this.seat || !input.packet || input.packet.s || input.quiet(now) > silence) return null
    return Math.max(-furthestTurn, Math.min(furthestTurn, input.angle(now))) * Math.PI / 180
  }
  apply(input, now, lock) {
    const phone = this.sample(now, lock)
    // Keys held on the computer win, then a real wheel or stick.
    if (this.connected && !input.steer) {
      input.steer = phone.steer
      input.analogSteer = true
      input.directWheel = false
      input.steerResponse = phoneResponse
    }
    for (const pedal of ['throttle', 'brake', 'handbrake']) input[pedal] = Math.max(input[pedal], phone[pedal])
    return phone.lookBehind
  }

  // Once per frame. `describe` is only called when an update is due.
  update(now, describe) {
    const { seat } = this
    if (!seat) return
    if (this.quiet(now) > 8000) return seat.meeting.link.drop(seat.id)
    const { relayed } = this
    if (now >= this.nextPing) {
      this.nextPing = now + 500
      this.send({ type: 'state', p: now, ms: Math.round(this.delay ?? 0) })
    }
    if (now >= this.nextState) {
      this.nextState = now + (relayed ? 110 : 45)
      this.send({ type: 'state', n: now, ...describe(), m: packMusic(this.music) })
    }
  }
  // Let the driver feel a knock. Scraping along a wall reports many, so a
  // new one has to be stronger or come a moment later.
  hit(speed) {
    const now = performance.now()
    if (!this.seat || speed < .5) return
    if (now - this.hitAt < 130 && speed < this.hitSpeed * 1.4) return
    this.hitAt = now
    this.hitSpeed = speed
    this.send({ type: 'hit', v: Math.round(speed * 10) / 10 })
  }
  // True once when a phone that was working the pedals goes quiet.
  dropped(now) {
    if (!this.used || this.input.quiet(now) <= lostAfter) return false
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
