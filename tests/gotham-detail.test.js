import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {CARS} from '../cars.js'
import {Batch,keepOnGPU,staticSheet} from '../scenery.js'
import {worksFront,workBays} from '../gotham-loading.js'
import {doorPlate,companyMark,placard,steelRoll,tenants,printRows} from '../gotham-yard-signs.js'
import {bays,tenant,interior,fascia,signTint} from '../gotham-retail.js'
import {entrance,landmark} from '../gotham-landmarks.js'
import {workshop} from '../gotham-masonry.js'
import {hallSigns,marques} from '../gotham-lobby-art.js'
import {printWindow,poster,shopPrint} from '../gotham-posters.js'
import {county} from '../gotham-county.js'
import {landmarks} from '../gotham-geography.js'
import {screens,spillColor} from '../gotham-broadcast.js'
import {parcels} from '../gotham-lots.js'
import {design} from '../gotham-design.js'
import {silhouette,skyline,frontage} from '../gotham-skyline.js'
import {roofWorks} from '../gotham-roofworks.js'
import {doorstep} from '../gotham-fronts.js'

const hooks=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {buildingGroups,buildingRanges,buildingFinishes,groupDistance}=await import('../gotham-detail.js')
const {trimBatch}=await import('../gotham-trim.js')
const {scenerySections}=await import('../scenery-culling.js')
const {Group,Vector3,Box3,DynamicDrawUsage,CanvasTexture,DataTexture,Texture}=await import('three')
const {CubeCamera,PerspectiveCamera,Scene,Mesh,MeshStandardMaterial,BoxGeometry}=await import('three')
const {AmbientLight,InstancedMesh}=await import('three')
const {lampGlow,headlampPosition}=await import('../headlights.js')
const {bindWeather}=await import('../wet-weather.js')
const {nightPaint,illumination,prepareGothamView}=await import('../gotham-light.js')
const {shopGlass}=await import('../gotham-finish.js')
const {cityCamera}=await import('../monaco-post.js')
const {frontLighting}=await import('../batmobile-intakes.js')
const {exhaustEffects}=await import('../exhaust.js')
hooks.deregister()

function streetMeshes(){
  const keys=['road','paint','walk','props','city','relief','metal','lawn','hardware','rubber']
  return Object.fromEntries(keys.map(key=>[key,new Mesh()]))
}

test('Gotham brake and reverse lamps light the street independently in the tilted chassis frame',()=>{
  const meshes=streetMeshes()
  const lights=illumination(meshes,new Texture())
  const shader=key=>{
    const data={uniforms:{},vertexShader:'',fragmentShader:'#include <opaque_fragment>'}
    meshes[key].material.onBeforeCompile(data)
    return data
  }
  const road=shader('road'),{tailLamp,reverseLamp,worldToCar}=road.uniforms
  assert.ok(road.fragmentShader.includes('rearPool(body,tailLamp)'))
  assert.equal(shader('paint').uniforms.tailLamp,tailLamp)
  assert.equal(shader('walk').uniforms.reverseLamp,reverseLamp)
  assert.equal(shader('city').uniforms.tailLamp,undefined)
  const chassis=new Group()
  chassis.position.set(284,17,-803)
  chassis.rotation.set(.077,2.14,.05)
  const {lighting}=lights
  lighting.aim(chassis)
  for(const spec of CARS){
    const car={spec,braking:false,gear:1}
    lighting.rear(car,true,chassis)
    const running=tailLamp.value.w
    assert.ok(running>0)
    assert.equal(reverseLamp.value.w,0)
    const glow=lampGlow(spec)
    glow.setLights(false,true,true)
    const {attributes:{position},drawRange:{start}}=glow.geometry
    const lens=new Vector3()
    let red=1
    while(red<start&&position.getZ(red)>0)red+=2
    for(const [lamp,index,offset] of [[tailLamp,red,.045],[reverseLamp,start,.01]]){
      lens.fromBufferAttribute(position,index)
      lens.z+=offset
      const local=chassis.localToWorld(lens).applyMatrix4(worldToCar.value)
      assert.ok(local.distanceTo(lamp.value)<1e-5,spec.id)
    }
    glow.geometry.dispose()
    glow.material.dispose()
    lighting.rear({...car,braking:true,reversing:true},false,chassis)
    assert.ok(tailLamp.value.w>running&&reverseLamp.value.w>0)
    lighting.rear({...car,gear:-1},false,chassis)
    assert.ok(reverseLamp.value.w>0)
    assert.equal(tailLamp.value.w,0)
    lighting.rear(car,false,chassis)
    assert.equal(reverseLamp.value.w,0)
  }
  lights.dispose()
})

test('Gotham lights the wet road from the live jet without drawing the flat spill in either camera',t=>{
  const meshes=streetMeshes(),scene=new Scene(),root=new Group(),chassis=new Group()
  scene.add(root)
  root.add(chassis)
  const weather=bindWeather(scene,meshes)
  const lights=illumination(meshes,new Texture(),null,false,weather)
  const spec=CARS.find(c=>c.id==='batmobile')
  const exhaust=exhaustEffects(chassis,root,spec.exhausts,true)
  const plume=chassis.children[0],spill=root.children[1]
  t.after(()=>{
    for(const m of [plume,spill]){m.geometry.dispose();m.material.dispose();m.dispose()}
    plume.material.uniforms.noiseMap.value.dispose()
    lights.dispose()
    weather.dispose()
  })
  const shader=key=>{
    const data={uniforms:{},vertexShader:'',fragmentShader:'#include <opaque_fragment>'}
    meshes[key].material.onBeforeCompile(data)
    return data
  }
  const road=shader('road'),{jetOrigin,jetAxis}=road.uniforms
  assert.ok(road.fragmentShader.includes('jetInWater(roadPosition'))
  for(const key of ['paint','walk'])assert.equal(shader(key).uniforms.jetOrigin,jetOrigin)
  assert.equal(shader('city').uniforms.jetOrigin,undefined)
  const car={spec,speed:38,driftAngle:.28,rocketBurn:10,wetness:1}
  const draw=cockpit=>{
    exhaust.update(null,car,cockpit)
    lights.lighting.rear(car,false,chassis,null,exhaust)
    assert.ok(!spill.visible)
  }
  draw(false)
  assert.ok(plume.visible)
  assert.equal(jetOrigin.value.w,1)
  assert.equal(jetAxis.value.z,-plume.material.uniforms.jetLength.value)
  assert.ok(jetAxis.value.x>0)
  // A dent moves the source along with the nozzle.
  exhaust.tips.setX(0,.25)
  exhaust.align()
  car.rocketBurn=.15
  draw(true)
  assert.equal(jetOrigin.value.x,.25)
  assert.ok(jetOrigin.value.w>0&&jetOrigin.value.w<1)
  exhaust.rear(scene,true)
  assert.ok(plume.visible&&!spill.visible)
  exhaust.rear(scene,false)
  assert.ok(!plume.visible&&!spill.visible)
  car.rocketBurn=0
  draw(false)
  assert.equal(jetOrigin.value.w,0)
  car.rocketBurn=7
  exhaust.update(null,car,false)
  assert.ok(plume.visible&&spill.visible,'circuits without a street shader still light the road')
})

test('Gotham rain projects the fitted lenses and clears the wet highlights when the lights go out',t=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),chassis=new Group()
  const meshes=streetMeshes()
  const weather=bindWeather(scene,meshes)
  const lights=illumination(meshes,new Texture(),null,false,weather)
  t.after(()=>{weather.dispose();lights.dispose()})
  const shader={uniforms:{},vertexShader:'',fragmentShader:'#include <opaque_fragment>'}
  meshes.road.material.onBeforeCompile(shader)
  const {lampStreak,whiteHits,lampHits,centralLamp}=shader.uniforms
  const renderer={getRenderTarget:()=>null,setRenderTarget(){},render(){}}
  camera.position.set(17,2,47)
  camera.updateMatrixWorld()
  chassis.position.set(17,0,40)
  chassis.rotation.y=Math.PI
  lights.lighting.aim(chassis)
  weather.setWet(true,true)
  const car={spec:CARS.find(c=>c.id==='raptor'),gear:-1,braking:false}
  function project(enabled=false){
    const rear=lights.lighting.rear(car,enabled,chassis)
    weather.setRearLights(17,40,0,car.braking,{},car.spec.openWheel,rear)
    scene.onBeforeRender(renderer,scene,camera)
    return lampStreak.value
  }
  const streak=project()
  assert.ok(streak.z===0&&streak.w>0)
  // The pickup's lenses have different heights and offsets. The eye
  // sees each pair across the road plane at a different distance.
  assert.ok(Math.abs(whiteHits.value.y-(40+(2.837*2+.957*7)/2.957))<1e-5)
  assert.ok(Math.abs(lampHits.value.y-(40+(2.85*2+1.05*7)/3.05))<1e-5)
  car.braking=true
  project()
  assert.ok(streak.z>0&&streak.w>0)
  car.spec=CARS.find(c=>c.id==='f1')
  project()
  assert.equal(whiteHits.value.x,whiteHits.value.z)
  assert.equal(centralLamp.value.y,whiteHits.value.y)
  car.gear=1
  car.braking=false
  project()
  assert.equal(streak.z+streak.w,0)

  // In front of the car the headlamps replace the reversing lights.
  // Their reflections cannot shine back into the cockpit.
  camera.position.z=31
  camera.updateMatrixWorld()
  for(const spec of CARS){
    car.spec=spec
    const [x,h,z]=headlampPosition(spec)
    project(true)
    assert.ok(streak.w>0&&streak.z===0,spec.id)
    assert.ok(Math.abs(whiteHits.value.y-(40-(z*2+h*9)/(2+h)))<1e-5,spec.id)
    assert.ok(Math.abs(whiteHits.value.x-(17-x*2/(2+h)))<1e-5,spec.id)
    assert.ok(whiteHits.value.equals(lampHits.value))
    assert.equal(centralLamp.value.z,0)
    project(false)
    assert.equal(streak.z+streak.w,0)
  }
  camera.position.z=40
  camera.updateMatrixWorld()
  project(true)
  assert.equal(streak.z+streak.w,0)
})

test('Gotham puddles follow the car between street captures and leave secondary cameras alone',t=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),chassis=new Group()
  const meshes=streetMeshes(),weather=bindWeather(scene,meshes,null,true)
  const lights=illumination(meshes,new Texture(),null,false,weather)
  const shader={uniforms:{},vertexShader:'',fragmentShader:'#include <opaque_fragment>'}
  meshes.road.material.onBeforeCompile(shader)
  const {carWater,puddlePixel,carOrigin,roadTangent}=shader.uniforms
  const surface={isCityView:true,width:1920,height:1080}
  const geometry=new BoxGeometry(),color=meshes.road.material.color
  const body={geometry,color,frame:chassis.matrixWorld}
  const car={spec:CARS[0],gear:1}
  const road={baseY:9,grade:.12,nx:1,nz:0}
  let target=surface,alpha=1,draws=0,streets=0,freed=0
  const clear=color.clone().setHex(0x112233)
  const renderer={
    getRenderTarget:()=>target,setRenderTarget(t){target=t},
    getClearColor:c=>c.copy(clear),getClearAlpha:()=>alpha,
    setClearColor(c,a){clear.set(c);alpha=a},
    render(object){
      if(object===weather.reflected){streets++;return}
      assert.equal(object.geometry,geometry)
      assert.equal(target.texture,carWater.value)
      assert.ok(object.matrixWorld.equals(body.frame))
      assert.equal(alpha,0)
      if(!draws)target.addEventListener('dispose',()=>freed++)
      draws++
    }
  }
  t.after(()=>{weather.dispose();geometry.dispose()})
  t.mock.method(performance,'now',()=>500)
  function draw(x){
    chassis.position.set(x,9.3,4150)
    lights.lighting.aim(chassis)
    const rig=lights.lighting.rear(car,true,chassis,body)
    weather.setRearLights(x,4150,0,false,road,false,rig)
    camera.position.set(x,11,4157)
    camera.updateMatrixWorld()
    scene.onBeforeRender(renderer,scene,camera)
  }
  draw(-6000)
  assert.equal(draws,0,'dry streets need no reflection target')
  weather.setWet(true,true)
  draw(-6000)
  const image=carWater.value
  draw(-5998)
  assert.equal(carWater.value,image)
  assert.equal(draws,2)
  assert.equal(streets,1)
  assert.deepEqual(carOrigin.value.toArray(),[-5998,9.3,4150])
  assert.ok(Math.abs(roadTangent.value.w-.3/Math.hypot(1,.12))<1e-6)
  assert.deepEqual(puddlePixel.value.toArray(),[1/1920,1/1080])
  assert.equal(target,surface)
  assert.equal(alpha,1)
  assert.equal(clear.getHex(),0x112233)
  target={width:384,height:216}
  draw(-5997)
  assert.equal(draws,2,'the rear mirror does not replace the main capture')
  target=surface
  renderer.render=()=>{throw Error('interrupted')}
  assert.throws(()=>draw(-5996),/interrupted/)
  assert.equal(target,surface)
  assert.equal(alpha,1)
  assert.equal(clear.getHex(),0x112233)
  lights.dispose()
  assert.equal(freed,1)
})

test('Midtown prepares hidden trees and the street shaders once in the driving view, before the river mirrors',()=>{
  const scene=new Scene(),root=new Group(),reflected=new Scene(),camera=new PerspectiveCamera()
  const signal=new Mesh(),walk=new Mesh(),park=new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial(),5)
  const panes=new Mesh(undefined,shopGlass().mat)
  const data=new DataTexture()
  signal.material.map=data
  walk.material.map=data
  park.geometry.setAttribute('botany',park.geometry.attributes.position)
  park.count=0
  park.visible=false
  root.add(walk,park,signal,panes)
  scene.add(root,new AmbientLight())
  const events=[],draws=[]
  let unloaded=0,treeUploads=0,target
  const rear={width:384},main={isCityView:true,warmReduced:{width:4}}
  const before=scene.onBeforeRender=()=>events.push('weather')
  const renderer={
    autoClear:true,info:{programs:[]},
    compile(group,eye,original){
      assert.equal(eye,camera)
      assert.equal(original,scene)
      assert.deepEqual(group.children,[walk,signal,panes,park])
      events.push('shaders')
    },
    initTexture(image){assert.equal(image,data);events.push('image')},
    setRenderTarget(t){target=t},
    render(layers){
      assert.equal(this.autoClear,false)
      const meshes=layers.children.filter(m=>m.isMesh)
      assert.deepEqual(meshes.map(m=>m.material),[walk.material,signal.material,panes.material,park.material])
      const [ground,lights,glass,tree]=meshes
      assert.equal(ground.geometry,lights.geometry)
      assert.equal(ground.geometry,glass.geometry)
      assert.deepEqual([...ground.geometry.attributes.position.array],Array(9).fill(0))
      assert.equal(tree.geometry,park.geometry)
      assert.equal(tree.count,1)
      assert.equal(tree.scale.length(),0)
      if(target===main){
        for(const obj of [ground.geometry,tree])obj.addEventListener('dispose',()=>unloaded++)
      }else if(target!==main.warmReduced){
        assert.equal(target.width,4)
        target.addEventListener('dispose',()=>unloaded++)
      }
      draws.push(target)
    }
  }
  const trees={prepare(){treeUploads++}}
  const mirrors=[{reflect(){events.push('river')}}]
  const remove=prepareGothamView(scene,{root,meshes:{walk,signals:signal,panes,road:new Mesh()},trees,reflected},mirrors)
  function render(t){
    target=t
    scene.onBeforeRender(renderer,scene,camera,t)
    assert.equal(target,t)
    assert.equal(renderer.autoClear,true)
  }
  render(rear)
  assert.deepEqual(draws,[])
  render(main)
  render(main)
  assert.deepEqual(events,['weather','river','shaders','image','weather','river','weather','river'])
  assert.equal(draws.length,3)
  assert.equal(draws[0],main)
  assert.equal(draws[2],main.warmReduced)
  assert.equal(treeUploads,1)
  assert.equal(unloaded,3)
  assert.equal(reflected.children.length,1)
  assert.equal(park.count,0)
  assert.equal(park.visible,false)
  assert.ok(root.children.every(m=>m.parent===root))
  remove()
  assert.equal(scene.onBeforeRender,before)
})

test('a failed warm-up draw restores the driving surface and releases the temporary target',()=>{
  const scene=new Scene(),main={isCityView:true},reflected=new Scene(),root=new Group()
  const mesh=new Mesh()
  root.add(mesh)
  let target=main,disposed=0
  const renderer={
    autoClear:true,info:{programs:[]},compile(){},
    setRenderTarget(t){target=t},
    render(){
      if(target===main)return
      target.addEventListener('dispose',()=>disposed++)
      throw Error('interrupted')
    }
  }
  const remove=prepareGothamView(scene,{root,meshes:{pylons:mesh},trees:{},reflected},[])
  assert.throws(()=>scene.onBeforeRender(renderer,scene,new PerspectiveCamera(),main),/interrupted/)
  assert.equal(renderer.autoClear,true)
  assert.equal(target,main)
  assert.equal(disposed,1)
  remove()
})

test('Automatic prepares the single-sample Gotham view once, without presenting it or retaining its depth buffer',()=>{
  const scene=new Scene(),eye=new PerspectiveCamera(),saved={}
  const draws=[],frames=[]
  let target=saved,disposed=0
  const renderer={
    getDrawingBufferSize:size=>size.set(1920,1080),
    getRenderTarget:()=>target,setRenderTarget:t=>{target=t},
    getContext:()=>null,extensions:{has:()=>false},capabilities:{maxSamples:4},
    render(object){
      if(object!==scene)return
      draws.push(target.samples)
      if(target.isCityView)frames.push(target)
      else{
        const full=frames.at(-1)
        assert.equal(full.warmReduced,target)
        assert.equal(target.texture.colorSpace,full.texture.colorSpace)
        assert.ok(target.depthTexture&&target.width*target.height<=64)
        target.addEventListener('dispose',()=>disposed++)
      }
    }
  }
  const scatter=(r,c,frame)=>{
    assert.equal(frame,frames.at(-1))
    assert.ok(!frame.warmReduced)
    assert.equal(target,saved)
  }
  const view=cityCamera(scene,true)
  for(const [level,width] of [[0,1920],[0,1920],[2,1728],[3,1600],[4,1280],[2,1728]]){
    scene.userData.quality={level,width,height:width*9/16}
    view.render(renderer,eye,scatter)
  }
  assert.deepEqual(draws,[2,0,2,2,0,0,2])
  assert.equal(disposed,1)
  view.dispose()
  draws.length=0
  const day=cityCamera(scene)
  day.render(renderer,eye,scatter)
  day.dispose()
  const fixed=cityCamera(scene,true)
  scene.userData.quality=null
  fixed.render(renderer,eye,scatter,true)
  fixed.dispose()
  assert.deepEqual(draws,[2,2])
})

test('Gotham paint keeps the Batmobile headlights distinct from the emissive engine in either draw order',t=>{
  t.mock.method(CubeCamera.prototype,'update',()=>{})
  const scene=new Scene(),sky=new Group()
  sky.name='Sky'
  scene.add(sky)
  const lights=new Mesh(new BoxGeometry(),new MeshStandardMaterial())
  const motor=new Mesh(lights.geometry,new MeshStandardMaterial())
  lights.name='Body_LuzDelantera'
  motor.name='Body_Motor'
  frontLighting(lights)
  const original=lights.material.customProgramCacheKey()
  const finish=nightPaint(scene,{},{userData:{lightArea:true}})
  for(const pair of [[lights,motor],[motor,lights]]){
    const root=new Group()
    root.add(...pair)
    finish.update(0,root.position,'max',0,true,null,0,null,{root})
    assert.notEqual(lights.material.customProgramCacheKey(),motor.material.customProgramCacheKey())
    finish.park()
    assert.equal(lights.material.customProgramCacheKey(),original)
  }
  finish.dispose()
})

test('parked glass shares the shop reflections on Max and stays tinted without a cube on Performance',()=>{
  const keys=new Set()
  for(const max of [false,true]){
    const meshes=streetMeshes(),plan=new Texture()
    const car=meshes.coachwork=new Mesh()
    if(max)meshes.panes=new Mesh(undefined,shopGlass().mat)
    const lights=illumination(meshes,plan)
    const finish=nightPaint(new Scene(),{panes:meshes.panes,coachwork:car},plan,max)
    const variants=buildingFinishes()
    variants.apply(car,buildingRanges(max).form)
    keys.add(car.material.customProgramCacheKey())
    const shader={uniforms:{},vertexShader:'#include <color_vertex>\n#include <begin_vertex>',
      fragmentShader:'#include <opaque_fragment>'}
    car.material.onBeforeCompile(shader)
    assert.ok(shader.vertexShader.includes('mat3(instanceMatrix)*normal'))
    const cabin=shader.fragmentShader.includes('smoothstep(16.,36.,length(localSurface))')
    assert.equal(cabin,max)
    const probe=shader.uniforms.parkReflections
    if(max){
      assert.equal(probe,meshes.panes.material.userData.streetGlass)
      assert.ok(probe.value.isCubeTexture)
    }else{
      assert.equal(probe,undefined)
      assert.ok(!shader.fragmentShader.includes('samplerCube'))
      assert.ok(shader.fragmentShader.includes('cityLight(poolPos)'))
    }
    variants.dispose()
    finish.dispose()
    lights.dispose()
    plan.dispose()
  }
  assert.equal(keys.size,2)
})

test('Gotham bodywork shares a street probe and releases it when returning to the garage',t=>{
  t.mock.method(CubeCamera.prototype,'update',()=>{})
  const scene=new Scene(),sky=new Group(),root=new Group(),geometry=new BoxGeometry()
  sky.name='Sky'
  scene.add(sky)
  function part(name,role,params){
    const material=new MeshStandardMaterial({name:role,...params})
    const mesh=new Mesh(geometry,material)
    mesh.name=name
    root.add(mesh)
    return material
  }
  const paint=part('Body_Paint','Paint')
  const glass=part('Body_Windows','Glass',{transparent:true,opacity:.82})
  const alloy=part('WheelFL_lugs','Alloy',{metalness:.78})
  const cabin=part('Interior_1','Leather'),tyre=part('WheelFL_tire','Rubber')
  const stock=paint.onBeforeCompile
  const view={root},plan=new Texture(),lighting=nightPaint(scene,{},plan)
  const weather=rain=>lighting.update(0,root.position,'max',0,rain,null,0,null,view)
  weather(false)
  const surfaces=[paint,glass,alloy].map(mat=>{
    const shader={uniforms:{},vertexShader:'#include <project_vertex>',
      fragmentShader:'#include <aomap_fragment>\n#include <opaque_fragment>'}
    mat.onBeforeCompile(shader,{toneMapping:0})
    assert.ok(shader.uniforms.lightArea.value.w<0)
    assert.match(shader.fragmentShader,/lampPos=mapPos\+ray\.xz\*[^;]+\*lightArea\.zw;/)
    assert.ok(shader.fragmentShader.includes('texture2D(streetAtlas,mapPos)'))
    assert.ok(shader.fragmentShader.includes('texture2D(streetAtlas,lampPos)'))
    assert.ok(shader.fragmentShader.includes('clearcoatSpecularIndirect*='))
    return shader.uniforms
  })
  assert.equal(new Set([paint,glass,alloy].map(mat=>mat.customProgramCacheKey())).size,3)
  assert.ok(surfaces[0].localProbe.value.isCubeTexture)
  for(const surface of surfaces){
    assert.equal(surface.localProbe.value,surfaces[0].localProbe.value)
    assert.equal(surface.bodyRain.value,false)
  }
  weather(true)
  assert.ok(surfaces.every(surface=>surface.bodyRain.value))
  assert.equal(glass.opacity,.82)
  assert.equal(cabin.onBeforeCompile,stock)
  assert.equal(tyre.onBeforeCompile,stock)
  lighting.dispose()
  plan.dispose()
  for(const mesh of root.children){
    assert.equal(mesh.material.onBeforeCompile,stock)
    mesh.material.dispose()
  }
  geometry.dispose()
})

test('Performance paint follows the lamp plan and keeps the rear feed without building a cube',()=>{
  const scene=new Scene(),root=new Group(),plan=new Texture()
  const material=new MeshStandardMaterial({name:'Paint'})
  const body=new Mesh(new BoxGeometry(),material)
  body.name='Body_Paint'
  root.add(body)
  const stock=material.onBeforeCompile
  const lighting=nightPaint(scene,{},plan,false)
  assert.equal(lighting.camera,null)
  assert.equal(lighting.attach,undefined)
  const view={root}
  const weather=wet=>lighting.update(0,root.position,'performance',0,wet,null,0,null,view)
  weather(false)
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <opaque_fragment>'}
  material.onBeforeCompile(shader,{toneMapping:0})
  assert.equal(shader.uniforms.streetAtlas.value,plan)
  assert.equal(shader.uniforms.localProbe,undefined)
  assert.doesNotMatch(shader.fragmentShader,/STREET_CAPTURE|samplerCube|localProbe/)
  assert.match(shader.fragmentShader,/texture2D\(streetAtlas,lampPos\)/)
  assert.equal(shader.uniforms.bodyRain.value,false)
  weather(true)
  assert.equal(shader.uniforms.bodyRain.value,true)
  lighting.dispose()
  assert.equal(material.onBeforeCompile,stock)
  body.geometry.dispose()
  material.dispose()
  plan.dispose()
})

function batch(ultra=true){
  const b={max:true,ultra,fabric:ultra,solid(){},spill(){}}
  for(const key of ['walk','city','metal','props','lights','relief','posters','signs','fascia','contact'])b[key]=new Batch(key)
  if(ultra)b.panes=new Batch('panes')
  b.frame=streets(b)
  return b
}

test('the five ranges leave room for advance loading and reversing across a boundary',()=>{
  for(const max of [false,true]){
    const r=buildingRanges(max)
    assert.ok(r.horizon>r.shell&&buildingRanges(max,1).horizon>r.horizon)
    let previous=r.shell
    for(const layer of [r.form,r.street,r.fine]){
      assert.ok(layer.outer<previous&&layer.inner<layer.outer&&layer.inner>0)
      assert.ok(layer.load>=layer.outer+40&&layer.drop>=layer.load+40)
      previous=layer.inner
    }
  }
})

test('rotated lots and long approaches enter each layer once and in small groups',()=>{
  const ranges=buildingRanges(true)
  const lot={x:-210,z:10,rx:.6,rz:.8,width:24,depth:32}
  const neighbour={...lot,x:-130},inner={...lot,inner:true}
  const site={...lot,kind:'museum',approach:45}
  const rows=buildingGroups({lots:[lot,neighbour,inner],courts:[lot]},ranges,[site,{plant:true}])
  assert.equal(rows.filter(r=>r.lots.includes(lot)).length,3)
  assert.ok(rows.every(r=>!r.lots.includes(inner)))
  assert.equal(rows.find(r=>r.layer===ranges.form).lots.length,2)
  assert.ok(rows.filter(r=>r.layer!==ranges.form).every(r=>r.lots.length===1))
  assert.equal(rows.filter(r=>r.courts.length).length,1)
  assert.equal(rows.filter(r=>r.sites.length).length,1)
  const form=rows.find(r=>r.sites.length)
  assert.equal(form.layer,ranges.form)
  assert.equal(groupDistance(form,lot.x,lot.z-60),0)
  const fine=rows.find(r=>r.courts.length)
  assert.equal(fine.layer,ranges.fine)
  assert.equal(groupDistance(fine,lot.x+26,lot.z),0)
  assert.equal(groupDistance(fine,lot.x+126,lot.z),100)
})

test('the base floors and window coordinates stay fixed from skyline to street',()=>{
  for(let i=0;i<28;i++){
    const lot=design({x:20,z:30,rx:.8,rz:.6,depth:17,width:20,seed:(i*0x1f123bb5)>>>0,street:'Canal'},'central')
    for(const enhanced of [false,true]){
      const far=batch(enhanced),near=batch(enhanced)
      silhouette(far,lot)
      skyline(near,lot)
      // Compare every tier down to the shops. Loading docks have their
      // own shutter geometry at street level on the top preset.
      const dock=enhanced&&(lot.use==='freight'||lot.use==='yard')
      for(const [key,n] of [['pos',48],['coords',32],['tints',48]]){
        const end=dock?n:near.city[key].length
        assert.deepEqual(far.city[key].slice(0,end),near.city[key].slice(0,end))
      }
      const form=batch(enhanced),street=batch(enhanced),fine=batch(enhanced)
      frontage(form,lot,true)
      doorstep(street,lot,'street')
      doorstep(fine,lot,'fine')
      const full=batch(enhanced)
      doorstep(full,lot)
      for(const key of Object.keys(full)){
        if(!(full[key] instanceof Batch))continue
        assert.equal(street[key].pos.length+fine[key].pos.length,full[key].pos.length)
      }
      for(const group of [form,street,fine]){
        assert.ok(group.relief.pos.length+group.lights.pos.length>0||lot.billboard)
      }
    }
  }
})

test('distance blending shares live lighting and releases each finish once',()=>{
  const finishes=buildingFinishes(),r=buildingRanges(true),source=new Batch('shop').mat
  source.userData.probe={toJSON(){throw Error('Cannot clone a live probe')}}
  const lamp={value:.5}
  source.onBeforeCompile=shader=>{shader.uniforms.lamp=lamp}
  const a={material:source},b={material:source},c={material:source}
  finishes.apply(a,r.street)
  finishes.apply(b,r.street)
  finishes.apply(c,r.fine)
  assert.equal(a.material,b.material)
  assert.notEqual(a.material,c.material)
  assert.equal(a.material.customProgramCacheKey(),c.material.customProgramCacheKey())
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'}
  c.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.lamp,lamp)
  assert.equal(shader.uniforms.buildingBand.value.x,r.fine.inner)
  assert.match(shader.vertexShader,/cameraPosition\.xz/)
  assert.match(shader.fragmentShader,/discard/)
  let retired=0
  for(const mesh of [a,c])mesh.material.addEventListener('dispose',()=>retired++)
  finishes.dispose()
  finishes.dispose()
  assert.equal(retired,2)
})

test('the top preset doubles both wall atlas dimensions and retains the glazing mask',()=>{
  for(const [file,width] of [['bays',2048],['bays-4k',4096]]){
    const data=readFileSync(new URL('../textures/county/'+file+'.webp',import.meta.url))
    assert.equal(data.toString('ascii',8,16),'WEBPVP8X')
    assert.equal(data[20]&16,16)
    assert.equal(1+data.readUIntLE(24,3),width)
    assert.equal(1+data.readUIntLE(27,3),width)
  }
})

test('fast close trim preserves corner order, exact linear tints, culling and independent row storage',()=>{
  const b=batch(),packed=trimBatch(b.relief),root=new Group()
  const fine={...b,relief:packed}
  const add=i=>{
    // The larger parcels now require 32-bit indices even in isolation.
    // Start with a narrow building to exercise both buffer formats.
    const small=i===1
    const lot=design({x:1000*i,z:30,rx:.8,rz:.6,depth:small?12:22,width:small?9:27,
      seed:(i*0x1f123bb5)>>>0,street:'Canal'},'central')
    doorstep(b,lot,'fine')
    doorstep(fine,lot,'fine')
  }
  const compare=()=>{
    const mesh=packed.finish(root)
    const normal=b.relief.finish(root)
    const a=mesh.geometry,c=normal.geometry
    assert.equal(a.index.count,c.index.count)
    for(const key of ['position','color']){
      const p=a.attributes[key].array,q=c.attributes[key].array
      for(let i=0;i<c.index.count;i++){
        const k=3*a.index.array[i],j=3*c.index.array[i]
        if(p[k]!==q[j]||p[k+1]!==q[j+1]||p[k+2]!==q[j+2])assert.fail(key+' differed at '+i)
      }
    }
    c.computeBoundingBox()
    assert.deepEqual(a.boundingBox,c.boundingBox)
    assert.deepEqual(scenerySections(mesh)?.blocks,scenerySections(normal)?.blocks)
    assert.equal(packed.finish(root),undefined)
    return a
  }
  add(1)
  const first=compare(),copy=first.attributes.position.array.slice()
  assert.ok(first.index.array instanceof Uint16Array)
  for(let i=2;i<10;i++)add(i)
  const next=compare()
  assert.ok(next.index.array instanceof Uint32Array)
  assert.deepEqual(first.attributes.position.array,copy)
})

test('courtyard walls get two close layers on Ultra with no new roads, signs or collision solids',()=>{
  const lot=design({x:0,z:0,rx:.6,rz:.8,width:31,depth:26,seed:15372,inner:true},'central')
  const ranges=buildingRanges(true),tile={lots:[lot],courts:[]}
  assert.equal(buildingGroups(tile,ranges,[]).length,0)
  const rows=buildingGroups(tile,ranges,[],true)
  assert.deepEqual(rows.map(g=>g.layer),[ranges.street,ranges.fine])
  const b=batch(),low=batch(false)
  let solids=0
  b.solid=()=>solids++
  skyline(b,lot)
  const glass=b.city.pos.slice()
  for(const layer of ['street','fine']){
    doorstep(b,lot,layer)
    doorstep(low,lot,layer)
  }
  assert.equal(solids,1)
  assert.deepEqual(b.city.pos,glass)
  assert.equal(low.relief.pos.length,0)
  assert.equal(b.walk.pos.length+b.fascia.pos.length+b.signs.pos.length,0)
  const faces=new Set()
  for(let i=0;i<b.relief.pos.length;i+=3){
    const p=b.relief.pos,x=p[i],y=p[i+1],z=p[i+2]
    const u=lot.rx*x+lot.rz*z,v=lot.rz*x-lot.rx*z
    assert.ok(y>=0&&y<=lot.height+.13)
    assert.ok(Math.abs(u)<lot.width/2+.72&&Math.abs(v)<lot.depth/2+.72)
    if(y>8){
      if(Math.abs(u)>lot.width/2+.35)faces.add('side'+Math.sign(u))
      if(Math.abs(v)>lot.depth/2+.35)faces.add('end'+Math.sign(v))
    }
  }
  assert.equal(faces.size,4)
})

test('the fifth layer dresses all four sides at expressway height while keeping the footprint',()=>{
  const lot=design({x:0,z:0,rx:1,rz:0,width:24,depth:21,seed:327653,street:'Bowery'},'central')
  Object.assign(lot,{style:'stone',variant:3,baseHeight:4.85+13*3.36,profile:null,docks:false,billboard:false})
  const b=batch()
  doorstep(b,lot,'fine')
  const runs=[0,0,0,0]
  const v=b.panes.pos
  for(let i=0;i<v.length;i+=12){
    const y=v[i+1]
    if(y<18||y>24)continue
    const x=v[i],z=v[i+2]
    if(Math.abs(x)>12)runs[Number(x>0)]++
    if(Math.abs(z)>10.5)runs[2+Number(z>0)]++
  }
  assert.ok(runs.every(n=>n>=4))
})

test('compact trim halves colour storage, preserves world positions and keeps highlights above one',()=>{
  const b=batch(),root=new Group(),fast=trimBatch(b.relief,true),exact=trimBatch(b.relief)
  const lot=design({x:7331,z:-5940,rx:.6,rz:.8,width:22,depth:16,seed:1324,street:'Aparo'},'central')
  for(const relief of [fast,exact])doorstep({...b,relief},lot,'fine')
  const a=fast.finish(root).geometry.attributes,c=exact.finish(root).geometry.attributes
  assert.deepEqual(a.position.array,c.position.array)
  assert.ok(a.color.normalized)
  assert.equal(a.color.array.byteLength,c.color.array.byteLength/2)
  for(let i=0;i<a.color.array.length;i++){
    assert.ok(Math.abs(a.color.array[i]/65535-c.color.array[i])<=.5001/65535)
  }
  fast.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],0xffffff,undefined,1.5)
  assert.equal(fast.finish(root).geometry.attributes.color.getX(0),1.5)
})

test('streamed trim retains draw counts and culling bounds after its one-time upload',()=>{
  const b=batch(),root=new Group(),trim=trimBatch(b.relief,true)
  for(let j=0;j<1800;j++){
    const i=j%60,h=Math.floor(j/60)
    trim.quad([i,h,0],[i+1,h,0],[i+1,h+1,0],[i,h+1,0],0x683a25)
  }
  const mesh=trim.finish(root),g=mesh.geometry
  const sections=scenerySections(mesh),box=g.boundingBox.clone()
  const dynamic=g.attributes.position.clone().setUsage(DynamicDrawUsage)
  g.setAttribute('live',dynamic)
  let calls=0
  const special=g.attributes.color.clone().onUpload(()=>calls++)
  g.setAttribute('special',special)
  keepOnGPU(g)
  for(const attr of [g.attributes.position,g.attributes.color,g.index]){
    const Type=attr.array.constructor,count=attr.count
    assert.ok(attr.array.byteLength>=1024)
    attr.onUploadCallback()
    assert.ok(attr.array instanceof Type)
    assert.equal(attr.array.byteLength,0)
    assert.ok(count>0&&attr.count===count)
  }
  assert.equal(g.index.count,1800*6)
  assert.ok(box.equals(g.boundingBox))
  assert.equal(scenerySections(mesh).blocks,sections.blocks)
  dynamic.onUploadCallback()
  assert.equal(dynamic.array.length,1800*4*3)
  special.onUploadCallback()
  assert.equal(calls,1)
  g.dispose()
})

test('wide street frontages retain the address but give each shop its own trade, room and light',()=>{
  for(let brand=0;brand<256;brand++){
    const lot={x:32,z:31,seed:brand*123,width:73,depth:35,brand,use:'store'}
    const n=bays(lot)
    const tenants=Array.from({length:n},(_,i)=>tenant(lot,i,n))
    assert.equal(tenants[Math.floor(n/2)],brand)
    assert.equal(new Set(tenants).size,n)
    assert.equal(new Set(tenants.map(x=>x%16)).size,n)
    for(const [i,id] of tenants.entries()){
      assert.ok(Number.isInteger(id)&&id>=0&&id<=255)
      assert.equal(tenant({...lot},i,n),id)
      if(i>0)assert.notEqual(interior(lot,id),interior(lot,tenants[i-1]))
    }
    for(const use of ['freight','yard'])assert.equal(tenant({use},0,7),undefined)
    assert.equal(tenant({use:'lobby'},2,4),undefined)
  }
  const lot=parcels(county.network,3213,-5601,100).find(q=>q.address==='172:1:280')
  const n=bays(lot)
  assert.equal(n,6)
  const b=batch(),pools=[]
  b.spill=(p,r,tint)=>{if(r===8.6)pools.push(tint)}
  skyline(b,lot)
  assert.equal(b.fascia.coords.length,4*n)
  assert.ok(pools.length===n)
  for(let i=0;i<n;i++){
    const id=tenant(lot,i,n)
    assert.equal(pools[i],signTint(id))
    assert.deepEqual(b.fascia.coords.slice(i*4,i*4+4),fascia(id))
  }
  const business=tenant(lot,n/2,n)
  assert.equal(interior(lot,business),'florist')
  doorstep(b,lot)
  assert.ok(b.posters.pos.length>0)
  for(const name of ['city','posters','fascia','relief','lights','panes']){
    const group=b[name]
    assert.ok(group.coords.every(Number.isFinite)&&group.tints.every(Number.isFinite)&&group.pos.every(Number.isFinite))
  }
})

test('shop signs and jackets occupy separate, inset cells of the poster sheet',()=>{
  const cards=[]
  for(const style of [undefined,'film','album','samples'])for(let i=0;i<(style?4:16);i++){
    const [x,y,X,Y]=shopPrint(i,style)
    assert.ok(0<x&&x<X&&X<1&&0<y&&y<Y&&Y<1)
    for(const [a,c,A,C] of cards)assert.ok(A<x||a>X||C<y||c>Y)
    cards.push([x,y,X,Y])
  }
})

test('dense blocks spread the last pass across frames without dropping or repeating a building',()=>{
  const ranges=buildingRanges(true)
  const lots=Array.from({length:8},(_,i)=>({
    x:-238+i%4*10,z:205+Math.floor(i/4)*14,rx:1,rz:0,width:9,depth:13,inner:i%4===0
  }))
  const groups=buildingGroups({lots,courts:[]},ranges,[],true)
  const rows=groups.filter(g=>g.layer===ranges.fine)
  assert.equal(rows.length,4)
  for(const row of rows){
    assert.equal(row.lots.length,2)
    for(const q of row.lots)assert.equal(groupDistance(row,q.x,q.z),0)
  }
  assert.deepEqual(rows.flatMap(r=>r.lots),lots)
  assert.equal(groups.filter(r=>r.layer===ranges.form).length,1)
})

test('per-row trim uploads reuse only the immutable triangle pattern',()=>{
  const root=new Group(),trim=trimBatch(batch().relief,true)
  function build(count){
    for(let i=0;i<count;i++)trim.quad([i,0,0],[i+1,0,0],[i+1,1,0],[i,1,0])
    return trim.finish(root).geometry
  }
  for(const count of [1555,17000]){
    const a=build(count),b=build(count-1)
    assert.notEqual(a.index,b.index)
    assert.equal(a.index.array.buffer,b.index.array.buffer)
    assert.notEqual(a.attributes.position.array.buffer,b.attributes.position.array.buffer)
    keepOnGPU(a)
    a.index.onUploadCallback()
    a.dispose()
    assert.equal(a.index.array.length,0)
    assert.equal(b.index.array.length,6*(count-1))
    assert.equal(b.index.getX(b.index.count-1),4*(count-1)-1)
  }
})

test('upper LED panels respect the width of narrow nightlife frontages',()=>{
  for(let width=15.01;width<75;width+=.25){
    const panels=screens({width,baseHeight:70,seed:681,neon:true})
    assert.ok(panels.length>=2)
    for(const p of panels){
      assert.ok(Math.abs(p.u)+p.w/2<width/2)
      assert.ok(p.w/p.h<1.61&&p.w/p.h>.68)
    }
  }
})

test('Times Square fits each LED cabinet at its setback and keeps the clock and theatre slots free',()=>{
  const square=landmarks.find(s=>s.kind==='square')
  const sites=parcels(county.network,square.x,square.z,780).filter(l=>l.billboard)
  const seen=new Set()
  for(const lot of sites){
    const row=screens(lot)
    assert.deepEqual(screens({...lot}),row)
    assert.equal(new Set(row.map(p=>p.id)).size,row.length)
    assert.ok(row.length)
    for(const p of row){
      assert.ok(Math.abs(p.u)+p.w/2<lot.width/2)
      assert.ok(p.y-p.h/2>=5.89&&p.y+p.h/2<lot.baseHeight)
      assert.ok(p.w/p.h<1.61&&p.w/p.h>.68)
      assert.ok(spillColor(p.id)>0)
      seen.add(p.id)
    }
  }
  assert.equal(seen.size,12)
  const corner=sites.find(l=>l.address==='384:-1:80')
  assert.equal(corner.street,'Times Square')
  assert.ok(Math.hypot(corner.x-square.x,corner.z-square.z)<110)
  assert.deepEqual(screens(corner).map(p=>p.id),[11,14])
  const east=sites.filter(l=>['384:-1:112','384:-1:113','384:-1:120'].includes(l.address))
  assert.equal(new Set(east.flatMap(l=>screens(l).map(p=>p.id))).size,5)
})

test('Grand Circus keeps different ads in adjoining windows and across the street',()=>{
  const blocks=parcels(county.network,1418,2760,600).filter(l=>l.billboard)
  const cabinets=blocks.map(l=>screens(l).map(s=>s.id))
  assert.ok(cabinets.flat().length>60)
  for(const [i,a] of blocks.entries()){
    for(let j=0;j<i;j++){
      const b=blocks[j]
      if(Math.hypot(a.x-b.x,a.z-b.z)>=80)continue
      assert.ok(!cabinets[i].some(id=>cabinets[j].includes(id)),a.address+' and '+b.address)
    }
  }
})

test('river block roof plant stays on its own building and leaves the other presets alone',()=>{
  for(let roof=0;roof<5;roof++)for(const width of [7.5,13,21.34])for(const depth of [7.5,14.28,24]){
    const lot={x:-4307,z:3104,rx:.8,rz:.6,width,depth,height:21.4,seed:2092368168,roof}
    const b=batch(),other=batch(false)
    for(const pass of ['shell','form','street']){
      for(const builder of [b,other])roofWorks(builder,builder.frame(lot.x,lot.z,lot.rx,lot.rz),lot,pass)
    }
    assert.equal(other.metal.pos.length+other.relief.pos.length+other.lights.pos.length,0)
    assert.ok(b.relief.pos.length>480)
    assert.equal(b.metal.pos.length>0,roof===1)
    for(const mat of [b.relief,b.metal,b.lights,b.contact]){
      for(let i=0;i<mat.pos.length;i+=3){
        const x=mat.pos[i]-lot.x,z=mat.pos[i+2]-lot.z
        assert.ok(Math.abs(x*lot.rx+z*lot.rz)<=width/2+1e-6,[roof,width,depth,mat.name,i,x*lot.rx+z*lot.rz].join(' '))
        assert.ok(Math.abs(x*lot.rz-z*lot.rx)<=depth/2+1e-6,[roof,width,depth,mat.name,i,x*lot.rz-z*lot.rx].join(' '))
        assert.ok(mat.pos[i+1]>lot.height-.2&&mat.pos[i+1]<lot.height+9.5)
      }
    }
  }
})

test('the tank on West River Drive retains its silhouette at the handoff on Brown Expressway',()=>{
  const p=county.network.main.get('brown').sample(3708)
  const lot=parcels(county.network,p.x,p.z,250).find(l=>l.address==='634:-1:1122')
  assert.equal(lot.roof,1)
  const far=batch(),shell=batch(),form=batch(),near=batch()
  silhouette(far,lot)
  skyline(shell,lot)
  frontage(form,lot,true)
  doorstep(near,lot,'street')
  const upper=mat=>mat.pos.filter((v,i,a)=>a[i-i%3+1]>lot.height+.7)
  assert.deepEqual(upper(far.metal),upper(shell.metal))
  assert.ok(upper(shell.metal).length>300)
  assert.equal(far.props.pos.length+far.relief.pos.length,0)
  assert.ok(upper(form.relief).length>500)
  assert.ok(upper(near.relief).length>1400)
  assert.ok(upper(near.lights).length>0)
})

test('industrial marks are isolated above the shop grid with no new texture on lower presets',()=>{
  const cards=[]
  function check([x,y,X,Y]){
    assert.ok(0<x&&x<X&&X<1&&0<y&&y<Y&&Y<1)
    for(const [a,b,A,B] of cards)assert.ok(x>A||X<a||y>B||Y<b)
    cards.push([x,y,X,Y])
  }
  assert.equal(new Set(tenants).size,32)
  for(let i=0;i<256;i++){
    const uv=fascia(i,true)
    check(uv)
    const base=fascia(i,false)
    for(const k of [1,3])assert.ok(Math.abs(uv[k]*printRows-base[k]*32)<1e-6)
  }
  for(let i=0;i<32;i++){
    check(companyMark(i))
    check(doorPlate(i))
    if(i<8){
      check(placard(i))
      check(steelRoll(i))
    }
  }
  assert.ok(80*printRows<=4096)
})

test('quays retain their street doors, gate order and room depth through all detail layers',()=>{
  const lots=parcels(county.network,-2281,7486,750).filter(q=>q.use==='yard'||q.use==='freight')
  const warehouse=lots.find(q=>q.address==='669:-1:368')
  assert.ok(lots.length>20)
  const gates=workBays(warehouse)
  assert.equal(gates.length,9)
  assert.equal(new Set(gates.map(q=>q.role)).size,4)
  for(const lot of lots){
    const row=workBays(lot)
    assert.deepEqual(row,workBays({...lot}))
    assert.equal(row.length,bays(lot))
    assert.equal(row.filter(q=>q.role==='dispatch').length,row.length>1?1:0)
    assert.equal(new Set(row.map(q=>q.company)).size,1)
    const numbers=row.filter(q=>q.role!=='dispatch').map(q=>q.number)
    assert.ok(numbers.every((v,i)=>v>=0&&v<32&&v===numbers[0]+i))
    assert.ok(row.some(q=>q.role==='roll'||q.role==='sealed'))
    const b=batch(),frame=b.frame(0,0,1,0)
    for(const pass of ['shell','form','street','fine'])worksFront(b,frame,lot,pass)
    for(const batch of [b.relief,b.fascia,b.panes,b.posters,b.lights]){
      assert.ok(batch.pos.every(Number.isFinite)&&batch.tints.every(Number.isFinite))
      for(let j=0;j<batch.pos.length;j+=3){
        const x=batch.pos[j],y=batch.pos[j+1],depth=lot.depth/2-batch.pos[j+2]
        assert.ok(Math.abs(x)<=lot.width/2+.01&&y<=4.87&&depth<=lot.depth*.461)
        assert.ok(depth>=(lot.service?-1.42:-4.04))
      }
    }
  }
})

test('Gotham releases private sheet pixels once, after upload, for every LOD using that texture',()=>{
  const canvas={width:2048,height:1024}
  const map=new CanvasTexture(canvas),buffer=new DataTexture(new Uint8Array(256),8,8)
  for(const texture of [map,buffer]){
    const {width,height}=texture.image,version=texture.version,source=texture.source.version
    const original=texture.image
    staticSheet(texture)
    staticSheet(texture)
    assert.equal(texture.image,original)
    assert.equal(texture.image.width,width)
    assert.equal(texture.image.height,height)
    texture.onUpdate(texture)
    assert.equal(texture.onUpdate,null)
    assert.deepEqual(texture.image,{width,height})
    assert.equal(texture.version,version)
    assert.equal(texture.source.version,source)
  }
  assert.equal(canvas.width*canvas.height,1)
})

test('shared photos, render targets and other upload hooks retain their backing',()=>{
  const photo=new Texture({width:300,height:125})
  const target=new DataTexture(new Uint8Array(4),1,1)
  target.isRenderTargetTexture=true
  const custom=new CanvasTexture({width:40,height:40})
  const handler=()=>{}
  custom.onUpdate=handler
  for(const texture of [null,photo,target,custom])staticSheet(texture)
  assert.equal(photo.onUpdate,null)
  assert.equal(target.onUpdate,null)
  assert.equal(custom.onUpdate,handler)
})

test('fine window bars blend into solid walls while retaining depth and section clipping',()=>{
  const trim=new Batch('trim').mat,glass=new Batch('pane',null,{transparent:true,depthWrite:false}).mat
  const finishes=buildingFinishes(trim)
  const {fine,street}=buildingRanges(true)
  const a={material:trim},b={material:trim},pane={material:glass}
  finishes.apply(a,street)
  finishes.apply(b,fine)
  finishes.apply(pane,fine)
  const fragment=mesh=>{
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'}
    mesh.material.onBeforeCompile(shader)
    return shader.fragmentShader
  }
  for(const mesh of [a,b]){
    assert.equal(mesh.material.transparent,false)
    assert.equal(mesh.material.depthWrite,true)
    assert.notEqual(mesh.material.blending,trim.blending)
    assert.ok(mesh.renderOrder>8,'Trim blends with the sky behind a railing')
    const shader=fragment(mesh)
    assert.doesNotMatch(shader,/gl_FragCoord/)
    assert.match(shader,/discard;[\s\S]*opaque_fragment>[\s\S]*gl_FragColor.a\*=streetCoverage/)
  }
  assert.equal(a.material.customProgramCacheKey(),b.material.customProgramCacheKey())
  assert.notEqual(a.material.customProgramCacheKey(),pane.material.customProgramCacheKey())
  assert.equal(pane.material.depthWrite,false)
  assert.match(fragment(pane),/diffuseColor.a\*=streetCoverage/)
  finishes.dispose()
  trim.dispose()
  glass.dispose()
})

test('the ticker, directories and three halls use disjoint cells in the landmark print sheet',()=>{
  const rects=['atrium','lobby','vestibule','mural','parking','samples'].map(poster)
  const board=printWindow('directory',0,0,512,256)
  for(const [x,y,w,h] of Object.values(marques)){
    const rect=printWindow('directory',x+3,y+3,w-6,h-6)
    assert.ok(rect.slice(0,2).every((v,i)=>v>board[i]))
    assert.ok(rect.slice(2).every((v,i)=>v<board[i+2]))
    rects.push(rect)
  }
  for(const [i,[x,y,u,v]] of rects.entries()){
    assert.ok(x>0&&y>0&&x<u&&y<v&&u<1&&v<1)
    for(const [l,b,r,t] of rects.slice(0,i))assert.ok(r<x||t<y||u<l||v<b)
  }
})

function checkEntrance(kind,limit,checkPrint){
  const site=landmarks.find(s=>s.kind===kind)
  const sizes=[],bounds=[]
  for(const plus of [false,true]){
    const b=batch(plus),solids=[]
    b.solid=(...args)=>solids.push(args)
    b.halo=b.caption=()=>{}
    landmark(b,site)
    const count=solids.length
    entrance(b,site,true)
    assert.ok(count>0&&solids.length===count)
    bounds.push(solids)
    checkPrint(b.posters.uv,plus)
    let n=0
    for(const target of Object.values(b))if(target instanceof Batch){
      assert.ok(target.pos.every(Number.isFinite),kind)
      assert.ok(target.uv.every(Number.isFinite),kind)
      n+=target.pos.length/6
    }
    sizes.push(n)
  }
  assert.deepEqual(bounds[0],bounds[1],kind)
  assert.ok(sizes[1]>sizes[0]&&sizes[1]-sizes[0]<limit,kind+' '+sizes)
}

test('tower doors add illuminated interiors on Plus without changing contacts or loading separate meshes',()=>{
  const halls={wayne:'vestibule',heights:'lobby',plaza:'vestibule',uptown:'atrium',diamond:'vestibule'}
  for(const [kind,panel] of Object.entries(halls)){
    const [x,y,u,v]=printWindow(panel,0,0,512,256)
    checkEntrance(kind,6000,(uv,plus)=>{
      assert.equal(uv.some((t,i)=>i%2===0&&t>x&&t<u&&uv[i+1]>y&&uv[i+1]<v),plus,kind)
    })
  }
})

test('civic entrances keep the same contacts and every banner fold stays inside its own crest',()=>{
  const [l,b,r,t]=printWindow('standards',0,0,512,256)
  for(const [cell,kind] of ['hall','courthouse','library','bank'].entries()){
    const [x,y,u,v]=printWindow('standards',cell*128,0,128,256)
    checkEntrance(kind,12000,(uv,plus)=>{
      let count=0
      for(let i=0;i<uv.length;i+=2){
        const s=uv[i],h=uv[i+1]
        if(s<l||s>r||h<b||h>t)continue
        assert.ok(s>x&&s<u&&h>y&&h<v,kind)
        count++
      }
      assert.equal(count>0,plus,kind)
    })
  }
})

test('the Bowery opens behind glass at close range with the same solid counter and door clearances',()=>{
  const panels={
    club:['velvet','backbar','iceHouse'],
    market:['marketHall','pantry','greenGrocer']
  }
  for(const [kind,art] of Object.entries(panels)){
    checkEntrance(kind,kind==='club'?9000:16000,(uv,plus)=>{
      for(const id of art){
        const [x,y,u,v]=printWindow(id,0,0,512,256)
        const inside=uv.some((t,i)=>i%2===0&&t>x&&t<u&&uv[i+1]>y&&uv[i+1]<v)
        assert.equal(inside,plus,kind+' '+id)
      }
    })
  }
})

test('local window trim halves position storage and keeps the corner, camera and world bounds aligned',()=>{
  const b=batch(),root=new Group()
  const exact=trimBatch(b.relief,true),compact=trimBatch(b.relief,true,{local:true})
  const lot=design({x:-7216.422,z:6043.267,rx:.6,rz:.8,width:23,depth:21,seed:134,street:'Aparo'},'central')
  for(const relief of [exact,compact])doorstep({...b,relief},lot,'fine')
  const normal=exact.finish(root),mesh=compact.finish(root)
  const source=normal.geometry,p=source.attributes.position
  const g=mesh.geometry,compressed=g.attributes.position
  assert.ok(compressed.array instanceof Uint16Array)
  assert.equal(compressed.array.byteLength,p.array.byteLength/2)
  assert.deepEqual(g.index.array,source.index.array)
  assert.deepEqual(g.attributes.color.array,source.attributes.color.array)
  const blocks=scenerySections(mesh).blocks
  assert.deepEqual(blocks,scenerySections(normal).blocks)
  assert.ok(mesh.userData.streetBounds.containsBox(source.boundingBox))
  assert.ok(mesh.userData.streetBounds.containsBox(g.boundingBox.clone().applyMatrix4(mesh.matrixWorld)))
  const point=new Vector3(),block=new Box3()
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(compressed,i)
    assert.ok(g.boundingBox.containsPoint(point))
    point.applyMatrix4(mesh.matrixWorld)
    assert.ok(Math.abs(point.x-p.getX(i))<=.001&&Math.abs(point.y-p.getY(i))<=.001&&Math.abs(point.z-p.getZ(i))<=.001)
    if(i%512===0){
      const j=i/512*6
      block.min.fromArray(blocks.data,j)
      block.max.fromArray(blocks.data,j+3)
    }
    assert.ok(block.containsPoint(point))
  }
  keepOnGPU(g)
  compressed.onUploadCallback()
  assert.equal(compressed.array.length,0)
  assert.equal(compressed.count,p.count)
  assert.equal(scenerySections(mesh).blocks,blocks)
})

test('wide batches fall back to unscaled world positions and own their storage',()=>{
  const b=trimBatch(batch().relief,true,{local:true}),root=new Group()
  for(const w of [130,9])b.quad([0,2,1],[w,2,1],[w,4,1],[0,4,1])
  const m=b.finish(root)
  b.quad([3,2,1],[7,2,1],[7,4,1],[3,4,1])
  const next=b.finish(root)
  assert.ok(next.geometry.attributes.position.array instanceof Uint16Array)
  assert.ok(m.geometry.attributes.position.array instanceof Float32Array)
  assert.equal(m.geometry.attributes.position.getX(1),130)
  assert.equal(m.userData.streetBounds,undefined)
  assert.deepEqual(m.matrixWorld.elements,new Group().matrixWorld.elements)
})

test('night venues share the existing atlas and keep their forecourts clear at every setting',()=>{
  const venues=[
    ['orpheum',3000,'foyer',[0]],
    ['opera',6000,'foyer',[1,2,3,4]],
    ['central',6000,'vestibule',[4,5,6,7]],
    ['cathedral',8000,'carvedDoors',[]]
  ]
  assert.equal(hallSigns.length,8)
  const [x,y,u,v]=printWindow('wayfinding',0,0,512,256)
  assert.equal(Math.round(512/(u-x)),4096)
  assert.equal(Math.round(256/(v-y)),3072)
  for(const [kind,limit,id,signs] of venues){
    checkEntrance(kind,limit,(uv,plus)=>{
      const inPanel=([l,b,r,t])=>uv.some((x,i)=>i%2===0&&x>l&&x<r&&uv[i+1]>b&&uv[i+1]<t)
      assert.equal(inPanel(printWindow(id,0,0,512,256)),plus,kind+' '+id)
      for(let j=0;j<hallSigns.length;j++){
        const hit=inPanel(printWindow('wayfinding',j%2*256,(j>>1)*64,256,64))
        assert.equal(hit,plus&&signs.includes(j),kind+' '+hallSigns[j])
      }
    })
  }
})

test('a lantern wash stays parallel to the wall on each face of a rotated building',()=>{
  const b=batch(),site=landmarks.find(s=>s.kind==='orpheum')
  const s=workshop(b,site,'detail',true)
  for(const face of [s,s.flank(-1),s.flank(1),s.flank(0)]){
    b.bloom=new Batch('bloom')
    face.wash(2,6,-5,3,0xffdf93,.4)
    const corners=[[-1,3],[5,3],[5,9],[-1,9]]
    assert.deepEqual(b.bloom.pos,corners.flatMap(([x,y])=>face.at(x,y,-5)))
    assert.deepEqual(b.bloom.coords,[-1,-2,1,2])
  }
})

test('Gotham City News keeps the studio behind the window and the curbside seats out of both doorways',()=>{
  checkEntrance('news',7600,(uv,plus)=>{
    for(const print of ['vestibule','atrium']){
      const [l,b,r,t]=printWindow(print,0,0,512,256)
      assert.equal(uv.some((u,i)=>i%2===0&&u>l&&u<r&&uv[i+1]>b&&uv[i+1]<t),plus)
    }
  })
  const site=landmarks.find(s=>s.kind==='news')
  const b=batch(),contacts=[]
  b.solid=(x,z,w,d,h)=>contacts.push({...local(x,z),w,d,h})
  b.halo=b.caption=()=>{}
  function local(x,z){
    const u=x-site.x,v=z-site.z
    return {x:u*site.rx+v*site.rz,z:u*site.rz-v*site.rx+site.depth/2}
  }
  landmark(b,site)
  const count=b.signs.pos.length
  entrance(b,site,true)
  const surfaces=new Set(),monitors=b.signs.pos
  for(let i=0;i<count;i+=12){
    if(monitors[i+1]<6)continue
    const {x,z}=local((monitors[i]+monitors[i+3])/2,(monitors[i+2]+monitors[i+5])/2)
    surfaces.add(Math.abs(x)>site.width/2?Math.sign(x):2*Math.sign(z-site.depth/2))
  }
  assert.equal(surfaces.size,4)
  assert.equal((monitors.length-count)/12,12)
  for(let i=count;i<monitors.length;i+=3){
    const {x,z}=local(monitors[i],monitors[i+2])
    assert.ok(Math.abs(x)<9.7&&z>4&&z<6.8)
  }
  for(const {x,z,w,d} of contacts){
    if(z>=0)continue
    assert.ok(Math.abs(x)-w/2>1.5&&Math.abs(x)+w/2<10)
    assert.ok(z-d/2> -site.approach-1.5)
  }
})
