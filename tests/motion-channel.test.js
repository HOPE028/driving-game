import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectLink } from '../race-link.js'

const pose = {type:'state',seq:1,finished:false}
const finish = {...pose,seq:2,finished:true}
const hello = {type:'hello'}

function channel(label,options) {
  return {
    label,options,readyState:'open',bufferedAmount:0,sent:[],
    send(data){ this.sent.push(JSON.parse(data)) },
    receive(packet){ this.onmessage({data:JSON.stringify(packet)}) },
    close(){ this.readyState='closed'; this.onclose?.() }
  }
}

// No signaling or actual sockets. Exercise channel creation and the same
// events the browser emits, including channel arrivals in either order.
function connection(t,host=true) {
  const original=Object.getOwnPropertyDescriptor(globalThis,'RTCPeerConnection')
  class Peer {
    createDataChannel(label,options){ return {...channel(label,options),readyState:'connecting'} }
    createOffer(){ return {} }
    setLocalDescription(){}
    close(){}
    attach(label){
      const stream=channel(label)
      this.ondatachannel({channel:stream})
      return stream
    }
  }
  Object.defineProperty(globalThis,'RTCPeerConnection',{configurable:true,value:Peer})
  const opened=[],packets=[]
  const link=new DirectLink({
    open:seat=>opened.push(seat), packet:(packet,seat)=>packets.push([seat,packet]),
    lost:assert.fail, left:assert.fail
  })
  t.after(()=>{
    link.close()
    if (original) Object.defineProperty(globalThis,'RTCPeerConnection',original)
    else delete globalThis.RTCPeerConnection
  })
  link.host=host
  link.publish=()=>{}
  const peer=link.connect(host?1:0,'test','test')
  return {link,peer,pc:peer.pc,opened,packets}
}

test('guests use unordered, non-retransmitted poses and reliable control and finish',async t=>{
  const {link,peer,opened}=connection(t,false)
  await link.describe(peer,'OFFER')
  const {motion,channel:control}=peer
  assert.equal(control.label,'apex')
  assert.equal(control.options,undefined)
  assert.equal(motion.label,'apex-motion')
  assert.deepEqual(motion.options,{ordered:false,maxRetransmits:0})
  motion.readyState=control.readyState='open'
  control.onopen()
  assert.deepEqual(opened,[0])
  link.send(hello)
  link.send(pose)
  link.send(finish)
  assert.deepEqual(control.sent,[hello,finish])
  assert.deepEqual(motion.sent,[pose])
  link.close()
  assert.equal(motion.readyState,'closed')
  assert.equal(control.readyState,'closed')
})

test('a blocked relay leaves time for a slower direct phone connection',async t=>{
  const {link,peer,opened}=connection(t,false)
  const original=Object.getOwnPropertyDescriptor(globalThis,'WebSocket')
  Object.defineProperty(globalThis,'WebSocket',{configurable:true,value:class { close(){} }})
  t.after(()=>{
    if (original) Object.defineProperty(globalThis,'WebSocket',original)
    else delete globalThis.WebSocket
  })
  await link.describe(peer,'OFFER')
  link.relay(peer)
  peer.relay.ws.onerror()
  assert.ok(link.current(peer))
  peer.channel.readyState='open'
  peer.channel.onopen()
  assert.deepEqual(opened,[0])
  assert.equal(link.mode,'Direct')
})

test('an unsupported optional stream leaves the guest connected on the reliable path',async t=>{
  const {link,peer,pc}=connection(t,false)
  const create=pc.createDataChannel.bind(pc)
  pc.createDataChannel=(label,options)=>{
    if (options) throw Error('Unsupported channel options')
    return create(label)
  }
  await link.describe(peer,'OFFER')
  peer.channel.readyState='open'
  peer.channel.onopen()
  link.send(pose)
  link.send(finish)
  assert.equal(link.mode,'Direct')
  assert.deepEqual(peer.channel.sent,[pose,finish])
})

test('an early motion stream cannot select the route, start a race or claim a finish',t=>{
  const {pc,opened,packets}=connection(t)
  const motion=pc.attach('apex-motion')
  motion.receive(hello)
  motion.receive(pose)
  assert.deepEqual(opened,[])
  assert.deepEqual(packets,[])
  pc.attach('apex').receive(hello)
  assert.deepEqual(opened,[1])
  assert.equal(pc.attach('apex-motion').readyState,'closed')
  for (const packet of [hello,{type:'start'},finish,null,{...pose,extra:'x'.repeat(2048)},pose])
    motion.receive(packet)
  assert.deepEqual(packets,[[1,hello],[1,pose]])
})

test('a slow motion stream drops stale updates, then falls back if the stream closes',t=>{
  const {link,pc,packets}=connection(t)
  const control=pc.attach('apex')
  control.receive(hello)
  link.send(pose)
  const motion=pc.attach('apex-motion')
  motion.bufferedAmount=4096
  link.send(pose)
  link.send(finish)
  assert.deepEqual(control.sent,[pose,finish])
  assert.deepEqual(motion.sent,[])
  motion.bufferedAmount=0
  motion.send=()=>{throw Error('Stream unavailable')}
  link.send(pose)
  motion.receive(pose)
  assert.deepEqual(packets,[[1,hello]])
  assert.deepEqual(control.sent,[pose,finish,pose])
})

test('choosing a relay ignores late direct motion and rejects new channels',t=>{
  const {link,peer,pc,packets}=connection(t)
  const motion=pc.attach('apex-motion')
  const sent=[]
  peer.relay={send:packet=>sent.push(packet),close(){}}
  link.accept(peer,'relay',hello)
  motion.receive(pose)
  link.send(pose)
  assert.equal(pc.attach('apex').readyState,'closed')
  assert.deepEqual(packets,[[1,hello]])
  assert.deepEqual(sent,[pose])
  assert.deepEqual(motion.sent,[])
})
