import test from 'node:test'
import assert from 'node:assert/strict'
import {agingLamp,lampDip,lamplight} from '../gotham-lamplight.js'

test('side-street dips never affect approaches, highways or bridges',()=>{
  const p={x:-3151.55,z:2539.5,y:0}
  const street={kind:'street',cuts:[{s:240},{s:400}]}
  const seed=agingLamp(street,370,p)
  assert.ok(seed)
  assert.equal(seed,agingLamp(street,370,{...p,x:-3151.57}))
  assert.equal(agingLamp(street,371,p),0)
  assert.equal(agingLamp({...street,level:1},370,p),0)
  for(const kind of ['avenue','bridge','highway','ramp']){
    assert.equal(agingLamp({...street,kind},370,p),0)
  }
  let count=0,last=0
  for(let i=0;i<60*60;i++){
    const f=lampDip(seed,i/60)
    assert.ok(f>=0&&f<.9&&Math.abs(f-last)<.04)
    if(!last&&f>0)count++
    last=f
  }
  assert.ok(count>=2&&count<=5)
})

test('the two nearest dimming bulbs stay paired with their pools and respect reduced motion',()=>{
  const preference={matches:false}
  const {update,value}=lamplight(preference)
  const aging=[2450,2451,2452].map((seed,i)=>({x:20*i,z:4,r:14,seed}))
  const tiles=new Map([[4,{aging,distance:40}]])
  for(let i=0;i<30;i++)update(1,0,tiles,i/30)
  assert.equal(value[0],0)
  assert.equal(value[4],20)
  assert.ok(value[2]>.63&&value[6]>.63)
  assert.ok(Math.abs(value[3]-1/196)<1e-8)
  update(40,0,tiles,1.06)
  assert.equal(value[0],0)
  preference.matches=true
  update(40,0,tiles,1.12)
  assert.ok(value.every(v=>v===0))
  preference.matches=false
  update(40,0,tiles,1.17)
  update(40,0,tiles,1.21)
  assert.equal(value[0],40)
  assert.ok(value[2]>0&&value[2]<.1)
  update(230,0,tiles,1.22)
  assert.equal(value[2]+value[6],0)
})
