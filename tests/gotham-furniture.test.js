import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Group,Mesh,Texture} from '../vendor/three.core.min.js'
import {Batch} from '../scenery.js'
import {CityProps} from '../city-props.js'
import {cityDebris} from '../city-debris.js'
import {looseItem} from '../gotham-sidewalk.js'
import {stopFurniture} from '../gotham-shelters.js'
import {ImpactAudio} from '../impact-audio.js'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {CityTour} from '../city-tour.js'
import {county} from '../gotham-county.js'
import {TimeTrial,stepSize} from '../session.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {illumination}=await import('../gotham-light.js')
hook.deregister()

test('Gotham lighting works with and without the County furniture batch',()=>{
  const names=['road','paint','walk','props','city','relief','metal','lawn','hardware']
  for(const county of [false,true]){
    const meshes=Object.fromEntries(names.map(name=>[name,new Mesh()]))
    if(county)meshes.loose=new Mesh()
    const map=new Texture()
    const lights=illumination(meshes,map)
    lights.lighting.set(true,true,[0,0,0])
    for(const {material} of Object.values(meshes)){
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      material.onBeforeCompile(shader)
      assert.equal(shader.uniforms.lightPlan.value,map)
      assert.equal(shader.uniforms.headlights.value,true)
    }
    lights.dispose()
  }
})

const kinds=['pylon','bin','sack','crate','hurdle','barrel']
const spec=CARS.find(c=>c.id==='sti')

function block(solids){
  const b={loose:new Batch('street furniture'),solids}
  b.frame=streets(b)
  const row=kinds.map((kind,i)=>looseItem(b,'yard/'+i,kind,100,100-i*6,.8,.6))
  solids.tag()
  const mesh=b.loose.finish(new Group())
  solids.bind({loose:mesh})
  return {row,data:mesh.geometry.attributes.position.array}
}

test('struck street furniture persists across streaming, releases old buffers and restores on restart',()=>{
  const solids=new CityProps()
  const {row,data}=block(solids)
  const before=data.slice()
  for(const obj of row){
    const car={x:100,z:obj.z+1,vx:0,vz:-22,yaw:0,spec,bottomY:0}
    const hit=solids.contact(car)
    assert.equal(hit.object,obj)
    assert.ok(solids.strike(hit,car,22)<20)
    assert.equal(solids.contact(car),null)
  }
  for(let i=0;i<420;i++)solids.step(stepSize)
  assert.equal(solids.moving.size,0)
  assert.ok(row.every(o=>o.fallen&&o.angle>=1.5))
  assert.ok(data.every(Number.isFinite))
  assert.notDeepEqual(before,data)
  solids.unloadLoose(row)
  assert.equal(solids.broken.length+solids.grid.size,0)
  assert.equal(solids.displaced.size,kinds.length)
  const again=block(solids)
  assert.ok(again.row.every(o=>o.fallen))
  assert.deepEqual(again.data,data)
  solids.reset()
  assert.deepEqual(again.data,before)
  assert.equal(solids.displaced.size,0)
  const bin=again.row[1]
  solids.strike({object:bin,nx:0,nz:1},{vx:0,vz:27},22)
  solids.unloadLoose(again.row)
  assert.equal(solids.moving.size,0)
  solids.reset()
  assert.ok(block(solids).row.every(obj=>!obj.fallen))
})

test('a row of props yields once per impact with distinct sounds and no mechanical damage',()=>{
  const props=new CityProps()
  const {row}=block(props)
  const spawn={x:100,z:103,yaw:0}
  const tour=new CityTour([spec],props,{traffic:'empty',layout:county,spawn})
  const trial=new TimeTrial(new Vehicle(spec),{...county,spawn,tour})
  const audio=new ImpactAudio({currentTime:0,sampleRate:16000,createBuffer(_,n){
    const data=new Float32Array(n)
    return {getChannelData:()=>data}
  }})
  const calls=[],sounds=[]
  audio.play=(buf,gain,rate)=>sounds.push([buf,gain,rate])
  trial.onContact=(x,z,speed,kind)=>{
    calls.push(kind)
    audio.hit(speed,x,z,kind)
  }
  trial.setCrashSimulator(true)
  for(const obj of row){
    const car=trial.car
    Object.assign(car,{x:obj.x,z:obj.z+1.93,groundY:0,yaw:0,vz:-25,vx:0,speed:25})
    tour.obstacles(car,trial)
    tour.obstacles(car,trial)
    assert.ok(obj.fallen,obj.kind)
    assert.ok(Math.abs(car.vz)>24)
  }
  assert.equal(trial.car.damage,0)
  assert.deepEqual(calls,kinds)
  assert.ok(new Set(sounds.map(([buffer])=>buffer)).size>=3)
  assert.ok(sounds.every(([buf,gain,pitch])=>buf&&gain>0&&pitch>0))
})

function strike(kind,massKg,speed,slide=0){
  const solids=new CityProps()
  const notes=[]
  solids.debris=cityDebris(new Group(),true,()=>0)
  solids.debris.onLand=(kind,x,y,z,force)=>notes.push({kind,x,y,z,force})
  const b={loose:new Batch('street'),solids}
  b.frame=streets(b)
  const obj=looseItem(b,'curb/1',kind,0,0,1,0)
  solids.tag()
  const mesh=b.loose.finish(new Group())
  solids.bind({loose:mesh})
  const data=mesh.geometry.attributes.position.array
  const initial=data.slice()
  const car={x:0,z:2,vx:slide,vz:-speed,spec:{...spec,massKg}}
  const mass=solids.strike({object:obj,nx:0,nz:-1,x:0,z:.05},car,speed)
  for(let i=0;i<600;i++)solids.step(stepSize)
  assert.ok(data.every(Number.isFinite))
  assert.equal(solids.moving.size,0)
  return {obj,solids,initial,data,mass,notes}
}

test('mounts flex below yield, break at higher normal energy and ignore the speed of a scrape',()=>{
  for(const [kind,speed] of [['meter',5],['sign',3.8],['bollard',7.5]]){
    const small=strike(kind,950,speed,27)
    assert.equal(small.mass,Infinity)
    assert.deepEqual(small.data,small.initial)
    assert.equal(small.obj.fallen,false)
    assert.equal(small.notes.length,0)
    const truck=strike(kind,2400,speed)
    assert.ok(Number.isFinite(truck.mass))
    assert.ok(truck.obj.angle>1.2)
    assert.ok(truck.notes.some(n=>n.kind===kind&&n.force>0))
    truck.solids.reset()
    assert.deepEqual(truck.data,truck.initial)
  }
})

test('crate boards fly separately, the bin sheds its lid and barriers drop both rails',()=>{
  for(const [kind,pieces] of [['crate',13],['bin',1],['hurdle',2]]){
    const light=strike(kind,900,7,24)
    assert.ok(light.obj.fallen)
    assert.ok(!light.obj.shards)
    const hard=strike(kind,2100,18)
    const debris=hard.obj.shards.filter(Boolean)
    assert.equal(debris.length,pieces)
    assert.ok(debris.every(a=>a.landed&&a.Y>=hard.obj.baseY))
    assert.equal(new Set(debris.map(a=>a.X)).size,pieces)
    assert.equal(hard.notes.length,kind==='crate'?pieces:pieces+1)
    assert.ok(hard.notes.every(n=>Number.isFinite(n.x+n.y+n.z+n.force)))
    assert.ok(hard.obj.slide.length>light.obj.slide.length)
    hard.solids.reset()
    assert.deepEqual(hard.data,hard.initial)
  }
  assert.ok(!strike('crate',950,9).obj.shards)
  assert.ok(strike('crate',2100,9).obj.shards)
})

test('parked cars cannot topple props and fallen posts feed the suspension on their own deck',()=>{
  for(const kind of kinds){
    const parked=strike(kind,2400,0)
    assert.ok(!parked.obj.fallen)
    assert.deepEqual(parked.initial,parked.data)
    assert.equal(parked.notes.length,0)
  }
  const {solids,obj,data}=strike('meter',2010,20)
  const x=obj.x+obj.slide.x+.42*obj.dx,z=obj.z+obj.slide.z+.42*obj.dz
  const lift=solids.bump(x,z,0)
  assert.ok(lift>.03&&lift<.06)
  assert.equal(solids.bump(x,z,7.5),0)
  solids.unloadLoose([obj])
  assert.equal(solids.rubble.size,0)
  const b={loose:new Batch('street'),solids}
  b.frame=streets(b)
  const meter=looseItem(b,'curb/1','meter',0,0,1,0)
  solids.tag()
  const mesh=b.loose.finish(new Group())
  solids.bind({loose:mesh})
  assert.ok(meter.fallen)
  assert.deepEqual(mesh.geometry.attributes.position.array,data)
  assert.equal(solids.bump(x,z,0),lift)
  solids.reset()
  solids.unloadLoose([meter])
  assert.equal(solids.rubble.size,0)
})

test('an individual bus shelter pane shatters, the bench loses its boards and both survive streaming',()=>{
  for(const glass of [true,false]){
    const solids=new CityProps(()=>0),root=new Group()
    solids.debris=cityDebris(root,glass,()=>0)
    const sounds=[]
    solids.debris.onLand=kind=>sounds.push(kind)
    function stop(){
      const b={solids,hardware:new Batch('hardware'),boards:new Batch('boards')}
      if(glass)b.panes=new Batch('panes')
      b.frame=streets(b)
      const parts=[]
      stopFurniture(b,{seed:2,x:11,z:-34,rx:.8,rz:.6,long:true},parts)
      solids.tag()
      const meshes={hardware:b.hardware.finish(root)}
      if(glass)meshes.panes=b.panes.finish(root)
      solids.bind(meshes)
      for(const obj of parts)obj.pending=false
      const positions=()=>Object.values(meshes).map(m=>m.geometry.attributes.position.array.slice())
      return {parts,positions}
    }
    const a=stop()
    const [flag,bench,window,other]=a.parts
    const initial=a.positions()
    const hit=(object,speed)=>solids.strike({object,nx:.6,nz:-.8},
      {x:object.x-1.2,z:object.z+1.6,vx:.6*speed,vz:-.8*speed,spec},speed)
    assert.equal(hit(window,1),Infinity)
    assert.ok(!window.fallen)
    assert.ok(Number.isFinite(hit(window,11)))
    assert.equal(hit(window,12),Infinity)
    assert.ok(window.fallen&&!other.fallen&&!flag.fallen&&!bench.fallen)
    for(const {position,first,count} of window.pieces){
      for(let i=first;i<first+count;i++)assert.equal(position.getY(i),0)
    }
    assert.ok(Number.isFinite(hit(bench,17)))
    assert.equal(bench.shards.filter(Boolean).length,9)
    // A frame can be drawn immediately after contact, before even
    // one physics tick has elapsed for the separated boards.
    solids.debris.draw(solids,bench.x,bench.z)
    for(const mesh of root.children){
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite),mesh.name)
    }
    for(let i=0;i<600;i++)solids.step(stepSize)
    assert.ok(sounds.includes('glass')&&sounds.includes('bench'))
    const damaged=a.positions()
    assert.notDeepEqual(damaged,initial)
    solids.unloadLoose(a.parts)
    assert.equal(solids.grid.size+solids.rubble.size+solids.broken.length,0)
    const reloaded=stop()
    assert.deepEqual(reloaded.positions(),damaged)
    solids.reset()
    assert.deepEqual(reloaded.positions(),initial)
  }
})
