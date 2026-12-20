import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {CARS} from '../cars.js'
import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Float32BufferAttribute} from '../vendor/three.core.min.js'
import {compactIndices,skipUnusedChannels,skipRivalCabin,rigGeometry,rivalPanels} from '../vehicle-geometry.js'

test('remote loading keeps visible trim, ghost surfaces and compound nodes',()=>{
  const nodes=['Body_Paint','Interior_24','Interior_Seats','Steer_Wheel','Interior_Glass',
    'Interior_Group','Interior_Trim','Steer_1','Interior_Dials'].map(name=>({name,mesh:0}))
  nodes[4].mesh=1
  nodes[5].children=[0]
  nodes[6].mesh=2
  const json={nodes,materials:[{name:'Trim'},{name:'Glass'}],meshes:[
    {primitives:[{material:0}]},{primitives:[{material:1}]},{primitives:[{material:0},{material:1}]}
  ]}
  skipRivalCabin({register:plugin=>plugin({json}).beforeRoot()})
  assert.deepEqual(nodes.map(n=>n.mesh),[0,0,0,0,1,0,2,undefined,undefined])
  assert.deepEqual(nodes[5].children,[0])
})

test('untextured rigs skip only attributes discarded by their adapters',()=>{
  for(const id of ['raptor','f1']){
    const spec=CARS.find(car=>car.id===id)
    const data=readFileSync(new URL('../'+spec.model,import.meta.url))
    const json=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)))
    assert.ok(!json.textures?.length)
    const primitives=json.meshes.flatMap(m=>m.primitives)
    const expected=primitives.map(({indices,attributes:{POSITION,NORMAL}})=>({indices,POSITION,NORMAL}))
    let plugin
    skipUnusedChannels({register:create=>{plugin=create({json})}},spec)
    plugin.beforeRoot()
    assert.deepEqual(primitives.map(({indices,attributes})=>({indices,...attributes})),expected)
  }
  const attributes={POSITION:1,NORMAL:2,TEXCOORD_0:3}
  const json={textures:[{}],meshes:[{primitives:[{attributes}]}]}
  const loader={register:create=>create({json}).beforeRoot()}
  skipUnusedChannels(loader,{rig:'sketchfab-f1'})
  assert.equal(attributes.TEXCOORD_0,3)
  delete json.textures
  skipUnusedChannels(loader,{rig:'sketchfab-r35'})
  assert.equal(attributes.TEXCOORD_0,3)
})

function buffer(count){
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(count*3,3))
  g.setIndex(new BufferAttribute(new Uint32Array([0,1,count-1]),1))
  return g
}

test('a 16-bit index can address corner 65534, while 65535 needs wide indices',()=>{
  const small=buffer(65535),large=buffer(65536)
  compactIndices(small)
  compactIndices(large)
  assert.ok(small.index.array instanceof Uint16Array)
  assert.deepEqual([...small.index.array],[0,1,65534])
  assert.ok(large.index.array instanceof Uint32Array)
  assert.deepEqual([...large.index.array],[0,1,65535])
})

function acquire(spec,g){
  const item={isMesh:true,geometry:g}
  const data=rigGeometry(spec,[{hub:{traverse:visit=>visit(item)}}],{children:[]})
  return {data,geometry:item.geometry}
}

test('only the final driver releases matching geometry and a reload starts fresh',()=>{
  const spec={},g=buffer(9)
  let released=0
  g.addEventListener('dispose',()=>released++)
  const first=acquire(spec,g),second=acquire(spec,buffer(9))
  assert.equal(first.geometry,second.geometry)
  assert.ok(second.data.geometries.has(g))
  first.data.dispose()
  first.data.dispose()
  assert.equal(released,0)
  second.data.dispose()
  assert.equal(released,1)
  const fresh=acquire(spec,buffer(9))
  assert.notEqual(fresh.geometry,g)
  fresh.data.dispose()
})

test('different assets, edits, subranges and dynamic attributes remain private',()=>{
  const spec={},primary=acquire(spec,buffer(9))
  const other=acquire({},buffer(9))
  assert.notEqual(other.geometry,primary.geometry)
  other.data.dispose()
  for(const change of [
    g=>g.attributes.position.setX(0,-0),
    g=>g.index.setX(0,1),
    g=>g.setDrawRange(0,3),
    g=>g.attributes.position.setUsage(DynamicDrawUsage),
    g=>g.setAttribute('uv',new Float32BufferAttribute(18,2))
  ]){
    const g=buffer(9)
    change(g)
    const own=acquire(spec,g)
    assert.equal(own.data,undefined)
    assert.equal(own.geometry,g)
  }
  primary.data.dispose()
})

test('static body pieces can share while deformable panels on the same car stay independent',()=>{
  const spec={}
  function load(){
    const stable={name:'Body_Trim',isMesh:true,geometry:buffer(9)}
    const seats={name:'Interior_Seats',isMesh:true,geometry:buffer(9)}
    const screen={name:'Interior_Screen',isMesh:true,geometry:buffer(9)}
    const mutable={name:'Body_Paint',isMesh:true,geometry:buffer(9)}
    mutable.geometry.attributes.position.setUsage(DynamicDrawUsage)
    const shared=rigGeometry(spec,[],{children:[stable,mutable,seats,screen]})
    return {shared,trim:stable.geometry,paint:mutable.geometry,seats:seats.geometry,screen:screen.geometry}
  }
  const first=load(),second=load()
  assert.equal(first.trim,second.trim)
  assert.equal(first.seats,second.seats)
  assert.notEqual(first.screen,second.screen)
  assert.notEqual(first.paint,second.paint)
  first.paint.attributes.position.setX(0,1)
  assert.equal(second.paint.attributes.position.getX(0),0)
  first.shared.dispose()
  second.shared.dispose()
})

test('rigid opponents share matching panels separately from a mutable player and their wheels',()=>{
  const spec={}
  function load(remote){
    const wheel={name:'WheelFR',isMesh:true,geometry:buffer(9)}
    const panel={name:'Body_Paint',isMesh:true,geometry:buffer(9)}
    if(!remote)panel.geometry.attributes.position.setUsage(DynamicDrawUsage)
    const shared=rigGeometry(spec,[{hub:{traverse:visit=>visit(wheel)}}],{children:[panel]},[panel])
    const skin=remote&&rivalPanels(spec,[panel])
    return {wheel:wheel.geometry,paint:panel.geometry,shared,skin}
  }
  const player=load(false),a=load(true),b=load(true)
  assert.equal(player.wheel,a.wheel)
  assert.equal(b.wheel,a.wheel)
  assert.equal(a.paint,b.paint)
  assert.notEqual(player.paint,a.paint)
  assert.notEqual(a.wheel,a.paint)
  const released=[]
  for(const g of [a.paint,a.wheel])g.addEventListener('dispose',()=>released.push(g))
  b.skin.dispose()
  b.shared.dispose()
  assert.deepEqual(released,[])
  a.skin.dispose()
  a.shared.dispose()
  assert.deepEqual(released,[a.paint])
  player.shared.dispose()
  assert.deepEqual(released,[a.paint,a.wheel])
})
