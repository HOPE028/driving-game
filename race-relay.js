// Optional internet path for players behind incompatible routers. Each pair
// negotiates ephemeral keys through signaling, then uses a separate random
// WebSocket channel. Neither the invitation code nor a key goes in its URL.
const encoder = new TextEncoder()
const decoder = new TextDecoder()
const base64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
const bytes = text => Uint8Array.from(atob(text), c=>c.charCodeAt(0))
const curve = {name:'ECDH',namedCurve:'P-256'}

export async function handshake() {
  const pair = await crypto.subtle.generateKey(curve,false,['deriveKey'])
  return {
    publicKey:base64(await crypto.subtle.exportKey('raw',pair.publicKey)),
    async sharedKey(remote) {
      const key = await crypto.subtle.importKey('raw',bytes(remote),curve,false,[])
      return crypto.subtle.deriveKey({name:'ECDH',public:key},pair.privateKey,
        {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
    }
  }
}

// Directions have separate nonce spaces. A key is never reused between
// connections, even if a driver immediately rejoins the same room.
function cipher(host,seq) {
  const iv = new Uint8Array(12)
  iv[0] = Number(host)
  new DataView(iv.buffer).setUint32(8,seq)
  return {name:'AES-GCM',iv}
}

export class Relay {
  constructor(id,host,key,events) {
    this.host = host
    this.key = key
    this.events = events
    this.sent = this.received = this.pending = this.queued = 0
    this.incoming = this.outgoing = Promise.resolve()
    this.budget = 12
    this.stamp = performance.now()
    const ws = this.ws = new WebSocket('wss://itty.ws/c/apex-'+id+'?announce=true')
    ws.onmessage = event => {
      if (this.closed || typeof event.data!=='string' || event.data.length>4096) return
      let frame
      try { frame = JSON.parse(event.data) } catch { return }
      if (frame?.type==='join') {
        // Only the guest chooses between paths. Send a greeting once the
        // other socket is present, regardless of which side arrived first.
        if (host && frame.total===2 && !this.sent) this.send({type:'route'})
      } else if (frame?.type==='leave') {
        if (this.uid && frame.uid===this.uid) this.fail()
      } else if (frame?.type==='error') this.fail()
      else if (frame?.message && typeof frame.uid==='string') this.read(frame)
    }
    ws.onclose = ws.onerror = () => this.fail()
  }
  read({uid,message}) {
    const {seq,box} = message
    if (this.pending>=64 || typeof box!=='string' || box.length>3000 ||
        !Number.isInteger(seq) || seq<=this.received || seq>0xffffffff) return
    this.pending++
    this.incoming = this.incoming.then(async () => {
      this.pending--
      if (this.closed || (this.uid && this.uid!==uid) || seq<=this.received) return
      const raw = await crypto.subtle.decrypt(cipher(!this.host,seq),this.key,bytes(box))
      if (this.closed || raw.byteLength>2048) return
      const packet = JSON.parse(decoder.decode(raw))
      this.uid = uid
      this.received = seq
      this.events.packet(packet)
    }).catch(()=>{}) // Ignore malformed or unauthenticated frames.
  }
  send(packet) {
    if (this.closed || this.ws.readyState!==WebSocket.OPEN) return
    // Two 20 Hz streams per guest at most. Reserve space for timing, finish
    // and heartbeat traffic below the relay's 500 sends per ten seconds.
    const time = performance.now()
    this.budget = Math.min(12,this.budget+(time-this.stamp)*.044)
    this.stamp = time
    if ((this.budget<4 || this.queued>=8 || this.ws.bufferedAmount>16384) && packet.type==='state' && !packet.finished) return
    if (this.budget<1 || this.queued>=32 || this.ws.bufferedAmount>65536 || this.sent===0xffffffff) return this.fail()
    this.budget--
    this.queued++
    const seq = ++this.sent
    const raw = encoder.encode(JSON.stringify(packet))
    this.outgoing = this.outgoing.then(async () => {
      if (this.closed) return
      const sealed = await crypto.subtle.encrypt(cipher(this.host,seq),this.key,raw)
      if (!this.closed) this.ws.send(JSON.stringify({seq,box:base64(sealed)}))
    }).catch(()=>this.fail()).finally(()=>{this.queued--})
  }
  fail() {
    if (this.closed) return
    this.close()
    this.events.lost()
  }
  close() {
    this.closed = true
    this.ws.close()
  }
}
