// Static hosting uses manual WebRTC signaling. The optional LAN server
// pairs two same-origin streaming requests when UDP is unavailable.
export const roomServer = !!globalThis.document?.querySelector('meta[name="apex-lobby"]')
export function inviteURL(code) {
  const url = new URL(location.pathname,location.origin)
  url.hash = 'race=' + code
  return url.href
}
export function inviteCode(value = location.href) {
  const input = String(value).trim()
  if (!input.includes('#')) return /^https?:/i.test(input) ? '' : input
  return new URLSearchParams(input.slice(input.indexOf('#') + 1)).get('race') || ''
}

// Only pass the WebRTC application session. Neither player requests
// camera or microphone access. A reply is paired with its own invitation.
function encode(kind, id, sdp) {
  return 'apex1.' + kind + '.' + id + '.' +
    btoa(sdp).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
function decode(value, kind, expectedId) {
  const code = inviteCode(value).replace(/\s/g, '')
  const error = new Error('Paste the full ' + (kind === 'offer' ? 'invite from the host.' : 'reply for this invite.'))
  if (code.length > 24000) throw error
  const parts = /^apex1\.(offer|answer)\.([0-9a-f]{24})\.([a-zA-Z0-9_-]+)$/.exec(code)
  if (!parts || parts[1] !== kind || (expectedId && parts[2] !== expectedId)) throw error
  let sdp
  try { sdp = atob(parts[3].replaceAll('-', '+').replaceAll('_', '/')) } catch { throw error }
  if (!sdp.startsWith('v=0') || !/^m=application /m.test(sdp) || sdp.match(/^m=/gm)?.length !== 1)
    throw error
  return { id: parts[2], description: { type: kind, sdp } }
}

export class DirectLink {
  constructor(events) {
    this.events = events
  }
  async open(host, code) {
    if (!globalThis.RTCPeerConnection) throw Error('WebRTC is unavailable. Use the LAN server instead.')
    const pc = this.pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }]
    })
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') this.events.lost('Direct connection failed. Try a new invite or a LAN room.')
    }
    if (host) {
      this.id = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2,'0')).join('')
      this.bind(pc.createDataChannel('apex'))
      await pc.setLocalDescription(await pc.createOffer())
    } else {
      const {id, description} = decode(code, 'offer')
      this.id = id
      pc.ondatachannel = e => {
        if (this.channel || e.channel.label !== 'apex') e.channel.close()
        else this.bind(e.channel)
      }
      await pc.setRemoteDescription(description)
      await pc.setLocalDescription(await pc.createAnswer())
    }
    // Include all candidates in the one copy/paste exchange. Don't stall
    // indefinitely when a network filters STUN but local routes still work.
    if (pc.iceGatheringState !== 'complete') {
      await new Promise(resolve => {
        const finish = () => {
          clearTimeout(timer)
          pc.onicegatheringstatechange = null
          this.cancelGathering = null
          resolve()
        }
        const timer = setTimeout(finish, 4500)
        this.cancelGathering = finish
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') finish()
        }
      })
    }
    if (this.closed) throw Error('Lobby closed.')
    const {type, sdp} = pc.localDescription
    if (!sdp.includes('a=candidate:')) throw Error('No WebRTC routes found. Try a LAN room.')
    return encode(type, this.id, sdp)
  }
  async accept(reply) {
    if (!this.pc || this.pc.signalingState !== 'have-local-offer') throw Error('Create a new invite first.')
    await this.pc.setRemoteDescription(decode(reply, 'answer', this.id).description)
  }
  bind(channel) {
    this.channel = channel
    channel.onopen = () => this.events.open()
    channel.onmessage = e => {
      if (typeof e.data !== 'string' || e.data.length > 2048) return
      let packet
      try { packet = JSON.parse(e.data) } catch { return }
      this.events.packet(packet)
    }
    channel.onclose = () => this.events.lost('The other driver left.')
    channel.onerror = () => this.events.lost('The data channel closed. Create a new invite.')
  }
  send(packet) {
    if (this.channel?.readyState !== 'open') return
    if (this.channel.bufferedAmount > 16384 && packet.type === 'state' && !packet.finished) return
    this.channel.send(JSON.stringify(packet))
  }
  close() {
    this.closed = true
    this.cancelGathering?.()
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
    const room = host ? null : inviteCode(code).toUpperCase()
    if (!host && !/^[A-Z2-9]{8}$/.test(room)) throw Error('Enter the eight-character LAN room code.')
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
