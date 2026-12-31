// Pair with the six digits from the QR card. Once welcomed, reconnect
// using only the key the computer gave us.
import { DirectLink } from './race-link.js'
import { isKey, namespace, newKey, roomFor, version } from './wheel-protocol.js'

const store = 'velocity.phone.v1'

export class WheelLink {
  constructor(events, { storage = globalThis.localStorage, makeLink = (e, options) => new DirectLink(e, options) } = {}) {
    Object.assign(this, { events, storage, makeLink })
    this.state = 'idle'
    // Tells this phone's second connection from another phone's first.
    this.id = newKey()
    this.command = 0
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

  // Messages count only from the link in use. An upgrade swaps it.
  join(turn, options, hello, welcome) {
    const link = this.makeLink({
      open: () => {
        if (this.turn !== turn) return
        // The channel is up. The computer still has to accept this phone.
        this.heard = performance.now()
        link.send({ type: 'hello', v: version, id: this.id, ...hello })
      },
      packet: packet => {
        if (this.turn !== turn) return
        if (this.link === link) this.packet(packet)
        else welcome?.(packet, link)
      },
      lost: (_, detail) => {
        if (this.turn !== turn) return
        if (this.link === link) this.lost(detail)
        else welcome?.(null, link)
      },
      retry() {},
    }, { namespace, ...options })
    return link
  }
  async connect(code) {
    this.stop()
    const { key } = this
    if (!code && !key) return this.set('unpaired')
    this.set(code ? 'pairing' : 'searching')
    const turn = this.turn = {}
    // The transport's peer timeout covers neither registration nor the
    // wait for welcome. Don't leave the scan button disabled indefinitely.
    this.timer = setTimeout(() => this.lost(), 25000)
    const room = code ? undefined : await roomFor(key)
    if (this.turn !== turn) return
    const link = this.link = this.join(turn, { room }, code ? {} : { key })
    try { await link.open(false, code) } catch { if (this.turn === turn) this.lost() }
  }
  // The relay sends every reading over the internet and back. Phones often
  // end up there because someone was still answering a permission prompt, so
  // keep looking for a direct path and move over without letting go.
  improve(tries = 0) {
    const { turn } = this
    this.better = setTimeout(async () => {
      const room = await roomFor(this.key)
      if (this.turn !== turn || !this.relayed) return
      const again = () => {
        if (this.trial !== link) return
        this.trial = null
        link.close()
        if (this.turn === turn) this.improve(tries + 1)
      }
      const link = this.trial = this.join(turn, { room, direct: true }, { key: this.key, better: true }, packet => {
        if (packet?.type !== 'welcome') return again()
        const old = this.link
        this.trial = null
        this.link = link
        this.heard = performance.now()
        this.events.route?.()
        // The computer has already switched. This only tidies up.
        setTimeout(() => old.close(), 400)
      })
      try { await link.open(false) } catch { again() }
    }, Math.min(30000, 1500 * 1.5 ** tries))
  }
  packet(packet) {
    this.heard = performance.now()
    if (packet.type === 'welcome' && isKey(packet.key)) {
      clearTimeout(this.timer)
      this.remember(packet.key)
      this.failures = 0
      this.set('live')
      if (this.relayed) this.improve()
    } else if (packet.type === 'refresh') this.end('refresh')
    else if (packet.type === 'replaced') this.end('replaced')
    else if (packet.type === 'denied' || packet.type === 'forget') {
      this.forget()
      this.end('unpaired', packet.type)
    } else if (this.live) this.events.packet(packet)
  }
  lost(detail) {
    this.stop()
    if (this.state === 'pairing') return this.set('unpaired', detail === 'expired' ? 'expired' : 'connection')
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
    clearTimeout(this.better)
    this.turn = null
    const { link, trial } = this
    this.link = this.trial = null
    link?.close()
    trial?.close()
  }
  // A sleeping phone can miss the moment its connection ends.
  check(now) { if (this.live && now - this.heard > 3000) this.lost() }
  send(packet) {
    if (!this.live) return
    packet.id = this.id
    if (packet.type !== 'state') packet.command = ++this.command
    this.link?.send(packet)
  }
  get relayed() { return this.link?.peers.get(0)?.route === 'relay' }
}
