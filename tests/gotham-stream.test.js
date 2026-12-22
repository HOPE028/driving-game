import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {county} from '../gotham-county.js'
import {courtSurfaces} from '../gotham-courts.js'
import {CityProps} from '../city-props.js'

const hook=registerHooks({resolve(id,c,next){
  if(id!=='three')return next(id,c)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {Batch}=await import('../scenery.js')
const {streets}=await import('../city-scenery.js')
const {countyStream}=await import('../gotham-stream.js')
const {Group}=await import('three')
hook.deregister()

test('a partial block stays hidden through packing, a jump and returning to the garage',t=>{
  // Use the real Times Square streets and a clock that leaves room for
  // one or two materials per frame. No renderer or texture atlas needed.
  let time=0,plants=0,tiles
  t.mock.method(performance,'now',()=>time+=1.4)
  const root=new Group(),weather={reflected:new Group()},courtyards=courtSurfaces()
  const layout={...county,pavement:{...county.pavement,courtyards}}
  const lights={dirty(){},update(x,z,list){tiles=list}}
  const b={horizon:{value:0},solids:new CityProps(()=>0),solid(){},halo(){},caption(){},
    courtPlant(){
      plants++
      return ()=>plants--
    }}
  const keys=('walk city metal props lights relief posters signs boards spray panes ashlar contact road '+
    'paint rubber sand fascia lawn hardware pylons loose bloom beacon').split(' ')
  for(const key of keys)b[key]=new Batch(key)
  b.frame=streets(b)
  const spawn=county.starts.find(s=>s.id==='county-neon').spawn
  const {stream,dispose}=countyStream(root,b,layout,false,weather,null,lights,[],spawn)
  const built=new Map()
  let frame=0
  root.addEventListener('childadded',e=>built.set(e.child,frame))
  function next(p){
    frame++
    assert.ok(frame<500,'background work did not advance')
    stream(p.x,p.z,p.yaw)
    assert.equal(courtyards.blocks.size,tiles.size)
    for(const tile of tiles.values())assert.ok(courtyards.blocks.has(tile.courts))
  }
  const warm=tiles.size
  while(tiles.size===warm)next(spawn)
  const tile=[...tiles.values()].at(-1)
  const times=tile.meshes.map(({mesh})=>built.get(mesh))
  assert.ok(new Set(times).size>1)
  assert.ok(times.every(start=>start<=frame))
  assert.ok(tile.meshes.every(({mesh})=>!mesh.visible))
  assert.ok(tile.lots.length&&tile.pools.length)

  // Jump while a second tile is being packed. A partial batch must
  // never become part of the geometry at the new location.
  function pauseDuringPack(p){
    built.clear()
    do next(p)
    while(![...built.keys()].some(mesh=>!mesh.visible))
    b.solids.reset()
  }
  pauseDuringPack(spawn)
  const jump={...spawn,x:spawn.x+1600}
  next(jump)
  assert.ok(!tiles.has(tile.id))
  assert.ok(!courtyards.blocks.has(tile.courts))
  assert.ok([...tiles.values()].some(t=>t.distance===0&&t.detailed))
  pauseDuringPack(jump)
  assert.ok(plants>0)
  dispose()
  assert.equal(courtyards.blocks.size,0)
  assert.equal(plants,0)
})
