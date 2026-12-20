import test from 'node:test'
import assert from 'node:assert/strict'
import {DirectLink} from '../race-link.js'

// In-memory invitations. Accept a relay route immediately instead of
// negotiating WebRTC or sending any data to an external service.
async function host(t,options) {
  const sockets=[], invitations=[], seats=[]
  t.mock.timers.enable({apis:['setTimeout','setInterval']})
  class Signal {
    static OPEN=1
    constructor(url) {
      this.id = new URL(url).searchParams.get('id')
      this.readyState = Signal.OPEN
      sockets.push(this)
    }
    send(data) { this.last = JSON.parse(data) }
    receive(type) { this.onmessage({data:JSON.stringify({type})}) }
    close() { this.readyState = 3; this.onclose() }
  }
  const original=Object.getOwnPropertyDescriptor(globalThis,'WebSocket')
  Object.defineProperty(globalThis,'WebSocket',{value:Signal,configurable:true})
  const link=new DirectLink({
    open:seat=>seats.push(seat), packet(){}, left(){}, lost:assert.fail,
    invitation:available=>invitations.push(available)
  },options)
  t.after(()=>{
    link.close()
    if (original) Object.defineProperty(globalThis,'WebSocket',original)
    else delete globalThis.WebSocket
  })
  link.describe = async peer=>link.accept(peer,'relay',{type:'hello'})
  const opening=link.open(true)
  sockets[0].receive('OPEN')
  const code=await opening
  assert.equal(sockets[0].id,link.namespace+code)
  const join=n=>link.signal({type:'OFFER',src:link.namespace+'guest-'+n.repeat(24),payload:{
    type:'data',label:'apex',connectionId:'dc_'+n.repeat(24),publicKey:'a'.repeat(88),
    sdp:{type:'offer',sdp:'v=0\r\nm=application 0 UDP/DTLS/SCTP webrtc-datachannel\r\n'},relayOnly:true
  }})
  await join('1')
  return {link,sockets,invitations,seats,join}
}

test('online code stays reserved during races and accepts replacement drivers between grids',async t=>{
  const {link,sockets,seats,join}=await host(t)
  link.lock()
  await join('2')
  assert.equal(sockets[0].last.payload.racing,true)
  assert.deepEqual(seats,[1])
  link.unlock()
  await join('2')
  const second=link.peers.get(2)
  link.lock()
  link.drop(1)
  await join('3')
  assert.deepEqual(seats,[1,2])
  link.unlock()
  await join('3')
  assert.deepEqual(seats,[1,2,1])
  assert.equal(link.peers.get(2),second)
  assert.equal(sockets.length,1)
  link.close()
  assert.equal(sockets[0].readyState,3)
})

test('removing a relay guest releases the seat while its final notice encrypts',async t=>{
  const {link,join}=await host(t)
  const peer=link.peers.get(1)
  const delivered=[]
  const relay=peer.relay={
    queued:0,
    async send(packet) {
      this.queued++
      await Promise.resolve()
      if (!this.closed) delivered.push(packet)
      this.queued--
    },
    close(){this.closed=true}
  }
  link.send({type:'removed'},1)
  link.drop(1)
  assert.equal(link.peers.size,0)
  await join('2')
  assert.deepEqual(delivered,[{type:'removed'}])
  t.mock.timers.tick(300)
  assert.ok(relay.closed)
  assert.equal(link.peers.get(1).live,true)
})

test('losing online signaling keeps live drivers and restores only the original code',async t=>{
  const {link,sockets,invitations,seats,join}=await host(t)
  const first=link.peers.get(1)
  link.lock()
  sockets[0].close()
  assert.deepEqual(invitations,[false])
  t.mock.timers.tick(1500)
  assert.equal(sockets[1].id,sockets[0].id)
  sockets[1].receive('OPEN')
  await Promise.resolve()
  assert.deepEqual(invitations,[false,true])
  await join('2')
  assert.deepEqual(seats,[1])
  link.unlock()
  await join('2')
  assert.deepEqual(seats,[1,2])
  assert.equal(link.peers.get(1),first)
  sockets[1].receive('ERROR')
  link.close()
  t.mock.timers.tick(30000)
  assert.equal(sockets.length,2)
})

test('a reclaimed code stays hidden and registration retries are bounded',async t=>{
  const {link,sockets,invitations}=await host(t)
  sockets[0].receive('ERROR')
  for (const delay of [1500,3000,6000]) {
    t.mock.timers.tick(delay)
    sockets.at(-1).receive('ID-TAKEN')
    await Promise.resolve()
  }
  t.mock.timers.tick(60000)
  assert.equal(sockets.length,4)
  assert.deepEqual(invitations,[false])
  assert.equal(link.peers.size,1)
})

test('detaching a phone pairing code still releases its signaling socket',async t=>{
  const {link,sockets}=await host(t,{namespace:'phone-'})
  link.lock()
  assert.equal(sockets[0].readyState,3)
  assert.equal(link.peers.size,1)
  t.mock.timers.tick(30000)
  assert.equal(sockets.length,1)
})
