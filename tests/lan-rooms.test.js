import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {lobbyServer} from '../lobby-server.mjs'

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
    send:id => post('send',{id,packet:{type:'ping'}})
  }
}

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

test('LAN pairs just two drivers, keeps the race alive and releases both seats on departure', t => {
  const {open,send} = relay(t)
  const host = open(null)
  const {room,id} = host.messages[0]
  const guest = open(room)
  assert.equal(guest.messages[0].room,room)
  assert.notEqual(guest.messages[0].id,id)
  assert.ok(host.messages[1].paired && guest.messages[1].paired)
  assert.equal(open(room).status,409)
  t.mock.timers.tick(300000)
  assert.equal(send(room).status,400)
  assert.equal(send(id).status,204)
  assert.deepEqual(guest.messages[2],{packet:{type:'ping'}})
  guest.end()
  assert.ok(host.closed)
  assert.equal(open(room).status,404)
  assert.equal(send(id).status,400)
  assert.equal(send(guest.messages[0].id).status,400)
})
