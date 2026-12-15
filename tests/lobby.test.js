import test from 'node:test'
import assert from 'node:assert/strict'
import { Lobby, inviteCode } from '../multiplayer.js'

test('six-digit lobby codes preserve leading zeros when entered or shared', () => {
  assert.equal(inviteCode('  012345  '),'012345')
  assert.equal(inviteCode('https://example.org/game/?v=2#race=012345'),'012345')
  assert.equal(inviteCode('#race=678901'),'678901')
})

test('incomplete codes, older invitations and unrelated URLs cannot auto-join', () => {
  for (const input of [
    '', '12345', '1234567', 'A12345', '123456x', 'AXY94XY2',
    'https://example.org/game/', 'https://example.org/game/123456',
    'https://example.org/game/#other=123456', '#race=apex1.offer.test',
    '#race=01234', '#race=1234567', '#race=12a456'
  ]) assert.equal(inviteCode(input),'')
})

// Supply only the PeerServer messages needed for registration. No network
// connection or real session identifiers should be needed by these checks.
function signaling(t) {
  const sockets = []
  t.mock.timers.enable({apis:['setTimeout','setInterval']})
  function replace(name,value) {
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis,name,descriptor)
      else delete globalThis[name]
    })
  }
  replace('RTCPeerConnection',class {
    constructor(){ assert.fail('WebRTC started before a guest joined') }
  })
  replace('WebSocket',class {
    constructor(url){
      this.id = new URL(url).searchParams.get('id')
      sockets.push(this)
    }
    receive(type){ this.onmessage({data:JSON.stringify({type})}) }
    close(){ this.closed = true }
    send(){}
  })
  let next = 0
  replace('crypto',{getRandomValues:values => values.fill(++next)})
  return sockets
}

test('an occupied online code is retired before showing the accepted six digits', async t => {
  const sockets = signaling(t)
  const lobby = new Lobby()
  t.after(()=>lobby.close())
  const opening = lobby.create({car:'r35',paint:0})
  sockets[0].receive('ID-TAKEN')
  await Promise.resolve()
  assert.equal(sockets.length,2)
  assert.ok(sockets[0].closed)
  assert.notEqual(sockets[0].id,sockets[1].id)
  sockets[1].receive('OPEN')
  const code = await opening
  assert.match(code,/^0\d{5}$/)
  assert.ok(sockets[1].id.endsWith(code))
  t.mock.timers.tick(300000)
  assert.ok(sockets[1].closed)
  assert.equal(lobby.link,null)
})

test('a late online registration cannot publish a code after leaving', async t => {
  const sockets = signaling(t)
  const lobby = new Lobby()
  const opening = lobby.create({car:'r35',paint:0})
  lobby.close()
  sockets[0].receive('OPEN')
  assert.equal(await opening,'')
  assert.ok(sockets[0].closed)
  assert.equal(lobby.link,null)
})

test('the data channel rejects invalid car state, old rounds and out-of-order packets', () => {
  const packets = []
  const lobby = new Lobby({onState:data => packets.push(data)})
  Object.assign(lobby, {connected:true, epoch:2, received:0})
  const state = {type:'state', id:2, seq:3, x:4, z:-50, yaw:1, lap:1, speed:27, elapsed:1, distance:30}
  for (const update of [{id:1},{x:Infinity},{z:NaN},{lap:-1},{speed:9000},{elapsed:-2}])
    lobby.receive({...state,...update})
  assert.equal(packets.length,0)
  lobby.receive({...state,extra:'not propagated'})
  lobby.receive({...state,seq:2})
  lobby.receive({...state,seq:3})
  assert.equal(packets.length,1)
  assert.ok(!Object.hasOwn(packets[0],'extra'))
  lobby.receive({...state,seq:4,finished:true})
  lobby.receive({...state,seq:5,finished:true})
  assert.equal(packets.length,2)
  assert.equal(packets.at(-1).finished,true)
})

test('only a host can request a race, and a rematch needs both finishes', () => {
  const sent = []
  const lobby = new Lobby()
  Object.assign(lobby, {connected:true, epoch:1, link:{send:p=>sent.push(p),close(){}}})
  assert.equal(lobby.start(),false)
  lobby.host = true
  lobby.finished = true
  assert.equal(lobby.start(),false)
  lobby.peerFinished = true
  assert.equal(lobby.start(),true)
  assert.equal(lobby.start(),false)
  assert.deepEqual(sent,[{type:'prepare',id:2}])
  lobby.close()
  assert.equal(lobby.connected,false)
})

test('both drivers must finish loading cars and the host chooses the rain', async () => {
  const sent = []
  let loaded, peer
  const waiting = new Promise(resolve => { loaded=resolve })
  const lobby = new Lobby({onPeer:info => { peer=info; return waiting }})
  const link = {send:packet=>sent.push(packet),close(){}}
  Object.assign(lobby,{host:true,info:{rain:true},link})
  lobby.receive({type:'hello',host:false,info:{car:'gt3rs',paint:1,rain:false}},link)
  lobby.receive({type:'ready'},link)
  assert.deepEqual(peer,{car:'gt3rs',paint:1,rain:true})
  assert.equal(lobby.connected,false)
  assert.equal(lobby.start(),false)
  loaded()
  await waiting
  assert.deepEqual(sent,[{type:'ready'}])
  assert.equal(lobby.connected,true)
  lobby.close()
})

test('closing during asset loading cannot reopen the room', async () => {
  let loaded
  const waiting = new Promise(resolve => { loaded=resolve })
  const lobby = new Lobby({onPeer:()=>waiting})
  const link = {send:()=>assert.fail('Packet after leaving'),close(){}}
  Object.assign(lobby,{host:false,link})
  lobby.receive({type:'hello',host:true,info:{car:'r35',paint:1,rain:false}},link)
  lobby.receive({type:'ready'},link)
  lobby.close()
  loaded()
  await waiting
  assert.equal(lobby.connected,false)
})
