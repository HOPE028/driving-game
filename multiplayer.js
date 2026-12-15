import { DirectLink, RoomLink, roomServer } from './race-link.js'
export { roomServer, inviteURL, inviteCode } from './race-link.js'

const now = () => performance.now()
const valid = (n, bound) => Number.isFinite(n) && Math.abs(n) <= bound

// Never forward arbitrary peer properties to the scene, UI or asset loader.
function player(info) {
  if (!info || typeof info.car !== 'string' || !/^[a-z0-9_-]{1,40}$/i.test(info.car) ||
      !Number.isInteger(info.paint) || info.paint < 0 || info.paint > 255) return null
  return {car:info.car, paint:info.paint, rain:!!info.rain}
}
function snapshot(data) {
  const {x,z,yaw,speed,elapsed,distance,lap,steering=0,braking,finished,invalid} = data
  if (!valid(x,5000) || !valid(z,5000) || !valid(yaw,1e5) || !valid(speed,200) ||
      !valid(elapsed,86400) || elapsed < 0 || !valid(distance,1e5) || !valid(steering,2) ||
      !Number.isInteger(lap) || lap < 1 || lap > 10000) return null
  return {x,z,yaw,speed,elapsed,distance,lap,steering,braking:!!braking,finished:!!finished,invalid:!!invalid}
}

export class Lobby {
  constructor({onStatus, onPeer, onStart, onState} = {}) {
    this.events = {onStatus, onPeer, onStart, onState}
    this.connected = false
  }
  create(info) {
    return this.open(true, '', info)
  }
  join(code, info) {
    return this.open(false, code, info)
  }
  async open(host, code, info) {
    this.close()
    this.info = player(info)
    if (!this.info) throw Error('Select a car and paint first.')
    this.host = host
    this.ready = this.theirReady = this.accepting = false
    this.epoch = 0
    this.peer = this.pending = null
    this.latency = null
    const Link = roomServer ? RoomLink : DirectLink
    const link = this.link = new Link({
      open: () => {
        if (this.link !== link) return
        this.lastSeen = now()
        this.status('connecting', 'Loading opponent…')
        this.timeout(90000, 'Opponent took too long to load. Try again.')
        link.send({type:'hello', host, info:this.info})
        this.heartbeat = setInterval(() => {
          if (now() - this.lastSeen > 20000) this.end('disconnected','Opponent stopped responding.')
          else if (host) link.send({type:'ping',time:now()})
        }, 2000)
      },
      packet: message => {
        if (this.link === link) this.receive(message,link)
      },
      lost: reason => {
        if (this.link === link) this.end('disconnected', reason)
      }
    })
    this.status('connecting', roomServer ? 'Contacting the LAN server…' : 'Finding a direct route…')
    this.timeout(15000, 'Could not open the lobby. Check the connection and try again.')
    try {
      const invitation = await link.open(host, code)
      if (this.link !== link) return ''
      if (!this.peer && !this.connected) {
        this.status('waiting', host ? 'Waiting for the second driver…' :
          roomServer ? 'Joining the room…' : 'Send your reply back to the host.')
        this.timeout(300000, 'Invite expired. Open another lobby.')
      }
      return invitation
    } catch (error) {
      if (this.link !== link) return ''
      this.end('error', error.message)
      throw error
    }
  }
  async accept(code) {
    const link = this.link
    if (roomServer || !link || !this.host || this.accepting || this.connected)
      throw Error('Open a new invite first.')
    this.accepting = true
    try {
      await link.accept(code)
    } catch (error) {
      if (this.link === link) this.accepting = false
      throw error
    }
    if (this.link === link && !this.peer) {
      this.status('connecting', 'Establishing a direct connection…')
      this.timeout(24000, 'No direct route. Retry with a fresh invite or use the LAN server.')
    }
  }
  status(phase, detail) {
    this.events.onStatus?.(phase, detail)
  }
  timeout(ms, detail) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.end('disconnected',detail), ms)
  }
  end(phase, detail) {
    const link = this.link
    if (!link) return
    this.link = null
    clearTimeout(this.timer)
    clearInterval(this.heartbeat)
    this.connected = false
    link.close()
    this.status(phase,detail)
  }
  close() {
    this.end('closed','Lobby closed.')
  }
  async loadOpponent(link) {
    try {
      await this.events.onPeer?.(this.peer)
    } catch {
      if (this.link === link) this.end('error','Could not load the other car.')
      return
    }
    if (this.link !== link) return
    this.ready = true
    link.send({type:'ready'})
    this.checkReady()
  }
  checkReady() {
    if (!this.ready || !this.theirReady || this.connected) return
    this.connected = true
    clearTimeout(this.timer)
    this.status('connected',this.host ? 'Both drivers ready.' : 'Waiting for the host to start.')
  }
  get canStart() {
    return this.connected && !this.pending && (!this.epoch || (this.finished && this.peerFinished))
  }
  start() {
    if (!this.host || !this.canStart) return false
    this.pending = {id:this.epoch+1, sent:now()}
    this.link.send({type:'prepare', id:this.pending.id})
    this.timeout(5000,'The other driver did not acknowledge the start.')
    return true
  }
  begin(deadline) {
    this.epoch = this.pending.id
    this.pending = null
    this.deadline = deadline
    this.lastSent = -Infinity
    this.finished = this.peerFinished = false
    this.sent = this.received = 0
    clearTimeout(this.timer)
    this.events.onStart?.(deadline)
  }
  receive(m, link) {
    if (!m || typeof m.type !== 'string') return
    this.lastSeen = now()
    if (m.type === 'ping' && !this.host) {
      link.send({type:'pong',time:m.time})
    } else if (m.type === 'pong' && this.host && valid(m.time,1e12)) {
      this.latency = Math.max(0,Math.round((this.lastSeen-m.time)/2))
    } else if (m.type === 'hello' && !this.peer) {
      const peer = player(m.info)
      if (!peer || m.host !== !this.host) return this.end('error','Incompatible lobby.')
      if (this.host) peer.rain = this.info.rain
      this.peer = peer
      this.loadOpponent(link)
    } else if (m.type === 'ready' && this.peer) {
      this.theirReady = true
      this.checkReady()
    } else if (this.connected) {
      // Estimate clock offset from the ready round trip. All race deadlines
      // are in local monotonic time, independent of operating system clocks.
      if (m.type === 'prepare' && !this.host && this.canStart && m.id === this.epoch+1) {
        this.pending = {id:m.id}
        link.send({type:'armed',id:m.id, time:now()})
        this.timeout(6000,'The host cancelled the start.')
      } else if (m.type === 'armed' && this.host && this.pending && this.pending.id === m.id &&
                 !this.pending.deadline && valid(m.time,1e12)) {
        const offset = m.time - (this.pending.sent+now())/2
        this.pending.deadline = now()+4000
        link.send({type:'start', id:m.id, deadline:this.pending.deadline+offset})
        this.timeout(3000,'The race start could not be confirmed.')
      } else if (m.type === 'start' && !this.host && this.pending && m.id === this.pending.id &&
                 valid(m.deadline-now(),5500) && m.deadline > now()) {
        link.send({type:'ack', id:m.id})
        this.begin(m.deadline)
      } else if (m.type === 'ack' && this.host && this.pending?.deadline && m.id === this.pending.id) {
        this.begin(this.pending.deadline)
      } else if (m.type === 'state' && m.id === this.epoch && this.epoch > 0 &&
                 !this.peerFinished && Number.isSafeInteger(m.seq) && m.seq > this.received) {
        const state = snapshot(m)
        if (!state) return
        this.received = m.seq
        this.peerFinished = state.finished
        this.events.onState?.(state)
      }
    }
  }
  send(data) {
    const time = now()
    if (!this.connected || !this.epoch || this.finished || time < this.deadline ||
        (!data.finished && time-this.lastSent < 49)) return false
    const state = snapshot(data)
    if (!state) return false
    this.lastSent = time
    this.finished = state.finished
    this.link.send({type:'state',id:this.epoch,seq:++this.sent,...state})
    return true
  }
}
