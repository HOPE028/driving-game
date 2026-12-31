import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Writable} from 'node:stream'
import {EventEmitter} from 'node:events'
import {lobbyServer} from '../lobby-server.mjs'
import {RoomLink} from '../race-link.js'
import {images} from '../monaco-textures.js'
import {CARS} from '../cars.js'
import {songs} from '../songs.js'

test('LAN serves the game’s stylesheets, modules, car pictures and license notices', async t => {
  const server = lobbyServer()
  t.after(() => server.close())
  function get(url, range) {
    return new Promise((resolve,reject) => {
      const req = {method:'GET',url,headers:{host:'localhost:8086',range},
        socket:{remoteAddress:'127.0.0.1',localAddress:'127.0.0.1',localPort:8086}}
      const chunks = []
      let contentType
      const res = new Writable({write(chunk,enc,done){chunks.push(chunk);done()}})
      res.status = 200
      res.setHeader = (name,value) => { if (name.toLowerCase()==='content-type') contentType=value }
      res.writeHead = (status,headers) => { res.status=status; res.range=headers?.['Content-Range']; return res }
      res.on('finish',()=>{
        const data=Buffer.concat(chunks)
        resolve({status:res.status,body:contentType?.startsWith('image/')?data:data.toString(),contentType,range:res.range})
      })
      res.on('error',reject)
      server.emit('request',req,res)
    })
  }
  const {body} = await get('/')
  const files = new Set([...body.matchAll(/"(?:\.\/)?([\w./-]+\.(?:js|css)(?:\?v=\w+)?)"/g)].map(m=>m[1]))
  assert.ok(files.has('race-menu.js'))
  for (const path of files) assert.equal((await get('/'+path)).status,200,path)
  for (const song of songs) {
    const part = await get(song.file.slice(1),'bytes=10-19')
    assert.deepEqual([part.status,part.contentType],[206,'audio/mpeg'],song.file)
    assert.match(part.range,/^bytes 10-19\//)
  }
  // Browsers ask for an open range when they start or seek.
  const open = await get(songs[0].file.slice(1),'bytes=100-')
  const [,end,size] = open.range.match(/^bytes 100-(\d+)\/(\d+)$/)
  assert.equal(Number(end),size-1)
  for(const {id} of CARS){
    const image=await get('/previews/'+id+'.webp')
    assert.equal(image.status,200,id)
    assert.equal(image.contentType,'image/webp')
    assert.equal(image.body.toString('ascii',0,4),'RIFF',id)
    assert.equal(image.body.toString('ascii',8,12),'WEBP',id)
  }
  for(const file of Object.values(images)){
    const image=await get('/textures/monaco/'+file)
    assert.equal(image.status,200,file)
    assert.equal(image.contentType,'image/jpeg')
    assert.equal(image.body.readUInt16BE(0),0xffd8,file)
    assert.equal(image.body.readUInt16BE(image.body.length-2),0xffd9,file)
  }
  for (const path of ['vendor/carplay-dashboard-LICENSE','LICENSE','vendor/LICENSE']) {
    const notice = await get('/'+path)
    assert.equal(notice.status,200,path)
    assert.equal(notice.contentType,'text/plain; charset=utf-8')
    assert.equal(notice.body,readFileSync(new URL('../'+path,import.meta.url),'utf8'))
  }
  for (const path of ['lobby-server.mjs','.git/config','tests/lan-rooms.test.js','previews/other.webp','textures/monaco/other.jpg'])
    assert.equal((await get('/'+path)).status,404,path)
})

// Exercise the HTTP handler without binding a port or waiting five minutes.
function relay(t) {
  t.mock.timers.enable({apis:['setTimeout']})
  const server = lobbyServer()
  t.after(() => server.close())
  function post(action, data) {
    const body = JSON.stringify(data)
    const req = Object.assign(new EventEmitter(), {
      method:'POST', url:'/_race/'+action, setEncoding(){},
      headers:{host:'localhost:8086', origin:'http://localhost:8086',
        'content-type':'application/json', 'content-length':Buffer.byteLength(body)},
      socket:{remoteAddress:'127.0.0.1', localAddress:'127.0.0.1', localPort:8086}
    })
    const res = Object.assign(new EventEmitter(), {
      messages:[], writableLength:0, setHeader(){},
      writeHead(status){ this.status=status; return this },
      write(line){ this.messages.push(JSON.parse(line)) },
      end(){ this.closed=true; this.emit('close') }
    })
    server.emit('request',req,res)
    req.emit('data',body)
    req.emit('end')
    return res
  }
  return {
    open:room => post('open',{room}),
    match:() => post('match',{}),
    send:(id,params) => post('send',{id,...params})
  }
}

test('LAN quick matches take consecutive pairs, isolated from private codes and previous races', t => {
  const {open,match,send} = relay(t)
  const first = match()
  const {id,host,room} = first.messages[0]
  assert.equal(host,true)
  assert.equal(room,undefined)
  assert.equal(open(id).status,400)
  assert.equal(send(id,{action:'lock',to:[]}).status,400)
  const friends = open(null)
  const second = match()
  assert.equal(second.messages[0].host,false)
  assert.equal(first.messages[1].joined,1)
  assert.deepEqual(second.messages[1],{joined:0})
  const third = match()
  assert.equal(third.messages[0].host,true)
  assert.equal(first.messages.length,2)
  const packet = {type:'hello'}
  assert.equal(send(second.messages[0].id,{packet}).status,204)
  assert.deepEqual(first.messages[2],{packet,from:1,serial:first.messages[1].serial})
  assert.equal(friends.messages.length,1)
  assert.equal(third.messages.length,1)
  second.end()
  assert.equal(first.messages.at(-1).left,1)
  const fourth = match()
  assert.equal(fourth.messages[0].host,false)
  assert.equal(third.messages[1].joined,1)
  assert.equal(match().messages[0].host,true)
  t.mock.timers.tick(300000)
  assert.ok(!third.closed && !fourth.closed)
  third.end()
  assert.ok(fourth.closed)
})

test('LAN queue cancellation and expiry release the waiting seat', t => {
  const {match} = relay(t)
  const cancelled = match()
  cancelled.end()
  const expired = match()
  assert.equal(expired.messages[0].host,true)
  t.mock.timers.tick(300000)
  assert.ok(expired.closed)
  assert.equal(match().messages[0].host,true)
  assert.equal(match().messages[0].host,false)
})

test('LAN clients receive their role before a buffered match notification and never display a code', async t => {
  const {match} = relay(t)
  const streams = [match(),match()]
  for (const [i,stream] of streams.entries()) {
    const events = []
    const link = new RoomLink({
      role:host=>events.push(['role',host]),
      open:seat=>events.push(['open',seat]),
      lost:()=>events.push(['lost'])
    })
    link.post = async (action,body) => {
      assert.equal(action,'match')
      assert.deepEqual(body,{})
      return new Response(stream.messages.map(m=>JSON.stringify(m)+'\n').join(''))
    }
    assert.equal(await link.match(),'')
    assert.equal(link.host,i===0)
    assert.equal(link.seat,stream.messages[0].id)
    await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual(events,[['role',i===0],['open',1-i],['lost']])
    link.close()
  }
})

test('LAN accepts six numeric characters including leading zeroes and expires unused codes', t => {
  const {open} = relay(t)
  for(const code of ['ABCD1234', '12345', '1234567', ' 123456', 123456, ['123456'], undefined])
    assert.equal(open(code).status,400)
  assert.equal(open('000012').status,404)
  const host = open(null)
  const {room} = host.messages[0]
  assert.match(room,/^[0-9]{6}$/)
  t.mock.timers.tick(300000)
  assert.ok(host.closed)
  assert.equal(open(room).status,404)
})

test('LAN admits two guests and routes each packet through the authenticated host', t => {
  const {open,send} = relay(t)
  const host = open(null)
  const {room,id} = host.messages[0]
  const first = open(room), second = open(room)
  const a = first.messages[0].id, b = second.messages[0].id
  const s1 = host.messages[1].serial, s2 = host.messages[2].serial
  assert.equal(new Set([id,a,b]).size,3)
  assert.notEqual(s1,s2)
  assert.deepEqual(host.messages.slice(1),[{joined:1,serial:s1},{joined:2,serial:s2}])
  assert.deepEqual(first.messages[1],{joined:0})
  assert.deepEqual(second.messages[1],{joined:0})
  assert.equal(open(room).status,409)
  t.mock.timers.tick(300000)
  const packet = {type:'ping'}
  assert.equal(send(room,{packet}).status,400)
  assert.equal(send(a,{action:'lock',to:[s1]}).status,400)
  assert.equal(send(a,{action:'drop',to:[s2]}).status,400)
  assert.equal(send(a,{packet,to:[s2]}).status,400)
  assert.equal(send(a,{packet,from:2,serial:s2}).status,204)
  assert.equal(send(b,{packet,from:0}).status,204)
  assert.deepEqual(host.messages.slice(3),[{packet,from:1,serial:s1},{packet,from:2,serial:s2}])
  assert.equal(send(id,{packet,to:[s1]}).status,204)
  assert.deepEqual(first.messages.slice(2),[{packet,from:0}])
  assert.equal(second.messages.length,2)
  for(let i=0; i<90; i++)
    assert.equal(send(id,{packet,to:[s1,s2]}).status,204)
  assert.equal(first.messages.length,93)
  assert.equal(second.messages.length,92)
  host.end()
  assert.ok(first.closed && second.closed)
  assert.equal(open(room).status,404)
  for(const key of [id,a,b]) assert.equal(send(key,{packet}).status,400)
})

test('LAN allows replacements before launch without delivering stale messages to them', t => {
  const {open,send} = relay(t)
  const host = open(null)
  const {room,id} = host.messages[0]
  const first = open(room), second = open(room)
  const s1 = host.messages[1].serial, s2 = host.messages[2].serial
  first.end()
  assert.deepEqual(host.messages.at(-1),{left:1,serial:s1})
  const replacement = open(room)
  const s3 = host.messages.at(-1).serial
  assert.deepEqual(host.messages.at(-1),{joined:1,serial:s3})
  assert.notEqual(s1,s3)
  const packet = {type:'start'}
  assert.equal(send(first.messages[0].id,{packet}).status,400)
  assert.equal(send(id,{packet,to:[s1,s2]}).status,204)
  assert.equal(send(id,{action:'drop',to:[s1]}).status,204)
  assert.equal(replacement.messages.length,2)
  assert.deepEqual(second.messages[2],{packet,from:0})
  assert.equal(send(id,{action:'lock',to:[s2,s3]}).status,204)
  assert.equal(send(id,{action:'drop',to:[s2]}).status,204)
  assert.ok(second.closed)
  assert.deepEqual(host.messages.at(-1),{left:2,serial:s2})
  assert.equal(open(room).status,409)
  assert.equal(send(id,{packet,to:[s3]}).status,204)
  assert.deepEqual(replacement.messages[2],{packet,from:0})
  host.end()
  assert.ok(replacement.closed)
})

test('LAN locking a two-driver grid excludes any concurrent third join', t => {
  const {open,send} = relay(t)
  const host = open(null)
  const {room,id} = host.messages[0]
  const guest = open(room)
  const to = [host.messages[1].serial]
  const late = open(room)
  assert.equal(send(id,{action:'lock',to}).status,204)
  assert.ok(late.closed)
  assert.equal(open(room).status,409)
  assert.equal(send(guest.messages[0].id,{packet:{type:'ping'}}).status,204)
  guest.end()
  assert.equal(open(room).status,409)
  host.end()
  assert.equal(open(room).status,404)
})

test('a lone LAN host can finish the race before the empty lobby timeout begins', t => {
  const {open,send} = relay(t)
  const host = open(null)
  const {room,id} = host.messages[0]
  const guest = open(room)
  send(id,{action:'lock',to:[host.messages[1].serial]})
  guest.end()
  t.mock.timers.tick(300000)
  assert.ok(!host.closed)
  assert.equal(send(id,{action:'unlock',to:[]}).status,204)
  t.mock.timers.tick(300000)
  assert.ok(host.closed)
})

test('only the LAN host can reopen the same code between races, preserving occupied seats', async t => {
  const {open,send} = relay(t)
  const stream = open(null)
  const {room,id} = stream.messages[0]
  const first = open(room),second = open(room)
  const guest = second.messages[0].id
  const host = new RoomLink({})
  host.host = true
  host.seat = id
  host.peers = new Map([[1,stream.messages[1].serial],[2,stream.messages[2].serial]])
  const posts = []
  host.post = async (_,body) => {
    posts.push(body.action)
    return {ok:send(id,body).status===204}
  }
  host.posting = true
  host.lock()
  await host.flush()
  first.end()
  host.peers.delete(1)
  assert.equal(send(guest,{action:'unlock',to:[]}).status,400)
  assert.equal(send(id,{action:'unlock',to:[],packet:{type:'start'}}).status,400)
  assert.equal(open(room).status,409)
  host.posting = true
  host.unlock()
  host.unlock()
  await host.flush()
  assert.deepEqual(posts,['lock','unlock'])
  const replacement = open(room)
  assert.equal(stream.messages.at(-1).joined,1)
  assert.notEqual(stream.messages.at(-1).serial,stream.messages[1].serial)
  assert.equal(send(guest,{packet:{type:'ready'}}).status,204)
  assert.equal(stream.messages.at(-1).from,2)
  assert.equal(replacement.messages.length,2)
  host.close()
  stream.end()
})

test('LAN backpressure coalesces motion by driver and recipient, preserving finishes and controls', () => {
  const host = new RoomLink({})
  host.host = true
  host.peers = new Map([[1,2],[2,3]])
  host.posting = true // Pause the queue with one request already in flight.
  const state = (seat,t,finished=false) => ({type:'state',seat,t,finished})
  host.send(state(0,1))
  host.send(state(1,1),2)
  host.send(state(2,1),1)
  host.send(state(0,2))
  host.send(state(1,2),2)
  host.send(state(2,2,true),1)
  host.send(state(0,3))
  host.send({type:'start'})
  host.send(state(0,4))
  host.peers.set(1,4)
  host.send(state(0,5))
  host.lock()
  assert.deepEqual(host.queue,[
    {packet:state(0,2),to:[2,3]},
    {packet:state(1,2),to:[3]},
    {packet:state(2,1),to:[2]},
    {packet:state(2,2,true),to:[2]},
    {packet:state(0,3),to:[2,3]},
    {packet:{type:'start'},to:[2,3]},
    {packet:state(0,4),to:[2,3]},
    {packet:state(0,5),to:[4,3]},
    {action:'lock',to:[4,3]}
  ])
  host.close()
  assert.equal(host.queue.length,0)
})

test('the LAN host can share an HTTP request between pending motion updates', async t => {
  const {open,send}=relay(t)
  const stream=open(null),{room,id,motionBatch}=stream.messages[0]
  const first=open(room),second=open(room)
  assert.equal(motionBatch,true)
  assert.equal(first.messages[0].motionBatch,false)
  const a=stream.messages[1].serial,b=stream.messages[2].serial
  const host=new RoomLink({})
  host.host=true
  host.peers=new Map([[1,a],[2,b]])
  host.seat=id
  host.bundle=motionBatch
  const requests=[]
  host.post=async(action,body)=>{
    requests.push(body)
    assert.equal(action,'send')
    assert.equal(send(id,body).status,204)
    return {ok:true}
  }
  const state=seat=>({type:'state',seat})
  host.posting=true
  host.send(state(0))
  host.send(state(1),2)
  host.send(state(2),1)
  host.send({...state(0),finished:true})
  host.send(state(1),2)
  host.send({type:'prepare'})
  await host.flush()
  assert.deepEqual(requests.map(r=>r.motion?.length??r.packet.type),[3,'state','state','prepare'])
  assert.ok(requests[1].packet.finished)
  assert.deepEqual(first.messages.slice(2).map(m=>m.packet.seat),[0,2,0,undefined])
  assert.deepEqual(second.messages.slice(2).map(m=>m.packet.seat),[0,1,0,1,undefined])
  host.close()
  stream.end()
})

test('LAN motion respects the request size and works with single-message servers',async()=>{
  for(const bundle of [true,false]){
    const link=new RoomLink({}),sent=[]
    link.host=true
    link.peers.set(1,2)
    link.posting=true
    link.bundle=bundle
    link.post=async(action,data)=>{sent.push(data);return {ok:true}}
    for(const seat of [0,2])link.send({type:'state',seat,payload:bundle?'€'.repeat(345):''})
    await link.flush()
    assert.deepEqual(sent.map(m=>m.packet.seat),[0,2])
    link.close()
  }
})

test('LAN checks all motion destinations and charges the host per packet',t=>{
  const {open,send}=relay(t)
  const stream=open(null),{room,id}=stream.messages[0]
  const first=open(room),a=stream.messages[1].serial
  const update={packet:{type:'state',seat:0},to:[a]},motion=[update,update]
  assert.equal(send(first.messages[0].id,{motion}).status,400)
  assert.equal(send(id,{motion,action:'lock'}).status,400)
  for(const bad of [null,{},[],[update],[...motion,...motion],[update,null],
    [update,{...update,action:'drop'}],[update,{...update,to:[null]}],
    [update,{...update,packet:{type:'state',finished:true}}],
    [update,{...update,packet:{type:'start'}}]]){
    assert.equal(send(id,{motion:bad}).status,400)
  }
  assert.equal(first.messages.length,2)
  const clock=Date.now()
  t.mock.method(Date,'now',()=>clock)
  for(let i=0;i<80;i++)assert.equal(send(id,{motion}).status,204)
  assert.equal(send(id,{motion}).status,429)
  assert.equal(first.messages.length,162)
  stream.end()
})

test('a lone LAN update starts immediately and a queued batch stays with the original occupants',async t=>{
  const {open,send}=relay(t)
  const stream=open(null),{id,room}=stream.messages[0]
  const first=open(room),other=open(room)
  const host=new RoomLink({})
  host.seat=id
  host.host=host.bundle=true
  host.peers=new Map([[1,stream.messages[1].serial],[2,stream.messages[2].serial]])
  let resume
  const pending=new Promise(resolve=>{resume=resolve}),posts=[]
  host.post=async(action,data)=>{
    posts.push(data)
    if(posts.length===1)await pending
    return {ok:send(id,data).status===204}
  }
  host.send({type:'state',seat:0,seq:1})
  assert.equal(posts.length,1)
  host.send({type:'state',seat:1,seq:1},2)
  host.send({type:'state',seat:2,seq:1},1)
  host.send({type:'state',seat:1,seq:2},2)
  first.end()
  const replacement=open(room)
  resume()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(posts.length,2)
  assert.deepEqual(posts[1].motion.map(m=>m.packet.seq),[2,1])
  assert.equal(replacement.messages.length,2)
  assert.deepEqual(other.messages.slice(2).map(m=>m.packet.seq),[1,2])
  host.close()
  stream.end()
})
