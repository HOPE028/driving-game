import test from 'node:test'
import assert from 'node:assert/strict'
import { Relay, handshake } from '../race-relay.js'

// Only the transport and clock are simulated. Both endpoints generate real
// ephemeral keys and encrypt/decrypt through Web Crypto.
async function pair(t) {
  let time=0
  t.mock.method(performance,'now',()=>time)
  class Socket {
    static OPEN=1
    readyState=1
    bufferedAmount=0
    frames=[]
    send(data) { this.frames.push(JSON.parse(data)) }
    receive(data) { this.onmessage({data:JSON.stringify(data)}) }
    close() { this.readyState=3; this.onclose() }
  }
  const original=Object.getOwnPropertyDescriptor(globalThis,'WebSocket')
  Object.defineProperty(globalThis,'WebSocket',{value:Socket,configurable:true})
  t.after(()=>{
    if (original) Object.defineProperty(globalThis,'WebSocket',original)
    else delete globalThis.WebSocket
  })
  const [a,b]=await Promise.all([handshake(),handshake()])
  assert.notEqual(a.publicKey,b.publicKey)
  async function endpoint(host,local,remote) {
    const key=await local.sharedKey(remote.publicKey)
    assert.equal(key.extractable,false)
    const packets=[], lost=t.mock.fn()
    const relay=new Relay('test',host,key,{packet:p=>packets.push(p),lost})
    t.after(()=>relay.close())
    const socket=relay.ws
    const receive=(message,uid='other')=>socket.receive({uid,message})
    return {relay,socket,packets,lost,receive}
  }
  const host=await endpoint(true,a,b)
  const guest=await endpoint(false,b,a)
  return {host,guest,advance:ms=>{time+=ms}}
}

test('the relay negotiates a route and exchanges encrypted packets in both directions', async t=>{
  const {host,guest}=await pair(t)
  host.socket.receive({type:'join',total:1})
  assert.equal(host.relay.sent,0)
  host.socket.receive({type:'join',total:2})
  host.socket.receive({type:'join',total:2})
  const hello={type:'hello',info:{car:'gt3rs',paint:3}}
  guest.relay.send(hello)
  await Promise.all([host.relay.outgoing,guest.relay.outgoing])
  for (const {socket} of [host,guest]) {
    assert.equal(socket.frames.length,1)
    const [frame]=socket.frames
    assert.deepEqual(Object.keys(frame).sort(),['box','seq'])
    assert.equal(frame.seq,1)
    assert.doesNotMatch(Buffer.from(frame.box,'base64').toString(),/gt3rs|"type"/)
  }
  guest.receive(host.socket.frames[0])
  host.receive(guest.socket.frames[0])
  await Promise.all([host.relay.incoming,guest.relay.incoming])
  assert.deepEqual(guest.packets,[{type:'route'}])
  assert.deepEqual(host.packets,[hello])
})

test('unauthenticated, reflected, duplicate and stale frames cannot advance a peer', async t=>{
  const {host,guest}=await pair(t)
  const first={type:'state',x:24}, second={type:'state',x:30}
  host.relay.send(first)
  host.relay.send(second)
  await host.relay.outgoing
  const [a,b]=host.socket.frames
  const tampered=Buffer.from(a.box,'base64')
  tampered[0]^=1
  guest.receive({seq:a.seq,box:tampered.toString('base64')},'unknown')
  guest.receive({...a,seq:7})
  guest.receive({...a,box:'invalid base64!'})
  host.receive(a) // Same key, opposite direction.
  await Promise.all([guest.relay.incoming,host.relay.incoming])
  assert.deepEqual(host.packets,[])
  assert.equal(guest.relay.received,0)
  guest.receive(a)
  guest.receive(a)
  guest.receive(b,'different socket')
  await guest.relay.incoming
  assert.deepEqual(guest.packets,[first])
  guest.receive(b)
  guest.receive(a)
  await guest.relay.incoming
  guest.receive(b)
  await guest.relay.incoming
  assert.deepEqual(guest.packets,[first,second])
})

test('malformed or excessive incoming traffic is bounded and the next valid packet still arrives', async t=>{
  const {host,guest}=await pair(t)
  guest.socket.onmessage({data:'{'})
  guest.receive({seq:1,box:'x'.repeat(3001)})
  guest.receive({seq:0x100000000,box:'abcd'})
  assert.equal(guest.relay.pending,0)
  for (let seq=1;seq<=200;seq++) guest.receive({seq,box:'abcd'})
  assert.ok(guest.relay.pending>0 && guest.relay.pending<=64)
  await guest.relay.incoming
  assert.equal(guest.relay.pending,0)
  host.relay.send({type:'ping'})
  await host.relay.outgoing
  guest.receive(host.socket.frames[0])
  await guest.relay.incoming
  assert.deepEqual(guest.packets,[{type:'ping'}])
})

test('a motion burst leaves room for finishes and timing traffic, then the budget recovers', async t=>{
  const {host,guest,advance}=await pair(t)
  for (let i=0;i<100;i++) {
    host.relay.send({type:'state',distance:i})
    await host.relay.outgoing
  }
  const finish={type:'state',finished:true}, ping={type:'ping'}
  host.relay.send(finish)
  host.relay.send(ping)
  await host.relay.outgoing
  assert.ok(host.socket.frames.length>2 && host.socket.frames.length<=12)
  advance(1000)
  const motion={type:'state',distance:101}
  host.relay.send(motion)
  await host.relay.outgoing
  for (const frame of host.socket.frames) guest.receive(frame)
  await guest.relay.incoming
  assert.deepEqual(guest.packets.slice(-3),[finish,ping,motion])
})

test('slow encryption cannot accumulate unlimited motion or control work', async t=>{
  const {host,guest,advance}=await pair(t)
  // Ten seconds at 40 Hz without yielding to the encryption queue. The rate
  // budget refills, but no bytes have reached the socket's bufferedAmount.
  for (let i=0;i<400;i++) {
    advance(25)
    host.relay.send({type:'state',distance:i})
  }
  assert.equal(host.relay.queued,8)
  const finish={type:'state',finished:true}
  host.relay.send(finish)
  await host.relay.outgoing
  assert.equal(host.relay.queued,0)
  assert.equal(host.socket.frames.length,9)
  guest.receive(host.socket.frames.at(-1))
  await guest.relay.incoming
  assert.deepEqual(guest.packets,[finish])
  for (let i=0;i<32;i++) {
    advance(25)
    host.relay.send({type:'ping'})
  }
  assert.equal(host.relay.queued,32)
  assert.equal(host.lost.mock.callCount(),0)
  host.relay.send({type:'ping'})
  assert.equal(host.lost.mock.callCount(),1)
  await host.relay.outgoing
  assert.equal(host.relay.queued,0)
  assert.equal(host.socket.frames.length,9)
})

test('socket congestion drops ordinary motion first and a stalled connection fails once', async t=>{
  const {host,guest}=await pair(t)
  host.socket.bufferedAmount=20000
  host.relay.send({type:'state'})
  const finish={type:'state',finished:true}
  host.relay.send(finish)
  await host.relay.outgoing
  assert.equal(host.socket.frames.length,1)
  guest.receive(host.socket.frames[0])
  await guest.relay.incoming
  assert.deepEqual(guest.packets,[finish])
  host.socket.bufferedAmount=70000
  host.relay.send({type:'ping'})
  host.socket.onerror()
  assert.equal(host.lost.mock.callCount(),1)
  assert.equal(host.socket.readyState,3)
})

test('closing cancels queued work without a false disconnect, and only the matched peer can leave', async t=>{
  const {host,guest}=await pair(t)
  host.relay.send({type:'ping'})
  await host.relay.outgoing
  guest.receive(host.socket.frames[0])
  await guest.relay.incoming
  guest.socket.receive({type:'leave',uid:'unrelated'})
  assert.equal(guest.lost.mock.callCount(),0)
  guest.relay.send({type:'pong'})
  await guest.relay.outgoing
  host.receive(guest.socket.frames[0])
  host.relay.send({type:'ping'})
  host.relay.close()
  host.relay.send({type:'ping'})
  await Promise.all([host.relay.incoming,host.relay.outgoing])
  assert.equal(host.socket.frames.length,1)
  assert.deepEqual(host.packets,[])
  assert.equal(host.lost.mock.callCount(),0)
  guest.socket.receive({type:'leave',uid:'other'})
  guest.socket.onclose()
  assert.equal(guest.lost.mock.callCount(),1)
  assert.equal(guest.socket.readyState,3)
})
