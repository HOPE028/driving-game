import {defaultLaps,maxLaps,validLaps} from './session.js'
import {trackInfo} from './tracks.js'
import {layoutFor} from './layout.js'
import {avatars, driverName, validAvatar} from './driver-profile.js'
import { DirectLink, RoomLink, roomServer } from './race-link.js'
export { roomServer, inviteURL, inviteCode } from './race-link.js'

const now = () => performance.now()
const motionInterval = 50
const valid = (n, bound) => Number.isFinite(n) && Math.abs(n) <= bound
// Older builds always ghost. Only an omitted field may default to false.
const contactMode = ({contact=false}) => contact

// Peer names are display labels, never proof of an online account. Ignore
// malformed profile fields so a legacy or anonymous driver can still race.
export function driverLabel(info) {
  const name = driverName(info.name)
  if (!name) return ''
  return validAvatar(info.avatar) ? avatars[info.avatar] + ' ' + name : name
}

// Never forward arbitrary peer properties to the scene, UI or asset loader.
function player(info) {
  if (!info || typeof info.car !== 'string' || !/^[a-z0-9_-]{1,40}$/i.test(info.car) ||
      !Number.isInteger(info.paint) || info.paint < 0 || info.paint > 255) return null
  const safe = {car:info.car, paint:info.paint, rain:!!info.rain}
  const name = driverName(info.name)
  if (name) {
    safe.name = name
    if (validAvatar(info.avatar)) safe.avatar = info.avatar
  }
  return safe
}
function snapshot(data, laps, lapLength) {
  const {x,z,yaw,speed,elapsed,distance,lap,steering=0,braking,finished,invalid} = data
  if (!valid(x,5000) || !valid(z,5000) || !valid(yaw,1e5) || !valid(speed,200) ||
      !valid(elapsed,86400) || elapsed < 0 || !valid(distance,maxLaps*lapLength) || !valid(steering,2) ||
      !validLaps(lap) || lap > laps || distance > lap*lapLength ||
      (finished && (lap !== laps || distance !== laps*lapLength))) return null
  const state={x,z,yaw,speed,elapsed,distance,lap,steering,braking:!!braking,finished:!!finished,invalid:!!invalid}
  // All three are optional together for races with the previous build.
  const {vx,vz,yawRate}=data
  if (vx!==undefined || vz!==undefined || yawRate!==undefined) {
    if (!valid(vx,200) || !valid(vz,200) || !valid(yawRate,20) ||
        Math.abs(Math.hypot(vx,vz)-speed)>.1) return null
    state.vx=vx
    state.vz=vz
    state.yawRate=yawRate
  }
  return state
}

const guestSeat = seat => seat === 1 || seat === 2

// Seat 0 hosts. Each guest needs only one working route to the host, who
// forwards the other guest's validated samples and coordinates the start.
export class Lobby {
  constructor(events = {}) {
    this.events = events
    this.connected = false
    this.laps = defaultLaps
    this.contact = false
    this.players = new Map()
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
    this.track = host ? (info.track??'tsukuba') : null
    if (host && !trackInfo(this.track)) throw Error('Unknown circuit.')
    const laps = info.laps === undefined ? defaultLaps : info.laps
    if (host && !validLaps(laps)) throw Error(`Choose between 1 and ${maxLaps} laps.`)
    const contact = contactMode(info)
    if (host && typeof contact !== 'boolean') throw Error('Choose whether to allow vehicle contact.')
    this.laps = host ? laps : null
    this.contact = host ? contact : null
    this.host = host
    this.seat = host ? 0 : null
    this.players = new Map(host ? [[0,this.info]] : [])
    this.loads = new Map()
    this.ready = new Set()
    this.lastSeen = new Map()
    this.revision = this.epoch = 0
    this.pending = null
    this.finished = false
    this.results = new Set()
    this.received = new Map()
    const Link = roomServer ? RoomLink : DirectLink
    const link = this.link = new Link({
      open: seat => {
        if (this.link !== link) return
        if (host && (this.pending || this.epoch)) return link.drop(seat)
        this.lastSeen.set(seat,now())
        this.connected = false
        this.status('connecting','Loading cars…')
        this.timeout(90000,'A driver took too long to load. Try again.')
        if (!host) link.send({type:'hello',info:this.info})
        this.heartbeat ??= setInterval(() => this.checkConnections(),2000)
      },
      retry: () => {
        if (this.link === link) this.status('connecting','Trying an encrypted relay…')
      },
      packet: (message,seat) => {
        if (this.link === link) this.receive(message,seat)
      },
      left: seat => {
        if (this.link === link && host && this.lastSeen.has(seat)) this.leave(seat)
      },
      lost: reason => {
        if (this.link === link) this.end('disconnected',reason)
      }
    })
    this.status('connecting',host ? 'Creating lobby…' : 'Joining lobby…')
    this.timeout(15000,'Could not open the lobby. Check the connection and try again.')
    try {
      const invitation = await link.open(host,code)
      if (this.link !== link) return ''
      if (!this.lastSeen.size) this.waitForDrivers()
      return invitation
    } catch (error) {
      if (this.link !== link) return ''
      this.end('error',error.message)
      throw error
    }
  }
  waitForDrivers() {
    this.status('waiting',this.host ? 'Waiting for friends…' : 'Joining lobby…')
    if (this.host) this.timeout(300000,'Code expired. Create another lobby.')
    else this.timeout(18000,'Could not join. Check the code and the connection, then try again.')
  }
  checkConnections() {
    for (const [seat,last] of this.lastSeen) {
      if (now()-last>20000) {
        if (!this.host) return this.end('disconnected','The host stopped responding.')
        this.link.drop(seat)
      } else if (this.host) this.link.send({type:'ping'},seat)
    }
  }
  status(phase,detail) {
    this.events.onStatus?.(phase,detail)
  }
  timeout(ms,detail) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.end('disconnected',detail),ms)
  }
  end(phase,detail) {
    const link = this.link
    if (!link) return
    this.link = null
    clearTimeout(this.timer)
    clearInterval(this.heartbeat)
    this.heartbeat = null
    this.connected = false
    this.players.clear()
    this.loads.clear()
    this.trackLoad = null
    this.lastSeen.clear()
    link.close()
    this.status(phase,detail)
  }
  close() {
    this.end('closed','Lobby closed.')
  }

  get settings() {
    return {laps:this.laps,contact:this.contact}
  }
  setLaps(laps) {
    return this.setSettings(laps,this.contact)
  }
  setContact(contact) {
    return this.setSettings(this.laps,contact)
  }
  setSettings(laps,contact) {
    if (!this.link || !this.host || this.pending || this.epoch ||
        !validLaps(laps) || typeof contact !== 'boolean') return false
    if (laps === this.laps && contact === this.contact) return true
    this.laps = laps
    this.contact = contact
    if (this.players.size > 1) this.announce()
    return true
  }

  // A new driver or a settings change invalidates all prior acknowledgements.
  // Only the latest roster can make the grid ready, even during rapid edits.
  announce() {
    this.revision++
    this.ready.clear()
    this.connected = false
    if (!this.lastSeen.size) return this.waitForDrivers()
    const players = Array.from(this.players, ([seat,info]) => ({seat,...info}))
    for (const seat of this.players.keys()) {
      if (seat) this.link.send({type:'roster',revision:this.revision,seat,players,track:this.track,...this.settings},seat)
    }
    this.loadCars()
  }
  acceptRoster(m) {
    if (!Number.isSafeInteger(m.revision) || m.revision<=this.revision || !guestSeat(m.seat) ||
        (this.seat!==null && this.seat!==m.seat) || !Array.isArray(m.players) ||
        m.players.length<2 || m.players.length>3) return
    const contact = contactMode(m)
    if (!trackInfo(m.track) || (this.track && m.track!==this.track) ||
        !validLaps(m.laps) || typeof contact !== 'boolean') return
    const roster = new Map()
    for (const item of m.players) {
      const info = player(item)
      if (!info || this.events.validCar?.(info)===false || (item.seat!==0 && !guestSeat(item.seat)) || roster.has(item.seat)) return
      roster.set(item.seat,info)
    }
    if (!roster.has(0) || !roster.has(m.seat)) return
    const own = roster.get(m.seat)
    if (own.car!==this.info.car || own.paint!==this.info.paint) return
    // An older host may omit our profile. A hostile one may try to rename us.
    roster.set(m.seat,{...this.info,rain:own.rain})
    this.track = m.track
    this.laps = m.laps
    this.contact = contact
    this.seat = m.seat
    this.revision = m.revision
    this.connected = false
    for (const [seat,old] of this.players) {
      const next = roster.get(seat)
      if (seat!==this.seat && (!next || next.car!==old.car || next.paint!==old.paint)) this.remove(seat)
    }
    this.players = roster
    this.loadCars()
  }
  async loadCars() {
    const {link,revision} = this
    const loading = this.loads.size < this.players.size - 1
    this.status('connecting',loading ? 'Loading track and cars…' : 'Updating lobby…')
    this.timeout(90000,'A driver took too long to load. Try again.')
    try {
      // Settings edits reuse loaded cars and pending promises without touching the scene.
      this.trackLoad ??= Promise.resolve(this.events.onTrack?.(this.track))
      for (const [seat,info] of this.players) {
        if (seat===this.seat || this.loads.has(seat)) continue
        this.loads.set(seat,Promise.resolve(this.events.onPeer?.(info,seat)))
      }
      await Promise.all([this.trackLoad,...this.loads.values()])
    } catch {
      if (this.link===link && this.revision===revision) this.end('error','Could not load the track or a rival car.')
      return
    }
    if (this.link!==link || this.revision!==revision) return
    if (!this.host) return link.send({type:'ready',revision,...this.settings})
    this.ready.add(0)
    this.checkReady()
  }
  checkReady() {
    if (this.connected || this.players.size<2 || this.lastSeen.size+1!==this.players.size ||
        this.ready.size!==this.players.size) return
    this.link.send({type:'ready',revision:this.revision,...this.settings})
    this.readyToStart()
  }
  readyToStart() {
    this.connected = true
    clearTimeout(this.timer)
    this.status('connected',!this.host ? 'Waiting for the host to start.' :
      this.players.size===3 ? 'All three drivers are ready.' : 'Start now or invite one more driver.')
  }
  remove(seat) {
    this.loads.delete(seat)
    if (this.players.delete(seat)) this.events.onRemove?.(seat)
  }
  leave(seat) {
    this.lastSeen.delete(seat)
    // Once start packets have gone out, guests already know the grid.
    // Keep the same lanes locally, then mark the departing driver DNF.
    if (this.host && this.pending?.deadline && this.lastSeen.size) {
      this.pending.departed = seat
      this.link.send({type:'left',seat})
      return this.checkStart()
    }
    this.remove(seat)
    if (!this.epoch && !this.pending) {
      if (this.host) this.announce()
      return
    }
    if (this.players.size<2 || (this.host && !this.lastSeen.size)) return this.end('disconnected','The other drivers left.')
    if (this.host) {
      this.link.send({type:'left',seat})
      if (this.pending) this.checkStart()
    }
  }

  get peerFinished() {
    for (const seat of this.players.keys()) {
      if (seat!==this.seat && !this.results.has(seat)) return false
    }
    return true
  }
  get canStart() {
    return this.connected && this.players.size>=2 && !this.pending &&
      (!this.epoch || (this.finished && this.peerFinished))
  }
  start() {
    if (!this.host || !this.canStart) return false
    if (!this.epoch) this.link.lock()
    this.pending = {id:this.epoch+1,sent:now(),offsets:new Map(),acks:new Set()}
    this.link.send({type:'prepare',id:this.pending.id,...this.settings})
    this.timeout(5000,'A driver did not acknowledge the start.')
    return true
  }
  checkStart() {
    const round = this.pending
    if (!round.deadline) {
      for (const seat of this.lastSeen.keys()) if (!round.offsets.has(seat)) return
      // One common deadline, translated to each browser's monotonic clock.
      round.deadline = now()+4000
      for (const seat of this.lastSeen.keys()) {
        this.link.send({type:'start',id:round.id,...this.settings,deadline:round.deadline+round.offsets.get(seat)},seat)
      }
      this.timeout(3000,'The race start could not be confirmed.')
    } else {
      for (const seat of this.lastSeen.keys()) if (!round.acks.has(seat)) return
      this.begin(round.deadline)
      if (round.departed) this.remove(round.departed)
    }
  }
  begin(deadline) {
    this.lapLength = layoutFor(this.track).length
    this.epoch = this.pending.id
    this.pending = null
    this.deadline = deadline
    this.lastSent = -Infinity
    this.nextMotion = -Infinity
    this.finished = false
    this.results.clear()
    this.received.clear()
    this.sent = 0
    clearTimeout(this.timer)
    this.events.onStart?.(deadline,this.laps)
  }
  receive(m,source) {
    if (!m || typeof m.type!=='string' || !this.lastSeen.has(source)) return
    this.lastSeen.set(source,now())
    const link = this.link
    if (!this.host && m.type==='ping') return link.send({type:'pong'})
    if (this.host && !this.epoch && !this.pending && m.type==='hello' && !this.players.has(source)) {
      const peer = player(m.info)
      if (!peer || this.events.validCar?.(peer)===false) return link.drop(source)
      peer.rain = this.info.rain
      this.players.set(source,peer)
      return this.announce()
    }
    if (!this.host && !this.epoch && !this.pending && m.type==='roster') return this.acceptRoster(m)
    const sameContact = contactMode(m)===this.contact
    if (m.type==='ready' && !this.connected && m.revision===this.revision && m.laps===this.laps && this.players.has(source)) {
      if (!sameContact) {
        if (this.host && m.contact===undefined) {
          this.status('connecting','A driver needs to refresh to use contact. Turn contact off to race now.')
        }
        return
      }
      if (!this.host) return this.readyToStart()
      this.ready.add(source)
      return this.checkReady()
    }
    if (!this.connected) return
    const round = this.pending
    if (m.type==='left' && !this.host && guestSeat(m.seat) && m.seat!==this.seat && this.players.has(m.seat)) {
      this.leave(m.seat)
    } else if (m.type==='prepare' && !this.host && this.canStart && m.id===this.epoch+1 && m.laps===this.laps && sameContact) {
      this.pending = {id:m.id}
      link.send({type:'armed',id:m.id,time:now(),contact:this.contact})
      this.timeout(6000,'The host cancelled the start.')
    } else if (m.type==='armed' && this.host && round && round.id===m.id && sameContact && !round.deadline &&
               !round.offsets.has(source) && valid(m.time,1e12)) {
      round.offsets.set(source,m.time-(round.sent+now())/2)
      this.checkStart()
    } else if (m.type==='start' && !this.host && round && m.id===round.id && m.laps===this.laps && sameContact &&
               valid(m.deadline-now(),5500) && m.deadline>now()) {
      link.send({type:'ack',id:m.id,contact:this.contact})
      this.begin(m.deadline)
    } else if (m.type==='ack' && this.host && round?.deadline && m.id===round.id && sameContact) {
      round.acks.add(source)
      this.checkStart()
    } else if (m.type==='state' && m.id===this.epoch && this.epoch>0) {
      // Trust the incoming transport seat only. A guest cannot move another
      // car or finish for another player by changing its packet's seat.
      const seat = this.host ? source : m.seat
      if (seat===this.seat || !this.players.has(seat) || this.results.has(seat) ||
          !Number.isSafeInteger(m.seq) || m.seq<=(this.received.get(seat)??0)) return
      const state = snapshot(m,this.laps,this.lapLength)
      if (!state) return
      this.received.set(seat,m.seq)
      if (state.finished) this.results.add(seat)
      if (this.host && this.players.size>2) {
        for (const to of this.lastSeen.keys()) {
          if (to!==seat) link.send({type:'state',id:this.epoch,seat,seq:m.seq,...state},to)
        }
      }
      this.events.onState?.(state,seat)
    }
  }
  send(data) {
    const time = now()
    if (!this.connected || !this.epoch || this.finished || time<this.deadline ||
        (!data.finished && (time<this.nextMotion-1 || time-this.lastSent<motionInterval/4))) return false
    const state = snapshot(data,this.laps,this.lapLength)
    if (!state) return false
    // Keep the 20 Hz clock independent of the render cadence. At 30 FPS,
    // waiting 50 ms from each actual send would only produce 15 updates/s.
    // A short frame after a long one can already be due. Keep the next
    // deadline at or after this send, even when more than one tick was
    // missed. Alternating long and short frames can put good updates
    // more than 100 ms apart. Restart with a full interval at the same
    // 250 ms threshold where Race stops catching up the simulation.
    // The check above leaves at least a quarter period between updates
    // and allows 1 ms of timer rounding at a deadline.
    this.nextMotion = time-this.lastSent>=250
      ? time+motionInterval : Math.max(time,this.nextMotion+motionInterval)
    this.lastSent = time
    this.finished = state.finished
    this.link.send({type:'state',id:this.epoch,seat:this.seat,seq:++this.sent,...state})
    return true
  }
}
