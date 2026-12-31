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
const {trafficSpray}=await import('../city-rain.js')
const {localSun}=await import('../city-daylight.js')
hook.deregister()

test('warming wet traffic draws no drops and preserves the first spray pattern',()=>{
  function launch(warm){
    const root=new Group(),rain=trafficSpray(root,{id:'gotham',tunnelShade:()=>0})
    const driver={x:0,z:0,wetness:1}
    const traffic={cars:[{spec:{id:'gt3rs'},x:6,z:0,prevX:6,prevZ:0,prevYaw:0,yaw:0,
      groundY:0,prevGroundY:0,groundPitch:0,roll:0,lift:0,speed:26}]}
    rain.update(driver,traffic,1,0,true,16)
    assert.equal(root.children.length,0)
    if(warm){
      rain.warm()
      assert.equal(root.children[0].visible,true)
      assert.equal(root.children[0].geometry.instanceCount,0)
    }
    rain.update(driver,traffic,1,.1,true,16)
    assert.equal(root.children.length,1)
    const {instanceCount,attributes}=root.children[0].geometry
    assert.ok(instanceCount>0)
    rain.dispose()
    return {instanceCount,particles:attributes.start.data.array}
  }
  assert.deepEqual(launch(true),launch(false))
})

test('spray starts at the imported wheel tracks and follows a sloped road as a car brakes',()=>{
  const root=new Group()
  const rain=trafficSpray(root,{id:'city',tunnelShade:()=>0})
  const player={x:0,z:0,wetness:1}
  const car={spec:{id:'raptor'},x:11,z:-11,prevX:9,prevZ:-9,prevYaw:0,yaw:0,prevGroundY:9,groundY:11,
    groundPitch:Math.atan(.1),roll:0,speed:22,vz:-22,vx:0,lift:0,braking:true}
  const traffic={cars:[car]}
  rain.update(player,traffic,.5,.1,true,10)
  const [mesh]=root.children
  const {start,jet}=mesh.geometry.attributes
  assert.equal(mesh.material.uniforms.night.value,true)
  assert.ok(mesh.geometry.instanceCount>10)
  const tracks=new Set()
  for(let i=0;i<mesh.geometry.instanceCount;i++){
    const offset=start.getX(i)-10
    const along=-10-start.getZ(i)+22*(.1-start.getW(i))
    assert.ok(Math.abs(Math.abs(offset)-.936)<.121)
    assert.ok(Math.abs(start.getY(i)-(10-.1*(start.getZ(i)+10)))<1e-5)
    tracks.add(Math.sign(offset)+','+Math.sign(jet.getZ(i)))
    // Rear spray gets the brake glow, front spray stays neutral.
    assert.ok(Math.abs(along-Math.sign(jet.getZ(i))*1.7045)<1e-5)
  }
  assert.equal(tracks.size,4)
  let released=false
  mesh.material.uniforms.grit.value.addEventListener('dispose',()=>released=true)
  rain.dispose()
  assert.equal(root.children.length,0)
  assert.ok(released)
})

test('city spray respects tunnels, wheel contact, paused frames, traffic resets and quality changes',()=>{
  const root=new Group()
  let shade=1
  const rain=trafficSpray(root,{id:'city',tunnelShade:()=>shade})
  const driver={x:0,z:0,wetness:1}
  const cars=Array.from({length:60},(_,i)=>({spec:{id:'gt3rs'},x:i+6,z:0,prevX:i+6,prevZ:0,prevYaw:0,
    yaw:0,groundY:0,prevGroundY:0,groundPitch:0,roll:0,lift:i%2===0?.5:0,overturned:i===1,speed:26}))
  const traffic={cars:cars.reverse()}
  rain.update(driver,traffic,1,.1,false,1)
  const [mesh]=root.children
  assert.ok(!mesh.visible)
  shade=0
  rain.update(driver,traffic,1,.1,false,1)
  const n=mesh.geometry.instanceCount
  assert.ok(n>10)
  for(let i=0;i<n;i++)assert.ok(Math.abs(mesh.geometry.attributes.start.getX(i)-9)<1)
  rain.update(driver,traffic,1,0,false,1)
  assert.equal(mesh.geometry.instanceCount,n)
  for(let i=0;i<30;i++)rain.update(driver,traffic,1,.1,false,16)
  assert.equal(mesh.geometry.instanceCount,4096)
  rain.update(driver,{cars:[]},1,.1,false,16)
  assert.ok(!mesh.visible)
  rain.update(driver,traffic,1,.1,false,5)
  assert.ok(mesh.visible)
  rain.update(driver,traffic,1,.1,false,0)
  assert.ok(!mesh.visible)
  rain.dispose()
})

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
  cars[12].groundPitch=Math.atan(.08)
  cars[12].spec.id='r35'
  lamps.update({cars},100,-5,.25)
  const {nearLights,lightAxes,lightGrades,lightCount}=lamps.uniforms
  assert.equal(lightCount.value,8)
  assert.deepEqual([...nearLights.value.slice(0,4)],[101.25,8.25,-6,1])
  assert.equal(nearLights.value[28],108.25)
  assert.equal(lightAxes.value[1],-1)
  assert.ok(Math.abs(lightAxes.value[3]-.631)<1e-5)
  assert.ok(Math.abs(lightGrades.value[0]-.08)<1e-5)
  assert.equal(lightGrades.value[1],0)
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
