import test from 'node:test'
import assert from 'node:assert/strict'
import {streetView} from '../gotham-visibility.js'

const tower={x:0,z:-32,width:24,depth:22,rx:1,rz:0,height:45}
const bounds=(x,z,low,high,w=5)=>({
  min:{x:x-w,y:low,z:z-w},max:{x:x+w,y:high,z:z+w}
})

test('the view skips a hidden block but preserves rooftops, cross streets and underpasses',()=>{
  const view=streetView()
  view.begin({x:0,y:2,z:0})
  view.block(tower)
  assert.ok(view.hidden(bounds(0,-145,0,60)))
  assert.ok(!view.hidden(bounds(0,-145,0,200)))
  assert.ok(!view.hidden(bounds(82,-145,0,30)))
  assert.ok(!view.hidden(bounds(0,-10,0,10)))
  assert.ok(!view.hidden(bounds(0,-145,-8,4)))
  view.begin({x:0,y:2,z:0})
  view.block({...tower,crown:true})
  assert.ok(!view.hidden(bounds(0,-145,0,105)))
})

test('a second camera, a gap and the angle seam cannot inherit a hidden wall',()=>{
  const view=streetView()
  view.begin({x:0,y:1.3,z:0})
  view.block({...tower,x:-32,z:0})
  const west=bounds(-160,0,0,33)
  assert.ok(view.hidden(west))
  view.begin({x:-195,y:3,z:0})
  view.block({...tower,x:-32,z:0})
  assert.ok(!view.hidden(west))
  view.begin({x:0,y:1.3,z:0})
  view.block({...tower,x:-12.3})
  view.block({...tower,x:12.3})
  assert.ok(!view.hidden(bounds(0,-150,0,30)))
  view.begin({x:0,y:51,z:0})
  view.block(tower)
  assert.ok(!view.hidden(bounds(0,-145,0,16)))
})
