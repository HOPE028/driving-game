import test from 'node:test'
import assert from 'node:assert/strict'
import {measureDriver,rankDrivers} from '../standings.js'

function grid(){
  return [0,1,2].map(seat=>({seat,distance:0,speed:0,invalid:false}))
}

test('a pass reorders the actual driver rows and measures both gaps from the leader',()=>{
  const order=grid(),[me,a,b]=order
  rankDrivers(order)
  assert.deepEqual(order.map(r=>r.place),[1,2,3])
  me.distance=47
  a.distance=62
  b.distance=56
  rankDrivers(order)
  assert.deepEqual(order,[a,b,me])
  assert.deepEqual(order.map(r=>r.gap),['—','+6 m','+15 m'])
  b.distance=62.12
  rankDrivers(order)
  assert.equal(a.place,1)
  b.distance=62.5
  rankDrivers(order)
  assert.deepEqual(order,[b,a,me])
  assert.equal(me.gap,'+16 m')
})

test('use comparable race times for a delayed opponent and bound a stalled feed',()=>{
  const order=grid(),[me,rival]=order
  me.distance=62
  const state={elapsed:2,distance:59,speed:40,progressRate:40,acceleration:-10}
  measureDriver(rival,state,2.1)
  rankDrivers(order)
  assert.equal(rival.place,1)
  assert.equal(rival.speed,140)
  assert.equal(me.gap,'+1 m')
  measureDriver(rival,state,7)
  assert.ok(rival.distance<=71)
  assert.equal(rival.speed,133)
  assert.equal(rival.finish,undefined)
})

test('only actual finish times rank finishers, with the same ties as the results screen',()=>{
  const order=grid(),[a,b,c]=order
  Object.assign(c,{distance:2045,finish:{elapsed:84.22}})
  a.distance=2050
  b.distance=2020
  rankDrivers(order)
  assert.deepEqual(order,[c,a,b])
  assert.equal(c.gap,'FIN')
  a.finish={elapsed:84.2204}
  rankDrivers(order)
  assert.equal(a.place,1)
  assert.equal(c.place,1)
  assert.equal(b.place,3)
  b.finish={elapsed:84.1}
  rankDrivers(order)
  assert.equal(b.place,1)
  assert.equal(a.place,2)
  assert.equal(c.place,2)
})

test('a departed or invalid driver cannot take the lead in a trio or the next pair',()=>{
  const order=grid(),[a,b,c]=order
  Object.assign(b,{distance:100,dnf:true})
  Object.assign(c,{distance:110,invalid:true})
  rankDrivers(order)
  assert.deepEqual(order.map(r=>[r.place,r.gap]),[[1,'—'],['-','INV'],['-','DNF']])
  const pair=grid().slice(0,2)
  rankDrivers(pair)
  assert.deepEqual(pair.map(r=>r.place),[1,2])
  assert.equal(a.place,1)
})
