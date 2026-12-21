import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Group,Mesh,MeshBasicMaterial,ShaderLib,PerspectiveCamera,Vector3} from '../vendor/three.module.min.js'
import {mapLighting} from '../night-lighting.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {tenantLight,trafficLamps,cityOptics}=await import('../city-optics.js')
const {localSun}=await import('../city-daylight.js')
hook.deregister()

test('shop spill lines up in world metres, varies by tenant and stays local',()=>{
  const plan=tenantLight()
  plan.add([1,0,1],1)
  plan.add([-61,0,41],7)
  const {width,data}=plan.map.image
  const at=(x,z)=>{
    const address=((x+width-1)+(z+width-1)*width)*2
    return [...data.slice(address,address+3)]
  }
  assert.deepEqual(at(1,1),[225,65,22])
  assert.deepEqual(at(-61,41),[67,136,255])
  assert.ok(at(7,1)[0]<at(1,1)[0])
  assert.deepEqual(at(15,1),[0,0,0])
  plan.roof({x:1,z:1,w:7,h:19,d:8})
  assert.equal(data[((width/2)*width+width/2)*4+3],38)
  assert.deepEqual(at(1,1),[225,65,22])
  plan.map.dispose()
})

test('moving pools interpolate the nearest eight upright traffic poses and release unused slots',()=>{
  const lamps=trafficLamps()
  const cars=Array.from({length:15},(_,i)=>({x:114-i,prevX:113-i,prevZ:-6,z:-6,yaw:0,prevYaw:0,
    groundY:9,prevGroundY:8,spec:{length:4,width:2},braking:i===12}))
  cars[14].overturned=true
  cars[13].lift=1
  lamps.update({cars},100,-5,.25)
  const {nearLights,lightAxes,lightCount}=lamps.uniforms
  assert.equal(lightCount.value,8)
  assert.deepEqual([...nearLights.value.slice(0,4)],[101.25,8.25,-6,1])
  assert.equal(nearLights.value[28],108.25)
  assert.equal(lightAxes.value[1],-1)
  lamps.update({cars},-10,-5,.25)
  assert.equal(lightCount.value,0)
})

test('city light layers compose with the night pass and can be turned down in place',()=>{
  const root=new Group(),meshes={}
  for(const key of ['road','paint','city','bay']){
    const mesh=meshes[key]=new Mesh(undefined,new MeshBasicMaterial())
    mesh.material.userData.nightEmission='outgoingLight+=vec3(0.);'
    root.add(mesh)
  }
  const plan=tenantLight(),wet={value:1}
  let disposed=false
  plan.map.addEventListener('dispose',()=>disposed=true)
  const optics=cityOptics(meshes,plan,wet)
  const lights=mapLighting(meshes,[root])
  lights.set(true,true,[.5,.5,2])
  for(const [key,mesh] of Object.entries(meshes)){
    const shader={...ShaderLib.basic,uniforms:{}}
    mesh.material.onBeforeCompile(shader)
    const {fragmentShader,uniforms}=shader
    assert.equal(uniforms.night.value,true)
    assert.doesNotMatch(fragmentShader,/undefined|NaN/)
    optics.update(7,0,0,{cars:[]},.25,true,true)
    assert.equal(uniforms.cityUltra.value,true)
    if(key==='bay'){
      assert.equal(uniforms.cityClock.value,7)
      assert.equal(uniforms.seaRain,wet)
      assert.equal(uniforms.seaNoise.value.generateMipmaps,true)
      assert.match(fragmentShader,/reflect\(-viewRay,n\)/)
    }else{
      assert.equal(uniforms.tenantPlan.value,plan.map)
      assert.match(fragmentShader,/pavementLight\(cityPoint/)
    }
    optics.update(8,0,0,{cars:[]},.25,false,false)
    assert.equal(uniforms.cityUltra.value,false)
    mesh.material.dispose()
    mesh.geometry.dispose()
  }
  optics.dispose()
  assert.ok(disposed)
})

test('local sunlight tracks the camera in whole texels and rebakes moving and reset scenery',()=>{
  const trees=new Mesh(),city=new Mesh(),props={broken:[],moving:new Set()}
  const sunlight=localSun({trees,city},props)
  const shader={...ShaderLib.basic,uniforms:{}}
  trees.material.onBeforeCompile(shader)
  const {streetDepth,streetProjection,streetSun}=shader.uniforms
  let current=null,passes=0,disposed=0
  const camera=new PerspectiveCamera(),quality={}
  camera.position.set(-1377,45,646)
  const renderer={capabilities:{maxTextureSize:1024},
    getRenderTarget:()=>current,setRenderTarget:t=>current=t,
    render(scene){
      passes++
      assert.equal(scene.children[0].geometry,city.geometry)
      assert.equal(scene.children[1].geometry,trees.geometry)
      assert.equal(scene.children[1].material.alphaTest,.34)
      assert.equal(current.width,1024)
      if(passes===1)current.addEventListener('dispose',()=>disposed++)
    }}
  const draw=(t,on=true)=>sunlight.render(renderer,camera,quality,on,t)
  draw(0,false)
  assert.equal(streetSun.value,false)
  assert.equal(streetDepth.value,null)
  current={name:'rear mirror'}
  draw(0)
  assert.equal(passes,0)
  const screen=current={isCityView:true}
  draw(.01)
  assert.equal(passes,1)
  assert.equal(quality.secondary,true)
  assert.equal(current,screen)
  assert.ok(streetDepth.value.isDepthTexture)
  const point=new Vector3(-1366,41,640)
  const project=()=>point.clone().applyMatrix4(streetProjection.value).multiplyScalar(512)
  const before=project()
  camera.position.x+=9
  draw(.02)
  assert.equal(passes,1)
  camera.position.z+=20
  draw(.03)
  const shift=project().sub(before)
  for(const delta of [shift.x,shift.y])assert.ok(Math.abs(delta-Math.round(delta))<1e-8)
  assert.equal(passes,2)
  props.moving.add('lamp')
  props.broken.push('lamp')
  draw(.04)
  draw(.06)
  assert.equal(passes,3)
  draw(.15)
  props.moving.clear()
  draw(.16)
  assert.equal(passes,5)
  props.broken.length=0
  draw(0)
  assert.equal(passes,6)
  renderer.render=()=>{throw Error('failure')}
  camera.position.z+=50
  assert.throws(()=>draw(1),/failure/)
  assert.equal(current,screen)
  sunlight.dispose()
  assert.equal(disposed,1)
  for(const mesh of [trees,city]){
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})
