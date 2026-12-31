import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as flush,setTimeout as wait} from 'node:timers/promises'
import {Lobby} from '../multiplayer.js'
import {quickRules} from '../tracks.js'
import {DirectLink} from '../race-link.js'
import {localSignaling} from './local-signaling.mjs'

const garage={car:'r35',paint:1,name:'TestDriver',avatar:2,track:'monza',rain:true,laps:7,contact:true,crashSimulator:true}

// Feed the browser signaling fixture through the native game transport,
// including the asynchronous relay handshake, without opening any sockets.
async function network(t) {
  let connect,ice=0
  const live=new Set()
  await localSignaling()({
    routeWebSocket(pattern,route){connect=route},
    addInitScript(){}
  })
  function replace(name,value) {
    const saved=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>saved ? Object.defineProperty(globalThis,name,saved) : delete globalThis[name])
  }
  replace('RTCPeerConnection',class {constructor(){ice++}})
  replace('WebSocket',class {
    static OPEN=1
    constructor(url) {
      this.readyState=1
      this.bufferedAmount=0
      live.add(this)
      connect({
        url:()=>String(url),
        onClose:fn=>{this.release=fn},
        onMessage:fn=>{this.send=fn},
        send:data=>queueMicrotask(()=>{if(live.has(this))this.onmessage?.({data})})
      })
    }
    close() {
      if(!live.delete(this))return
      this.readyState=3
      this.release?.()
      this.onclose?.()
    }
  })
  const drivers=[]
  t.after(()=>{
    for(const lobby of drivers)lobby.close()
    assert.equal(live.size,0)
    assert.equal(ice,0)
  })
  return events=>{
    const driver=new Lobby(events)
    drivers.push(driver)
    return driver
  }
}
async function until(predicate) {
  const limit=performance.now()+5000
  while(!predicate()){
    assert.ok(performance.now()<limit,'Timed out waiting for the match')
    await wait(10)
  }
}

test('quick matches wait for both cars, keep profiles private and release the slot before racing',async t=>{
  const driver=await network(t)
  const sent=t.mock.method(DirectLink.prototype,'send')
  const slow=Promise.withResolvers()
  const starts=[]
  const a=driver({onPeer:()=>slow.promise,onStart:time=>starts.push(time)})
  const b=driver({onStart:time=>starts.push(time)})
  assert.equal(await a.findMatch(garage),'')
  assert.equal(await b.findMatch({...garage,car:'s13'}),'')
  await until(()=>a.ready.has(1))
  assert.equal(starts.length,0)
  assert.equal(a.host,true)
  assert.equal(b.host,false)
  for(const p of [a,b]){
    assert.equal(p.link.mode,'Encrypted relay')
    assert.equal(p.link.socket,null)
    assert.equal(p.players.size,2)
    assert.equal(p.track,quickRules.track)
    assert.deepEqual(p.settings,{laps:1,contact:false,crashSimulator:false})
    assert.equal(p.players.get(1).car,'s13')
    assert.equal(p.players.get(0).rain,false)
    assert.equal(p.setCar('f1',0),false)
    assert.equal(p.setTrack('monza'),false)
    assert.equal(p.setLaps(2),false)
    assert.equal(p.setContact(true),false)
    assert.equal(p.setCrashSimulator(true),false)
    assert.equal(p.kick(1),false)
  }
  for(const call of sent.mock.calls)assert.doesNotMatch(JSON.stringify(call.arguments),/TestDriver|avatar|name/)
  const c=driver(),d=driver()
  await c.findMatch(garage)
  await d.findMatch(garage)
  await until(()=>c.inRace&&d.inRace)
  assert.equal(starts.length,0)
  slow.resolve()
  await until(()=>starts.length===2)
  for(const p of [a,b]){
    assert.equal(p.returnToLobby(),false)
    assert.equal(p.endRace(),false)
    p.deadline=performance.now()-100
    assert.equal(p.send({x:0,z:0,yaw:0,speed:40,elapsed:60,distance:p.lapLength,lap:1,finished:true}),true)
  }
  await until(()=>a.peerFinished&&b.peerFinished)
  assert.equal(a.canStart,false)
  assert.equal(a.start(),false)
  b.close()
  await until(()=>!a.link)
  assert.ok(c.inRace&&d.inRace)
})

test('simultaneous arrivals automatically retry and produce disjoint pairs',async t=>{
  const driver=await network(t)
  const drivers=Array.from({length:4},()=>driver())
  await Promise.all(drivers.map((p,paint)=>p.findMatch({...garage,paint})))
  await until(()=>drivers.every(p=>p.inRace))
  const pairs=drivers.map(p=>[...p.players.values()].map(x=>x.paint).sort().join(','))
  assert.equal(new Set(pairs).size,2)
  for(const [i,pair] of pairs.entries()){
    assert.ok(pair.split(',').includes(String(i)))
    assert.equal(pairs.filter(p=>p===pair).length,2)
  }
})

test('queue cancellation, collision retries and expiry cannot reclaim a released seat',async t=>{
  const driver=await network(t)
  t.mock.timers.enable({apis:['setTimeout','setInterval']})
  const messages=[],p=driver({onStatus:(phase,text)=>messages.push([phase,text])})
  const joining=p.findMatch(garage)
  p.close()
  await joining
  assert.equal(p.link,null)
  await p.findMatch(garage)
  assert.ok(p.host)
  p.link.events.lost('Slot expired','expired')
  p.close()
  t.mock.timers.tick(5000)
  await flush()
  assert.equal(p.link,null)
  await p.findMatch(garage)
  assert.ok(p.host)
  t.mock.timers.tick(300000)
  assert.equal(p.link,null)
  assert.match(messages.at(-1)[1],/No opponent/)
  const code=await p.create(garage)
  assert.match(code,/^\d{6}$/)
  assert.equal(p.info.name,garage.name)
  assert.equal(p.laps,7)
  assert.ok(p.canEditRules)
})

test('quick guests ignore changed rules, extra drivers, premature starts and replacement rosters',async t=>{
  const slow=Promise.withResolvers(),loads=[]
  t.mock.method(DirectLink.prototype,'match',async function(){this.events.role(false)})
  const guest=new Lobby({onPeer:info=>{loads.push(info);return slow.promise}})
  t.after(()=>guest.close())
  await guest.findMatch(garage)
  guest.link.events.open(0)
  const players=[{...garage,seat:0,rain:false},{...garage,seat:1,rain:false}]
  const roster={type:'roster',revision:1,epoch:0,seat:1,players,...quickRules}
  const ready={type:'ready',revision:1,...quickRules}
  for(const edit of [{laps:3},{contact:true},{track:'monza'},{crashSimulator:true},{epoch:2},
    {players:[{...players[0],rain:true},players[1]]},{players:[...players,{...players[1],seat:2}]}]){
    guest.receive({...roster,...edit},0)
  }
  assert.equal(loads.length,0)
  guest.receive(roster,0)
  assert.deepEqual(loads,[{car:'r35',paint:1,rain:false}])
  guest.receive({...roster,revision:2,players:[{...players[0],car:'s13'},players[1]]},0)
  guest.receive(ready,0)
  guest.receive({type:'prepare',id:1,...quickRules},0)
  assert.equal(guest.connected,false)
  assert.equal(guest.pending,null)
  assert.equal(loads.length,1)
  guest.close()
  slow.resolve()
  await flush()
  assert.equal(guest.link,null)
  assert.equal(guest.connected,false)
})

test('an unready opponent cannot hold a driver in a match indefinitely',async t=>{
  t.mock.timers.enable({apis:['setTimeout','setInterval']})
  t.mock.method(DirectLink.prototype,'match',async function(){this.events.role(true)})
  const statuses=[]
  const host=new Lobby({onStatus:phase=>statuses.push(phase)})
  await host.findMatch(garage)
  host.link.events.open(1)
  host.receive({type:'hello',info:garage},1)
  await flush()
  assert.equal(host.players.get(1).name,undefined)
  assert.equal(host.players.get(1).avatar,undefined)
  assert.equal(host.players.get(1).rain,false)
  assert.ok(host.ready.has(0))
  t.mock.timers.tick(90000)
  assert.equal(host.link,null)
  assert.equal(statuses.at(-1),'disconnected')
})
