import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Group,Mesh,Texture} from '../vendor/three.core.min.js'
import {Batch} from '../scenery.js'
import {CityProps} from '../city-props.js'
import {looseItem} from '../gotham-sidewalk.js'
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
