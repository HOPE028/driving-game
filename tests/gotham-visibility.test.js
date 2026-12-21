import test from 'node:test'
import assert from 'node:assert/strict'
import {CityProps} from '../city-props.js'
import {streetView,reflections,detachReflections} from '../gotham-visibility.js'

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

test('angled facades hide traffic behind the wall but leave the adjacent street visible',()=>{
  for(const angle of [-Math.PI/4,Math.PI/4,Math.PI/6,0]){
    const props=new CityProps()
    const block=props.addBox(16,32,27,24,50,angle,15)
    const c=Math.cos(angle),s=Math.sin(angle)
    const point=(u,d,y)=>({x:16+c*u+s*d,y,z:32-s*u+c*d})
    const hidden=(d,y)=>props.hidesCar(point(-54,d,y),point(54,d,y),108)
    assert.ok(hidden(0,2))
    assert.ok(!hidden(0,18))
    for(const d of [-17,-12,12,17])assert.ok(!hidden(d,2))
    assert.equal(block.height,50)
    props.removeBox(block)
    assert.ok(!hidden(0,2))
  }
})

test('the reflection scenes keep only nearby blocks and ignore the main camera visibility',()=>{
  const wet=new Set(),paint=new Set()
  const weather={reflected:{add(copy){wet.add(copy)}}}
  const finish={attach(mesh){
    const copy={visible:mesh.visible,removeFromParent(){paint.delete(copy)}}
    paint.add(copy)
    return copy
  }}
  const meshes=['city','walk','signals','paint'].map(key=>({key,mesh:{
    visible:false,clone(){return {visible:false,removeFromParent(){wet.delete(this)}}}
  }}))
  const tile={meshes}
  function move(distance,expected,shown){
    tile.distance=distance
    reflections(tile,weather,finish)
    assert.equal(wet.size,expected)
    assert.equal(paint.size,expected)
    for(const copy of [...wet,...paint])assert.equal(copy.visible,shown)
    for(const item of meshes)assert.equal(item.mesh.visible,false)
  }
  move(400,0)
  move(190,2,true)
  const first=meshes[0].probe
  move(220,2,false)
  move(184,2,true)
  assert.equal(first,meshes[0].probe)
  move(290,0)
  move(50,2,true)
  assert.ok(first!==meshes[0].probe)
  for(const item of meshes)detachReflections(item)
  assert.equal(wet.size+paint.size,0)
})
