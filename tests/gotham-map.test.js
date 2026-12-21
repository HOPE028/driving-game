import test from 'node:test'
import assert from 'node:assert/strict'
import {gotham as g} from '../gotham-layout.js'
import {mapLine} from '../gotham-chart.js'
import {boundsFor} from '../city-starts.js'
import {yieldAhead,mapWindow} from '../city-hud.js'

test('full city map includes every ramp and bridge tip, even for a live track wrapper',()=>{
  const bounds=boundsFor({...g})
  assert.deepEqual(bounds,boundsFor(g))
  const [x,z,w,h]=bounds
  for(const line of [...g.routes,g.nodes])for(const p of line){
    assert.ok(p.x>x+100&&p.x<x+w-100&&p.z>z+100&&p.z<z+h-100)
  }
  const extended=boundsFor({...g,routes:[...g.routes,[{x:3400,z:-2700}]]})
  assert.ok(extended[0]+extended[2]>3400&&extended[1]<-2700)
})

test('panning stops at the edges and Full map always restores the original bounds',()=>{
  const bounds=boundsFor(g),[x,z,w,h]=bounds
  for(const line of g.routes){
    const {x:cx,z:cz}=line.at(-1)
    const [l,t,a,b]=mapWindow(bounds,5,cx,cz)
    assert.ok(l>=x&&l+a<=x+w&&t>=z&&t+b<=z+h)
    assert.ok(cx>=l&&cx<=l+a&&cz>=t&&cz<=t+b)
    assert.deepEqual(mapWindow(bounds,1,cx,cz),bounds)
  }
})

test('ramp paths include the entry and exit tapers on both maps',()=>{
  for(const ramp of g.bay.ramps){
    const path=mapLine(ramp)
    for(const [pin,p] of [[ramp.from.at,path[0]],[ramp.to.at,path.at(-1)]]){
      assert.ok(Math.hypot(pin.x-p.x,pin.z-p.z)<=4.01)
    }
  }
})

test('each Crosstown exit supplies a map position at its yield line',()=>{
  const exits=g.bay.ramps.filter(deck=>deck.access?.exit)
  assert.equal(exits.length,7)
  for(const ramp of exits){
    const {x,z,nx,nz}=ramp.sample(ramp.length-45)
    const road=g.locate(x,z,4)
    const sign=yieldAhead({x,z,yaw:Math.atan2(-nz,nx),spec:{length:5},suspension:{road}},g)
    assert.ok(sign?.yield&&sign.distance===41)
    const stop=ramp.sample(ramp.length-1.6)
    assert.ok(Math.hypot(stop.x-sign.node.x,stop.z-sign.node.z)<.01)
  }
})
