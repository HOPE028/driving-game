import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,ShaderLib,Vector3} from '../vendor/three.module.min.js'
import {CityProps} from '../city-props.js'
import {streetLights} from '../street-lights.js'
import {mapLighting} from '../night-lighting.js'
import {raceLamps} from '../road-lamps.js'
import {CARS} from '../cars.js'

test('Hikari street, pavement and reflected lamps lose power together and reset',()=>{
  const root=new Group(),reflected=new Group(),props=new CityProps()
  const lamps=[-37,37].map(x=>({
    fixture:props.fixture('lamp',x,-40,.18,.18,7.6,[],()=>{}),
    position:[x,7.34,-38]
  }))
  const lights=streetLights(root,reflected,lamps,props)
  const [glow]=root.children,[mirror]=reflected.children
  const {width,data}=lights.map.image
  const pool=(x,z)=>data[Math.floor(width*(800-z)/1600)*width+Math.floor(width*(800+x)/1600)]
  lights.setNight(true)
  assert.equal(glow.geometry,mirror.geometry)
  assert.equal(glow.geometry.instanceCount,2)
  assert.equal(pool(-37,38),0)
  assert.ok(pool(-37,-38)>pool(-37,-31)&&pool(-37,-31)>0)
  const before=lights.map.version
  lights.update()
  assert.equal(lights.map.version,before)

  const car={x:-37,z:-38,vx:0,vz:-18,yaw:0,spec:{width:1.9,length:4.6}}
  props.strike(props.contact(car),car,18)
  lights.update()
  assert.equal(mirror.geometry.instanceCount,1)
  assert.equal(pool(-37,-38),0)
  assert.ok(pool(37,-38)>200)
  lights.setNight(false)
  assert.ok(!glow.visible&&!mirror.visible)
  props.reset()
  lights.setNight(true)
  assert.ok(glow.visible&&mirror.visible)
  assert.equal(glow.geometry.instanceCount,2)
  assert.ok(pool(-37,-38)>200)
})

test('road and paint share the chassis transform, headlights and time of day',()=>{
  const scene=new Group(),mirror=new Group()
  const road=new Mesh(),paint=new Mesh(),shadows=new Mesh()
  scene.add(road,paint,shadows)
  const lamps=streetLights(scene,mirror,[{position:[11,14,-17]}],null,true)
  const lighting=mapLighting({road,paint,shadows},[scene],lamps)
  function compile(mesh){
    const shader={...ShaderLib.basic,uniforms:{}}
    mesh.material.onBeforeCompile(shader)
    return shader.uniforms
  }
  const ground=compile(road),stripe=compile(paint)
  assert.equal(stripe.worldToCar,ground.worldToCar)
  const root=new Group(),chassis=new Group()
  root.add(chassis)
  root.position.set(148,35,-83)
  root.rotation.set(-.12,1.55,.14,'YXZ')
  chassis.rotation.set(.025,0,-.046)
  chassis.position.y=.063
  const lens=[.63,.67,2.06]
  lighting.set(true,true,lens)
  lighting.aim(chassis)
  const local=new Vector3(...lens)
  local.z+=28
  const world=chassis.localToWorld(local.clone())
  assert.ok(world.applyMatrix4(ground.worldToCar.value).distanceTo(local)<1e-9)
  assert.equal(ground.night.value,true)
  assert.deepEqual(ground.lampMount.value.toArray(),lens)
  assert.equal(ground.headlights.value,true)
  assert.ok(!shadows.visible&&mirror.children[0].visible)
  lighting.set(true,false,lens)
  assert.ok(stripe.night.value&&!stripe.headlights.value)
  lighting.set(false,true,lens)
  assert.ok(!ground.night.value&&ground.headlights.value)
  assert.ok(shadows.visible&&!mirror.children[0].visible)
  lamps.dispose()
  assert.equal(mirror.children.length,0)
})

test('circuit lamps follow solid rivals independently of the player and clear between sessions',()=>{
  const road=new Mesh(),paint=new Mesh(),city=new Mesh()
  const meshes={road,paint,city}
  const update=raceLamps(meshes)
  const lighting=mapLighting(meshes,[road,paint,city])
  const compile=mesh=>{
    const shader={...ShaderLib.basic,uniforms:{}}
    mesh.material.onBeforeCompile(shader)
    return shader.uniforms
  }
  const ground=compile(road),stripe=compile(paint),wall=compile(city)
  assert.equal(ground.nearLights,stripe.nearLights)
  assert.equal(ground.reverseLamp,stripe.reverseLamp)
  assert.equal(wall.nearLights,undefined)
  assert.equal(wall.tailLamp,undefined)
  const spec=CARS.find(c=>c.id==='r35')
  const ride={spec,road:{baseY:4,grade:.07,nx:0,nz:-1},clearance:0}
  const rival={spec,x:7,z:11,yaw:Math.PI/2,braking:true,suspension:ride}
  lighting.set(true,false,[.631,.668,2.061])
  const chassis=new Group()
  lighting.aim(chassis)
  const rig=lighting.rear({spec,gear:-1},false,chassis)
  assert.equal(rig.reverse,ground.reverseLamp.value)
  assert.ok(rig.reverse.w>0&&rig.tail.w===0&&rig.head.w===0)
  update({forEachSolid(emit){
    emit(rival)
    emit(rival,{...ride,clearance:1})
    emit(rival,{...ride,crashRoll:Math.PI})
    emit({x:-3,z:11,yaw:0,braking:false},ride)
  }})
  assert.equal(ground.lightCount.value,2)
  assert.deepEqual([...ground.nearLights.value.slice(0,4)],[7,4,11,1])
  assert.equal(ground.nearLights.value[4],-3)
  assert.ok(ground.nearLights.value[7]<1)
  assert.equal(ground.lightAxes.value[0],-1)
  assert.ok(Math.abs(ground.lightGrades.value[0]-.07)<1e-6)
  update(null)
  assert.equal(ground.lightCount.value,0)
  lighting.rear({spec,gear:1},false,chassis)
  assert.equal(rig.reverse.w,0)
})
