import test from 'node:test'
import assert from 'node:assert/strict'
import { Lobby, inviteCode } from '../multiplayer.js'
import { DirectLink } from '../race-link.js'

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
  replace('crypto',{subtle:crypto.subtle,getRandomValues:values => values.fill(++next)})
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

// Run real Lobby instances against queued, in-memory data channels. Guests
// have no route to each other. A host broadcast reaches both live guests.
async function room(t, load, track) {
  const links=[], live=new Set(), queue=[]
  let clock=1000
  t.mock.method(performance,'now',()=>clock)
  t.mock.method(DirectLink.prototype,'open',async function(host) {
    links.push(this)
    return host ? '012345' : ''
  })
  t.mock.method(DirectLink.prototype,'send',function(packet,to) {
    const from=links.indexOf(this)
    const targets=from ? [0] : to===undefined ? [...live] : [to]
    for (const seat of targets) queue.push({from,seat,packet:structuredClone(packet)})
  })
  t.mock.method(DirectLink.prototype,'lock',function(){ this.locked=true })
  const logs=[0,1,2].map(()=>({tracks:[],loads:[],states:[],starts:[],removed:[]}))
  const drivers=logs.map((log,index)=>new Lobby({
    onTrack:id=>log.tracks.push(id),
    onPeer:(info,seat)=>{
      log.loads.push({seat,...info})
      return load?.(index,seat)
    },
    onState:(data,seat)=>log.states.push({seat,...data}),
    onStart:time=>{ log.grid=[...drivers[index].players.keys()]; log.starts.push(time) },
    onRemove:seat=>log.removed.push(seat)
  }))
  const [host,first,second]=drivers
  t.after(()=>drivers.forEach(lobby=>lobby.close()))
  const code=await host.create({car:'r35',paint:0,rain:true,track})
  await first.join(code,{car:'gt3rs',paint:1,rain:false,track:'bahrain'})
  await second.join(code,{car:'countach',paint:2,rain:false})
  function arrive(seat) {
    live.add(seat)
    links[0].events.open(seat)
    links[seat].events.open(0)
  }
  function leave(seat) {
    live.delete(seat)
    drivers[seat].close()
    links[0].events.left(seat)
  }
  async function flush() {
    do {
      while (queue.length) {
        const {from,seat,packet}=queue.shift()
        links[seat].events.packet(packet,from)
      }
      // Include acknowledgements produced by asynchronous car loads.
      await new Promise(resolve=>setImmediate(resolve))
    } while (queue.length)
  }
  async function start() {
    assert.ok(host.start())
    assert.equal(host.start(),false)
    await flush()
    assert.ok(links[0].locked)
    for (const seat of live) assert.deepEqual(logs[seat].starts,logs[0].starts)
    assert.ok(logs[0].starts.at(-1)>clock)
    clock=logs[0].starts.at(-1)
  }
  return {host,first,second,drivers,logs,arrive,leave,flush,start,queue}
}

const state={x:4,z:-50,yaw:1,lap:1,speed:27,elapsed:1,distance:30}
const finish={...state,elapsed:90,distance:2045,finished:true}

test('all three drivers load the host circuit before starting, including a late joiner', async t => {
  const {drivers,logs,arrive,flush,start}=await room(t,null,'monza')
  arrive(1)
  await flush()
  arrive(2)
  await flush()
  for (const [i,driver] of drivers.entries()) {
    assert.equal(driver.track,'monza')
    assert.deepEqual([...new Set(logs[i].tracks)],['monza'])
  }
  await start()
})

test('hosts and guests reject unknown circuits before loading a lobby', async t => {
  const {host,first,logs,arrive,flush,queue}=await room(t)
  await assert.rejects(new Lobby().create({car:'r35',paint:0,track:'unknown'}),/Unknown circuit/)
  arrive(1)
  const {packet,from}=queue.shift()
  host.receive(packet,from)
  const roster=queue[0].packet
  assert.equal(roster.type,'roster')
  first.receive({...roster,track:'unknown'},0)
  assert.equal(first.revision,0)
  assert.deepEqual(logs[1].tracks,[])
  await flush()
  assert.equal(first.track,'tsukuba')
  assert.ok(host.canStart)
})

test('a pair can start once both cars load, with the weather chosen by the host', async t => {
  let loaded
  const waiting=new Promise(resolve=>{loaded=resolve})
  const {host,first,logs,arrive,flush,start}=await room(t,i=>i===0?waiting:null)
  arrive(1)
  await flush()
  assert.deepEqual(logs[0].loads,[{seat:1,car:'gt3rs',paint:1,rain:true}])
  assert.equal(first.connected,false)
  assert.equal(host.start(),false)
  loaded()
  await flush()
  assert.ok(first.connected)
  assert.equal(first.start(),false)
  await start()
  assert.ok(host.send(finish))
  assert.equal(host.start(),false)
  assert.ok(first.send(finish))
  await flush()
  await start()
  assert.equal(host.epoch,2)
})

test('simultaneous joins require all three drivers to acknowledge the latest roster', async t => {
  let loaded
  const waiting=new Promise(resolve=>{loaded=resolve})
  const {host,drivers,logs,arrive,flush}=await room(t,(i,seat)=>i===1&&seat===2?waiting:null)
  arrive(1)
  arrive(2)
  await flush()
  assert.equal(host.revision,2)
  host.receive({type:'ready',revision:1},1)
  host.receive({type:'ready',revision:2,seat:1},2)
  assert.equal(host.start(),false)
  loaded()
  await flush()
  for (const [index,driver] of drivers.entries()) {
    assert.ok(driver.connected)
    assert.equal(driver.seat,index)
    assert.deepEqual(driver.players,host.players)
    assert.deepEqual(logs[index].loads.map(p=>p.seat).sort(),[0,1,2].filter(n=>n!==index))
    assert.ok(logs[index].loads.every(p=>p.rain))
  }
  assert.ok(host.canStart)
})

test('a third driver reopens loading and leaving before launch preserves a usable pair', async t => {
  const {host,second,arrive,leave,flush,start}=await room(t)
  arrive(1)
  await flush()
  assert.ok(host.canStart)
  arrive(2)
  assert.equal(host.start(),false)
  await flush()
  assert.equal(host.players.size,3)
  leave(1)
  await flush()
  assert.deepEqual([...second.players.keys()],[0,2])
  await start()
})

test('only validated state is relayed, ordered and attributed by the sending channel', async t => {
  const {host,first,logs,arrive,flush,start}=await room(t)
  arrive(1)
  arrive(2)
  await flush()
  await start()
  const packet={type:'state',id:1,seq:3,...state}
  for (const update of [{id:0},{id:2},{x:Infinity},{z:NaN},{lap:-1},{vx:0},{vz:123},{yawRate:Infinity},
    {vx:0,vz:-27,yawRate:21},{vx:NaN,vz:-27,yawRate:0},{vx:0,vz:-99,yawRate:0},{speed:9000},{elapsed:-2},{seq:1.5}])
    host.receive({...packet,...update},1)
  host.receive(packet,3)
  first.receive({...packet,seat:2},2)
  first.receive({...packet,seat:1},0)
  host.receive({type:'left',seat:2},1)
  await flush()
  assert.ok(logs.every(log=>!log.states.length))
  assert.equal(host.players.size,3)
  host.receive({...packet,seat:2,extra:'not propagated'},1)
  host.receive({...packet,seq:2},1)
  host.receive(packet,1)
  host.receive({...packet,seat:0,x:7},2)
  await flush()
  assert.deepEqual(logs[0].states.map(p=>[p.seat,p.x]),[[1,4],[2,7]])
  assert.deepEqual(logs[1].states,[logs[0].states[1]])
  assert.deepEqual(logs[2].states,[logs[0].states[0]])
  assert.ok(!Object.hasOwn(logs[0].states[0],'extra'))
  host.receive({...packet,seq:4,seat:2,finished:true,vx:0,vz:-27,yawRate:-.36},1)
  host.receive({...packet,seq:5,finished:true},1)
  await flush()
  assert.deepEqual([...host.results],[1])
  assert.equal(logs[2].states.length,2)
  assert.equal(logs[2].states.at(-1).finished,true)
  const {vx,vz,yawRate}=logs[2].states.at(-1)
  assert.deepEqual([vx,vz,yawRate],[0,-27,-.36])
})

test('only the host can rematch after all three finishes, including an invalid lap', async t => {
  const {host,first,second,drivers,logs,arrive,flush,start}=await room(t)
  arrive(1)
  arrive(2)
  await flush()
  await start()
  assert.ok(host.send(finish))
  assert.ok(first.send({...finish,invalid:true}))
  assert.equal(first.send(finish),false)
  await flush()
  assert.equal(host.start(),false)
  assert.ok(logs[2].states.find(p=>p.seat===1).invalid)
  assert.ok(second.send(finish))
  await flush()
  assert.ok(drivers.every(d=>d.peerFinished))
  assert.equal(first.start(),false)
  await start()
  assert.ok(drivers.every(d=>d.epoch===2&&!d.finished&&!d.peerFinished))
  assert.ok(first.send(state))
  await flush()
  assert.equal(logs[2].states.at(-1).finished,false)
})

test('a departure during a race leaves two drivers able to finish and rematch', async t => {
  const {host,second,logs,arrive,leave,flush,start}=await room(t)
  arrive(1)
  arrive(2)
  await flush()
  await start()
  leave(1)
  await flush()
  for (const log of [logs[0],logs[2]]) assert.deepEqual(log.removed,[1])
  assert.ok(host.send(finish))
  assert.ok(second.send(finish))
  await flush()
  await start()
  leave(2)
  assert.equal(host.connected,false)
  assert.equal(host.link,null)
})

test('closing during loading cannot acknowledge stale cars or reopen the room', async t => {
  let loaded
  const waiting=new Promise(resolve=>{loaded=resolve})
  const {drivers,logs,arrive,flush,queue}=await room(t,()=>waiting)
  arrive(1)
  arrive(2)
  await flush()
  assert.ok(logs.every(log=>log.loads.length===2))
  drivers.forEach(driver=>driver.close())
  loaded()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(queue.length,0)
  assert.ok(drivers.every(d=>!d.connected&&!d.link))
})

test('losing a guest after grid assignment preserves every remaining driver’s lane', async t => {
  const {host,drivers,logs,arrive,leave,flush,queue}=await room(t)
  arrive(1)
  arrive(2)
  await flush()
  assert.ok(host.start())
  while (queue[0].packet.type!=='start') {
    const {from,seat,packet}=queue.shift()
    drivers[seat].receive(packet,from)
  }
  leave(1)
  await flush()
  assert.deepEqual(logs[0].grid,[0,1,2])
  assert.deepEqual(logs[2].grid,logs[0].grid)
  assert.deepEqual(logs[0].removed,[1])
  assert.deepEqual(logs[2].removed,[1])
  assert.deepEqual([...host.players.keys()],[0,2])
})
