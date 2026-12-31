import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from '../vendor/three.core.min.js'
import {tireSpray} from '../monaco-spray.js'
import {CARS} from '../cars.js'
import {Suspension} from '../suspension.js'

function driver(x=0){
  const suspension=new Suspension(CARS.find(spec=>spec.openWheel))
  suspension.road={s:394,baseY:19,nx:1,nz:0,grade:.06}
  return {x,z:0,yaw:0,speed:30,wetness:1,suspension}
}

function fixture(){
  const scene=new Scene(),spray=tireSpray(scene,null)
  return {car:driver(),spray,scene,get mesh(){return scene.getObjectByName('Monaco · tire spray')}}
}

test('warming a wet grid prepares one empty spray draw and leaves the first wake unchanged',()=>{
  const a=fixture(),b=fixture()
  a.spray.warm()
  a.spray.warm()
  assert.equal(a.scene.children.length,1)
  assert.equal(a.mesh.visible,true)
  assert.equal(a.mesh.geometry.instanceCount,0)
  a.spray.clear()
  for(const {spray,car} of [a,b])spray.update(car,.1)
  assert.ok(a.mesh.geometry.instanceCount>0)
  assert.equal(a.mesh.geometry.instanceCount,b.mesh.geometry.instanceCount)
  assert.deepEqual(a.mesh.geometry.attributes.start.data.array,b.mesh.geometry.attributes.start.data.array)
  a.spray.dispose()
  b.spray.dispose()
})

test('only loaded tires lift water and the release points follow the road grade',()=>{
  const f=fixture(),{car,spray}=f
  car.wetness=0
  spray.update(car,1/60)
  assert.equal(f.scene.children.length,0)
  car.wetness=1
  car.suspension.normal.fill(0)
  spray.update(car,1/60)
  assert.equal(f.mesh.visible,false)
  car.suspension.normal[2]=1500
  spray.update(car,.1)
  const {attributes:{start,jet},instanceCount}=f.mesh.geometry
  assert.ok(instanceCount>1)
  const types=new Set()
  for(let i=0;i<instanceCount;i++){
    assert.ok(start.getX(i)>0&&start.getZ(i)>0)
    assert.ok(Math.abs(start.getY(i)-(19-.06*start.getZ(i)))<1e-5)
    assert.ok(jet.getY(i)>0)
    types.add(jet.getX(i))
  }
  assert.deepEqual(types,new Set([0,1]))
  spray.dispose()
  assert.equal(f.scene.children.length,0)
})

test('a stopped car leaves a fading trail, with no new spray inside the tunnel',()=>{
  const f=fixture(),{car,spray}=f
  spray.update(car,.1)
  const count=f.mesh.geometry.instanceCount
  car.speed=0
  spray.update(car,.2)
  assert.ok(count>0)
  assert.equal(f.mesh.geometry.instanceCount,count)
  car.speed=32
  car.suspension.road.s=1640
  for(let i=0;i<6;i++)spray.update(car,.2)
  assert.equal(f.mesh.visible,false)
  car.suspension.road.s=1810
  spray.update(car,.05)
  assert.ok(f.mesh.visible)
  car.wetness=0
  spray.update(car,0)
  assert.equal(f.mesh.geometry.instanceCount,0)
  assert.equal(f.mesh.visible,false)
})

test('paused renders freeze the spray and a replay seek clears it immediately',()=>{
  const f=fixture(),{car,spray}=f
  spray.update(car,.1)
  const {geometry,material}=f.mesh
  const {instanceCount}=geometry,time=material.uniforms.clock.value
  spray.update(car,0)
  assert.equal(geometry.instanceCount,instanceCount)
  assert.equal(material.uniforms.clock.value,time)
  car.x+=100
  spray.update(car,0)
  assert.equal(geometry.instanceCount,0)
  assert.equal(f.mesh.visible,false)
})

test('rain emission follows elapsed time and shares one bounded buffer across a full grid',()=>{
  function simulate(hz){
    const f=fixture(),{car,spray}=f
    const cars=Array.from({length:6},(_,i)=>driver(3*(i+1)))
    const rivals={forEachSolid(emit){
      for(const bot of cars)emit(bot,bot.suspension)
    }}
    for(let i=0;i<hz;i++)spray.update(car,1/hz,rivals)
    assert.equal(f.scene.children.length,1)
    const {geometry}=f.mesh
    const oneSecond=geometry.instanceCount
    assert.ok(oneSecond>2500)
    const {data}=geometry.attributes.start
    for(let i=0;i<hz;i++)spray.update(car,1/hz,rivals)
    assert.equal(geometry.instanceCount,data.count)
    assert.ok(data.array.every(Number.isFinite))
    return oneSecond
  }
  assert.ok(Math.abs(simulate(30)-simulate(120))<=4)
})
