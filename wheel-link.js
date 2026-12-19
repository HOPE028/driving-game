// The phone's side of the connection. It finds the computer by the key from
// the QR code or by a typed code, then keeps reconnecting on its own.
import { DirectLink } from './race-link.js'
import { isKey, namespace, roomFor, version } from './wheel-protocol.js'

const store = 'velocity.phone.v1'

export class WheelLink {
  constructor(events, { storage = globalThis.localStorage, makeLink = (e, options) => new DirectLink(e, options) } = {}) {
    Object.assign(this, { events, storage, makeLink })
    this.state = 'idle'
    this.heard = 0
    try {
      const key = JSON.parse(storage.getItem(store))?.key
      if (isKey(key)) this.key = key
    } catch { /* Pair again. */ }
  }
  remember(key) {
    this.key = key
    try { this.storage.setItem(store, JSON.stringify({ key })) } catch { /* This visit only. */ }
  }
  forget() {
    this.key = null
    try { this.storage.removeItem(store) } catch { /* Nothing was saved. */ }
  }
  set(state, detail) {
    this.state = state
    this.events.state(state, detail)
  }
  get live() { return this.state === 'live' }

  async connect(code) {
    this.stop()
    const { key } = this
    if (!code && !key) return this.set('unpaired')
    this.set(code ? 'pairing' : 'searching')
    const turn = this.turn = {}
    const room = code ? undefined : await roomFor(key)
    if (this.turn !== turn) return
    const link = this.link = this.makeLink({
      open: () => {
        // The channel is up. The computer still has to accept this phone.
        this.heard = performance.now()
        link.send({ type: 'hello', v: version, ...(!code && { key }) })
      },
      packet: packet => { if (this.turn === turn) this.packet(packet, code) },
      lost: () => { if (this.turn === turn) this.lost(code) },
      retry() {},
    }, { namespace, room })
    try { await link.open(false, code) } catch { if (this.turn === turn) this.lost(code) }
  }
  packet(packet, code) {
    this.heard = performance.now()
    if (packet.type === 'welcome' && isKey(packet.key)) {
      this.remember(packet.key)
      this.failures = 0
      this.set('live')
    } else if (packet.type === 'refresh') this.end('refresh')
    else if (packet.type === 'replaced') this.end('replaced')
    else if (packet.type === 'denied' || packet.type === 'forget') {
      this.forget()
      this.end('unpaired', packet.type)
    } else if (this.live) this.events.packet(packet)
  }
  lost(code) {
    this.stop()
    if (code) return this.set('unpaired', 'code')
    this.set('searching')
    this.failures = (this.failures ?? 0) + 1
    this.timer = setTimeout(() => this.connect(), Math.min(5000, 400 * 1.6 ** this.failures))
  }
  end(state, detail) {
    this.stop()
    this.set(state, detail)
  }
  stop() {
    clearTimeout(this.timer)
    this.turn = null
    const { link } = this
    this.link = null
    link?.close()
  }
  // A sleeping phone can miss the moment its connection ends.
  check(now) { if (this.live && now - this.heard > 3000) this.lost() }
  send(packet) { if (this.live) this.link?.send(packet) }
  get relayed() { return this.link?.peers.get(0)?.route === 'relay' }
}
