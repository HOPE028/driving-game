import {lampInserts,lacquer,makePlate,mirrorGlass} from './optics.js'
import {vehicleLamps} from './headlights.js'
import {glossyFinish} from './sun-glints.js'
import * as T from 'three'
import {isPanel,bodyDamage} from './body-damage.js'
import {partVisuals} from './part-visuals.js'
import {lamborghiniCabin} from './lamborghini-cabin.js'
import {prepareR35,r35Part} from './supplied-car.js'
import {pedalGauges} from './driver-cabin.js'
import {stiDisplay} from './sti-instruments.js'
import {raptorDisplay} from './raptor-display.js'
import {prepareRaptor} from './supplied-raptor.js'
import {prepareFormula,formulaDisplay,formulaLivery} from './supplied-f1.js'
import {formulaWheelAngle} from './formula-physics.js'
import {wheelSpin} from './motion.js'
import {prepareSTI,stiLenses,resolveLamps} from './supplied-sti.js'
import {prepareS13} from './supplied-s13.js'
import {silviaCabin} from './silvia-cabin.js'
import {exhaustEffects} from './exhaust.js'
import {CarScreen,fitScreen} from './carplay-screen.js'
import {carplay} from './carplay.js'
import {downloadVehicle,parseModel} from './model-loading.js'
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js'
import {skipUnusedChannels,skipRivalCabin,compactIndices,cabinPart,fixedTrim,rigGeometry,rivalPanels} from './vehicle-geometry.js'
import {vehicleImages,compactSurface} from './vehicle-images.js'
import { environment } from './reflections.js'
export { finishes } from './finishes.js'
export { environment }

// Place a working rev counter on the instrument panel.
// All dimensions are measured in the cockpit's local frame.
const dialProfiles={
  laferrari:[.334,.732,.876,.049,.104],
  gt3rs:[.340,.853,.475,.113,.089],
  s13:[-.42,.802,.398,.16,.11]
}
function dial(model,spec){
  if(model.userData.instruments)return model.userData.instruments
  if(spec.rig==='sketchfab-f1')return formulaDisplay(model,spec)
  const profile=model.userData.dial??dialProfiles[spec.id]
  if(!profile)return
  const pedals=model.userData.dial?pedalGauges(model):null
  const [x,y,z,tilt,size]=profile
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=192
  const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const gauge=new T.Mesh(new T.CircleGeometry(size/2,48),new T.MeshBasicMaterial({map,toneMapped:false}))
  gauge.name='Interior_Gauge'
  gauge.rotation.set(tilt,Math.PI,0)
  gauge.position.set(x,y,z)
  // Clear the steering wheel while keeping the pedals on their own dials.
  if(spec.id==='raptor')gauge.translateY(.021)
  model.add(gauge)
  const yellow=spec.id==='laferrari'
  const light=yellow?'#ffcd37':'#171920',ink=yellow?'#151719':'#f8f9ff'
  const limit=Math.ceil(spec.redline/1000)
  ctx.translate(96,96);ctx.textAlign='center'
  let next=0,gear
  return car=>{
    const time=performance.now()
    if(time<next&&gear===car.gear)return
    next=time+50;gear=car.gear
    pedals?.(car)
    ctx.fillStyle=light;ctx.fillRect(-96,-96,192,192)
    ctx.font='bold 20px Arial'
    for(let i=0;i<=limit*2;i++){
      const a=i*2.37/limit-3.94,c=Math.cos(a),s=Math.sin(a)
      ctx.strokeStyle=ctx.fillStyle=i*500>=spec.redline-750?'#fd3633':ink
      ctx.lineWidth=i%2?2:4
      ctx.beginPath();ctx.moveTo(93*c,93*s);ctx.lineTo(81*c,81*s);ctx.stroke()
      if(i%2===0)ctx.fillText(i/2,67*c,67*s+6)
    }
    const a=car.rpm*4.74/(limit*1000)-3.94
    ctx.strokeStyle='#ff3b24';ctx.lineWidth=6;ctx.beginPath()
    ctx.moveTo(33*Math.cos(a),33*Math.sin(a));ctx.lineTo(94*Math.cos(a),94*Math.sin(a));ctx.stroke()
    ctx.fillStyle=ink;ctx.font='italic 900 54px Arial';ctx.fillText(gear<0?'R':gear,0,18)
    ctx.font='bold 25px Arial';ctx.fillText(Math.round(car.speed*3.6),0,60)
    ctx.font='bold 13px Arial';ctx.fillText('km/h',0,78)
    map.needsUpdate=true
  }
}

// World altitude and attitude belong to the road frame. Suspension travel
// stays local to that frame for live cars, ghosts and remote silhouettes.
export function placeOnRoad(root,pose,road,offset,ride) {
  const {x,z,yaw}=pose
  let pitch=0,roll=0
  if(road?.grade){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    pitch=Math.atan(road.grade*(road.nx*c-road.nz*s))
    roll=Math.atan(road.grade*(road.nz*c+road.nx*s)*Math.cos(pitch))
  }
  root.position.set(x,(road?.baseY??0)+offset,z)
  root.rotation.set(pitch-(ride?.pitch??0),yaw,roll-(ride?.roll??0),'YXZ')
}

// The wheel hubs, cabin and exterior all rotate about the same point.
// Apply after the road transform for both detailed and distant cars.
export function placeCrash(root,spec,ride){
  if(!ride?.crashPitch&&!ride?.crashRoll)return
  root.position.y+=spec.cgHeight
  root.rotation.x+=ride.crashPitch
  root.rotation.z+=ride.crashRoll
  root.translateY(-spec.cgHeight)
}

async function loadModel(loader,spec,data,layers,remote,cabinData) {
  skipUnusedChannels(loader,spec)
  // The garage already has the bytes. Rivals can share a download.
  data??=await downloadVehicle(spec)
  const {scene}=await parseModel(loader,data,T.LoaderUtils.extractUrlBase(spec.model))
  if(spec.rig==='batmobile'){
    const {prepareBatmobile}=await import('./batmobile.js')
    let emblem
    if(cabinData){
      try{
        const badge=await parseModel(loader,cabinData,T.LoaderUtils.extractUrlBase(spec.cabin))
        emblem=badge.scene.getObjectByProperty('isMesh',true)?.geometry
      }catch(error){
        console.warn('Using the standard steering hub',error)
      }
    }
    return prepareBatmobile(scene,remote,emblem)
  }
  if(spec.rig==='sketchfab-raptor')return prepareRaptor(scene,spec)
  if(spec.rig==='sketchfab-f1')return prepareFormula(scene,spec,layers)
  if(spec.rig==='sketchfab-sti')return prepareSTI(scene,spec)
  if(spec.rig==='sketchfab-s13')return prepareS13(scene)
  return spec.rig==='sketchfab-r35'?prepareR35(scene):scene
}

// The GT3 RS export bakes camber into the tires and rims. Move the spin
// pivot onto the axle measured from each sidewall ring, keeping the mesh
// in its original resting pose and the caliper on the stationary hub.
function alignPorscheWheel(rim,corner){
  const front=corner[0]==='F',side=corner[1]==='L'?1:-1
  rim.position.set(0,front?-.00025:-.00004,front?.0004:-side*.00059)
  rim.rotation.set(0,0,T.MathUtils.degToRad(side*(front?1:2)),'ZXY')
  rim.updateMatrix()
  const toAxle=rim.matrix.clone().invert()
  for(const mesh of rim.children)mesh.applyMatrix4(toAxle)
}

export function loadVehicle(spec,mirrorMap,data,cabinData){
  return assemble(spec,mirrorMap,false,data,cabinData)
}

export function loadRivalVehicle(spec,mirrorMap){
  return assemble(spec,mirrorMap,true)
}

async function assemble(spec,mirrorMap,remote,data,cabinData){
  const loader=new GLTFLoader(),images=vehicleImages(loader,spec)
  try{
    if(remote&&!spec.openWheel){
      if(spec.rig==='fleet')skipRivalCabin(loader)
      if(spec.rig==='sketchfab-r35')skipRivalCabin(loader,name=>r35Part(Number(name.split('_')[1])))
    }
    const model=await loadModel(loader,spec,data,images.layers,remote,cabinData)
    return await rigVehicle(model,spec,mirrorMap,cabinData,images,remote)
  }catch(error){
    images.dispose()
    throw error
  }
}

async function rigVehicle(model,spec,mirrorMap,cabinData,images,remote){
  let detail
  if(cabinData&&spec.id==='s13'){
    try{
      detail=await silviaCabin(cabinData,spec,mirrorMap,images.cabin)
    }catch(error){
      console.warn('Could not decode the 180SX cockpit, using the original Silvia interior',error)
    }
  }
  const feed={tex:{value:mirrorMap},drive:{value:0}}
  const root=new T.Group(), body=new T.Group(), mats={},panels=[],cabin=[]
  root.add(body);body.add(model);model.rotation.y=Math.PI
  const display=detail?null:dial(model,spec)
  const consoleDisplay=spec.id==='sti'?stiDisplay(model,spec):
    spec.id==='raptor'?raptorDisplay(model):null
  const mirrors=[]
  const liveMirror=spec.rig!=='sketchfab-r35'&&mirrorMap?new T.MeshBasicMaterial({map:mirrorMap,color:0xc0cede,side:T.DoubleSide}):null
  const headlights={value:0}
  let stopping,exteriorMirror=false
  model.traverse(item=>{
    if(!item.isMesh) return
    compactIndices(item.geometry)
    let m=item.material
    compactSurface(spec,m)
    const name=m.name
    if(name==='Paint'){
      m=item.material=new T.MeshPhysicalMaterial({color:0x155ad6,roughness:.255,metalness:.61,clearcoat:1,clearcoatRoughness:.105,side:T.DoubleSide})
      m.name=name
      const wear=new T.Uint8BufferAttribute(item.geometry.attributes.position.count,1,true)
      item.geometry.setAttribute('wear',remote?wear:wear.setUsage(T.DynamicDrawUsage))
      lacquer(m,feed)
      if(spec.rig==='sketchfab-f1')formulaLivery(item,images.layers)
    }
    mats[name]=m
    if(name==='Mirror'&&spec.id==='r35'){
      mirrorGlass(item,mirrorMap,item.name==='Body_Mirrors')
      exteriorMirror=true
    }
    if(name==='Mirror'&&liveMirror)mirrors.push([item,m])
    if(name==='Glass'){m.color.set('#071326');m.metalness=.29;m.roughness=.155;m.opacity=.82;m.depthWrite=false}
    if(name==='Paint'||name==='Glass')glossyFinish(m,name==='Paint')
    if(name==='LampCover'){m.color.set('#091122');m.metalness=.3;m.roughness=.13;m.opacity=.3;m.depthWrite=false}
    if(name==='Texture'){stopping=lampInserts(m,headlights);m.clearcoat=.23;m.clearcoatRoughness=.27;m.roughness=.49;m.metalness=.52;m.normalScale.set(.6,.6)}
    if(name==='Carbon'){m.color.set('#777f89');m.roughness=.39;m.metalness=.17}
    if(name==='Glossy_Black'){m.roughness=.31;m.metalness=.28}
    if(name.includes('LEATHER'))m.color.set(name.includes('GREY')?'#474951':'#55565a')
    if(cabinPart(item.name))cabin.push(item)
    if(item.parent===model&&isPanel(spec,item)){
      panels.push(item)
      if(!remote)item.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
    }
  })
  // Use the rig's own axle positions for ground contact. The model faces
  // +Z before its half turn, so negative model X is the right-hand side.
  const wheels=['FR','FL','RR','RL'].map(s=>{
    const hub=model.getObjectByName('Hub'+s),rim=model.getObjectByName('Wheel'+s)
    if(spec.id==='gt3rs')alignPorscheWheel(rim,s)
    return {hub,rest:hub.position.y,rim,drop:0,stage:0,tilt:0,order:rim.rotation.order,camber:rim.rotation.z}
  })
  const wheelCenters=wheels.map(({hub})=>({across:-hub.position.x,along:hub.position.z}))
  // Hubs move with the road independently of the sprung body.
  const chassis=new T.Group()
  model.add(chassis)
  for(const item of [...model.children])if(item.name.startsWith('Body_')||cabin.includes(item))chassis.add(item)
  let driver
  if(spec.openWheel){
    driver=new T.Group()
    driver.position.set(0,.67,-.205)
    chassis.add(driver)
    for(const item of [...chassis.children])if(item.name.startsWith('Body_Driver'))driver.attach(item)
  }
  if(spec.id==='r35'||spec.id==='sti'){
    const plate=spec.id==='sti'?makePlate(.484,-2.199):makePlate()
    chassis.add(plate)
    panels.push(plate)
  }
  const lights=vehicleLamps(spec,chassis,mats,headlights)
  const exhaust=spec.exhausts?.length?exhaustEffects(chassis,root,spec.exhausts,!!spec.rocket):null
  const damage=remote?{damaged:false,dent(){},repair(){}}:bodyDamage(spec,panels,exhaust)
  const steeringColumn=new T.Group()
  const spindle=detail?.spindle??model.userData.steering??[-.37,.887,.152,.306]
  steeringColumn.position.fromArray(spindle)
  steeringColumn.rotation.x=spindle[3]
  chassis.add(steeringColumn)
  model.updateMatrixWorld(true)
  for(const item of cabin)if(item.name.startsWith('Steer_'))steeringColumn.attach(item)
  function gauge(name,x,y,z){
    const pivot=new T.Group(),needle=chassis.getObjectByName(name)
    if(!needle)return pivot
    pivot.position.set(x,y,z)
    pivot.rotation.x=.279
    chassis.add(pivot)
    pivot.attach(needle)
    return pivot
  }
  const tach=gauge('Interior_12',-.366,.922,.411)
  const speedo=gauge('Interior_6',-.28,.918,.41)
  // Keep the lightweight GLB interiors in the garage.
  // Build close-up parts once, during the player's cockpit warm-up.
  const lambo=spec.id==='countach'||spec.id==='aventador'
  // The exterior exports close the Countach doors and STI wheel wells
  // with opaque walls that would otherwise cut through the cabin.
  const liners=spec.id==='countach'?chassis.getObjectByName('Body_Trim'):
    spec.id==='sti'?chassis.getObjectByName('Body_UnderCar'):null
  if(detail){
    chassis.add(detail.dash)
    steeringColumn.add(detail.wheel)
    detail.dash.visible=detail.wheel.visible=false
  }
  let cockpit=false,onTrack=false
  const updateLOD=()=>{
    // The single-seater's front wheels are visible over the cockpit sill.
    for(const {hub} of wheels)hub.visible=!cockpit||!!spec.openWheel
    if(driver)driver.visible=!cockpit
    // Keep seats, trim and the dashboard visible through tinted glass in chase.
    for(const item of cabin){
      const replaced=detail&&(spec.id!=='aventador'||item.name.startsWith('Steer_')||item.name==='Interior_28')
      item.visible=cockpit?!replaced:!onTrack||fixedTrim(item.name)
      if(spec.openWheel)item.visible=true
      if(model.userData.shell)item.visible=cockpit
    }
    if(liners)liners.visible=!cockpit
    if(model.userData.shell)for(const panel of model.userData.shell)panel.visible=!cockpit
    if(detail)detail.dash.visible=detail.wheel.visible=cockpit
  }
  // Take ownership before the game attaches any shared shadows or effects.
  // Geometry, textures and materials may be reused across several car parts.
  const resources=new Set()
  const shared=rigGeometry(spec,wheels,chassis,panels)
  const showDamage=remote?()=>{}:partVisuals(spec,chassis,wheels,shared,resources)
  function repair(){
    showDamage(null)
    damage.repair()
  }
  const skin=remote?rivalPanels(spec,panels):null
  if(skin)resources.add(skin)
  if(shared)resources.add(shared)
  if(liveMirror)resources.add(liveMirror)
  // The STI's lenses use physical transmission. Three allocates a full
  // multisample target per camera and caches it on the scene, which
  // outlives the car. Release its GPU storage when changing vehicles.
  // Three reuses the target object and allocates storage again on demand.
  const lensTargets=new Map()
  function releaseLenses(inactive){
    for(const [target,scene] of lensTargets){
      if(inactive&&inactive!==scene)continue
      lensTargets.delete(target)
      target.dispose()
    }
  }
  function collectTransmission(mesh,material){
    const compile=material.onBeforeCompile,after=mesh.onAfterRender
    let sampler
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      sampler=shader.uniforms.transmissionSamplerMap
    }
    mesh.onAfterRender=function(renderer,scene,camera,...rest){
      const target=sampler?.value?.renderTarget
      if(target&&material.transmission>0)lensTargets.set(target,scene)
      after.call(this,renderer,scene,camera,...rest)
      if(target&&material.side===T.BackSide&&target===renderer.getRenderTarget()){
        resolveLamps(renderer,scene,camera,mesh,target)
      }
    }
  }
  function collect(item){
    if(!item.isMesh&&!item.isPoints)return
    if(!shared?.geometries.has(item.geometry)&&!skin?.geometries.has(item.geometry))resources.add(item.geometry)
    if(item.isInstancedMesh)resources.add(item)
    for(const m of [item.material].flat()){
      if(m.transmission>0)collectTransmission(item,m)
      resources.add(m)
      for(const [key,t] of Object.entries(m)){
        if(t?.isTexture&&key!=='envMap'&&t!==mirrorMap&&!t.isRenderTargetTexture)resources.add(t)
      }
      if(m.uniforms?.noiseMap)resources.add(m.uniforms.noiseMap.value)
    }
  }
  root.traverse(collect)
  // Fit the apps during the player's cockpit warm-up, never in remote cars.
  // Existing displays become one of the apps and still draw themselves.
  let tablet=null,screen=null,fitted=false
  function fitApps(){
    fitted=true
    let mesh,native
    const update=detail?.navigate??consoleDisplay
    if(update){
      mesh=detail?.console??model.getObjectByName('Interior_Screen')
      native={app:spec.id==='sti'?'car':'maps',canvas:mesh.material.map.image,update}
    }else{
      tablet=fitScreen(spec,spec.id==='s13'&&!detail)
      // Cars without room for one, like the F1, use the pop-up only.
      if(!tablet)return
      mesh=tablet.screen
      chassis.add(tablet.group)
    }
    screen=new CarScreen(mesh,carplay,native)
    resources.add(screen)
    tablet?.group.traverse(collect)
  }
  return {
    root,model,chassis,mats,exhaust,wheelCenters,wheels,releaseLenses,exteriorMirror,
    setHeadlights:lights.switchLights,
    lenses:spec.rig==='sketchfab-sti'?stiLenses(chassis,damage,()=>cockpit):null,
    dispose(){
      root.removeFromParent()
      releaseLenses()
      for(const resource of resources)resource.dispose()
      resources.clear()
      images.dispose()
    },
    driving(active){
      onTrack=active;feed.drive.value=+active;updateLOD()
      if(!active){lights.rear(false,false);lights.switchLights(false);model.userData.intake?.({})}
    },
    cockpit(active){
      if(active&&lambo&&!detail){
        detail=lamborghiniCabin(spec,spindle,mirrorMap)
        chassis.add(detail.dash)
        steeringColumn.add(detail.wheel)
        detail.dash.traverse(collect)
        detail.wheel.traverse(collect)
      }
      if(active&&!fitted)fitApps()
      if(tablet)tablet.group.visible=active&&carplay.enabled
      cockpit=active;updateLOD()
      for(const [mesh,polished] of mirrors)mesh.material=active?liveMirror:polished
      if(mats.Glass){mats.Glass.opacity=active?.03:.82;mats.Glass.side=active?T.FrontSide:T.DoubleSide}
      // Make the halo translucent from the driver's eye so the upright
      // doesn't hide an approaching car on a single flat screen.
      if(mats.Halo && mats.Halo.transparent!==active){
        const halo=mats.Halo
        halo.transparent=active
        halo.opacity=active?.12:1
        halo.depthWrite=!active
        halo.needsUpdate=true
      }
    },
    get screen(){return cockpit&&carplay.enabled?screen:null},
    paint(color){mats.Paint.color.set(color);model.userData.tint?.(color)},
    pose(car,ride,track){
      const suspension=ride&&(car.suspension??ride)
      placeOnRoad(root,car,suspension?.frame,.003)
      placeCrash(root,spec,suspension)
      for(let i=0;i<4;i++){
        const {hub,rest,rim,drop,tilt}=wheels[i]
        hub.position.y=rest+(suspension?suspension.hub[i]:0)-drop
        // Camber gain tucks the top of the outside wheel in compression.
        // Apply tire deflection vertically above the spinning wheel group.
        const camber=suspension?T.MathUtils.clamp(suspension.travel[i]*.58,-.019,.032):0
        const steer=i<2?car.steering:(car.rearSteering??0)
        const angle=spec.slicks&&i<2?formulaWheelAngle(spec,steer,i):steer
        hub.rotation.set(0,angle,i%2?camber:-camber,'YXZ')
        hub.scale.y=suspension?1+suspension.flex[i]/rest:1
        rim.rotation.x=wheelSpin(car,i)
        // A bent wheel leans even when stopped. The wobble follows wheel
        // rotation, fading at speed to avoid strobing on slower displays.
        if(tilt){
          const wobble=.27*Math.sin(rim.rotation.x)/(1+car.speed*.09)
          rim.rotation.z=wheels[i].camber+(i%2?tilt:-tilt)*(1+wobble)
        }
      }
      // A phone sets the angle of the driver's hands directly.
      steeringColumn.rotation.z=-(car.handAngle??car.steering*(spec.steeringRatio??9.8))
      if(driver)driver.rotation.set(0,car.steering*.65,car.steering*.085)
      if(cockpit||driver)display?.(car,cockpit)
      if(cockpit){
        detail?.update(car)
        screen?.update(car,track,'#'+mats.Paint.color.getHexString())
      }
      tach.rotation.z=car.rpm/8000*3.58
      speedo.rotation.z=car.speed*3.6/340*5.12
      if(stopping)stopping.value=+car.braking
      if(ride){
        chassis.position.y=ride.heave
        chassis.rotation.set(ride.pitch,0,ride.roll)
      }
      model.userData.intake?.(car)
      lights.rear(car.braking,car.reversing??car.gear<0)
    },
    dent:damage.dent,
    showDamage,repair,
    reset(){
      repair()
      lights.rear(false,false)
      exhaust?.reset()
      for(const {hub,rest} of wheels){
        hub.position.y=rest
        hub.rotation.z=0
        hub.scale.y=1
      }
      chassis.position.y=0
      chassis.rotation.set(0,0,0)
    }
  }
}

// Nearby passable cars use a single translucent finish, including where
// the player's own bodywork would otherwise hide the other car entirely.
export function ghostFinish(color) {
  return new T.MeshLambertMaterial({
    color:new T.Color(color).lerp(new T.Color(0x75dfff),.65),emissive:0x235274,
    transparent:true,depthTest:false,depthWrite:false,opacity:0
  })
}

export {contactShadow} from './vehicle-shadow.js'
