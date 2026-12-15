// A LAN server can pair browsers locally. The static site uses PeerServer
// signaling only until a WebRTC data channel is connected.
export const roomServer = !!globalThis.document?.querySelector('meta[name="apex-lobby"]')
export function inviteURL(code) {
  const url = new URL(location.pathname,location.origin)
  url.search = '?v=rooms1'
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

const namespace = 'apex-tsukuba-v2-'
const unavailable = 'Lobby unavailable. Check the code or ask your friend for a new one.'
const offline = 'Could not reach the lobby service. Check your connection and retry.'
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2,'0')).join('')
function roomCode() {
  let n
  do { n = crypto.getRandomValues(new Uint32Array(1))[0] } while (n >= 4294000000)
  return String(n % 1000000).padStart(6,'0')
}
function validDescription(description, type) {
  const sdp = description?.sdp
  return description?.type === type && typeof sdp === 'string' && sdp.startsWith('v=0') &&
    /^m=application /m.test(sdp) && sdp.match(/^m=/gm)?.length === 1
}

export class DirectLink {
  constructor(events) {
    this.events = events
  }
  async open(host, input) {
    const code = host ? '' : inviteCode(input)
    if (!host && !code) throw Error('Enter a six-digit code.')
    if (!globalThis.RTCPeerConnection) throw Error('WebRTC is unavailable. Try a LAN lobby.')
    this.host = host
    for (let attempt=0;attempt<5;attempt++) {
      const room = host ? roomCode() : code
      const id = host ? namespace + room : namespace + 'guest-' + randomId()
      // PeerServer reserves the ID atomically. Never display a code until
      // OPEN confirms that no other host has already claimed it.
      if (!await this.register(id)) continue
      if (this.closed) return ''
      if (host) return room
      this.peer = namespace + code
      this.connectionId = 'dc_' + randomId()
      this.connect()
      this.bind(this.pc.createDataChannel('apex'))
      await this.describe('OFFER')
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
        else this.events.lost(offline)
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
        if (m?.type === 'EXPIRE' && !this.host && !this.pc?.remoteDescription)
          return this.events.lost(unavailable)
        if (m?.type === 'ERROR') return this.events.lost(offline)
        if (!m || typeof m.src !== 'string' || !m.payload) return
        this.signal(m).catch(() => {
          if (current()) this.events.lost('The connection failed. Create a new lobby and retry.')
        })
      }
    })
  }
  connect() {
    const pc = this.pc = new RTCPeerConnection({
      iceServers: [{urls:'stun:stun.cloudflare.com:3478'}]
    })
    this.pending = []
    this.timer = setTimeout(() => this.events.lost(
      this.pc?.remoteDescription ? 'Could not connect directly. Try a different network or a LAN lobby.' : unavailable
    ),16000)
    pc.onicecandidate = e => {
      if (e.candidate) this.publish('CANDIDATE',{candidate:e.candidate})
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') this.events.lost('Direct connection failed. Try another network or a LAN lobby.')
    }
    if (this.host) pc.ondatachannel = ({channel}) => {
      if (this.channel || channel.label !== 'apex') channel.close()
      else this.bind(channel)
    }
  }
  publish(type,fields) {
    if (this.socket?.readyState !== WebSocket.OPEN) return
    const payload = {type:'data',connectionId:this.connectionId,...fields}
    this.socket.send(JSON.stringify({type,dst:this.peer,payload}))
  }
  async describe(type) {
    const pc = this.pc
    await pc.setLocalDescription(type === 'OFFER' ? await pc.createOffer() : await pc.createAnswer())
    this.publish(type,{sdp:pc.localDescription,label:'apex',reliable:true,serialization:'raw'})
  }
  async signal({type,src,payload}) {
    if (payload.type !== 'data') return
    if (this.host && !this.peer && type === 'OFFER') {
      if (!src.startsWith(namespace+'guest-') || !/^[0-9a-f]{24}$/.test(src.slice((namespace+'guest-').length)) ||
          !/^dc_[0-9a-f]{24}$/.test(payload.connectionId) || payload.label !== 'apex' ||
          !validDescription(payload.sdp,'offer')) return
      this.peer = src
      this.connectionId = payload.connectionId
      this.connect()
    }
    if (src !== this.peer || payload.connectionId !== this.connectionId || !this.pc) return
    const pc = this.pc
    if (type === 'CANDIDATE') {
      const c = payload.candidate
      if (typeof c?.candidate !== 'string' || c.candidate.length > 2048) return
      if (pc.remoteDescription) await pc.addIceCandidate(c)
      else if (this.pending.length < 48) this.pending.push(c)
      return
    }
    const expected = this.host ? 'offer' : 'answer'
    if (this.receiving || type !== expected.toUpperCase() || !validDescription(payload.sdp,expected)) return
    this.receiving = true
    await pc.setRemoteDescription(payload.sdp)
    for (const c of this.pending.splice(0)) await pc.addIceCandidate(c)
    if (this.host && !this.closed) await this.describe('ANSWER')
  }
  bind(channel) {
    this.channel = channel
    channel.onopen = () => {
      this.disconnectSignal()
      if (!this.closed) this.events.open()
    }
    channel.onmessage = e => {
      if (typeof e.data !== 'string' || e.data.length > 2048) return
      let packet
      try { packet = JSON.parse(e.data) } catch { return }
      this.events.packet(packet)
    }
    channel.onclose = () => this.events.lost('The other driver left.')
    channel.onerror = () => this.events.lost('The data channel closed. Create a new lobby.')
  }
  send(packet) {
    if (this.channel?.readyState !== 'open') return
    if (this.channel.bufferedAmount > 16384 && packet.type === 'state' && !packet.finished) return
    this.channel.send(JSON.stringify(packet))
  }
  disconnectSignal() {
    clearTimeout(this.timer)
    clearInterval(this.heartbeat)
    this.cancel?.()
    const socket = this.socket
    this.socket = null
    socket?.close()
  }
  close() {
    this.closed = true
    this.disconnectSignal()
    this.channel?.close()
    this.pc?.close()
  }
}

export class RoomLink {
  constructor(events) {
    this.events = events
    this.controller = new AbortController()
    this.queue = []
  }
  post(action, body) {
    return fetch('/_race/' + action, {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify(body), signal: this.controller.signal, credentials:'omit'
    })
  }
  async open(host, code) {
    const room = host ? null : inviteCode(code)
    if (!host && !room) throw Error('Enter a six-digit code.')
    const response = await this.post('open', {room})
    if (!response.ok) throw Error(response.status === 409 ? 'Room is full.' : 'Room unavailable. Check the code and retry.')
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
    this.seat = seat.id
    const listen = async () => {
      while (!this.controller.signal.aborted) {
        const data = await next()
        if (data.paired) this.events.open()
        else if (data.packet) this.events.packet(data.packet)
      }
    }
    listen().catch(() => this.events.lost('The LAN room closed. Create another room to race again.'))
    return host ? seat.room : ''
  }
  send(packet) {
    // Keep control messages ordered. Coalesce unsent position samples
    // instead of falling behind if the local network stalls.
    const last = this.queue.at(-1)
    if (last?.type === 'state' && !last.finished && packet.type === 'state') this.queue.pop()
    this.queue.push(packet)
    if (!this.posting) this.flush().catch(() => this.events.lost('Lost the LAN connection.'))
  }
  async flush() {
    this.posting = true
    while (this.queue.length && !this.controller.signal.aborted) {
      const response = await this.post('send', {id:this.seat, packet:this.queue.shift()})
      if (!response.ok) throw Error('LAN room closed.')
    }
    this.posting = false
  }
  close() {
    this.controller.abort()
  }
}
