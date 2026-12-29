import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {county} from '../gotham-county.js'
import {offset} from '../gotham-network.js'
import {landmarks} from '../gotham-geography.js'
import {entrance} from '../gotham-landmarks.js'
import {courtSurfaces} from '../gotham-courts.js'
import {CityProps} from '../city-props.js'

const hook=registerHooks({resolve(id,c,next){
  if(id!=='three')return next(id,c)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {Batch}=await import('../scenery.js')
const {streets}=await import('../city-scenery.js')
const {countyStream}=await import('../gotham-stream.js')
const {buildingRanges}=await import('../gotham-detail.js')
const {lightPlan}=await import('../gotham-world.js')
const {Group,Mesh}=await import('three')
hook.deregister()

function streetBatches(){
  const b={horizon:{value:0},solids:new CityProps(()=>0),solid(){},halo(){},caption(){}}
  const keys=('walk city metal props lights relief posters signs boards spray panes ashlar contact road coachwork '+
    'paint rubber sand fascia lawn hardware pylons loose bloom beacon').split(' ')
  for(const key of keys)b[key]=new Batch(key)
  b.frame=streets(b)
  return b
}

test('a partial block stays hidden through packing, a jump and returning to the garage',t=>{
  // Use the real Times Square streets and a clock that leaves room for
  // one or two materials per frame. No renderer or texture atlas needed.
  let time=0,plants=0,tiles
  t.mock.method(performance,'now',()=>time+=1.4)
  const root=new Group(),weather={reflected:new Group()},courtyards=courtSurfaces()
  const layout={...county,pavement:{...county.pavement,courtyards}}
  const lights={dirty(){},update(x,z,list){tiles=list}}
  const b=streetBatches()
  b.parkingShade=b.contact
  b.contact=null
  b.courtPlant=()=>{
    plants++
    return ()=>plants--
  }
  const spawn=county.starts.find(s=>s.id==='county-neon').spawn
  const {stream,prepareLayers,dispose}=countyStream(root,b,layout,false,weather,null,lights,[],spawn)
  const materials=['walk','props','relief','lights','signs','posters','hardware',
    'parkingShade','spray','panes','fascia','paint','road']
  const shells=Object.fromEntries(materials.map(k=>[k,new Mesh(undefined,b[k].mat)]))
  const ranges=buildingRanges(false)
  const warmMaterials=()=>{
    const shaders=[]
    const pending=new Set(materials)
    prepareLayers(shells,m=>{
      assert.equal(m.parent,null)
      const key=materials.find(k=>m.geometry===shells[k].geometry)
      assert.ok(pending.delete(key),key)
      const band=['paint','road'].includes(key)?ranges.fine:
        ['panes','fascia'].includes(key)?ranges.street:ranges.form
      assert.deepEqual(m.material.userData.buildingBand,band,key)
      shaders.push(m.material)
    })
    assert.equal(pending.size,0,[...pending].join(', '))
    return shaders
  }
  const prepared=warmMaterials()
  warmMaterials().forEach((m,i)=>assert.equal(m,prepared[i]))
  let released=0
  for(const material of prepared)material.addEventListener('dispose',()=>released++)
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
  const blocks=new Set(tile.meshes.map(({mesh})=>{
    assert.equal(mesh.userData.countyBlock,true)
    mesh.geometry.addEventListener('dispose',()=>blocks.delete(mesh))
    return mesh
  }))

  // The camera climbs a ramp before the next block survey. The skyline
  // must move with it and reverse on the same path, even within 16 m.
  const reach=height=>{
    stream(spawn.x+height,spawn.z,spawn.yaw,height)
    return b.horizon.value
  }
  const ground=reach(0),low=reach(4),high=reach(8)
  assert.ok(ground<low&&low<high)
  assert.equal(reach(4),low)
  assert.equal(reach(0),ground)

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
  assert.equal(blocks.size,0)
  assert.ok(!courtyards.blocks.has(tile.courts))
  assert.ok([...tiles.values()].some(t=>t.distance===0&&t.detailed))
  pauseDuringPack(jump)
  assert.ok(plants>0)
  dispose()
  assert.equal(released,prepared.length)
  for(const mesh of Object.values(shells))mesh.geometry.dispose()
  assert.equal(courtyards.blocks.size,0)
  assert.equal(plants,0)
})

test('the Narrows landmark publishes all its trim together after a tight frame',t=>{
  const site=landmarks.find(p=>p.kind==='asylum')
  const spawn={x:site.x-675,z:site.z,yaw:-Math.PI/2}
  const root=new Group(),weather={reflected:new Group()},courtyards=courtSurfaces()
  const layout={...county,pavement:{...county.pavement,courtyards}}
  const detail=()=>Object.assign(streetBatches(),{
    max:true,fabric:true,ultra:true,courtPlant(){},exitMarker(){},streetName(){}
  })
  const b=detail(),reference=detail()
  entrance(reference,site,true)
  let time=0,tiles
  t.mock.method(performance,'now',()=>time+=1.4)
  const lights={dirty(){},update(x,z,list){tiles=list}}
  const {stream,dispose}=countyStream(root,b,layout,true,weather,null,lights,[],spawn)
  t.after(dispose)
  const row=[...tiles.values()].flatMap(tile=>tile.groups??[]).find(group=>group.sites.includes(site))
  assert.ok(row&&!row.ready)
  for(let i=0;i<300&&!b.ashlar.pos.length;i++)stream(spawn.x,spawn.z,spawn.yaw)
  assert.ok(b.ashlar.pos.length)
  assert.equal(row.meshes.length,0)
  assert.equal(row.ready,false)
  stream(spawn.x+40,spawn.z,spawn.yaw)
  assert.equal(row.ready,true)
  for(const key of ['city','ashlar','relief','lights','panes','posters']){
    const mesh=row.meshes.find(item=>item.key===key).mesh
    assert.equal(mesh.geometry.index.count,reference[key].pos.length/2,key)
    assert.equal(mesh.material.userData.buildingBand,row.layer)
  }
})

test('Aparo keeps the print shop shell but only requests the scan on the way to its walls',t=>{
  const site=landmarks.find(p=>p.kind==='printshop')
  const p=county.network.main.get('aparo').sample(7362)
  const spawn={...offset(p,10.6),yaw:Math.atan2(-p.nz,p.nx)}
  const root=new Group(),weather={reflected:new Group()},courtyards=courtSurfaces()
  const layout={...county,pavement:{...county.pavement,courtyards}}
  let tiles,requests=0,retired=0
  const lights={dirty(){},update(x,z,list){tiles=list}}
  const b=Object.assign(streetBatches(),{max:true,courtPlant(){},exitMarker(){},streetName(){},
    exterior(address){
      assert.equal(address,site)
      requests++
      return ()=>retired++
    }
  })
  const {stream,dispose}=countyStream(root,b,layout,true,weather,null,lights,[],spawn)
  const tile=[...tiles.values()].find(tile=>tile.addresses?.includes(site))
  assert.ok(tile?.meshes.length,'the block is visible from the expressway')
  assert.equal(requests,0)
  // The driver leaves the expressway and approaches the same block.
  for(const fraction of [.06,.12,.2,.12,.06,0,.2]){
    stream(spawn.x+(site.x-spawn.x)*fraction,spawn.z+(site.z-spawn.z)*fraction,spawn.yaw)
    assert.equal(requests,1)
  }
  assert.equal(retired,0)
  dispose()
  assert.equal(retired,1)
})

test('a prepared light map stays private until the car crosses into the next cell',t=>{
  let draws=0,preview=0,bulbs=0,cover=0
  const old=globalThis.document
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  // Record the paint order and location on each surface, including
  // rotated beams on the shared apron between the road and bridge.
  globalThis.document={createElement(){
    const canvas={stamps:[],getContext:()=>context}
    const context={canvas,transform:null,createRadialGradient:()=>({addColorStop(){}}),fillRect(){},
      createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),putImageData(){},
      setTransform(...m){this.transform=m},resetTransform(){this.transform=null},
      clearRect(){canvas.stamps.length=0},
      drawImage(tile,...rect){draws++;canvas.stamps.push([this.globalAlpha,this.transform,...rect])}}
    return canvas
  }}
  const bulbsOn={update(){bulbs++}},opposite={update(){preview++}}
  const plan=lightPlan(true,bulbsOn,{value:0},opposite,()=>cover++)
  const {map}=plan,{elevated,lightArea}=map.userData
  const pools=Array.from({length:2048},(_,i)=>({
    x:i%601-250,z:i%211-117,r:11,gain:.63,rgb:0xffeeff,
    beam:i%19?null:{nx:.6,nz:.8,half:8,y:2}
  }))
  const tiles=[{pools}]
  function compare(x,z){
    const full=lightPlan(true)
    full.update(x,z,tiles)
    assert.deepEqual(map.image.stamps,full.map.image.stamps)
    assert.deepEqual(elevated.image.stamps,full.map.userData.elevated.image.stamps)
    assert.deepEqual(lightArea,full.map.userData.lightArea)
  }
  plan.update(0,0,tiles)
  const first=map.image,version=map.version
  draws=0
  for(let x=25;x<60;x++)plan.update(x,0,tiles)
  assert.ok(draws>0)
  assert.equal(map.image,first)
  assert.equal(map.version,version)
  assert.equal(lightArea.x,512)
  assert.deepEqual([bulbs,preview,cover],[36,1,1])
  const ready=draws
  plan.update(65,0,tiles)
  assert.equal(draws,ready)
  assert.equal(map.version,version+1)
  compare(65,0)
  // A retired block invalidates the painted prefix. A late addition
  // and a turn must also be visible on the first frame in the new cell.
  plan.update(160,0,tiles)
  pools.shift()
  plan.update(194,0,tiles)
  compare(194,0)
  plan.update(220,0,tiles)
  plan.update(213,0,tiles)
  tiles.push({pools:[{x:121,z:3,r:9,gain:.8,rgb:0x313151}]})
  plan.update(191,0,tiles)
  compare(191,0)
  plan.update(161,0,tiles)
  plan.update(174,0,tiles)
  plan.update(163,67,tiles)
  compare(163,67)
  plan.dirty()
  const prior=map.version
  for(let i=0;i<5;i++)plan.update(163,67,tiles)
  assert.equal(map.version,prior)
  plan.update(163,67,tiles)
  assert.equal(map.version,prior+1)
  plan.update(-2024,1200,tiles)
  compare(-2024,1200)
})
