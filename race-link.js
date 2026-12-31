import { Relay, handshake } from './race-relay.js'

// Both transports give each guest one connection to the host. Seat 0 is
// always the host. Only the host can send to seats 1 and 2.
export const roomServer = !!globalThis.document?.querySelector('meta[name="apex-lobby"]')
export function inviteURL(code) {
  const url = new URL(location.pathname,location.origin)
  url.search = '?v=lobby1'
  url.hash = 'race=' + code
  return url.href
}
export function inviteCode(value = location.href) {
  const input = String(value).trim()
  const code = input.includes('#')
    ? new URLSearchParams(input.slice(input.indexOf('#') + 1)).get('race')
    : input
  return /^\d{6}$/.test(code) ? code : ''
}

const namespace = 'apex-laps-v6-'
const unavailable = 'Lobby unavailable. Check the code or ask your friend for a new one.'
const relayError = 'Both connection paths failed. Check that secure WebSockets are allowed and retry.'
const offline = 'Could not reach the lobby service. Check your connection and retry.'
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2,'0')).join('')
function roomCode() {
  let n
  do { n = crypto.getRandomValues(new Uint32Array(1))[0] } while (n >= 4294000000)
  return String(n % 1000000).padStart(6,'0')
}
// A full room rejects the offered data stream. A browser without WebRTC
// can likewise signal a disabled stream and use only the encrypted socket.
// RFC 3264 sections 5.1 and 6 require port zero for this case. PeerServer
// still expects the ICE fields and a fingerprint. With no DTLS channel,
// fingerprint the ephemeral public key for this session's relay instead.
async function disabledStream(type,publicKey) {
  const session = crypto.getRandomValues(new Uint32Array(1))[0]
  const raw = Uint8Array.from(atob(publicKey),c=>c.charCodeAt(0))
  const digest = await crypto.subtle.digest('SHA-256',raw)
  const fingerprint = Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join(':').toUpperCase()
  return {type,sdp:[
    'v=0','o=- '+session+' 1 IN IP4 0.0.0.0','s=-','t=0 0',
    'm=application 0 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
    'a=ice-ufrag:'+randomId().slice(0,8),'a=ice-pwd:'+randomId(),'a=ice-options:trickle',
    'a=fingerprint:sha-256 '+fingerprint,'a=setup:'+(type==='offer'?'actpass':'active'),
    'a=mid:0','a=inactive','a=sctp-port:5000',''
  ].join('\r\n')}
}
// PeerServer rejects extra fields on OFFER and ANSWER. Negotiate the
// encrypted fallback as a media attribute of the single data channel.
// Only the public key travels here. The browser owns its DTLS fingerprint.
function relayDescription({type,sdp},publicKey) {
  return {type,sdp:sdp.trimEnd()+'\r\na=velocity-relay:'+publicKey+'\r\n'}
}
function readDescription(description, type) {
  const sdp = description?.sdp
  if (description?.type!==type || typeof sdp!=='string' || !sdp.startsWith('v=0') ||
      !/^m=application /m.test(sdp) || sdp.match(/^m=/gm)?.length!==1) return
  const relayOnly = /^m=application 0 /m.test(sdp)
  const publicKey = sdp.match(/^a=velocity-relay:([a-zA-Z0-9+/]{87}=)$/m)?.[1]
  if (publicKey) return {publicKey,relayOnly}
  if (relayOnly && type==='answer') {
    const rejected = sdp.match(/^a=velocity-status:(racing|full)$/m)?.[1]
    if (rejected) return {rejected}
  }
}
function decode(data) {
  if (typeof data!=='string' || data.length>2048) return
  try { return JSON.parse(data) } catch { return }
}
const isMotion = packet => packet?.type==='state' && !packet.finished

export class DirectLink {
  // A namespace keeps other uses, like the phone wheel, apart from races.
  // A fixed room replaces the random six-digit code. `direct` waits for a
  // direct path and never settles for the relay.
  constructor(events,{namespace:space=namespace,room,direct=false}={}) {
    this.events = events
    this.namespace = space
    this.room = room
    this.direct = direct
    this.peers = new Map()
  }
  get mode() {
    let direct = false, relayed = false
    for (const peer of this.peers.values()) {
      if (peer.route==='direct') direct = true
      if (peer.route==='relay') relayed = true
    }
    return relayed ? (direct ? 'Direct + relay' : 'Encrypted relay') : direct ? 'Direct' : ''
  }
  // PeerServer grants one browser the waiting seat. A second browser sees
  // ID-TAKEN and joins it. Release the seat as soon as that pair connects,
  // so the next two drivers can match while the first pair loads the track.
  match() {
    this.quick = true
    this.namespace = 'velocity-sprint-v1-'
    this.room = 'queue'
    return this.open(true)
  }
  async open(host, input) {
    const code = host ? '' : this.room ?? inviteCode(input)
    if (!host && !code) throw Error('Enter a six-digit code.')
    if (!globalThis.crypto?.subtle) throw Error('Open the game over HTTPS for online races.')
    this.host = host
    for (let attempt=0;attempt<5;attempt++) {
      const room = host ? this.room ?? roomCode() : code
      const id = host ? this.namespace + room : this.namespace + 'guest-' + randomId()
      // PeerServer reserves the ID atomically. Never display a code until
      // OPEN confirms that no other host has already claimed it.
      if (!await this.register(id)) {
        if (this.quick && host && !this.closed) return this.open(false)
        if (this.room) break
        continue
      }
      if (this.closed) return ''
      if (this.quick) this.events.role(host)
      if (host) return this.quick ? '' : room
      const hostPeer = this.connect(0,this.namespace+code,'dc_'+randomId())
      await this.describe(hostPeer,'OFFER')
      return ''
    }
    throw Error('Could not reserve a lobby code. Please retry.')
  }
  register(id) {
    return new Promise((resolve,reject) => {
      // Public PeerServer WebSocket protocol. The per-socket random value
      // exists only for this connection. No user account or stored identity.
      const url = new URL('wss://0.peerjs.com/peerjs')
      url.search = new URLSearchParams({key:'peerjs',id,token:randomId()})
      const socket = this.socket = new WebSocket(url)
      const current = () => socket === this.socket && !this.closed
      let ready = false
      this.cancel = () => reject(Error('Lobby closed.'))
      socket.onclose = () => {
        if (!current()) return
        if (!ready) reject(Error(offline))
        else this.signalLost(id)
      }
      socket.onmessage = e => {
        if (!current() || typeof e.data !== 'string' || e.data.length > 24000) return
        let m
        try { m = JSON.parse(e.data) } catch { return }
        if (!ready) {
          if (m?.type === 'ID-TAKEN') {
            this.cancel = null
            this.disconnectSignal()
            resolve(false)
          } else if (m?.type === 'OPEN') {
            ready = true
            this.cancel = null
            this.heartbeat = setInterval(() => {
              if (socket.readyState === WebSocket.OPEN) socket.send('{"type":"HEARTBEAT"}')
            },5000)
            resolve(true)
          } else reject(Error(offline))
          return
        }
        if (m?.type === 'EXPIRE' && !this.host && !this.peers.get(0)?.receiving)
          return this.events.lost(unavailable,'expired')
        if (m?.type === 'ERROR') return this.signalLost(id)
        if (!m || typeof m.src !== 'string' || !m.payload) return
        this.signal(m)
      }
    })
  }
  // Once a guest connects, signaling only controls the invitation. Keep
  // racing over the existing channels even when the code service goes away.
  // The phone wheel has its own recovery loop for its separate namespace.
  signalLost(id) {
    if (!this.host || this.namespace!==namespace) return this.events.lost(offline)
    this.disconnectSignal()
    this.events.invitation?.(false)
    this.restoreSignal(id)
  }
  restoreSignal(id,delay=1500,taken=0) {
    if (this.closed || taken>=3) return
    this.reconnect = setTimeout(async () => {
      const timeout = setTimeout(() => this.disconnectSignal(),15000)
      try {
        if (await this.register(id)) {
          if (!this.closed) this.events.invitation?.(true)
          return
        }
        // The server can briefly retain a stale registration. Stop if
        // another lobby has claimed it and never advertise their code.
        taken++
      } catch {
        this.disconnectSignal()
      } finally { clearTimeout(timeout) }
      this.restoreSignal(id,Math.min(15000,delay*2),taken)
    },delay)
  }
  connect(seat,id,connectionId) {
    let pc
    // Never gather or send ICE candidates to an unknown driver. Quick
    // matches use the existing encrypted relay from the first packet.
    if (!this.quick) {
      try {
        pc = new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
      } catch { /* A browser may disable WebRTC while allowing secure sockets. */ }
    }
    const peer = {seat,id,connectionId,pc,pending:[],live:false}
    this.peers.set(seat,peer)
    peer.timer = setTimeout(() => this.remove(peer,peer.receiving ? relayError : unavailable,
      this.quick && !peer.receiving ? 'expired' : undefined),16000)
    if (pc) {
      pc.onicecandidate = e => {
        if (e.candidate && !peer.live && this.current(peer))
          this.publish(peer,'CANDIDATE',{candidate:e.candidate})
      }
      pc.onconnectionstatechange = () => {
        if (pc.connectionState==='failed') this.directFailed(peer)
      }
      if (this.host) pc.ondatachannel = ({channel}) => {
        if (!this.current(peer) || peer.route==='relay') return channel.close()
        if (channel.label==='apex-motion' && !peer.motion) this.bindMotion(peer,channel)
        else if (channel.label==='apex' && !peer.channel && !peer.live) this.bind(peer,channel)
        else channel.close()
      }
    }
    return peer
  }
  current(peer) {
    return this.peers.get(peer.seat)===peer && !this.closed
  }
  publish(peer,type,fields) {
    if (this.socket?.readyState!==WebSocket.OPEN) return
    const payload = {type:'data',connectionId:peer.connectionId,...fields}
    this.socket.send(JSON.stringify({type,dst:peer.id,payload}))
  }
  async describe(peer,type) {
    const {pc} = peer
    peer.keys = await handshake()
    if (!this.current(peer)) return
    if (type==='OFFER' && pc) {
      try { this.bind(peer,pc.createDataChannel('apex')) }
      catch { peer.blocked = true }
      // A new pose supersedes earlier poses. Losing one should never make
      // the next update wait for a retransmission. Older hosts may decline.
      if (!peer.blocked) {
        try { this.bindMotion(peer,pc.createDataChannel('apex-motion',{ordered:false,maxRetransmits:0})) }
        catch { /* The reliable channel can also carry motion. */ }
      }
    }
    let sdp
    if (pc && !peer.blocked) {
      try {
        await pc.setLocalDescription(type==='OFFER' ? await pc.createOffer() : await pc.createAnswer())
        sdp = pc.localDescription
      } catch { peer.blocked = true }
    }
    const {publicKey} = peer.keys
    sdp ??= await disabledStream(type.toLowerCase(),publicKey)
    if (!this.current(peer)) return
    const fields = {sdp:relayDescription(sdp,publicKey)}
    if (type==='OFFER') Object.assign(fields,{label:'apex',reliable:true,serialization:'raw'})
    this.publish(peer,type,fields)
  }
  async signal({type,src,payload}) {
    if (payload.type!=='data' || (this.locked && type!=='OFFER')) return
    let peer = [...this.peers.values()].find(p => p.id===src)
    const description = readDescription(payload.sdp,this.host?'offer':'answer')
    if (!peer && this.host && type==='OFFER') {
      const guest = this.namespace+'guest-'
      if (!src.startsWith(guest) || !/^[0-9a-f]{24}$/.test(src.slice(guest.length)) ||
          !/^dc_[0-9a-f]{24}$/.test(payload.connectionId) || payload.label!=='apex' || !description) return
      if (this.locked || this.peers.size >= (this.quick ? 1 : 2)) {
        const status = this.locked ? 'racing' : 'full'
        // No peer or relay is allocated for a rejection.
        this.rejection ??= handshake().then(({publicKey})=>disabledStream('answer',publicKey))
        const rejected = await this.rejection
        this.publish({id:src,connectionId:payload.connectionId},'ANSWER',{
          sdp:{type:'answer',sdp:rejected.sdp+'a=velocity-status:'+status+'\r\n'}
        })
        return
      }
      peer = this.connect(this.peers.has(1) ? 2 : 1,src,payload.connectionId)
    }
    if (!peer || payload.connectionId!==peer.connectionId || peer.live) return
    const {pc} = peer
    if (type==='CANDIDATE') {
      const c = payload.candidate
      if (!pc || peer.blocked || typeof c?.candidate!=='string' || c.candidate.length>2048) return
      if (pc.remoteDescription) await pc.addIceCandidate(c).catch(()=>{})
      else if (peer.pending.length<48) peer.pending.push(c)
      return
    }
    if (peer.receiving || type!==(this.host?'OFFER':'ANSWER') || !description) return
    if (description.rejected)
      return this.remove(peer,description.rejected==='racing' ? 'Race in progress. Join between races.' : 'Lobby is full.',description.rejected)
    peer.receiving = true
    if (description.relayOnly || !pc) peer.blocked = true
    else {
      try {
        await pc.setRemoteDescription(payload.sdp)
        for (const c of peer.pending.splice(0)) await pc.addIceCandidate(c).catch(()=>{})
      } catch { peer.blocked = true }
    }
    if (!this.current(peer)) return
    try {
      if (this.host) await this.describe(peer,'ANSWER')
      if (!this.current(peer) || peer.live) return
      peer.key = await peer.keys.sharedKey(description.publicKey)
      if (!this.current(peer) || peer.live) return
      if (peer.blocked) this.relay(peer)
      else if (!this.direct) peer.retry = setTimeout(()=>this.relay(peer),3200)
    } catch {
      this.remove(peer,'Could not set up a secure connection. Create a new lobby and retry.')
    }
  }
  directFailed(peer) {
    if (!this.current(peer) || peer.route==='relay') return
    if (peer.live) return this.remove(peer,this.host ? 'A guest left.' : 'The host disconnected.')
    if (peer.relayFailed) return this.remove(peer,relayError)
    peer.blocked = true
    if (peer.key) this.relay(peer)
  }
  relay(peer) {
    if (!this.current(peer) || peer.live || peer.relay) return
    if (this.direct) return this.remove(peer,unavailable)
    if (!this.host) this.events.retry?.()
    const lost = () => {
      if (peer.live) {
        if (peer.route==='relay') this.remove(peer,'Relay disconnected.')
        return
      }
      // A blocked relay must not cancel a slower direct connection.
      // Its original negotiation deadline still applies.
      peer.relayFailed = true
      if (peer.blocked) this.remove(peer,relayError)
    }
    try {
      peer.relay = new Relay(peer.connectionId,this.host,peer.key,{
        packet: data => this.accept(peer,'relay',data), lost
      })
    } catch { lost() }
  }
  bind(peer,channel) {
    peer.channel = channel
    channel.onopen = () => {
      if (!this.host && !peer.live) this.activate(peer,'direct')
    }
    if (channel.readyState==='open') queueMicrotask(channel.onopen)
    channel.onmessage = e => {
      const packet = decode(e.data)
      if (packet) this.accept(peer,'direct',packet)
    }
    channel.onclose = channel.onerror = () => this.directFailed(peer)
  }
  bindMotion(peer,channel) {
    peer.motion = channel
    channel.onmessage = e => {
      // This channel cannot choose the route, join a seat or finish a lap.
      if (peer.motion!==channel || peer.route!=='direct' || !this.current(peer)) return
      const packet = decode(e.data)
      if (isMotion(packet)) this.events.packet(packet,peer.seat)
    }
    channel.onclose = channel.onerror = () => {
      if (peer.motion===channel) peer.motion = null
    }
  }
  accept(peer,route,packet) {
    if (!this.current(peer)) return
    if (!peer.live) {
      // A late direct channel can race the fallback. The guest chooses one
      // path and sends exactly one hello. Only that path gets a host seat.
      if (this.host ? packet?.type!=='hello' : packet?.type!=='route') return
      this.activate(peer,route)
    }
    if (peer.route===route && packet?.type!=='route') this.events.packet(packet,peer.seat)
  }
  activate(peer,route) {
    if (!this.current(peer) || peer.live) return
    peer.live = true
    peer.route = route
    clearTimeout(peer.timer)
    clearTimeout(peer.retry)
    if (route==='relay') peer.pc?.close()
    else peer.relay?.close()
    peer.key = peer.keys = null
    if (!this.host) this.disconnectSignal()
    else if (this.quick) this.lock()
    this.events.open(peer.seat)
  }

  send(packet,seat) {
    const data = JSON.stringify(packet)
    const motion = isMotion(packet)
    for (const peer of this.peers.values()) {
      if (this.host && seat !== undefined && peer.seat !== seat) continue
      if (!peer.live) continue
      if (peer.route==='relay') { peer.relay.send(packet); continue }
      const channel = peer.channel
      if (channel.readyState !== 'open') continue
      if (motion) {
        // Drop stale positions under pressure. Never spill congestion from
        // the motion channel onto the reliable start and finish path.
        const stream = peer.motion
        if (stream?.readyState==='open') {
          if (stream.bufferedAmount>1024) continue
          try { stream.send(data); continue }
          catch { stream.close() }
        }
        if (channel.bufferedAmount>1024) continue
      }
      if (channel.bufferedAmount > 65536) {
        this.remove(peer,'Connection stalled.')
        continue
      }
      try { channel.send(data) } catch { this.remove(peer,'Connection lost.') }
    }
  }
  remove(peer,reason,kind) {
    if (this.peers.get(peer.seat) !== peer) return
    this.peers.delete(peer.seat)
    clearTimeout(peer.timer)
    clearTimeout(peer.retry)
    peer.relay?.close()
    peer.motion?.close()
    peer.channel?.close()
    peer.pc?.close()
    if (this.closed) return
    if (!this.host) this.events.lost(reason,this.quick ? kind : undefined)
    else if (peer.live) this.events.left(peer.seat)
    else if (this.quick && !this.locked) this.events.lost(reason,'expired')
  }
  drop(seat) {
    const peer = this.peers.get(seat)
    if (!this.host || !peer) return
    // Release the seat immediately, but let a queued removal notice
    // finish encrypting and reach the guest before the relay disconnects.
    if (peer.route==='relay' && peer.relay?.queued) {
      const relay = peer.relay
      peer.relay = null
      setTimeout(() => relay.close(),300)
    }
    this.remove(peer)
  }
  lock() {
    if (!this.host || this.locked) return
    this.locked = true
    // Keep the race code reserved while the grid is closed to new joins.
    if (this.namespace!==namespace) this.disconnectSignal()
    for (const peer of this.peers.values()) if (!peer.live) this.remove(peer)
  }
  unlock() {
    if (this.host && !this.closed && this.namespace===namespace) this.locked = false
  }
  disconnectSignal() {
    clearInterval(this.heartbeat)
    this.cancel?.()
    const socket = this.socket
    this.socket = null
    socket?.close()
  }
  close() {
    this.closed = true
    clearTimeout(this.reconnect)
    this.disconnectSignal()
    for (const peer of this.peers.values()) this.remove(peer)
  }
}

export class RoomLink {
  constructor(events) {
    this.events = events
    this.controller = new AbortController()
    this.encoder = new TextEncoder()
    this.queue = []
    this.peers = new Map()
  }
  post(action, body) {
    return fetch('/_race/' + action, {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify(body), signal: this.controller.signal, credentials:'omit'
    })
  }
  async open(host, code) {
    this.host = host
    const room = host ? null : inviteCode(code)
    if (!host && !room) throw Error('Enter a six-digit code.')
    return this.connect('open',{room})
  }
  match() {
    return this.connect('match',{})
  }
  async connect(action,body) {
    const quick = action === 'match'
    const response = await this.post(action,body)
    if (!response.ok && quick) throw Error('LAN matchmaking is unavailable. Check the server and retry.')
    if (!response.ok) throw Error(response.status === 409 ? 'Room is full or racing.' : 'Room unavailable. Check the code and retry.')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffered = ''
    const next = async () => {
      while (!buffered.includes('\n')) {
        const {value, done} = await reader.read()
        if (done) throw Error('Room closed.')
        buffered += decoder.decode(value, {stream:true})
      }
      const end = buffered.indexOf('\n')
      const data = JSON.parse(buffered.slice(0,end))
      buffered = buffered.slice(end+1)
      return data
    }
    const seat = await next()
    if (this.controller.signal.aborted) return ''
    if (quick) this.host = seat.host
    this.seat = seat.id
    this.bundle = this.host && seat.motionBatch === true
    if (quick) this.events.role(this.host)
    const listen = async () => {
      while (!this.controller.signal.aborted) {
        const data = await next()
        if (this.controller.signal.aborted) return
        if (data.joined !== undefined) {
          if (this.locked) continue
          this.peers.set(data.joined,data.serial)
          this.events.open(data.joined)
        } else if (data.left && this.peers.get(data.left) === data.serial) {
          this.peers.delete(data.left)
          this.events.left(data.left)
        } else if (data.packet && this.peers.has(data.from) && this.peers.get(data.from) === data.serial) {
          this.events.packet(data.packet,data.from)
        }
      }
    }
    listen().catch(() => {
      if (!this.controller.signal.aborted) this.events.lost(quick
        ? 'The LAN match closed. Join the queue again.'
        : 'The LAN room closed. Create another room to race again.')
    })
    return !quick && this.host ? seat.room : ''
  }
  drop(seat) {
    if (!this.host || !this.peers.has(seat)) return
    this.enqueue({action:'drop',to:[this.peers.get(seat)]})
    this.peers.delete(seat)
    this.events.left(seat)
  }
  lock() {
    if (!this.host || this.locked) return
    this.locked = true
    this.enqueue({action:'lock',to:[...this.peers.values()]})
  }
  unlock() {
    if (!this.host || !this.locked) return
    this.locked = false
    this.enqueue({action:'unlock',to:[]})
  }
  send(packet,seat) {
    if (!this.host) return this.enqueue({packet})
    const to = seat === undefined ? [...this.peers.values()] : [this.peers.get(seat)]
    if (to.length && to[0] !== undefined) this.enqueue({packet,to})
  }
  enqueue(message) {
    if (this.controller.signal.aborted) return
    // Coalesce only uncommitted motion from the same driver to the same
    // occupants. Never skip a finish or move a state past a control packet.
    const {packet,to} = message
    if (packet?.type === 'state' && !packet.finished) {
      for (let i=this.queue.length-1;i>=0;i--) {
        const prev = this.queue[i]
        if (prev.packet?.type !== 'state' || prev.packet.finished) break
        if (prev.packet.seat === packet.seat && prev.to?.[0] === to?.[0] && prev.to?.[1] === to?.[1]) {
          this.queue[i] = message
          return
        }
      }
    }
    if (this.queue.length >= 128) return this.events.lost('The LAN connection stalled.')
    this.queue.push(message)
    if (!this.posting) this.flush().catch(() => {
      if (!this.controller.signal.aborted) this.events.lost('Lost the LAN connection.')
    })
  }
  nextRequest() {
    // Send immediately. If several drivers have updates waiting behind
    // one POST, share the next round trip. Keep finishes and controls
    // separate and respect the LAN server's byte limit.
    const queue = this.queue
    if (this.bundle && isMotion(queue[0].packet) && isMotion(queue[1]?.packet)) {
      const n = isMotion(queue[2]?.packet) ? 3 : 2
      const batch = {id:this.seat,motion:queue.slice(0,n)}
      if (this.encoder.encode(JSON.stringify(batch)).length<=2048) {
        queue.splice(0,n)
        return batch
      }
    }
    return {id:this.seat,...queue.shift()}
  }
  async flush() {
    this.posting = true
    while (this.queue.length && !this.controller.signal.aborted) {
      const response = await this.post('send',this.nextRequest())
      if (!response.ok) throw Error('LAN room closed.')
    }
    this.posting = false
  }
  close() {
    this.controller.abort()
    this.peers.clear()
    this.queue.length = 0
  }
}
