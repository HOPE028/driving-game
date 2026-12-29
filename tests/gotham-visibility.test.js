import test from 'node:test'
import assert from 'node:assert/strict'
import {CityProps} from '../city-props.js'
import {streetView,reflections,detachReflections,gardenCells} from '../gotham-visibility.js'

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

test('a surveyed wall hides its far windows without covering a recessed storefront',()=>{
  const view=streetView(),eye={x:0,y:11,z:0}
  for(const angle of [0,.45,Math.PI/2,Math.PI,4.87]){
    const rx=Math.cos(angle),rz=Math.sin(angle)
    const lot={...tower,x:rz*32,z:-rx*32,rx,rz,baseHeight:38}
    const row=(distance,height=13)=>bounds(rz*distance,-rx*distance,1,height,.65)
    view.begin(eye)
    view.block(lot)
    assert.ok(view.hidden(row(24)),'the solid front is just 21 m away')
    assert.ok(view.hidden(row(44)))
    assert.ok(!view.hidden(row(44,90)),'the upper storeys clear the roofline')
    view.begin(eye)
    view.block(lot,4.65)
    assert.ok(!view.hidden(row(24)),'the display is in front of the recessed wall')
    assert.ok(view.hidden(row(44)))
    assert.ok(!view.hidden(row(15)))
  }
})

test('a flyover hides only parking boxes fully behind the pavement for this camera',()=>{
  const view=streetView(),eye={x:0,y:11,z:6}
  const a={x:0,y:9,z:0,nx:1,nz:0},b={...a,z:-32}
  const span={road:{kind:'highway',width:13},a,b,mid:{x:0,z:-16}}
  const car=(x,z)=>bounds(x,z,0,2.25,2.7)
  view.begin(eye)
  view.deck(span)
  assert.ok(view.underneath(car(4,-66)))
  assert.ok(!view.underneath(car(62,-66)),'the roof is visible past the edge')
  assert.ok(!view.underneath(car(0,-182)),'the sightline crosses the end of the road')
  assert.ok(!view.underneath(bounds(0,-66,0,10)),'a truck above the deck is visible')
  view.begin(eye)
  assert.ok(!view.underneath(car(4,-66)))
  view.deck({...span,road:{kind:'ramp',width:4.6},b:{...b,y:8.6}})
  assert.ok(view.underneath(car(4,-66)))
  assert.ok(!view.underneath(car(-34,-66)))
  view.begin({...eye,y:1.7})
  view.deck(span)
  assert.ok(!view.underneath(car(4,-66)),'the driver can see under the deck')
})

test('adjoining flyover spans hide a row only across continuous pavement',()=>{
  const view=streetView(),eye={x:0,y:11,z:6}
  const road={kind:'highway',width:13}
  const at=z=>({x:0,y:9,z,nx:1,nz:0})
  const a=at(0),b=at(-32),c=at(-34),d=at(-52)
  const span=(a,b,route=road)=>({road:route,a,b,mid:{x:0,z:(a.z+b.z)/2}})
  // The sightlines from the tyres to the roof cross the road at
  // z = -28 to -38. The middle span covers neither end of the car.
  const car=bounds(0,-182,0,2.25,2.7)
  view.begin(eye)
  view.deck(span(c,d))
  view.deck(span(a,b))
  assert.ok(!view.underneath(car),'an unregistered middle span leaves a gap')
  view.deck(span(b,c))
  assert.ok(view.underneath(car),'the tile order can differ from the road order')
  assert.ok(!view.underneath(bounds(60,-182,0,2.25,2.7)),'the roof clears the shoulder')
  view.begin(eye)
  view.deck(span(a,b))
  view.deck(span(c,d))
  assert.ok(!view.underneath(car),'a second camera must register the middle span too')
  view.deck(span(b,c,{kind:'ramp',width:4}))
  assert.ok(!view.underneath(car),'a different road cannot close a gap')
  view.begin(eye)
  view.deck(span(a,b))
  view.deck(span(b,c))
  view.deck(span(c,{...d,right:2,z:-39}))
  assert.ok(!view.underneath(bounds(26,-182,0,2.25,2.7)),'the last shoulder narrows')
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
  tile.trim=['hardware','lights'].map(key=>({key,mesh:meshes[0].mesh}))
  reflections(tile,weather,finish,true)
  move(55,3,true)
  move(204,3,false)
  move(254,0)
  move(45,3,true)
  for(const item of [...meshes,...tile.trim])detachReflections(item)
  assert.equal(wet.size+paint.size,0)
})

test('plant cells cover every in-range tree and shrub in planting order, including negative coordinates',()=>{
  const items=[]
  for(let x=-1024;x<=1024;x+=128)for(let z=-900;z<=900;z+=75){
    items.push({x,z,matrix:{elements:{12:x,14:z}}})
  }
  for(const range of [132,423]){
    const grid=gardenCells(items,range)
    assert.ok(grid.capacity<items.length)
    for(const x of [-770,-384,-.01,0,.01,384,791,5000]){
      for(const z of [0,-384.01,-384,383.99,768,1145]){
        const inside=p=>(p.x-x)**2+(p.z-z)**2<range*range
        const local=grid.at(x,z)
        assert.ok(local.length<=grid.capacity)
        assert.deepEqual(local.filter(inside),items.filter(inside))
      }
    }
  }
})

test('courtyard planting shares the verge buffers and unloads across every cell boundary',()=>{
  const plant=(x,z)=>({matrix:{elements:{12:x,14:z}}})
  const oak=plant(101,103),grid=gardenCells([oak],423,5)
  assert.equal(grid.capacity,6)
  const nearby=grid.at(0,0)
  for(let i=0;i<64;i++){
    const crown=plant(-2,-10)
    const remove=grid.add(crown)
    assert.deepEqual(nearby,[oak,crown])
    assert.ok(grid.at(-385,-1).includes(crown))
    assert.ok(!grid.at(1050,-19).includes(crown))
    remove()
    remove()
    assert.deepEqual(grid.at(-385,-1),[])
    assert.deepEqual(grid.at(0,0),[oak])
  }
})
