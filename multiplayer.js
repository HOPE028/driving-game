import {defaultLaps,maxLaps,validLaps} from './session.js'
import {trackInfo,quickRules} from './tracks.js'
import {CARS} from './cars.js'
import {finishes} from './finishes.js'
import {layoutFor} from './layout.js'
import {avatars, driverName, validAvatar} from './driver-profile.js'
import { DirectLink, RoomLink, roomServer } from './race-link.js'
export { roomServer, inviteURL, inviteCode } from './race-link.js'

const now = () => performance.now()
const motionInterval = 50
const queueTimeout = 300000
const queueExpired = 'No opponent found in five minutes. Join again to keep searching.'
const valid = (n, bound) => Number.isFinite(n) && Math.abs(n) <= bound
// Older builds omit the rules they do not support. Only an omitted
// field may default to false, so a malformed value cannot confirm a start.
const contactMode = ({contact=false}) => contact
const crashMode = ({crashSimulator=false}) => crashSimulator

// Peer names are display labels, never proof of an online account. Ignore
// malformed profile fields so a legacy or anonymous driver can still race.
export function driverLabel(info) {
  const name = driverName(info.name)
  if (!name) return ''
  return validAvatar(info.avatar) ? avatars[info.avatar] + ' ' + name : name
}

// Never forward arbitrary peer properties to the scene, UI or asset loader.
function player(info, anonymous=false) {
  if (!info || !CARS.some(c=>c.id===info.car) || !Number.isInteger(info.paint) || !finishes[info.paint]) return null
  const safe = {car:info.car, paint:info.paint, rain:!!info.rain}
  if (anonymous) return safe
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
  if (data.reversing===true) state.reversing=true
  // The cumulative counter survives lost motion packets after a repair.
  if (Number.isSafeInteger(data.repairs) && data.repairs>0) state.repairs=data.repairs
  // All three are optional together for races with the previous build.
  const {vx,vz,yawRate}=data
  if (vx!==undefined || vz!==undefined || yawRate!==undefined) {
    if (!valid(vx,200) || !valid(vz,200) || !valid(yawRate,20) ||
        Math.abs(Math.hypot(vx,vz)-speed)>.1) return null
    state.vx=vx
    state.vz=vz
    state.yawRate=yawRate
  }
  // Optional road-relative crash pose. Never accept a remote world height,
  // mass or contact result. A bad extension cannot invalidate a finish.
  const {crash}=data
  if (crash!==undefined) {
    if (Array.isArray(crash) && crash.length===6 && valid(crash[0],250) && crash[0]>=0 &&
        valid(crash[1],Math.PI) && valid(crash[2],Math.PI) && valid(crash[3],80) &&
        valid(crash[4],10) && valid(crash[5],17)) state.crash=crash.slice()
    else if (!finished) return null
  }
  return state
}

const guestSeat = seat => seat === 1 || seat === 2
const sameCar = (a,b) => a?.car===b.car && a.paint===b.paint
const load = async (fn,...args) => fn?.(...args)

// Seat 0 hosts. Each guest needs only one working route to the host, who
// forwards the other guest's validated samples and coordinates the start.
export class Lobby {
  constructor(events = {}) {
    this.events = events
    this.connected = false
    this.laps = defaultLaps
    this.contact = false
    this.crashSimulator = false
    this.players = new Map()
  }
  create(info) {
    return this.open(true, '', info)
  }
  join(code, info) {
    return this.open(false, code, info)
  }
  findMatch({car,paint}) {
    return this.open(false,'',{car,paint,...quickRules},true)
  }
  async open(host, code, info, quick=false) {
    this.close()
    this.quick = quick
    if (quick) this.searchUntil = now()+queueTimeout
    this.info = player(info,quick)
    if (!this.info) throw Error('Select a car and paint first.')
    this.track = host || quick ? (info.track??'tsukuba') : null
    if (host && !trackInfo(this.track)) throw Error('Unknown circuit.')
    const laps = info.laps === undefined ? defaultLaps : info.laps
    if (host && !validLaps(laps)) throw Error(`Choose between 1 and ${maxLaps} laps.`)
    const contact = contactMode(info)
    if (host && typeof contact !== 'boolean') throw Error('Choose whether to allow vehicle contact.')
    const crashSimulator = crashMode(info)
    if (host && typeof crashSimulator !== 'boolean') throw Error('Choose whether to use Crash simulator.')
    this.laps = host || quick ? laps : null
    this.contact = host || quick ? contact : null
    this.crashSimulator = host || quick ? crashSimulator : null
    this.host = host
    this.seat = host ? 0 : null
    this.players = new Map(host ? [[0,this.info]] : [])
    this.localCar = this.info
    this.loadFailed = false
    this.editable = host
    this.legacy = new Set()
    this.noCrashSupport = new Set()
    this.accepted = new Map()
    this.editId = 0
    this.request = this.queued = null
    this.loads = new Map()
    this.ready = new Set()
    this.lastSeen = new Map()
    this.lastCheck = now()
    this.revision = this.epoch = 0
    this.pending = null
    this.inviting = true
    this.inRace = false
    this.returned = new Set()
    this.finished = false
    this.results = new Set()
    this.received = new Map()
    return this.connect(code)
  }
  async connect(code,attempt=0) {
    const {quick} = this
    const Link = roomServer ? RoomLink : DirectLink
    const link = this.link = new Link({
      role: host => {
        if (this.link !== link) return
        this.host = host
        this.seat = host ? 0 : null
        this.players = new Map(host ? [[0,this.info]] : [])
      },
      open: seat => {
        if (this.link !== link) return
        if (this.host && (this.pending || this.inRace || quick && seat!==1)) return link.drop(seat)
        this.lastSeen.set(seat,now())
        this.connected = false
        this.status('connecting',quick ? 'Match found. Loading cars…' : 'Loading cars…')
        this.timeout(90000,'A driver took too long to load. Try again.')
        if (!this.host) link.send({type:'hello',info:this.info,edits:!quick})
        this.heartbeat ??= setInterval(() => this.checkConnections(),2000)
      },
      retry: () => {
        if (this.link === link && !quick) this.status('connecting','Trying an encrypted relay…')
      },
      invitation: available => {
        if (this.link !== link) return
        this.inviting = available
        this.events.onInvitation?.()
      },
      packet: (message,seat) => {
        if (this.link === link) this.receive(message,seat)
      },
      left: seat => {
        if (this.link === link && this.host && this.lastSeen.has(seat)) this.leave(seat)
      },
      lost: (reason,kind) => {
        if (this.link !== link) return
        // More than one driver may see an occupied slot before the pair
        // releases it. Compete for the next slot after a staggered delay.
        if (quick && !this.lastSeen.size && ['full','racing','expired'].includes(kind)) {
          if (attempt>=6) return this.end('disconnected','The queue is busy. Please try again.')
          link.close()
          clearTimeout(this.timer)
          this.timer = setTimeout(()=>this.connect('',attempt+1).catch(()=>{}),
            (400 + Math.random()*600)*Math.min(4,attempt+1))
          return
        }
        this.end('disconnected',quick && this.inRace ? 'Your opponent disconnected.' : reason)
      }
    })
    if (quick) this.status('searching',attempt ? 'Finding an opponent…' : 'Joining the queue…')
    else this.status('connecting',this.host ? 'Creating lobby…' : 'Joining lobby…')
    this.timeout(15000,quick ? 'Could not reach matchmaking. Check your connection and retry.' :
      'Could not open the lobby. Check the connection and try again.')
    try {
      const invitation = await (quick ? link.match() : link.open(this.host,code))
      if (this.link !== link || link.closed) return ''
      if (!this.lastSeen.size) this.waitForDrivers()
      return invitation
    } catch (error) {
      if (this.link !== link) return ''
      this.end('error',error.message)
      throw error
    }
  }
  waitForDrivers() {
    if (this.quick) {
      this.status('searching','Finding an opponent…')
      if (this.host) this.timeout(Math.max(0,this.searchUntil-now()),queueExpired)
      else this.timeout(18000,'Could not connect to your opponent. Join again to retry.')
      return
    }
    this.status('waiting',this.host ? 'Waiting for friends…' : 'Joining lobby…')
    if (this.host) this.timeout(300000,'Code expired. Create another lobby.')
    else this.timeout(18000,'Could not join. Check the code and the connection, then try again.')
  }
  checkConnections() {
    const time = now()
    // A blocked main thread delays our own heartbeat too. Give queued
    // pings and replies a chance to run before dropping any seats.
    const stalled = time-this.lastCheck>10000
    this.lastCheck = time
    for (const [seat,last] of this.lastSeen) {
      if (!stalled && time-last>20000) {
        if (!this.host) return this.end('disconnected',this.quick ? 'Your opponent stopped responding.' : 'The host stopped responding.')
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
    this.pending = null
    this.inRace = false
    this.returned.clear()
    this.players.clear()
    this.loads.clear()
    this.trackLoad = this.carLoad = this.request = this.queued = null
    this.loadFailed = false
    this.lastSeen.clear()
    link.close()
    this.status(phase,detail)
  }
  close() {
    this.end('closed','Lobby closed.')
  }

  get settings() {
    return {laps:this.laps,contact:this.contact,crashSimulator:this.crashSimulator}
  }
  get canEditCar() {
    return !this.quick && !!this.link && this.editable && !this.pending && !this.inRace && this.players.has(this.seat)
  }
  get canEditRules() {
    return this.canEditCar && this.host
  }
  get canEditTrack() {
    // Previous clients accept new rival cars but reject changes of circuit.
    return this.canEditRules && !this.legacy.size
  }
  get selection() {
    return this.queued ?? this.request ?? this.info
  }
  setTrack(track,rain=this.info?.rain) {
    if (!this.canEditRules || !trackInfo(track) || typeof rain!=='boolean' ||
        (track!==this.track && !this.canEditTrack)) return false
    if (track===this.track && rain===this.info.rain) return true
    if (track!==this.track) this.trackLoad = null
    this.track = track
    for (const [seat,driver] of this.players) this.players.set(seat,{...driver,rain})
    this.info = this.players.get(0)
    this.announce()
    return true
  }
  setRain(rain) {
    return typeof rain==='boolean' && this.setTrack(this.track,rain)
  }
  setCar(car,paint) {
    if (!this.canEditCar) return false
    const info = player({...this.info,car,paint})
    if (!info || this.events.validCar?.(info)===false) return false
    if (sameCar(this.selection,info)) return true
    if (!this.host) return this.requestEdit(info)
    this.info = info
    this.players.set(0,info)
    this.announce()
    return true
  }
  reloadTrack() {
    if (!this.canEditCar) return false
    if (!this.host) return this.requestEdit(this.selection,true)
    this.trackLoad = null
    this.announce()
    return true
  }
  // Only one guest request is in flight. A later selection supersedes the
  // queued one. Nothing changes locally until the host confirms the choice.
  requestEdit({car,paint},reload=false) {
    const edit = {car,paint,reload:reload || !!this.queued?.reload}
    if (this.request) this.queued = edit
    else {
      this.connected = false
      this.request = {...edit,id:++this.editId}
      this.link.send({type:'edit',epoch:this.epoch,id:this.request.id,car,paint})
    }
    if (this.link) this.status('connecting','Updating lobby…')
    return true
  }
  acceptEdit(m,seat) {
    if (!this.canEditRules || !this.players.has(seat) || this.legacy.has(seat) ||
        m.epoch!==this.epoch || !Number.isSafeInteger(m.id) || m.id<=(this.accepted.get(seat)??0)) return
    const old = this.players.get(seat)
    const info = player({...old,car:m.car,paint:m.paint})
    if (!info || this.events.validCar?.(info)===false) return
    this.accepted.set(seat,m.id)
    if (!sameCar(old,info)) {
      if (old.car===info.car) this.loads.delete(seat)
      else this.unload(seat)
      this.players.set(seat,info)
    }
    this.announce()
  }
  setLaps(laps) {
    return this.setSettings(laps,this.contact)
  }
  setContact(contact) {
    return this.setSettings(this.laps,contact)
  }
  get canEditRematch() {
    return this.host && this.inRace && this.canStart && !this.noCrashSupport.size
  }
  setCrashSimulator(enabled) {
    if (typeof enabled !== 'boolean' || !(this.canEditRules || this.canEditRematch)) return false
    if (enabled===this.crashSimulator) return true
    this.crashSimulator = enabled
    if (this.inRace) {
      // A roster would take everyone off the results screen. Send the
      // next rule on the ordered channel ahead of the normal start handshake.
      this.link.send({type:'rematchRule',id:this.epoch,revision:++this.revision,crashSimulator:enabled})
    } else if (this.players.size>1) this.announce()
    return true
  }
  setSettings(laps,contact) {
    if (!this.canEditRules ||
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
    const revision = ++this.revision
    this.ready.clear()
    this.connected = false
    const players = Array.from(this.players, ([seat,info]) => ({seat,...info}))
    for (const seat of this.players.keys()) {
      if (seat) this.link.send({type:'roster',revision,epoch:this.epoch,seat,players,
        edits:!this.quick,accepted:this.accepted.get(seat)??0,track:this.track,...this.settings},seat)
      // A failed send can remove the seat and publish a new roster.
      if (revision!==this.revision || !this.link) return
    }
    this.loadCars()
  }
  acceptRoster(m) {
    if (!Number.isSafeInteger(m.revision) || m.revision<=this.revision || !guestSeat(m.seat) ||
        !Number.isSafeInteger(m.epoch) || m.epoch<this.epoch ||
        (this.seat!==null && this.seat!==m.seat) || !Array.isArray(m.players) ||
        m.players.length<2 || m.players.length>3) return
    const contact = contactMode(m), crashSimulator = crashMode(m)
    if (this.quick && (this.revision || m.revision!==1 || m.epoch!==0 || m.seat!==1 || m.players.length!==2 ||
        m.track!==quickRules.track || m.laps!==quickRules.laps || contact!==quickRules.contact ||
        crashSimulator!==quickRules.crashSimulator)) return
    if (!trackInfo(m.track) ||
        !validLaps(m.laps) || typeof contact !== 'boolean' || typeof crashSimulator !== 'boolean') return
    const roster = new Map()
    for (const item of m.players) {
      const info = player(item,this.quick)
      if (!info || this.events.validCar?.(info)===false || (item.seat!==0 && !guestSeat(item.seat)) || roster.has(item.seat)) return
      if (this.quick && info.rain!==quickRules.rain) return
      roster.set(item.seat,info)
    }
    if (!roster.has(0) || !roster.has(m.seat)) return
    const own = roster.get(m.seat)
    const confirmed = this.request && m.accepted===this.request.id && m.epoch===this.epoch
    if (!sameCar(confirmed ? this.request : this.info,own)) return
    if (this.track!==m.track || (confirmed && this.request.reload)) this.trackLoad = null
    this.editable = m.edits===true
    if (confirmed) this.request = null
    // The host may have started synchronizing just as we clicked. Reissue
    // the latest choice after that countdown has been cancelled.
    if (this.request && m.epoch!==this.epoch) {
      this.queued = {...this.selection,reload:this.request.reload || !!this.queued?.reload}
      this.request = null
    }
    // An older host may omit our profile. A hostile one may try to rename us.
    this.info = {...this.info,car:own.car,paint:own.paint,rain:roster.get(0).rain}
    roster.set(m.seat,this.info)
    this.track = m.track
    this.laps = m.laps
    this.contact = contact
    this.crashSimulator = crashSimulator
    this.seat = m.seat
    this.revision = m.revision
    this.resetRound(m.epoch)
    for (const [seat,old] of this.players) {
      const next = roster.get(seat)
      if (seat===this.seat) continue
      if (!next || next.car!==old.car) this.remove(seat)
      else if (next.paint!==old.paint) this.loads.delete(seat)
    }
    this.players = roster
    if (this.request) return
    if (this.queued) {
      const next = this.queued
      this.queued = null
      return this.requestEdit(next,next.reload)
    }
    this.loadCars()
  }
  async loadCars() {
    const {link,revision} = this
    const loading = !this.trackLoad || !sameCar(this.localCar,this.info) || this.loads.size < this.players.size - 1
    this.loadFailed = false
    this.status('connecting',loading ? 'Loading track and cars…' : 'Updating lobby…')
    // Friends may wait for a retry. In a public match, keep the loading
    // deadline even if an unready rival continues sending heartbeats.
    if (!this.quick) clearTimeout(this.timer)
    this.trackLoad ??= load(this.events.onTrack,this.track)
    if (!sameCar(this.localCar,this.info)) {
      this.localCar = this.info
      this.carLoad = load(this.events.onCar,this.info)
    }
    for (const [seat,info] of this.players) {
      if (seat===this.seat || this.loads.has(seat)) continue
      this.loads.set(seat,load(this.events.onPeer,info,seat))
    }
    const seats = [...this.loads.keys()]
    const [track,local,...peers] = await Promise.allSettled([this.trackLoad,this.carLoad,...this.loads.values()])
    if (this.link!==link || this.revision!==revision) return
    if (track.status==='rejected') this.trackLoad = null
    if (local.status==='rejected') this.localCar = null
    peers.forEach((result,i) => {
      if (result.status==='rejected') this.unload(seats[i])
    })
    if (!this.trackLoad || !this.localCar || seats.length!==this.loads.size) {
      this.loadFailed = true
      return this.status('connecting',this.quick ? 'Loading failed. Retry or leave the match.' :
        'Could not load the track or a car. Retry or change your selection.')
    }
    this.ready.add(this.seat)
    if (this.quick) this.status('connecting','Waiting for your opponent to load…')
    if (!this.host) return link.send({type:'ready',revision,...this.settings})
    if (!this.lastSeen.size) return this.waitForDrivers()
    this.checkReady()
  }
  retryLoad() {
    if (!this.link || !this.loadFailed) return false
    this.loadCars()
    return true
  }
  checkReady() {
    if (this.connected || this.players.size<2 || this.lastSeen.size+1!==this.players.size ||
        this.ready.size!==this.players.size) return
    const {revision} = this
    this.link.send({type:'ready',revision,...this.settings})
    if (revision===this.revision && this.link) this.readyToStart()
  }
  readyToStart() {
    this.connected = true
    clearTimeout(this.timer)
    if (this.quick) {
      this.status('connecting','Synchronizing the start…')
      if (this.host) this.start()
      else this.timeout(10000,'Could not synchronize the start. Try another match.')
      return
    }
    this.status('connected',!this.host ? 'Waiting for the host to start.' :
      this.players.size===3 ? 'All three drivers are ready.' : 'Start now or invite one more driver.')
  }
  unload(seat) {
    this.loads.delete(seat)
    this.events.onRemove?.(seat)
  }
  remove(seat) {
    this.returned.delete(seat)
    this.legacy.delete(seat)
    this.noCrashSupport.delete(seat)
    this.accepted.delete(seat)
    if (this.players.delete(seat)) this.unload(seat)
  }
  kick(seat) {
    if (this.quick || !this.host || this.inRace || this.pending || !guestSeat(seat) || !this.players.has(seat)) return false
    this.link.send({type:'removed'},seat)
    this.link.drop(seat)
    return true
  }
  leave(seat) {
    if (this.quick) return this.end('disconnected','Your opponent disconnected.')
    this.lastSeen.delete(seat)
    // Once start packets have gone out, guests already know the grid.
    // Keep the same lanes locally, then mark the departing driver DNF.
    if (this.host && this.pending?.deadline && this.lastSeen.size) {
      this.pending.departed = seat
      this.link.send({type:'left',seat})
      return this.checkStart()
    }
    this.remove(seat)
    if (!this.inRace && !this.pending) {
      if (this.host) this.announce()
      return
    }
    if (this.host) {
      if (!this.lastSeen.size) {
        // A guest can leave the lobby after retiring. That must not pull
        // the host off the track or take away a result they are reading.
        if (this.pending || this.returned.has(0)) return this.endRace()
        this.connected = false
        return
      }
      this.link.send({type:'left',seat})
      if (this.pending) return this.checkStart()
    }
    this.checkReturns()
  }

  // A driver's place in the lobby outlives their place on the track.
  // A waiting host still forwards packets between the other two drivers.
  returnToLobby() {
    if (this.quick || !this.inRace || this.pending || this.returned.has(this.seat)) return false
    if (!this.host) this.link.send({type:'back',id:this.epoch})
    this.markReturned(this.seat)
    return true
  }
  markReturned(seat) {
    if (!this.players.has(seat) || this.returned.has(seat)) return
    this.returned.add(seat)
    if (this.host) this.link.send({type:'back',seat,id:this.epoch})
    if (seat===this.seat) this.events.onReturn?.()
    else this.events.onWithdraw?.(seat)
    this.checkReturns()
  }
  checkReturns() {
    const remaining = this.players.size-this.returned.size
    if (this.host && !remaining) return this.endRace()
    if (this.returned.has(this.seat)) {
      this.status('racing',remaining ? remaining+(remaining===1?' driver is':' drivers are')+' still on track.' : 'Returning to lobby…')
    }
  }
  // A fresh roster ends the round for everyone, including guests who
  // had already received a countdown when a start was cancelled.
  endRace() {
    if (!this.host || (!this.inRace && !this.pending)) return false
    if (this.quick) {
      if (this.pending) this.end('disconnected','Could not synchronize the start. Try another match.')
      return false
    }
    if (this.pending?.departed) this.remove(this.pending.departed)
    this.resetRound(this.pending?.id ?? this.epoch)
    this.link.unlock()
    this.announce()
    return true
  }
  resetRound(epoch) {
    const onTrack = this.inRace && !this.returned.has(this.seat)
    this.epoch = epoch
    this.connected = this.inRace = this.finished = false
    this.pending = null
    this.returned.clear()
    this.results.clear()
    this.received.clear()
    if (onTrack) this.events.onReturn?.()
  }

  get peerFinished() {
    for (const seat of this.players.keys()) {
      if (seat!==this.seat && !this.results.has(seat)) return false
    }
    return true
  }
  get canStart() {
    return this.connected && this.players.size>=2 && !this.pending &&
      (!this.inRace || (!this.quick && !this.returned.size && this.finished && this.peerFinished))
  }
  start() {
    if (!this.host || !this.canStart) return false
    if (!this.inRace) this.link.lock()
    this.pending = {id:this.epoch+1,sent:now(),offsets:new Map(),acks:new Set()}
    this.timer = setTimeout(() => this.endRace(),5000)
    this.link.send({type:'prepare',id:this.pending.id,...this.settings})
    return true
  }
  checkStart() {
    const round = this.pending
    if (!round.deadline) {
      for (const seat of this.lastSeen.keys()) if (!round.offsets.has(seat)) return
      // One common deadline, translated to each browser's monotonic clock.
      round.deadline = now()+4000
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.endRace(),3000)
      for (const seat of this.lastSeen.keys()) {
        this.link.send({type:'start',id:round.id,...this.settings,deadline:round.deadline+round.offsets.get(seat)},seat)
      }
    } else {
      for (const seat of this.lastSeen.keys()) if (!round.acks.has(seat)) return
      this.begin(round.deadline)
      if (round.departed) this.remove(round.departed)
      for (const seat of round.back ?? []) this.markReturned(seat)
    }
  }
  begin(deadline) {
    this.lapLength = layoutFor(this.track).length
    this.epoch = this.pending.id
    this.inRace = true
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
    if (this.quick && ['edit','rematchRule','back','left','removed','defer'].includes(m.type)) return
    if (!this.host && m.type==='ping') return link.send({type:'pong'})
    if (!this.host && m.type==='removed') return this.end('disconnected','The host removed you from the lobby.')
    if (this.host && !this.inRace && !this.pending && m.type==='hello' && !this.players.has(source)) {
      const peer = player(m.info,this.quick)
      if (!peer || this.events.validCar?.(peer)===false) return link.drop(source)
      peer.rain = this.info.rain
      if (m.edits!==true) this.legacy.add(source)
      this.players.set(source,peer)
      return this.announce()
    }
    if (this.host && m.type==='edit') return this.acceptEdit(m,source)
    if (!this.host && m.type==='roster') return this.acceptRoster(m)
    if (m.type==='rematchRule' && !this.host && this.inRace && this.canStart && m.id===this.epoch &&
        Number.isSafeInteger(m.revision) && m.revision>this.revision && typeof m.crashSimulator==='boolean') {
      this.revision = m.revision
      this.crashSimulator = m.crashSimulator
      return
    }
    const sameRules = contactMode(m)===this.contact && crashMode(m)===this.crashSimulator
    if (!this.host && this.request) {
      if (m.type==='prepare' && m.id===this.epoch+1) link.send({type:'defer',id:m.id})
      return
    }
    if (m.type==='ready' && !this.connected && m.revision===this.revision && m.laps===this.laps && this.players.has(source)) {
      if (!sameRules) {
        if (this.host && m.crashSimulator===undefined && this.crashSimulator) {
          this.status('connecting','A driver needs to refresh. Turn Crash simulator off to race now.')
        } else if (this.host && m.contact===undefined && this.contact) {
          this.status('connecting','A driver needs to refresh to use contact. Turn contact off to race now.')
        }
        return
      }
      if (!this.host) {
        if (!this.quick || this.ready.has(this.seat)) this.readyToStart()
        return
      }
      if (m.crashSimulator===undefined) this.noCrashSupport.add(source)
      else this.noCrashSupport.delete(source)
      this.ready.add(source)
      return this.checkReady()
    }
    if (!this.connected) return
    const round = this.pending
    if (m.type==='back') {
      // A guest can return during the short window between its own
      // start acknowledgement and the final acknowledgement reaching us.
      if (this.host && round?.deadline && m.id===round.id) {
        round.back ??= new Set()
        round.back.add(source)
      } else if (this.inRace && m.id===this.epoch) {
        if (this.host && round) return this.endRace()
        this.markReturned(this.host ? source : m.seat)
      }
    } else if (m.type==='left' && !this.host && guestSeat(m.seat) && m.seat!==this.seat && this.players.has(m.seat)) {
      this.leave(m.seat)
    } else if (m.type==='prepare' && !this.host && this.canStart && m.id===this.epoch+1 && m.laps===this.laps && sameRules) {
      this.pending = {id:m.id}
      link.send({type:'armed',id:m.id,time:now(),...this.settings})
      this.status('connecting','Synchronizing the start…')
    } else if (m.type==='defer' && this.host && !this.inRace && round && m.id===round.id &&
               !round.deadline && !round.offsets.has(source)) {
      this.endRace()
    } else if (m.type==='armed' && this.host && round && round.id===m.id && sameRules && !round.deadline &&
               !round.offsets.has(source) && valid(m.time,1e12)) {
      round.offsets.set(source,m.time-(round.sent+now())/2)
      this.checkStart()
    } else if (m.type==='start' && !this.host && round && m.id===round.id && m.laps===this.laps && sameRules &&
               valid(m.deadline-now(),5500) && m.deadline>now()) {
      link.send({type:'ack',id:m.id,...this.settings})
      this.begin(m.deadline)
    } else if (m.type==='ack' && this.host && round?.deadline && m.id===round.id && sameRules) {
      round.acks.add(source)
      this.checkStart()
    } else if (m.type==='state' && m.id===this.epoch && this.inRace) {
      // Trust the incoming transport seat only. A guest cannot move another
      // car or finish for another player by changing its packet's seat.
      const seat = this.host ? source : m.seat
      if (seat===this.seat || !this.players.has(seat) || this.results.has(seat) || this.returned.has(seat) ||
          !Number.isSafeInteger(m.seq) || m.seq<=(this.received.get(seat)??0)) return
      const state = snapshot(m,this.laps,this.lapLength)
      if (!state) return
      this.received.set(seat,m.seq)
      if (state.finished) this.results.add(seat)
      if (this.host && this.players.size>2) {
        for (const to of this.lastSeen.keys()) {
          if (to!==seat && !this.returned.has(to)) link.send({type:'state',id:this.epoch,seat,seq:m.seq,...state},to)
        }
      }
      this.events.onState?.(state,seat)
    }
  }
  send(data) {
    const time = now()
    if (!this.connected || !this.inRace || this.returned.has(this.seat) || this.finished || time<this.deadline ||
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
    const packet = {type:'state',id:this.epoch,seat:this.seat,seq:++this.sent,...state}
    if (this.host && this.returned.size) {
      for (const seat of this.lastSeen.keys()) if (!this.returned.has(seat)) this.link.send(packet,seat)
    } else this.link.send(packet)
    return true
  }
}
