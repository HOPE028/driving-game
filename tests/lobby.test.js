import test from 'node:test'
import assert from 'node:assert/strict'
import { Lobby, driverLabel, inviteCode } from '../multiplayer.js'
import { avatars } from '../driver-profile.js'
import { defaultLaps, maxLaps } from '../session.js'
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
async function room(t, load, track, laps, contact, profiles=[]) {
  const links=[], live=new Set(), queue=[]
  let clock=1000
  t.mock.method(performance,'now',()=>clock)
  t.mock.method(DirectLink.prototype,'open',async function(host) {
    this.host=host
    links.push(this)
    return host ? '012345' : ''
  })
  t.mock.method(DirectLink.prototype,'send',function(packet,to) {
    const from=links.indexOf(this)
    const targets=from ? [0] : to===undefined ? [...live] : [to]
    for (const seat of targets) queue.push({from,seat,packet:structuredClone(packet)})
  })
  t.mock.method(DirectLink.prototype,'drop',function(seat){
    if (this.host && live.delete(seat)) this.events.left(seat)
  })
  const logs=[0,1,2].map(()=>({tracks:[],loads:[],states:[],starts:[],removed:[]}))
  const drivers=logs.map((log,index)=>new Lobby({
    onTrack:id=>log.tracks.push(id),
    onPeer:(info,seat)=>{
      log.loads.push({seat,...info})
      return load?.(index,seat)
    },
    onState:(data,seat)=>log.states.push({seat,...data}),
    onStart:(time,laps)=>{ log.grid=[...drivers[index].players.keys()]; log.starts.push(time); log.laps=laps },
    onRemove:seat=>log.removed.push(seat)
  }))
  const [host,first,second]=drivers
  t.after(()=>drivers.forEach(lobby=>lobby.close()))
  const code=await host.create({car:'r35',paint:0,rain:true,track,laps,contact,...profiles[0]})
  await first.join(code,{car:'gt3rs',paint:1,rain:false,track:'bahrain',laps:7,...profiles[1]})
  await second.join(code,{car:'countach',paint:2,rain:false,...profiles[2]})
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
  async function flush({legacy=false}={}) {
    do {
      while (queue.length) {
        const {from,seat,packet}=queue.shift()
        if (legacy) {
          delete packet.contact
          delete packet.crashSimulator
        }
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
    assert.equal(logs[0].laps,host.laps)
    for (const seat of live) {
      assert.deepEqual(logs[seat].starts,logs[0].starts)
      assert.equal(logs[seat].laps,host.laps)
    }
    assert.ok(logs[0].starts.at(-1)>clock)
    clock=logs[0].starts.at(-1)
  }
  return {host,first,second,drivers,logs,arrive,leave,flush,start,queue,advance:ms=>{clock+=ms}}
}

const state={x:4,z:-50,yaw:1,lap:1,speed:27,elapsed:1,distance:30}
const finish={...state,elapsed:270,lap:3,distance:3*2045,finished:true}

test('rosters share normalized public profiles, preserve legacy seats and exclude account data', async t => {
  const profiles=[{name:'Turn_1',avatar:0,stats:{laps:9}},{name:'  Apex６  ',avatar:7,account:42}]
  const {drivers,arrive,queue,flush,start,logs}=await room(t,null,'monza',3,false,profiles)
  arrive(1)
  arrive(2)
  assert.deepEqual(queue[0].packet.info,{car:'gt3rs',paint:1,rain:false,name:'Apex6',avatar:7})
  assert.deepEqual(queue[1].packet.info,{car:'countach',paint:2,rain:false})
  await flush()
  for (const {players} of drivers) {
    assert.deepEqual(players.get(0),{car:'r35',paint:0,rain:true,name:'Turn_1',avatar:0})
    assert.equal(driverLabel(players.get(0)),avatars[0]+' Turn_1')
    assert.equal(driverLabel(players.get(1)),avatars[7]+' Apex6')
    assert.equal(driverLabel(players.get(2)),'')
  }
  await start()
  assert.ok(drivers[1].send({...state,name:'Changed',avatar:0}))
  await flush()
  assert.ok(!Object.hasOwn(logs[2].states[0],'name'))
  assert.equal(drivers[2].players.get(1).name,'Apex6')
})

test('host and guests strip unsafe profile fields independently and keep their own identity', async t => {
  const {host,first,arrive,queue,flush,start}=await room(t,null,'monza',3,false,
    [null,{name:'Driver7',avatar:3}])
  arrive(1)
  const hello=queue.shift().packet
  Object.assign(hello.info,{name:'<svg onload=alert(1)>',avatar:4,verified:true})
  host.receive(hello,1)
  const roster=queue[0].packet
  assert.deepEqual(roster.players[1],{seat:1,car:'gt3rs',paint:1,rain:true})
  Object.assign(roster.players[0],{name:'Driver8',avatar:'https://example.invalid/1',stats:{}})
  Object.assign(roster.players[1],{name:'Impostor',avatar:1})
  await flush()
  assert.deepEqual(first.players.get(0),{car:'r35',paint:0,rain:true,name:'Driver8'})
  assert.equal(driverLabel(first.players.get(1)),avatars[3]+' Driver7')
  for (const avatar of [-1,avatars.length,1.5,Infinity,{},'0',null]) {
    assert.equal(driverLabel({name:'Driver8',avatar}),'Driver8')
  }
  for (const name of ['A'.repeat(21),'🚗','<b>','R3T4RD','F4G_G0T',{},['Apex'],null]) assert.equal(driverLabel({name,avatar:1}),'')
  await start()
})

test('motion stays at 20 Hz at different frame rates', async t => {
  const {host,first,arrive,flush,start,advance,queue}=await room(t)
  arrive(1)
  await flush()
  await start()
  for (const fps of [20,24,25,30,45,60,90,120,144]) {
    advance(1000)
    const before=host.sent
    for(let i=0;i<fps*5;i++){
      host.send({...state,elapsed:(performance.now()-host.deadline)/1000})
      advance(1000/fps)
    }
    assert.equal(host.sent-before,100,'Motion count at '+fps+' FPS')
  }
  assert.equal(queue.length,host.sent)
  await flush()
  assert.equal(first.received.get(0),host.sent)
})

test('alternating long and short frames keep the 20 Hz motion clock',async t=>{
  const {host,arrive,flush,start,advance,queue}=await room(t)
  arrive(1)
  await flush()
  await start()
  for(let i=0;i<300;i++){
    host.send({...state,elapsed:(performance.now()-host.deadline)/1000})
    advance(i%2?1000/60:50)
  }
  assert.equal(host.sent,200)
  assert.equal(queue.length,200)
  for(let i=1;i<queue.length;i++){
    const gap=queue[i].packet.elapsed-queue[i-1].packet.elapsed
    assert.ok(gap>.015&&gap<.068)
  }
})

test('an uneven 25 FPS drive can send on the short frame after a missed tick',async t=>{
  const {host,arrive,flush,start,advance,queue}=await room(t)
  arrive(1)
  await flush()
  await start()
  for(let i=0;i<250;i++){
    host.send({...state,elapsed:(performance.now()-host.deadline)/1000})
    advance(i%2?16:64)
  }
  // Avoid falling back to one packet per pair of frames (12.5 Hz).
  assert.ok(host.sent>=185&&host.sent<=200)
  assert.equal(queue.length,host.sent)
  for(let i=2;i<queue.length;i++){
    const at=queue[i].packet.elapsed
    assert.ok(at-queue[i-1].packet.elapsed>=.0125)
    assert.ok(at-queue[i-2].packet.elapsed>=.049)
  }
})

test('a slow renderer does not get stuck sending every other frame',async t=>{
  const {host,arrive,flush,start,advance}=await room(t)
  arrive(1)
  await flush()
  await start()
  // About 16 FPS on a shared GPU. Slip past 100 ms, then a new
  // position is available on the next frame just 18 ms later.
  for(let i=0;i<160;i++){
    assert.ok(host.send({...state,elapsed:(performance.now()-host.deadline)/1000}))
    advance(i%2?18:107)
  }
  assert.equal(host.sent,160)
  advance(232)
  assert.ok(host.send(state))
  advance(18)
  assert.equal(host.send(state),false)
  advance(32)
  assert.ok(host.send(state))
})

test('a late frame never causes a motion burst or delays a finish', async t => {
  const {host,arrive,flush,start,advance}=await room(t)
  arrive(1)
  await flush()
  await start()
  assert.ok(host.send(state))
  advance(90)
  assert.ok(host.send(state))
  advance(10)
  assert.equal(host.send(state),false)
  advance(15)
  assert.ok(host.send(state))
  advance(5000)
  assert.equal(host.send({...state,speed:NaN}),false)
  assert.ok(host.send(state))
  advance(35)
  assert.equal(host.send(state),false)
  advance(15)
  assert.ok(host.send(state))
  assert.ok(host.send(finish))
  assert.equal(host.send(finish),false)
  assert.equal(host.sent,6)
})

test('no contact is the default and malformed modes cannot enter a lobby', async t => {
  const {host,first,arrive,queue,flush}=await room(t)
  const invalid=[null,1,0,'true','false',{},[]]
  for (const contact of invalid) {
    await assert.rejects(new Lobby().create({car:'r35',paint:0,contact}),/contact/)
    assert.equal(host.setContact(contact),false)
  }
  assert.equal(host.setContact(undefined),false)
  assert.equal(host.contact,false)
  arrive(1)
  host.receive(queue.shift().packet,1)
  for (const contact of invalid) first.receive({...queue[0].packet,contact},0)
  assert.equal(first.revision,0)
  assert.equal(first.contact,null)
  await flush()
  assert.equal(first.contact,false)
  assert.ok(host.canStart)
})

test('only the host can edit contact and every driver must confirm the latest setting through rematches', async t => {
  const {host,first,drivers,logs,arrive,flush,start}=await room(t)
  assert.ok(host.setContact(true))
  arrive(1)
  await flush()
  assert.equal(first.contact,true)
  assert.equal(first.setContact(false),false)
  assert.ok(host.setContact(true))
  assert.ok(host.canStart)
  const old=host.revision
  assert.ok(host.setContact(false))
  assert.ok(host.setContact(true))
  await new Promise(resolve=>setImmediate(resolve))
  host.receive({type:'ready',revision:old,laps:3,contact:true},1)
  host.receive({type:'ready',revision:host.revision,laps:3,contact:false},1)
  assert.equal(host.start(),false)
  await flush()
  assert.ok(host.canStart)
  arrive(2)
  await flush()
  assert.ok(logs.every(log=>log.loads.length===2))
  assert.ok(drivers.every(driver=>driver.contact===true))
  await start()
  assert.equal(host.setContact(false),false)
  for (const driver of drivers) assert.ok(driver.send(finish))
  await flush()
  assert.equal(host.setContact(false),false)
  await start()
  assert.ok(drivers.every(driver=>driver.contact===true && driver.epoch===2))
})

test('a legacy guest blocks contact but can still race when the host switches it off', async t => {
  const {host,first,arrive,flush}=await room(t,null,'tsukuba',3,true)
  let message
  host.events.onStatus=(_,detail)=>{message=detail}
  arrive(1)
  await flush({legacy:true})
  assert.equal(first.contact,false)
  assert.equal(host.start(),false)
  assert.match(message,/turn contact off/i)
  assert.ok(host.setContact(false))
  await flush({legacy:true})
  assert.ok(host.start())
  await flush({legacy:true})
  assert.equal(host.epoch,1)
  assert.equal(first.epoch,1)
})

test('contact locks during launch and every start packet must agree on the mode', async t => {
  const {host,first,drivers,arrive,flush,queue}=await room(t,null,'tsukuba',3,true)
  arrive(1)
  await flush()
  assert.ok(host.start())
  assert.equal(host.setContact(false),false)
  for (const type of ['prepare','armed','start','ack']) {
    const {packet,seat,from}=queue.shift()
    assert.equal(packet.type,type)
    assert.equal(packet.contact,true)
    const recipient=drivers[seat]
    for (const contact of [undefined,false,'true']) recipient.receive({...packet,contact},from)
    assert.equal(queue.length,0)
    assert.equal(recipient.epoch,0)
    recipient.receive(packet,from)
  }
  assert.equal(host.epoch,1)
  assert.equal(first.epoch,1)
})

test('Crash simulator is a separate host rule confirmed by every seat before a start', async t => {
  const {host,first,second,drivers,arrive,queue,flush,start}=await room(t)
  assert.equal(host.crashSimulator,false)
  const bad=[null,0,1,'true',[],{}]
  for (const crashSimulator of bad) {
    await assert.rejects(new Lobby().create({car:'r35',paint:0,crashSimulator}),/Crash simulator/)
    assert.equal(host.setCrashSimulator(crashSimulator),false)
  }
  arrive(1)
  host.receive(queue.shift().packet,1)
  for (const crashSimulator of bad) first.receive({...queue[0].packet,crashSimulator},0)
  assert.equal(first.revision,0)
  await flush()
  assert.equal(first.setCrashSimulator(true),false)
  const old=host.revision
  assert.ok(host.setCrashSimulator(true))
  await new Promise(resolve=>setImmediate(resolve))
  for (const crashSimulator of [...bad,undefined,false]) {
    host.receive({type:'ready',revision:host.revision,laps:3,contact:false,crashSimulator},1)
  }
  host.receive({type:'ready',revision:old,laps:3,crashSimulator:true},1)
  assert.equal(host.start(),false)
  await flush()
  arrive(2)
  await flush()
  assert.ok(drivers.every(d=>d.crashSimulator && !d.contact))
  assert.ok(host.setContact(true))
  await flush()
  await start()
  assert.ok(drivers.every(d=>d.crashSimulator && d.contact && !d.setCrashSimulator(false)))
  assert.ok(host.send(finish) && first.send(finish))
  await flush()
  assert.equal(host.setCrashSimulator(false),false)
  assert.ok(second.send(finish))
  await flush()
  assert.ok(host.canEditRematch)
  assert.equal(first.setCrashSimulator(false),false)
  assert.ok(host.setCrashSimulator(false))
  const stale=queue[0].packet
  await flush()
  assert.ok(drivers.every(d=>d.inRace && d.finished && !d.crashSimulator))
  assert.ok(host.setCrashSimulator(true))
  // No round trip between changing the rule and clicking Rematch.
  await start()
  first.receive(stale,0)
  assert.ok(drivers.every(d=>d.epoch===2 && d.crashSimulator))
  assert.ok(host.endRace())
  await flush()
  assert.ok(drivers.every(d=>d.crashSimulator && !d.inRace))
})

test('omitted Crash simulator fields allow legacy races only with the rule off', async t => {
  const {host,first,arrive,flush,advance}=await room(t,null,'tsukuba',3,false,[{crashSimulator:true}])
  let message
  host.events.onStatus=(_,detail)=>{message=detail}
  arrive(1)
  await flush({legacy:true})
  assert.equal(first.crashSimulator,false)
  assert.equal(host.start(),false)
  assert.match(message,/Turn Crash simulator off/i)
  assert.ok(host.setCrashSimulator(false))
  await flush({legacy:true})
  assert.ok(host.start())
  await flush({legacy:true})
  assert.ok(host.inRace && first.inRace)
  advance(4000)
  assert.ok(host.send(finish) && first.send(finish))
  await flush({legacy:true})
  assert.ok(host.canStart)
  assert.equal(host.setCrashSimulator(true),false)
})

test('each phase of initial launch and rematch rejects a mismatched Crash simulator rule', async t => {
  const {host,first,drivers,arrive,flush,queue,advance}=await room(t)
  arrive(1)
  await flush()
  for (let epoch=0;epoch<2;epoch++) {
    const enabled=epoch===0
    assert.ok(host.setCrashSimulator(enabled))
    await flush()
    assert.ok(host.start())
    assert.equal(host.setCrashSimulator(!enabled),false)
    for (const type of ['prepare','armed','start','ack']) {
      const {packet,seat,from}=queue.shift()
      assert.equal(packet.type,type)
      assert.equal(packet.crashSimulator,enabled)
      const recipient=drivers[seat]
      for (const crashSimulator of [!enabled,'true',null]) recipient.receive({...packet,crashSimulator},from)
      assert.equal(queue.length,0)
      assert.equal(recipient.epoch,epoch)
      recipient.receive(packet,from)
    }
    assert.ok(host.inRace && first.inRace)
    advance(4000)
    assert.ok(host.send(finish) && first.send(finish))
    await flush()
  }
})

test('repair counters relay with either simulator setting and survive a dropped update', async t => {
  const {host,first,logs,arrive,flush,start,advance,queue}=await room(t)
  arrive(1)
  arrive(2)
  await flush()
  await start()
  assert.ok(first.send({...state,repairs:1}))
  await flush()
  assert.equal(logs[2].states.at(-1).repairs,1)
  assert.ok(host.endRace() && host.setCrashSimulator(true))
  await flush()
  await start()
  for (const repairs of [true,-1,2.5,Infinity,'2']) {
    assert.ok(first.send({...state,repairs}))
    await flush()
    assert.equal(logs[0].states.at(-1).repairs,undefined)
    advance(60)
  }
  assert.ok(first.send({...state,repairs:1}))
  queue.shift()
  advance(60)
  assert.ok(first.send({...state,repairs:1}))
  await flush()
  assert.equal(logs[0].states.at(-1).repairs,1)
  assert.equal(logs[2].states.at(-1).repairs,1)
})

test('lap counts default to three and invalid counts cannot enter the room or roster', async t => {
  const {host,first,logs,arrive,queue,flush}=await room(t)
  assert.equal(defaultLaps,3)
  assert.equal(maxLaps,99)
  assert.equal(host.laps,3)
  const invalid=[null,0,-1,1.25,100,NaN,Infinity,'3',false]
  for (const laps of invalid) {
    await assert.rejects(new Lobby().create({car:'r35',paint:0,laps}),/laps/)
    assert.equal(host.setLaps(laps),false)
  }
  assert.equal(host.setLaps(undefined),false)
  assert.equal(host.laps,3)
  arrive(1)
  const {packet,from}=queue.shift()
  host.receive(packet,from)
  for (const laps of [...invalid,undefined]) first.receive({...queue[0].packet,laps},0)
  assert.equal(first.revision,0)
  assert.equal(first.laps,null)
  assert.deepEqual(logs[1].loads,[])
  await flush()
  assert.equal(first.laps,3)
  assert.ok(host.canStart)
})

test('only the host can edit the lap count and rapid edits must be acknowledged before launch', async t => {
  const {host,first,second,logs,arrive,flush,start,queue}=await room(t)
  assert.ok(host.setLaps(6))
  assert.equal(queue.length,0)
  arrive(1)
  await flush()
  assert.equal(first.laps,6)
  assert.equal(first.setLaps(2),false)
  assert.ok(host.setLaps(6))
  assert.ok(host.canStart)
  assert.equal(queue.length,0)
  assert.ok(host.setLaps(7))
  assert.ok(host.setLaps(8))
  assert.ok(host.setLaps(9))
  const stale=queue[0].packet
  // Even when the host has finished loading, a stale revision or a
  // mismatched count cannot unlock the start button.
  await new Promise(resolve=>setImmediate(resolve))
  host.receive({type:'ready',revision:stale.revision,laps:9},1)
  host.receive({type:'ready',revision:host.revision,laps:8},1)
  assert.equal(host.start(),false)
  await flush()
  first.receive(stale,0)
  assert.ok(host.canStart)
  assert.equal(first.laps,9)
  for (const log of logs.slice(0,2)) {
    assert.equal(log.loads.length,1)
    assert.equal(log.tracks.length,1)
  }
  arrive(2)
  await flush()
  assert.equal(second.laps,9)
  assert.ok(host.setLaps(1))
  await flush()
  assert.equal(first.laps,1)
  assert.equal(second.laps,1)
  await start()
  const one={...finish,lap:1,distance:2045,elapsed:90}
  for (const driver of [host,first,second]) assert.ok(driver.send(one))
  await flush()
  assert.equal(host.setLaps(4),false)
  await start()
  assert.equal(host.laps,1)
})

test('launch locks the lap count and guests reject inconsistent prepare and start messages', async t => {
  const {host,first,logs,arrive,flush,queue}=await room(t)
  arrive(1)
  await flush()
  first.receive({type:'prepare',id:1,laps:4},0)
  assert.equal(first.pending,null)
  assert.ok(host.start())
  assert.equal(host.setLaps(2),false)
  first.receive(queue.shift().packet,0)
  host.receive(queue.shift().packet,1)
  assert.equal(queue[0].packet.type,'start')
  first.receive({...queue[0].packet,laps:1},0)
  assert.equal(logs[1].starts.length,0)
  await flush()
  assert.equal(logs[1].laps,3)
  assert.equal(host.setLaps(4),false)
  host.close()
  assert.equal(host.setLaps(4),false)
})

test('out-of-range laps and premature finishes are neither sent nor accepted or relayed', async t => {
  const {host,first,second,logs,arrive,flush,start}=await room(t)
  arrive(1)
  arrive(2)
  await flush()
  await start()
  for (const data of [
    {...state,lap:0}, {...state,lap:1.1}, {...state,lap:4}, {...state,distance:2046},
    {...finish,lap:1,distance:2045}, {...finish,lap:2,distance:4090,invalid:true},
    {...finish,distance:6134}, {...finish,distance:6136},
  ]) {
    assert.equal(first.send(data),false)
    const packet={type:'state',id:1,seq:10,seat:1,...data}
    host.receive(packet,1)
    second.receive(packet,0)
  }
  await flush()
  assert.ok(logs.every(log=>log.states.length===0))
  assert.equal(host.results.size,0)
  assert.equal(second.results.size,0)
  assert.ok(first.send({...state,lap:2,distance:2110}))
  await flush()
  assert.equal(logs[2].states[0].distance,2110)
  assert.ok(first.send(finish))
  await flush()
  assert.deepEqual([...second.results],[1])
})

test('the full 99-lap Monza distance reaches host and relayed rivals', async t => {
  const {first,logs,arrive,flush,start}=await room(t,null,'monza',99)
  arrive(1)
  arrive(2)
  await flush()
  await start()
  const distance=99*5793
  assert.ok(first.send({...state,lap:99,distance:distance-5,elapsed:14000}))
  assert.ok(first.send({...finish,lap:99,distance,elapsed:14001}))
  await flush()
  for (const log of [logs[0],logs[2]]) {
    assert.deepEqual(log.states.map(p=>[p.distance,p.finished]),[[distance-5,false],[distance,true]])
  }
})

test('all three drivers load the host circuit and lap count, including a late joiner', async t => {
  const {drivers,logs,arrive,flush,start}=await room(t,null,'monza',12)
  arrive(1)
  await flush()
  arrive(2)
  await flush()
  for (const [i,driver] of drivers.entries()) {
    assert.equal(driver.track,'monza')
    assert.equal(driver.laps,12)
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
  host.receive({type:'ready',revision:1,laps:3},1)
  host.receive({type:'ready',revision:2,seat:1,laps:3},2)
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
  host.receive({...packet,seat:2,reversing:true,extra:'not propagated'},1)
  host.receive({...packet,seq:2},1)
  host.receive(packet,1)
  host.receive({...packet,seat:0,x:7,reversing:'false'},2)
  await flush()
  assert.deepEqual(logs[0].states.map(p=>[p.seat,p.x]),[[1,4],[2,7]])
  assert.deepEqual(logs[1].states,[logs[0].states[1]])
  assert.deepEqual(logs[2].states,[logs[0].states[0]])
  assert.equal(logs[2].states[0].reversing,true)
  assert.ok(!logs[1].states[0].reversing)
  assert.ok(!Object.hasOwn(logs[0].states[0],'extra'))
  host.receive({...packet,...finish,seq:4,seat:2,vx:0,vz:-27,yawRate:-.36},1)
  host.receive({...packet,...finish,seq:5},1)
  await flush()
  assert.deepEqual([...host.results],[1])
  assert.equal(logs[2].states.length,2)
  assert.equal(logs[2].states.at(-1).finished,true)
  const {vx,vz,yawRate}=logs[2].states.at(-1)
  assert.deepEqual([vx,vz,yawRate],[0,-27,-.36])
})

test('optional crash motion is bounded and relayed in both modes without changing finish ownership', async t => {
  for(const contact of [false,true])await t.test(contact?'solid':'pass-through',async t=>{
    const {host,first,logs,arrive,flush,start}=await room(t,null,'tsukuba',3,contact)
    arrive(1)
    arrive(2)
    await flush()
    await start()
    const packet={type:'state',id:1,seq:1,...state}
    for(const crash of [null,{},[],[1,2],[0,0,0,0,0,0,0],[-1,0,0,0,0,0],
        [251,0,0,0,0,0],[1,NaN,0,0,0,0],[1,0,4,0,0,0],[1,0,0,Infinity,0,0],
        [1,0,0,0,11,0],[1,0,0,0,0,-18],[1,0,'0',0,0,0]]){
      host.receive({...packet,crash},1)
    }
    assert.equal(logs[0].states.length,0)
    const crash=[2.5,-.2,Math.PI,3,-9,17]
    assert.ok(first.send({...state,crash,groundY:100,body:{m:1}}))
    await flush()
    for(const log of [logs[0],logs[2]]){
      assert.deepEqual(log.states[0].crash,crash)
      assert.equal(log.states[0].seat,1)
      assert.ok(!('groundY' in log.states[0]||'body' in log.states[0]))
    }
    host.receive({...packet,...finish,seq:2,seat:2,crash:[Infinity]},1)
    await flush()
    assert.deepEqual([...host.results],[1])
    assert.ok(logs[2].states[1].finished)
    assert.ok(!('crash' in logs[2].states[1]))
  })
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
  assert.ok(host.inRace && host.returnToLobby())
  assert.ok(host.link && !host.link.locked)
  assert.deepEqual([...host.players.keys()],[0])
})

test('a parked host keeps both guests racing, then reuses the room and models with new rules', async t => {
  const {host,first,second,drivers,logs,arrive,flush,start}=await room(t)
  const returns=[0,0,0]
  drivers.forEach((driver,i)=>driver.events.onReturn=()=>returns[i]++)
  arrive(1)
  arrive(2)
  await flush()
  await start()
  const original=host.link
  assert.ok(host.returnToLobby())
  assert.equal(host.returnToLobby(),false)
  assert.equal(host.send(state),false)
  await flush()
  assert.deepEqual(returns,[1,0,0])
  assert.ok(first.send(state))
  assert.ok(second.send(finish))
  await flush()
  assert.equal(logs[1].states.at(-1).seat,2)
  assert.equal(logs[2].states.at(-1).seat,1)
  assert.equal(host.setLaps(2),false)
  assert.equal(host.start(),false)
  assert.equal(first.endRace(),false)
  assert.ok(second.returnToLobby())
  await flush()
  assert.ok(first.send(finish))
  assert.ok(first.returnToLobby())
  await flush()
  assert.ok(drivers.every(d=>d.connected && !d.inRace && d.players.size===3))
  assert.deepEqual(returns,[1,1,1])
  assert.equal(host.link,original)
  assert.ok(!original.locked && host.setLaps(2) && host.setContact(true))
  await flush()
  await start()
  assert.ok(drivers.every(d=>d.epoch===2 && d.contact && d.laps===2 && !d.returned.size))
  assert.ok(logs.every(log=>log.loads.length===2 && log.tracks.length===1))
})

test('a guest can only retire its own car, and an old return cannot retire the next grid', async t => {
  const {host,first,second,drivers,logs,arrive,flush,start}=await room(t)
  arrive(1)
  arrive(2)
  await flush()
  await start()
  const retired=[]
  second.events.onWithdraw=seat=>retired.push(seat)
  const forged={type:'back',id:1,seat:2}
  host.receive(forged,1)
  host.receive(forged,1)
  host.receive({type:'state',id:1,seq:9,...finish},1)
  await flush()
  assert.deepEqual(retired,[1])
  assert.ok(drivers.every(d=>d.players.size===3 && d.returned.has(1) && d.inRace))
  assert.equal(first.send(state),false)
  assert.deepEqual(logs[2].states,[])
  assert.ok(host.send(state))
  await flush()
  assert.deepEqual(logs[1].states,[])
  assert.ok(host.endRace())
  await flush()
  assert.ok(drivers.every(d=>!d.inRace && !d.returned.size))
  await start()
  host.receive(forged,1)
  second.receive(forged,0)
  assert.ok(drivers.every(d=>d.inRace && !d.returned.size))
  assert.ok(first.send(state))
})

test('one driver can finish after a rival returns, and both keep their seats', async t => {
  const {host,first,arrive,flush,start}=await room(t)
  arrive(1)
  await flush()
  await start()
  assert.ok(first.returnToLobby())
  await flush()
  assert.ok(host.connected && host.inRace && host.send(finish))
  assert.ok(!host.canStart && host.returnToLobby())
  await flush()
  await start()
  assert.ok(first.send(finish) && host.send(finish))
  await flush()
  assert.ok(host.canStart)
  // A rematch and a return can cross on the wire.
  assert.ok(host.start() && first.returnToLobby())
  await flush()
  assert.ok(!host.inRace && !first.inRace && !host.pending && host.canStart)
  await start()
})

test('the same code admits a fresh third seat after prior rounds', async t => {
  const {host,first,second,arrive,flush,start}=await room(t)
  arrive(1)
  await flush()
  await start()
  assert.ok(host.endRace())
  await flush()
  arrive(2)
  await flush()
  assert.equal(second.epoch,1)
  assert.ok(host.start())
  await flush()
  assert.ok([host,first,second].every(d=>d.epoch===2 && d.inRace))
})

test('only the host can remove a guest and only between races', async t => {
  const {host,first,second,arrive,flush,start}=await room(t)
  arrive(1)
  arrive(2)
  await flush()
  assert.equal(first.kick(2),false)
  assert.equal(host.kick(0),false)
  await start()
  assert.equal(host.kick(1),false)
  host.endRace()
  await flush()
  assert.ok(host.kick(1))
  await flush()
  assert.ok(!first.link && host.canStart && second.connected)
  assert.deepEqual([...second.players.keys()],[0,2])
  await start()
})

test('losing both guests while the grid is locked frees both seats', async t => {
  const {host,drivers,arrive,leave,flush,queue}=await room(t)
  arrive(1)
  arrive(2)
  await flush()
  assert.ok(host.start())
  while (queue[0].packet.type!=='start') {
    const {from,seat,packet}=queue.shift()
    drivers[seat].receive(packet,from)
  }
  leave(1)
  leave(2)
  assert.deepEqual([...host.players.keys()],[0])
  assert.ok(!host.pending && !host.link.locked && !host.inRace)
})

test('an unconfirmed countdown returns the whole room to ready without reusing the failed race ID', async t => {
  t.mock.timers.enable({apis:['setTimeout','setInterval']})
  const {host,first,arrive,queue,flush,drivers}=await room(t)
  arrive(1)
  await flush()
  host.start()
  while (queue[0].packet.type!=='ack') {
    const {from,seat,packet}=queue.shift()
    drivers[seat].receive(packet,from)
  }
  const stale=queue.shift().packet
  assert.ok(first.inRace && host.pending)
  t.mock.timers.tick(3000)
  await flush()
  assert.ok(!first.inRace && host.canStart && host.start())
  host.receive(stale,1)
  await flush()
  assert.ok(first.inRace && host.inRace && first.epoch===2 && host.epoch===2)
})

test('a delayed local heartbeat allows buffered replies to arrive before timing out a guest', async t => {
  const {host,first,arrive,advance,flush,start}=await room(t)
  arrive(1)
  await flush()
  await start()
  advance(25000)
  host.checkConnections()
  first.checkConnections()
  await flush()
  advance(2000)
  host.checkConnections()
  assert.ok(first.inRace && host.inRace && host.connected)
  // A truly unresponsive driver still releases the seat.
  for(let i=0;i<11;i++){
    advance(2000)
    host.checkConnections()
  }
  assert.ok(host.inRace && !host.players.has(1))
  assert.ok(host.returnToLobby() && !host.link.locked)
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

for(const [id,length] of [['mesa',3300],['kelo',3950]]) {
  test(id+' shares the stage, grid and finish distance with both guests',async t=>{
    const {drivers,first,logs,arrive,flush,start}=await room(t,null,id,2,true)
    arrive(1)
    arrive(2)
    await flush()
    await start()
    for(const driver of drivers){
      assert.equal(driver.track,id)
      assert.equal(driver.lapLength,length)
      assert.equal(driver.contact,true)
    }
    assert.ok(first.send({...finish,lap:2,distance:2*length}))
    await flush()
    for(const log of [logs[0],logs[2]])assert.equal(log.states.at(-1).distance,2*length)
  })
}

test('a guest waits for the selected course and shares one load across roster changes',async t=>{
  const {host,first,arrive,flush,start}=await room(t,null,'eifel')
  let release
  const pending=new Promise(resolve=>{release=resolve})
  const requests=[]
  first.events.onTrack=id=>{requests.push(id);return pending}
  arrive(1)
  await flush()
  assert.equal(host.start(),false)
  assert.ok(host.setLaps(4))
  await flush()
  assert.equal(first.connected,false)
  assert.equal(host.start(),false)
  assert.deepEqual(requests,['eifel'])
  release()
  await flush()
  assert.equal(first.connected,true)
  await start()
})

test('a host can change course and car before friends join, and all wait for the original load',async t=>{
  const {host,first,logs,arrive,flush,start}=await room(t)
  const link=host.link, cars=[]
  let release
  host.events.onCar=async info=>{
    cars.push(info)
    await new Promise(resolve=>{release=resolve})
  }
  assert.ok(host.canEditCar && host.canEditTrack && host.canEditRules)
  assert.equal(first.canEditCar,false)
  assert.ok(host.setTrack('monza',false) && host.setCar('sti',3))
  assert.deepEqual(cars,[{car:'sti',paint:3,rain:false}])
  assert.deepEqual(logs[0].tracks,['monza'])
  arrive(1)
  await flush()
  assert.equal(host.start(),false)
  assert.equal(cars.length,1)
  assert.equal(first.track,'monza')
  assert.deepEqual(first.players.get(0),cars[0])
  release()
  await flush()
  await start()
  assert.equal(first.lapLength,5793)
  assert.equal(host.link,link)
})

test('concurrent changes preserve each driver’s identity, car, paint and seat',async t=>{
  const profiles=[{name:'Apex1',avatar:0},{name:'Apex2',avatar:2},{name:'Apex3',avatar:4}]
  const {host,first,second,drivers,arrive,queue,flush,logs,start}=await room(t,null,'tsukuba',3,true,profiles)
  const cars=[[],[],[]]
  drivers.forEach((d,i)=>{d.events.onCar=info=>cars[i].push(info)})
  arrive(1)
  arrive(2)
  await flush()
  assert.ok(first.canEditCar && !first.canEditRules && !first.canEditTrack)
  assert.ok(first.setCar('f1',6))
  assert.equal(first.info.car,'gt3rs')
  assert.deepEqual(cars[1],[])
  const edit=queue[0].packet
  Object.assign(edit,{seat:2,name:'Other',avatar:5,track:'monza',rain:true})
  assert.ok(second.setCar('raptor',0))
  assert.ok(host.setCar('r35',5) && host.setTrack('bahrain',false) && host.setLaps(2))
  assert.equal(host.start(),false)
  await flush()
  const expected=[['r35',5],['f1',6],['raptor',0]]
  for (const [seat,d] of drivers.entries()) {
    assert.equal(d.track,'bahrain')
    assert.equal(d.laps,2)
    assert.ok(d.contact)
    assert.deepEqual(d.players,host.players)
    assert.deepEqual(d.info,{...profiles[seat],rain:false,car:expected[seat][0],paint:expected[seat][1]})
    assert.deepEqual(cars[seat].map(({car,paint})=>[car,paint]),[expected[seat]])
    // Seat zero only changed paint. Keep its model and refresh the finish.
    assert.deepEqual(logs[seat].removed.sort(),[1,2].filter(s=>s!==seat))
    if (seat) assert.equal(logs[seat].loads.findLast(r=>r.seat===0).paint,5)
  }
  const revision=host.revision
  host.receive({...edit,car:'sti'},1)
  assert.equal(host.revision,revision)
  await start()
  host.endRace()
  await flush()
  assert.ok(first.setCar('sti',1) && host.setRain(true))
  await flush()
  assert.ok(drivers.every(d=>d.players.get(1).car==='sti' && d.info.rain))
  await start()
})

test('edits reject invalid choices, unrequested substitutions and changes during a race',async t=>{
  const {host,first,arrive,flush,queue}=await room(t)
  arrive(1)
  await flush()
  assert.ok(!first.setTrack('monza') && !first.setRain(false))
  assert.ok(!host.setTrack('drift') && !host.setTrack('city') && !host.setRain('false'))
  for (const [car,paint] of [['unknown',1],['r35',-1],['r35',7],['r35',1.5],['f1','1']]) {
    assert.ok(!first.setCar(car,paint) && !host.setCar(car,paint))
    host.receive({type:'edit',epoch:0,id:1,car,paint},1)
  }
  assert.ok(host.canStart && !queue.length)
  assert.ok(first.setCar('s13',1))
  host.receive(queue.shift().packet,1)
  const forged=structuredClone(queue[0].packet)
  forged.players[1].paint=4
  first.receive(forged,0)
  assert.equal(first.info.car,'gt3rs')
  await flush()
  assert.equal(first.info.car,'s13')
  assert.ok(host.start())
  assert.ok(!host.setCar('sti',1) && !host.setTrack('monza') && !host.reloadTrack())
  host.receive({type:'edit',epoch:0,id:2,car:'f1',paint:1},1)
  await flush()
  assert.ok(first.returnToLobby())
  await flush()
  for(const d of [host,first]) {
    assert.ok(!d.canEditCar && !d.canEditRules && !d.canEditTrack)
    assert.ok(!d.setCar('r35',0) && !d.reloadTrack())
  }
  host.receive({type:'edit',epoch:1,id:3,car:'f1',paint:1},1)
  assert.ok(host.inRace && host.players.get(1).car==='s13')
})

test('rapid guest edits coalesce and local map detail reloads gate readiness',async t=>{
  const {host,first,arrive,flush,queue,logs}=await room(t)
  arrive(1)
  await flush()
  const cars=[]
  let release
  first.events.onCar=info=>cars.push(info.car)
  first.events.onTrack=()=>new Promise(resolve=>{release=resolve})
  assert.ok(first.setCar('sti',0) && first.reloadTrack())
  assert.ok(first.setCar('countach',3) && first.setCar('s13',2))
  assert.equal(queue.length,1)
  await flush()
  assert.deepEqual(cars,['s13'])
  assert.equal(host.players.get(1).paint,2)
  assert.equal(host.start(),false)
  assert.deepEqual(logs[0].tracks,['tsukuba'])
  release()
  await flush()
  assert.ok(host.canStart && host.reloadTrack())
  assert.equal(host.start(),false)
  await flush()
  assert.ok(host.canStart)
  assert.deepEqual(logs[0].tracks,['tsukuba','tsukuba'])
})

test('stale downloads cannot unlock a new course, and failed loads can be retried in the same lobby',async t=>{
  t.mock.timers.enable({apis:['setTimeout','setInterval']})
  const {host,first,arrive,flush,start}=await room(t)
  arrive(1)
  await flush()
  const links=[host.link,first.link]
  let release,reject,tries=0
  first.events.onTrack=id=>{
    if (id==='monza') return new Promise((_,fail)=>{reject=fail})
    if (id==='bahrain') return new Promise(resolve=>{release=resolve})
  }
  assert.ok(host.setTrack('monza') && host.setTrack('bahrain'))
  await flush()
  reject(Error('stale'))
  await flush()
  assert.ok(!first.loadFailed && !host.canStart)
  release()
  await flush()
  assert.ok(host.canStart)
  first.events.onCar=async ()=>{if (!tries++) throw Error('interrupted')}
  assert.ok(first.setCar('f1',1))
  await flush()
  assert.ok(first.loadFailed && !host.canStart)
  t.mock.timers.tick(91000)
  await flush()
  assert.ok(first.retryLoad())
  await flush()
  assert.ok(!first.loadFailed && !first.retryLoad())
  assert.equal(tries,2)
  assert.equal(host.link,links[0])
  assert.equal(first.link,links[1])
  await start()
})

test('older builds can still race without receiving incompatible changes',async t=>{
  const {host,first,arrive,leave,flush,queue,start}=await room(t)
  arrive(1)
  const hello=queue.shift().packet
  delete hello.edits
  host.receive(hello,1)
  delete queue[0].packet.edits
  await flush()
  assert.ok(!first.canEditCar && !first.setCar('f1',2))
  assert.ok(!host.canEditTrack && !host.setTrack('monza'))
  assert.ok(host.setRain(false) && host.setCar('raptor',3))
  await flush()
  await start()
  host.endRace()
  await flush()
  leave(1)
  assert.ok(host.canEditTrack && host.setTrack('monza'))
})

test('a guest edit crossing launch cancels only that preparation and keeps the latest choice',async t=>{
  const {host,first,second,drivers,logs,arrive,flush,start}=await room(t)
  arrive(1)
  arrive(2)
  await flush()
  assert.ok(host.start() && first.setCar('f1',2))
  assert.ok(first.setCar('raptor',3) && first.setCar(first.selection.car,6))
  assert.equal(first.canStart,false)
  await flush()
  assert.ok(logs.every(log=>log.starts.length===0))
  assert.ok(drivers.every(d=>d.canStart && d.players.get(1).car==='raptor' && d.players.get(1).paint===6))
  assert.ok(host.start())
  host.receive({type:'defer',id:1},1)
  await flush()
  assert.ok(host.inRace && first.inRace && second.inRace)
  assert.ok(host.endRace())
  await flush()
  await start()
})
