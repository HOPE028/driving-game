// Optional Node 24 check: node --test tests/damage-fleet.mjs
// Exercise the actual GLBs and Driving lifecycle without a WebGL context.
// Only image decoding, canvas painting and scenery effects are stubbed.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import {CARS} from '../cars.js'
import {layoutFor} from '../layout.js'
import {Vehicle} from '../physics.js'
import {drivingCamera} from '../cameras.js'
import {RideMotion} from '../motion.js'
import {AIField} from '../ai-drivers.js'
import {Box3,PerspectiveCamera,Raycaster,Scene,Vector3} from '../vendor/three.core.min.js'
import {createShadowGround} from '../shadow-ground.js'

registerHooks({resolve(id,context,next){
  if(id!=='three')return next(id,context)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const noop=()=>{}
globalThis.self=globalThis
globalThis.ProgressEvent??=class {}
globalThis.createImageBitmap=async()=>({width:1,height:1})
globalThis.Path2D=class {lineTo(){} closePath(){}}
const gradient=()=>({addColorStop:noop})
const pixels=()=>({data:new Uint8ClampedArray(0)})
globalThis.document={createElement(){
  return {getContext(){
    return new Proxy({
      canvas:this,createLinearGradient:gradient,createRadialGradient:gradient,createImageData:pixels,getImageData:pixels,
      measureText:text=>({width:8*text.length})
    },{get:(obj,key)=>obj[key]??noop})
  }}
}}
const {loadVehicle,loadRivalVehicle}=await import('../vehicle-view.js')
const {carplay}=await import('../carplay.js')
const {Driving}=await import('../driving.js')
const {sceneScaler}=await import('../scene-scale.js')
const {rearView}=await import('../optics.js')
const {AIView,remoteExterior}=await import('../ai-view.js')
const {headlampPosition}=await import('../headlights.js')
const {mapLighting}=await import('../night-lighting.js')
const {sunDirection}=await import('../effects.js')

async function modelData(path){
  const file=await readFile(new URL('../'+path,import.meta.url))
  return file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength)
}

// Use the same loader and shared image cache as an actual lobby. The
// driver's cockpit must still load when that car joins the garage later.
for(const [id,missing] of Object.entries({r35:3,laferrari:0,countach:0,aventador:3,gt3rs:2})){
  test(id+' opponent retains the visible trim and defers cockpit-only images',async t=>{
    const original=CARS.find(car=>car.id===id)
    const data=await modelData(original.model)
    const spec={...original,model:URL.createObjectURL(new Blob([data]))}
    t.after(()=>URL.revokeObjectURL(spec.model))
    const decode=t.mock.method(globalThis,'createImageBitmap')
    const opponent=await loadRivalVehicle(spec,null)
    t.after(()=>opponent.dispose())
    const before=decode.mock.callCount()
    if(id==='r35')assert.equal(before,8)
    const driver=await loadVehicle(spec,null,data)
    t.after(()=>driver.dispose())
    assert.equal(decode.mock.callCount()-before,missing)
    function exterior(view){
      view.driving(true)
      view.cockpit(false)
      const parts=[]
      view.root.traverseVisible(m=>{
        if(m.isMesh)parts.push([m.name,m.material.name,m.geometry.attributes.position.count,m.geometry.index?.count])
      })
      return parts
    }
    assert.ok(before>0)
    assert.deepEqual(exterior(opponent),exterior(driver))
    // The loader preserves the GLB node names even on empty transforms.
    const steeringMeshes=view=>{
      const names=[]
      view.model.traverse(m=>{if(m.isMesh&&m.name.startsWith('Steer_'))names.push(m.name)})
      return names
    }
    assert.ok(steeringMeshes(driver).length>0)
    assert.deepEqual(steeringMeshes(opponent),[])
  })
}

function checkRaptorTires(spec,part){
  for(const corner of ['FL','FR','RL','RR']){
    const hub=part('Hub'+corner),wheel=part('Wheel'+corner)
    const tire=part(wheel.name+'_Tire'),brake=part(wheel.name+'_Caliper')
    assert.equal(brake.parent,hub)
    assert.equal(tire.parent,wheel)
    assert.equal(Math.abs(hub.position.z),spec.wheelbase/2)
    assert.equal(Math.abs(hub.position.x),spec.trackWidth/2)
    for(let i=0;i<24;i++){
      wheel.rotation.x=i*Math.PI/12
      const bounds=new Box3().setFromObject(tire,true)
      assert.ok(Math.abs(bounds.min.y)<.002,corner+' tread height')
      assert.ok(Math.abs(bounds.max.x-bounds.min.x-.315)<.005,corner+' tire width')
    }
  }
}

// The original display and the in-car apps share the same screen.
for(const id of ['sti','raptor'])for(const apps of [false,true])test(id+' cockpit sightlines and live instruments, apps '+(apps?'on':'off'),async t=>{
  carplay.setEnabled(apps)
  t.after(()=>carplay.setEnabled(true))
  let clock=0
  t.mock.method(performance,'now',()=>clock)
  const spec=CARS.find(s=>s.id===id)
  const view=await loadVehicle(spec,null,await modelData(spec.model))
  t.after(()=>view.dispose())
  const part=name=>view.model.getObjectByName(name)
  if(id==='raptor')checkRaptorTires(spec,part)
  const car=new Vehicle(spec,view.wheelCenters),track=layoutFor()
  function pose(route=track){
    clock+=1000 // Step past display refresh limits without waiting in real time.
    view.pose(car,null,route)
    view.root.updateMatrixWorld(true)
  }
  view.driving(true)
  view.cockpit(true)
  pose()
  if(id==='sti')assert.equal(part('Body_UnderCar').visible,false)
  const eye=new Vector3(...spec.eye)
  const visible=[]
  view.root.traverseVisible(m=>{if(m.isMesh&&!m.material.transparent)visible.push(m)})
  const firstHit=direction=>new Raycaster(eye,direction.normalize(),.035,3)
    .intersectObjects(visible,false)[0]?.object
  assert.equal(firstHit(new Vector3(0,0,-1))?.name,undefined)
  const instruments=['Interior_Screen','Interior_Gauge','Interior_Pedals'].map(part)
  const [screen,gauge]=instruments,mirror=part('Interior_Mirror')
  assert.ok([...instruments,mirror].every(m=>visible.includes(m)),'cockpit instruments and mirror are visible')
  for(const panel of [screen,gauge]){
    // The imported Raptor display has its position baked into its vertices.
    const center=new Box3().setFromObject(panel,true).getCenter(new Vector3())
    assert.equal(firstHit(center.sub(eye))?.name,panel.name)
  }
  const wheel=visible.find(m=>m.name.startsWith('Steer_'))
  const rim=wheel.matrixWorld.clone(),fixed=screen.matrixWorld.clone()
  car.steering=.12
  pose()
  assert.ok(!wheel.matrixWorld.equals(rim))
  assert.ok(screen.matrixWorld.equals(fixed))

  const versions=()=>instruments.map(m=>m.material.map.version)
  const screenVersion=screen.material.map.version
  if(id==='sti'){
    car.frontShare=.5
    pose()
    assert.ok(screen.material.map.version>screenVersion,'clutch split changes without a rev change')
  }else{
    pose(layoutFor('drift'))
    assert.ok(screen.material.map.version>screenVersion,'navigation switches to the drift course')
  }
  const initial=versions()
  Object.assign(car,{z:-50,speed:24,rpm:4200,gear:3,throttle:.8})
  pose()
  const live=versions()
  live.forEach((v,i)=>assert.ok(v>initial[i],instruments[i].name+' refreshed'))
  view.cockpit(false)
  Object.assign(car,{z:-80,speed:13,rpm:3100,gear:2,throttle:0,brake:.7})
  pose()
  assert.ok([...instruments,mirror].every(m=>!m.visible))
  if(id==='sti')assert.equal(part('Body_UnderCar').visible,true)
  assert.deepEqual(versions(),live)
})

test('LaFerrari rear carbon covers the paint at the grille, bumper seam and diffuser',async t=>{
  const spec=CARS.find(s=>s.id==='laferrari')
  const view=await loadVehicle(spec,null,await modelData(spec.model))
  t.after(()=>view.dispose())
  view.root.updateMatrixWorld(true)
  // Cast from behind the car at spots where the simplified panels intersected.
  const panel=(x,y)=>new Raycaster(new Vector3(x,y,3),new Vector3(0,0,-1))
    .intersectObject(view.model)[0]?.object.name
  for(const [x,y] of [[-.314,.663],[.275,.659],[-.435,.531],[.379,.530],[.375,.405],[.189,.235]]){
    assert.equal(panel(x,y),'Body_1',`carbon at ${x}, ${y}`)
  }
  assert.equal(panel(0,.55),'Body_Paint','painted centre support')
})

test('wet asphalt projects the three F1 rain lights and clears the centre lamp for road cars',async t=>{
  const {bindWeather}=await import('../wet-weather.js')
  const {Scene,Mesh}=await import('three')
  const scene=new Scene(),camera=new PerspectiveCamera()
  const meshes={road:new Mesh(),props:new Mesh(),shadows:new Mesh(),rubber:new Mesh()}
  const weather=bindWeather(scene,meshes)
  t.after(()=>weather.dispose())
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  meshes.road.material.onBeforeCompile(shader)
  const {lampHits,centralLamp,lampStreak}=shader.uniforms
  const renderer={getRenderTarget:()=>null,setRenderTarget:noop,render:noop}
  camera.position.set(0,2,7)
  camera.updateMatrixWorld()
  weather.setWet(true)
  weather.setRearLights(0,0,0,true,{},true)
  scene.onBeforeRender(renderer,scene,camera)
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5)
  close(lampHits.value.x,.55*2/2.716)
  close(lampHits.value.z,-lampHits.value.x)
  close(lampHits.value.y,(2.65*2+7*.716)/2.716)
  close(centralLamp.value.y,(2.575*2+7*.385)/2.385)
  assert.ok(centralLamp.value.z>0&&lampStreak.value.z>0)
  weather.setRearLights(0,0,0,true,{})
  scene.onBeforeRender(renderer,scene,camera)
  close(lampHits.value.x,.667*2/2.84)
  assert.equal(centralLamp.value.z,0)
  camera.position.z=-7
  camera.updateMatrixWorld()
  scene.onBeforeRender(renderer,scene,camera)
  assert.equal(lampStreak.value.z,0)
})

test('F1 keeps both mirrors in frame and shows the road directly behind and on each flank',async t=>{
  const spec=CARS.find(s=>s.openWheel),rear=rearView()
  const view=await loadVehicle(spec,rear.target.texture,await modelData(spec.model))
  t.after(()=>{view.dispose();rear.target.dispose()})
  const car=new Vehicle(spec,view.wheelCenters),ride=new RideMotion()
  const glass=view.model.getObjectByName('Body_Mirror')
  view.driving(true)
  view.cockpit(true)
  view.pose(car,ride)
  view.root.updateMatrixWorld(true)
  assert.equal(glass.material.map,rear.target.texture)

  const camera=new PerspectiveCamera(),p=glass.geometry.attributes.position
  for(const aspect of [4/3,16/10,16/9,21/9])for(const glance of [-.13,0,.13]){
    camera.aspect=aspect
    ride.glance=glance
    drivingCamera(camera,'cockpit',car,ride,view.root)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for(let i=0;i<p.count;i++){
      const point=new Vector3().fromBufferAttribute(p,i).applyMatrix4(glass.matrixWorld).project(camera)
      assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))<1,'glass clipped')
    }
  }

  // Check the texture coordinates actually visible past the housing.
  const previous={}
  let feed,target=previous
  rear.update({
    getRenderTarget:()=>target,
    setRenderTarget:value=>{target=value},
    render(_,camera){
      assert.equal(target,rear.target)
      feed=camera
      feed.updateMatrixWorld()
    }
  },{scene:{userData:{}}},view,car,0,true)
  assert.equal(target,previous)
  const visible=[]
  view.root.traverseVisible(m=>{if(m.isMesh&&!m.material.transparent)visible.push(m)})
  for(const side of [-1,1]){
    function sample(across,down){
      const direction=new Vector3(side*across,-down,-1).normalize()
      const [hit]=new Raycaster(camera.position,direction,.035,1).intersectObjects(visible,false)
      assert.equal(hit?.object.name,glass.name)
      return hit.uv.multiplyScalar(2).subScalar(1) // Rear camera projection coordinates.
    }
    const inner=sample(.94,.13),outer=sample(1.17,.19)
    const wing=new Vector3(0,.08,3).project(feed)
    const flank=new Vector3(side*4,1,5).project(feed)
    // Positive X on the rear camera is driver left.
    const outward=point=>-side*point.x
    assert.ok(outward(inner)<outward(wing),'inner edge overlaps the centre')
    assert.ok(outward(wing)<outward(flank) && outward(flank)<outward(outer),'correct side')
    assert.ok(outer.y<wing.y && wing.y<flank.y && flank.y<inner.y,'close nose and horizon visible')
  }
  view.cockpit(false)
  assert.notEqual(glass.material.map,rear.target.texture)
})

test('F1 cockpit keeps the wheels visible, steers the gloves and updates the dash',async t=>{
  const spec=CARS.find(s=>s.openWheel)
  const view=await loadVehicle(spec,null,await modelData(spec.model))
  t.after(()=>view.dispose())
  const part=name=>view.model.getObjectByName(name)
  const car=new Vehicle(spec,view.wheelCenters),track=layoutFor('monaco')
  const control=part('Steer_Control'),dash=control.material.emissiveMap
  const helmet=part('Body_DriverHelmet'),halo=part('Body_Halo')
  const visible=mesh=>{
    const items=new Set()
    view.model.traverseVisible(item=>items.add(item))
    return items.has(mesh)
  }
  view.driving(true)
  view.cockpit(true)
  view.pose(car,null,track)
  assert.ok(visible(control)&&visible(part('Steer_Gloves'))&&!visible(helmet))
  assert.ok(halo.material.transparent&&!halo.material.depthWrite)
  const version=dash.version,face=control.material.map.version
  const sleeve=part('Interior_Sleeves').geometry.attributes.position
  const rest=sleeve.array.slice()
  Object.assign(car,{steering:.17,frontSpin:.46,frontSpinOffset:.06,rpm:10000,gear:4,speed:54})
  view.pose(car,null,track)
  assert.ok(dash.version>version)
  assert.equal(control.material.map.version,face)
  assert.notDeepEqual(sleeve.array,rest)
  assert.equal(control.parent,part('Steer_Gloves').parent)
  assert.equal(control.parent.rotation.z,-car.steering*spec.steeringRatio)
  for(const side of ['FL','FR']){
    const hub=part('Hub'+side),rim=part('Wheel'+side)
    assert.ok(visible(hub)&&visible(rim))
    const inside=side==='FL'
    assert.ok(inside ? hub.rotation.y>car.steering : hub.rotation.y<car.steering)
    assert.equal(rim.rotation.x,car.frontSpin+(inside?-1:1)*car.frontSpinOffset)
    assert.equal(part('Wheel'+side+'_Composite').parent,hub)
  }
  view.cockpit(false)
  assert.ok(visible(helmet)&&!halo.material.transparent&&halo.material.depthWrite)
})

for(const spec of CARS)test(spec.id+' broken mirrors and deflated tires stay local and repair fully',async t=>{
  const view=await loadVehicle(spec,null,await modelData(spec.model))
  t.after(()=>view.dispose())
  const car=new Vehicle(spec,view.wheelCenters)
  const part=name=>view.model.getObjectByName(name)
  const glass=part('Body_Mirror')??part('Body_Mirrors')
  const shared=glass.geometry
  const panels=glass.parent.children.filter(m=>m.isMesh&&m.name.startsWith('Body_')&&m.geometry.index)
  const rest=new Map(panels.map(m=>[m,m.geometry.index.array.slice()]))
  const hubs=['FR','FL','RR','RL'].map(end=>part('Hub'+end))
  const rims=['FR','FL','RR','RL'].map(end=>part('Wheel'+end))
  const originals=rims.map(rim=>rim.children.map(mesh=>[mesh,mesh.geometry]))
  const camber=rims.map(rim=>rim.rotation.z)
  const height=hubs.map(h=>h.position.y)
  view.driving(true)
  for(const side of [0,1]){
    view.cockpit(!side)
    const parts={mirrors:[0,0],tires:[0,0,0,0]}
    const corner=1-side
    parts.mirrors[side]=1
    parts.tires[corner]=.5
    view.dent((side?1:-1)*spec.width/2,0,1)
    view.showDamage(parts)
    const version=glass.geometry.index.version
    const half=hubs[corner].position.y
    assert.ok(half<height[corner])
    const [tire,source]=originals[corner].find(([mesh,g])=>mesh.geometry!==g)
    const pristine=source.attributes.position.array.slice()
    const rubber=tire.geometry.attributes.position
    assert.notDeepEqual(rubber.array,pristine)
    const warning=rubber.array.slice()
    parts.tires[corner]=.7
    view.showDamage(parts)
    assert.notDeepEqual(rubber.array,warning)
    const critical=rubber.array.slice()
    parts.tires[corner]=1
    view.showDamage(parts)
    assert.notDeepEqual(rubber.array,critical)
    assert.deepEqual(source.attributes.position.array,pristine,'shared tire remains pristine')
    const revision=rubber.version
    car.frontSpin=0
    view.pose(car,car.suspension)
    const tilt=rims[corner].rotation.z
    assert.ok(Math.abs(tilt-camber[corner])>.18)
    car.frontSpin=Math.PI/2
    view.showDamage(parts)
    view.pose(car,car.suspension)
    assert.notEqual(rims[corner].rotation.z,tilt,'wobble follows axle rotation')
    assert.equal(rubber.version,revision,'no vertex edits while rolling')
    assert.equal(glass.geometry.index.version,version)
    assert.deepEqual(shared.index.array,rest.get(glass),'shared glass remains pristine')
    assert.ok(hubs[corner].position.y<half)
    for(let i=0;i<4;i++)if(i!==corner)assert.equal(hubs[i].position.y,height[i])
    let casing=0
    for(const [mesh,indices] of rest){
      const {index,attributes:{position:p}}=mesh.geometry
      for(let i=0;i<indices.length;i+=3){
        const hit=p.getX(indices[i])*(side?-1:1)>0
        if(mesh===glass&&hit)assert.equal(index.array[i],index.array[i+1])
        if(indices[i]===index.array[i])continue
        assert.ok(hit&&p.getY(indices[i])>spec.height*.45,mesh.name)
        if(mesh!==glass)casing++
      }
    }
    assert.ok(casing>100,'housing removed with glass')
    parts.mirrors.fill(1)
    parts.tires.fill(1)
    view.showDamage(parts)
    view.pose(car,car.suspension)
    view.root.updateMatrixWorld(true)
    rims.forEach((rim,i)=>{
      assert.ok(Math.abs(rim.rotation.z-camber[i])>.18)
      const bottom=new Box3().setFromObject(rim,true).min.y
      assert.ok(bottom>-.04&&bottom<.01,'collapsed wheel still contacts ground')
    })
    const all=glass.geometry.index.array
    for(let i=0;i<all.length;i+=3)assert.equal(all[i],all[i+1])
    if(side)view.reset()
    else view.repair()
    for(const [mesh,indices] of rest)assert.deepEqual(mesh.geometry.index.array,indices,mesh.name)
    hubs.forEach((hub,i)=>assert.ok(Math.abs(hub.position.y-height[i])<1e-8))
    rims.forEach((rim,i)=>assert.equal(rim.rotation.z,camber[i]))
    for(const [mesh,geometry] of originals.flat())assert.ok(mesh.geometry===geometry)
  }
})

function snapshot(view){
  const arrays=[]
  view.root.traverse(mesh=>{
    if(!mesh.isMesh)return
    for(const [key,attr] of Object.entries(mesh.geometry.attributes)){
      arrays.push({name:mesh.name,key,data:attr.array,rest:attr.array.slice()})
    }
  })
  const tips=view.exhaust?.tips.array
  if(tips)arrays.push({name:'exhaust',key:'position',data:tips,rest:tips.slice()})
  return arrays
}

function checkRest(arrays){
  for(const {name,key,data,rest} of arrays){
    assert.ok(Buffer.from(data.buffer,data.byteOffset,data.byteLength)
      .equals(Buffer.from(rest.buffer,rest.byteOffset,rest.byteLength)),name+' '+key)
  }
}

// Simulate Three flushing each shared WebGL buffer only when visible.
// Consecutive hits and a repair can be queued before the next upload.
function checkUploads(view){
  const buffers=new Map()
  view.model.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.name.startsWith('Body_'))return
    for(const key of ['position','normal','wear']){
      const attr=mesh.geometry.getAttribute(key)
      if(!attr)continue
      const b=attr.isInterleavedBufferAttribute?attr.data:attr
      buffers.set(b,{version:b.version,copy:b.array.slice(),name:mesh.name+' '+key})
    }
  })
  return ()=>{
    let partial=false
    for(const [b,state] of buffers){
      const {array}=b,{copy,name}=state
      if(b.version!==state.version){
        let sent=0
        assert.ok(b.updateRanges.length,name)
        for(const {start,count} of b.updateRanges){
          assert.ok(start>=0&&count>0&&start+count<=array.length,name)
          copy.set(array.subarray(start,start+count),start)
          sent+=count
        }
        if(sent<array.length)partial=true
        b.clearUpdateRanges()
        state.version=b.version
      }
      assert.ok(Buffer.from(array.buffer,array.byteOffset,array.byteLength)
        .equals(Buffer.from(copy.buffer,copy.byteOffset,copy.byteLength)),name)
    }
    return partial
  }
}

function displacement({data,rest},nx,nz){
  let peak=0, moved=0
  for(let i=0;i<data.length;i+=3){
    const x=data[i]-rest[i],y=data[i+1]-rest[i+1],z=data[i+2]-rest[i+2]
    if(x===0&&y===0&&z===0)continue
    const depth=Math.hypot(x,y,z)
    assert.ok(depth<.42 && Number.isFinite(depth),'bounded panel travel')
    assert.ok(rest[i]*nx+rest[i+2]*nz<0,'only the struck side moved')
    assert.ok(x*nx+z*nz>=-1e-6,'inward crush')
    peak=Math.max(peak,depth)
    moved++
  }
  return {peak,moved}
}

function checkLamps(spec,view){
  const [offset,height,depth]=headlampPosition(spec)
  view.root.updateMatrixWorld(true)
  for(const side of [-1,1]){
    const eye=new Vector3(side*offset,height,-depth-.1)
    const ray=new Raycaster(eye,new Vector3(0,0,1),0,.12)
    const hit=ray.intersectObject(view.chassis,true).find(h=>h.object.name.startsWith('Body_'))
    assert.ok(hit&&Math.abs(hit.distance-.1)<.01,spec.id+' lamp aligns with imported body')
  }
  const car=new Vehicle(spec,view.wheelCenters)
  const rear=view.mats.Tail??view.mats.Brake
  const glow=view.chassis.getObjectByName('Lamp glow')
  const inserts={uniforms:{},vertexShader:'',fragmentShader:''}
  if(spec.id==='r35'){
    view.mats.Texture.onBeforeCompile(inserts)
    assert.deepEqual(glow.material.uniforms.fallback.value.toArray(),[0,0])
  }
  view.pose(car)
  const low=rear.emissiveIntensity
  assert.equal(glow.visible,false)
  view.setHeadlights(true)
  const lit=rear.emissiveIntensity
  assert.ok(glow.visible&&lit>low)
  if(spec.id==='r35'){
    assert.equal(inserts.uniforms.headlights.value,1)
    assert.equal(view.mats.Brake.emissiveIntensity,0)
  }
  const {drawRange,attributes:{position}}=glow.geometry
  const running=drawRange.count
  car.braking=true
  view.pose(car)
  assert.ok(rear.emissiveIntensity>lit)
  if(spec.id==='r35'){
    assert.equal(inserts.uniforms.stopping.value,1)
    assert.ok(view.mats.Brake.emissiveIntensity>lit)
  }
  car.braking=false
  view.pose(car)
  assert.equal(rear.emissiveIntensity,lit)
  view.driving(false)
  assert.equal(glow.visible,false)
  assert.equal(rear.emissiveIntensity,low)

  // The same pedal brakes in first, then selects reverse at a standstill.
  view.driving(true)
  function drive(ticks,input){
    for(let i=0;i<ticks;i++)car.step(1/120,input)
    view.pose(car)
  }
  drive(20,{brake:1})
  assert.ok(car.braking&&!glow.visible)
  drive(60,{brake:1})
  assert.ok(car.gear<0&&glow.visible)
  if(spec.id==='r35')assert.equal(inserts.uniforms.reverse.value,1)
  assert.equal(rear.emissiveIntensity,low)
  const count=spec.openWheel?1:2
  assert.deepEqual(drawRange,{start:running,count})
  for(let i=running;i<running+count;i++)assert.ok(position.getZ(i)<-spec.length*.4)
  view.setHeadlights(true)
  assert.deepEqual(drawRange,{start:0,count:running+count})
  assert.equal(rear.emissiveIntensity,lit)
  drive(2,{throttle:1})
  assert.ok(car.braking&&rear.emissiveIntensity>lit)
  view.setHeadlights(false)
  assert.deepEqual(drawRange,{start:running,count})
  drive(120,{throttle:1})
  assert.ok(car.gear>0&&!glow.visible)
  view.pose({...car,gear:-1})
  view.driving(false)
  if(spec.id==='r35')assert.equal(inserts.uniforms.reverse.value,0)
  assert.equal(glow.visible,false)
}

for(const spec of CARS)test(spec.id+' localized damage, repair and race rules',async t=>{
  const view=await loadVehicle(spec,null,await modelData(spec.model),spec.cabin&&await modelData(spec.cabin))
  checkLamps(spec,view)
  // Include the optional Silvia cabin and the lazily built Lamborghini cockpits.
  view.cockpit(true)
  if(spec.id==='s13')assert.ok(view.model.getObjectByName('Silvia_Cabin')?.visible)
  view.cockpit(false)
  const world={track:{...layoutFor('tsukuba'),setWet:noop,lighting:mapLighting({},[])},rear:{invalidate:noop},tires:{reset:noop},
    weather:{set:noop},scene:{add:noop,userData:{}}}
  world.track.shadowGround=createShadowGround({road:{
    pos:[-128,0,-128,128,0,-128,128,0,128,-128,0,128],idx:[0,1,2,0,2,3]
  }})
  world.track.sunDirection=sunDirection(world.track.id)
  const game=new Driving(world,view,spec,{impact:noop})
  t.after(()=>game.dispose())
  const {trial,car}=game
  const arrays=snapshot(view)
  const flush=checkUploads(view)
  const paint=arrays.find(a=>a.name==='Body_Paint'&&a.key==='position')
  const normal=arrays.find(a=>a.name==='Body_Paint'&&a.key==='normal')
  const wear=arrays.find(a=>a.name==='Body_Paint'&&a.key==='wear')
  const protectedParts=arrays.filter(a=>!['position','normal','wear'].includes(a.key) ||
    /Wheel|Hub|Interior|Steer|Mirror|Windows|Roof|wipper|Silvia_|Cabin_|Lamborghini_/.test(a.name) ||
    spec.id!=='gt3rs' && a.name==='Body_Glass' ||
    spec.id==='countach' && a.name==='Body_Trim' ||
    spec.id==='gt3rs' && /^Body_(2|6|7|8|9|11|12|14)$/.test(a.name))
  const ghost=game.ghost.depth.geometry.attributes.position.array
  const cleanGhost=ghost.slice()
  assert.equal(game.puddle.geometry,game.ghost.depth.geometry)
  assert.equal(game.puddle.frame,view.root.matrixWorld)
  assert.equal(game.puddle.color,view.mats.Paint.color)
  const enamel=game.puddle.geometry.attributes.enamel
  assert.equal(enamel.count,ghost.length/3)
  assert.ok(enamel.normalized&&enamel.array.includes(255)&&enamel.array.includes(0),
    spec.id+' puddle silhouette distinguishes painted panels and trim')
  const times=[]
  function hit(nx,nz,speed,slide=0){
    const start=performance.now()
    trial.impact(nx*spec.width/2,nz*spec.length/2,speed,'concrete',Math.abs(slide),{nx,nz,slide,wall:true})
    times.push(performance.now()-start)
  }
  game.start({})
  hit(0,-1,1.75)
  checkRest(arrays)
  for(const [nx,nz] of [[0,-1],[0,1],[-1,0],[1,0],[.8,-.6],[-.8,.6]]){
    hit(nx,nz,7)
    assert.ok(flush(),'localized uploads')
    const light=displacement(paint,nx,nz)
    game.start({})
    hit(nx,nz,24)
    flush() // Repair and new impact before the next draw.
    const hard=displacement(paint,nx,nz)
    assert.ok(light.peak>0 && hard.peak>light.peak && hard.moved>light.moved,
      JSON.stringify({nx,nz,light,hard}))
    assert.ok(wear.data.some(Boolean))
    assert.ok(normal.data.some((v,i)=>v!==normal.rest[i]))
    checkRest(protectedParts)
    game.start({})
    flush()
    checkRest(arrays)
  }
  hit(1,0,10,20)
  const first=displacement(paint,1,0).peak
  const scraped=paint.data.slice()
  for(let i=0;i<12;i++)hit(1,0,10,20)
  assert.ok(displacement(paint,1,0).peak>first)
  const side=paint.data.slice()
  hit(0,1,24)
  if(spec.id==='batmobile'){
    // The armor reduces mechanical wear tenfold. Keep the same side dent
    // and finish the damage test with equivalent rear impacts.
    assert.ok(car.damage>0&&car.damage<1)
    for(let i=1;i<10;i++)hit(0,1,24)
  }
  flush()
  assert.equal(car.damage,1)
  for(let i=0;i<side.length;i++){
    if(side[i]!==paint.rest[i])assert.equal(paint.data[i],side[i],'rear hit changed an existing door dent')
  }
  const tips=arrays.find(a=>a.name==='exhaust')
  if(tips)assert.ok(tips.data.some((v,i)=>v!==tips.rest[i]))
  assert.deepEqual(ghost,cleanGhost)
  checkRest(protectedParts)
  const ticks=trial.ticks
  game.configure({damageEnabled:false})
  checkRest(arrays)
  assert.equal(trial.ticks,ticks)
  assert.equal(car.damage,0)
  game.configure({damageEnabled:true})
  hit(1,0,10,-20)
  assert.ok(paint.data.some((v,i)=>v!==scraped[i]),'scrape direction')
  game.start({duel:true,aiRace:true,raceLaps:1})
  game.field=new AIField(trial,'normal',true)
  // Both rival renderers build their own geometry from an undamaged rig.
  const ai=new AIView(world,view,spec,game.field.bots,true)
  const remote=remoteExterior(view,0x185edb)
  const shells=[ai.full,ai.near,ai.far,remote.geometry].map(geometry=>{
    const data=geometry.attributes.position.array
    assert.ok(data.length && data.every(Number.isFinite))
    return {name:spec.id,key:'rival position',data,rest:data.slice()}
  })
  // Render the same opponent inside the balanced full-detail range and
  // outside the economy sun range. The mirror uses a separate detail pass.
  const firstRival=ai.grid[0]
  world.camera=new PerspectiveCamera(60,16/9,.1,1000)
  world.camera.position.set(car.x,1,car.z)
  world.rival=ai
  // Exercise the main scene pass without a WebGL context.
  let target=null,sceneDraws=0
  world.scaler=sceneScaler()
  t.after(()=>world.scaler.release())
  world.weather.scatter=noop
  world.renderer={
    domElement:{width:1280,height:720},capabilities:{maxSamples:4},
    getRenderTarget:()=>target,setRenderTarget:value=>{target=value},
    render(scene){if(scene===world.scene)sceneDraws++}
  }
  firstRival.bot.car.x=car.x
  firstRival.bot.car.z=car.z-27
  ai.update(car,1)
  game.render()
  assert.equal(sceneDraws,1)
  assert.equal(target,null)
  assert.equal(firstRival.body.geometry,ai.full)
  assert.equal(firstRival.sun.mesh.parent,firstRival.shadow)
  assert.ok(firstRival.shadow.visible && firstRival.sun.mesh.visible && firstRival.sun.mesh.geometry.drawRange.count>0)
  game.setLighting(false,{night:true})
  assert.ok(game.headlights&&view.chassis.getObjectByName('Lamp glow').visible)
  game.setLighting(false,{night:true,headlights:'off'})
  assert.ok(!game.headlights&&!view.chassis.getObjectByName('Lamp glow').visible)
  ai.update(car,1)
  assert.ok(firstRival.glow.visible&&!firstRival.sun.mesh.visible)
  game.setLighting(false,{night:false,headlights:'on'})
  assert.ok(game.headlights)
  game.setLighting(false,{night:false})
  assert.ok(!game.headlights)
  ai.update(car,1)
  assert.ok(!firstRival.glow.visible&&firstRival.sun.mesh.visible)
  ai.mirror(true)
  assert.equal(firstRival.body.geometry,ai.far)
  ai.mirror(false)
  assert.equal(firstRival.body.geometry,ai.full)
  world.economy=true
  ai.update(car,1)
  assert.ok(firstRival.shadow.visible && !firstRival.sun.mesh.visible)
  world.economy=false
  firstRival.bot.car.wetness=1
  ai.update(car,1)
  assert.ok(!firstRival.sun.mesh.visible)
  firstRival.bot.car.wetness=0
  function cast(){
    game.sun.pose(car,world.track)
    const {visible,geometry}=game.sun.mesh
    assert.ok(visible && geometry.drawRange.count>0)
    const xyz=geometry.attributes.position.array.slice(0,3*geometry.drawRange.count)
    assert.ok(xyz.every(Number.isFinite))
    return xyz
  }
  view.pose(car,game.ride,world.track)
  const intact=cast()
  hit(0,-1,24)
  cast()
  checkRest(shells)
  const rival=game.field.bots[0].trial
  rival.impact(0,2,16,'car',0)
  game.configure({damageEnabled:false})
  assert.equal(car.damage+rival.car.damage,0)
  assert.deepEqual(cast(),intact)
  assert.ok(game.field.entries.every(d=>!d.trial.damageEnabled))
  checkRest(arrays)
  checkRest(shells)
  world.rival=null
  ai.dispose()
  remote.geometry.dispose()
  for(const material of remote.material)material.dispose()
  game.field=null
  game.start({duel:true,raceLaps:1,damageEnabled:false})
  game.configure({camera:'high',damageEnabled:false})
  hit(0,-1,24)
  assert.ok(trial.damageEnabled && car.damage && wear.data.some(Boolean),'multiplayer damage stays on')
  world.track={...layoutFor('drift'),setWet:noop,lighting:mapLighting({},[])}
  trial.setTrack(world.track)
  game.start({damageEnabled:false})
  assert.ok(trial.drift)
  hit(-1,0,24)
  const kick=game.ride.kick
  hit(-1,0,50)
  assert.ok(kick>0 && game.ride.kick>kick,'harder wall hits still move the camera with damage off')
  assert.equal(car.damage,0)
  checkRest(arrays)
  game.configure({damageEnabled:true})
  hit(-1,0,24)
  assert.ok(car.damage && wear.data.some(Boolean))
  game.start({})
  checkRest(arrays)
  const cold=times[1],warm=times.slice(2,26).sort((a,b)=>a-b)
  t.diagnostic('CPU ms per hit, first '+cold.toFixed(2)+', warm median '+warm[12].toFixed(2)+', max '+warm.at(-1).toFixed(2))
})

test('Batmobile phone preview loads only the geometry prefix of the source', async t => {
  const {geometryBytes,phoneBatmobile}=await import('../batmobile-phone.js')
  const spec=CARS.find(c=>c.id==='batmobile')
  const data=await modelData(spec.model)
  assert.ok(geometryBytes<2*1024*1024)
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,spec.model)
    assert.equal(options.headers.Range,'bytes=0-'+(geometryBytes-1))
    return new Response(data.slice(0,geometryBytes),{status:206})
  })
  const scene=await phoneBatmobile(spec.model)
  assert.ok(scene.getObjectByName('Body_Ducts'))
  const front=scene.getObjectByProperty('name','LuzDelantera_LuzDelantera_0')
  assert.equal(new Set(front.geometry.attributes.drivingLight.array).size,2)
  const size=new Box3().setFromObject(scene).getSize(new Vector3())
  assert.ok(size.z>4 && size.z<6 && size.x>2 && size.y>1)
})

test('four white front lamps share a draw with a throttle-sensitive intake, with closed side ducts',async t=>{
  const spec=CARS.find(c=>c.id==='batmobile')
  const view=await loadVehicle(spec,null,await modelData(spec.model))
  t.after(()=>view.dispose())
  const mesh=view.model.getObjectByName('Body_LuzDelantera')
  const {drivingLight,position}=mesh.geometry.attributes
  const banks=new Set()
  for(let i=0;i<position.count;i++){
    const x=position.getX(i)
    if(drivingLight.getX(i))banks.add(Math.sign(x)*(Math.abs(x)>.66?2:1))
    else assert.ok(Math.abs(x)<.46)
  }
  assert.equal(banks.size,4)
  const shader={vertexShader:'',fragmentShader:'',uniforms:{}}
  mesh.material.onBeforeCompile(shader)
  const heat=shader.uniforms.intakeHeat,car=new Vehicle(spec,view.wheelCenters)
  view.driving(true)
  view.setHeadlights(true)
  view.pose(car)
  assert.equal(heat.value,0)
  car.throttle=1;car.rpm=4200
  view.pose(car)
  assert.ok(heat.value>3)
  view.driving(false)
  assert.equal(heat.value,0)
  view.root.updateMatrixWorld(true)
  const ducts=view.model.getObjectByName('Body_Ducts')
  for(const side of [-1,1])for(const y of [.36,.565,.7]){
    const eye=new Vector3(side*(.83+.205*(y-.3)),y,0)
    const ray=new Raycaster(eye,new Vector3(0,0,1),0,.65)
    assert.ok(ray.intersectObject(ducts).length)
  }
})

test('Batmobile cockpit keeps the road and center readout clear and lights the wheel on ignition',async t=>{
  const spec=CARS.find(c=>c.id==='batmobile')
  const view=await loadVehicle(spec,null,await modelData(spec.model),await modelData(spec.cabin))
  t.after(()=>view.dispose())
  const car=new Vehicle(spec,view.wheelCenters),track=layoutFor()
  view.driving(true)
  view.cockpit(true)
  view.pose(car,null,track)
  view.root.updateMatrixWorld(true)
  const visible=[]
  view.root.traverseVisible(m=>{if(m.isMesh&&!m.material.transparent)visible.push(m)})
  const eye=new Vector3(...spec.eye)
  const hit=direction=>new Raycaster(eye,direction.normalize(),.035,3)
    .intersectObjects(visible,false)[0]?.object
  const panel=view.model.getObjectByName('Interior_Cluster')
  const wheel=visible.find(m=>m.name.startsWith('Steer_')&&m.material.isMeshBasicMaterial)
  assert.ok(visible.includes(panel)&&wheel)
  const badge=visible.find(m=>m.name==='Steer_Batarang')
  assert.ok(badge&&badge.parent===wheel.parent)
  const hub=new Box3().setFromObject(badge,true)
  assert.ok(Math.abs(hub.getSize(new Vector3()).x-.092)<.0001)
  assert.equal(hit(hub.getCenter(new Vector3()).sub(eye))?.name,badge.name)
  const reflection=badge.material.matcap
  assert.ok(reflection?.isTexture)
  t.mock.method(reflection,'dispose')
  t.after(()=>assert.equal(reflection.dispose.mock.callCount(),1))
  assert.equal(hit(new Vector3(0,0,-1)),undefined)
  const center=new Box3().setFromObject(panel,true).getCenter(new Vector3())
  assert.equal(hit(center.sub(eye))?.name,panel.name)
  const pose=wheel.matrixWorld.clone()
  assert.equal(wheel.material.color.getHex(),0xff942a)
  car.rocketSpool=2
  view.pose(car,null,track)
  assert.equal(wheel.material.color.getHex(),0xc6f4ff)
  car.rocketSpool=0
  car.rocketBurn=4
  car.steering=.13
  view.pose(car,null,track)
  view.root.updateMatrixWorld(true)
  assert.ok(!wheel.matrixWorld.equals(pose))
  assert.ok(badge.matrixWorld.equals(wheel.matrixWorld))
  assert.equal(badge.material.matcap,reflection)
  assert.equal(wheel.material.color.getHex(),0x42caff)
  view.cockpit(false)
  assert.ok(!wheel.visible&&!panel.visible&&!badge.visible)
})

test('Batmobile plume and road light follow ignition, camera and cutoff',async t=>{
  const spec=CARS.find(c=>c.id==='batmobile')
  const view=await loadVehicle(spec,null,await modelData(spec.model))
  t.after(()=>view.dispose())
  const car=new Vehicle(spec,view.wheelCenters)
  const effects=[]
  view.root.traverse(m=>{if(m.material?.defines?.TURBINE)effects.push(m)})
  assert.equal(effects.length,2)
  function draw(cockpit,visible){
    view.exhaust.update(null,car,cockpit)
    assert.ok(effects.every(m=>m.visible===visible))
  }
  assert.ok(car.fireRocket())
  draw(false,false)
  car.rocketSpool=0
  car.rocketBurn=3
  car.speed=70
  car.wetness=1
  draw(false,true)
  const {energy,wet,velocity,flare}=effects[0].material.uniforms
  assert.equal(energy.value,1)
  assert.equal(wet.value,1)
  assert.ok(velocity.value>0)
  const pulse=flare.value
  car.advanceRocket(.1)
  draw(false,true)
  assert.notEqual(flare.value,pulse)
  assert.equal(effects[1].material.uniforms.flare,flare)
  draw(true,false)
  const {rearView}=await import('../optics.js')
  const mirror=rearView(),scene=new Scene()
  t.after(()=>mirror.target.dispose())
  scene.add(view.root)
  view.root.position.set(6,1,10)
  view.root.rotation.y=.7
  scene.updateMatrixWorld()
  const poses=effects.map(m=>m.matrixWorld.clone())
  const parents=effects.map(m=>m.parent)
  let frames=0
  const renderer={getRenderTarget:noop,setRenderTarget:noop,render(){
    frames++
    assert.equal(view.root.visible,false)
    scene.updateMatrixWorld()
    for(const [i,m] of effects.entries()){
      assert.equal(m.visible,!!car.rocketBurn)
      assert.equal(m.parent,car.rocketBurn?scene:parents[i])
      assert.ok(m.matrixWorld.elements.every((x,j)=>Math.abs(x-poses[i].elements[j])<1e-6))
    }
  }}
  function reflect(dt){
    mirror.update(renderer,{scene},view,car,dt,true)
    assert.ok(view.root.visible)
    assert.ok(effects.every((m,i)=>!m.visible&&m.parent===parents[i]))
  }
  reflect(.1)
  reflect(.1) // The jet animates even with the car stationary against a wall.
  assert.equal(frames,2)
  draw(false,true)
  car.cancelRocket()
  draw(false,false)
  reflect(.001) // Clear the image immediately on cutoff.
  assert.equal(frames,3)
})

// Load the two ranges through the actual GLTFLoader and the same rig
// adapters as the normal garage. Compare each assembled part in order.
for(const id of ['raptor','f1'])test(id+' keeps its full rig and wheels when loading only the used ranges',async t=>{
  const spec=CARS.find(s=>s.id===id)
  const full=await modelData(spec.model)
  const request=t.mock.method(globalThis,'fetch',async(url,{headers})=>{
    assert.equal(url,spec.model)
    const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(headers.Range)
    return new Response(full.slice(+a,+b+1),{status:206,headers:{
      'Content-Range':`bytes ${a}-${b}/${full.byteLength}`
    }})
  })
  const original=await loadVehicle({...spec},null,full)
  t.after(()=>original.dispose())
  const [driver,guest]=await Promise.all([loadVehicle(spec,null),loadRivalVehicle(spec,null)])
  t.after(()=>{driver.dispose();guest.dispose()})
  assert.equal(request.mock.callCount(),2)
  function parts(view){
    const list=[]
    view.root.updateMatrixWorld(true)
    view.model.traverse(m=>{
      if(!m.isMesh)return
      const {attributes,index}=m.geometry
      const fields={}
      for(const [k,v] of Object.entries({...attributes,index}))if(v)fields[k]=v.array
      list.push({name:m.name,world:m.matrixWorld.elements,material:m.material.name,fields})
    })
    return list
  }
  const expected=parts(original)
  assert.ok(expected.length>10)
  assert.deepEqual(parts(driver),expected)
  assert.deepEqual(parts(guest),expected)
})
