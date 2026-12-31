// These are the existing exterior-only exports of the garage cars. Their
// chassis transforms, textures, trim, windows and wheels are baked into GLB.
import * as T from 'three'
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js'
import {MeshoptDecoder} from './vendor/utils/meshopt_decoder.module.js'
import {CARS} from './cars.js'
import {contactShadow} from './vehicle-shadow.js'
import {replacePrefix} from './buffer-updates.js'
import {trafficPanels} from './city-panels.js'
import {trafficFootprint,trafficWheels} from './city-wheels.js'
import {headlampPosition,lampGlow,projector} from './headlights.js'
import {brakeLens,distantFleet,trafficShell,instanceValues,lightState} from './city-fleet-detail.js'
import {trafficSpill,spillReach} from './gotham-running-lights.js'

// Only tint the source Paint material. Keep pearls, silvers and dark
// metallics common and mix in more distinctive colours for passing cars.
const colors=[
  0xf7f6ef,0x223249,0xbfc9d0,0x1f252c,0xdd2830,0xeeeae3,0x336cba,0x555e6c,
  0xf1bc50,0x98a9b2,0x165952,0x323039,0xd7d4ca,0x7f2941,0x8fb3c8,0x657079,
  0xf5f8fd,0xdf5828,0x40536f,0x16181b,0xb39b81,0xd3d9e0,0x618172,0x463869
].map(hex=>new T.Color(hex))
const {lerp}=T.MathUtils
// A signed red component flags the police door treatment in the
// packed Gotham shader. Other material passes use the positive tint.
const patrol=new T.Color().setRGB(-.009,.018,.042),plain=new T.Color(0x142135)
const getaways=[0x851c13,0x161a22,0xc6c8c9,0x164067,0xec670f,0x304c45,0x584c80].map(c=>new T.Color(c))
export const trafficModels=['sti','s13','r35','raptor','gt3rs','countach','aventador','laferrari']
// The source atlas on these three cars also includes bodywork. Pick
// the bulb behind each cover at its depth in the original chassis.
const inserts={r35:['Texture',1.980],gt3rs:['Source15',1.687],laferrari:['Dark',1.890]}

export async function loadTrafficModels(city,options={}){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const imports=trafficModels.map(async id=>{
    const {scene}=await loader.loadAsync('./models/phone/'+id+'.glb')
    scene.updateMatrixWorld(true)
    return {scene,spec:CARS.find(car=>car.id===id)}
  })
  if(city?.id==='gotham'){
    imports.push(import('./gotham-motors.js').then(m=>m.loadMotors()))
    const carrier=import('./gotham-carrier.js').then(m=>m.loadCarrier())
      .catch(error=>console.warn('Using standard fuel tanker',error))
    imports.push(Promise.all([import('./gotham-haulage.js'),carrier]).then(([m,body])=>m.truckModels(body)))
    imports.push(import('./gotham-work-vans.js').then(m=>m.loadVans()))
    imports.push(import('./gotham-garage.js').then(m=>m.garageModels()))
    if(options.action!=='off'){
      const ids=options.action==='chases'?['patrol-sedan']:['patrol-sedan','ambulance','fire-engine']
      for(const id of ids)imports.push(import('./gotham-responders.js').then(m=>m.responder(id)))
    }
  }
  const models=await Promise.allSettled(imports)
  // An optional shell may fail to download. Keep the procedural body
  // in its place and preserve the order used by the seeded traffic pool.
  const ready=new Map()
  for(const result of models){
    if(result.status==='fulfilled'){
      for(const model of [result.value].flat())ready.set(model.spec.id,model)
    }else console.warn('Traffic model unavailable',result.reason)
  }
  if(!ready.size)throw models[0].reason
  return [...ready.values()]
}

function fleetShadow(spec,capacity,add){
  const wheels=spec.hubs?trafficFootprint(spec):[]
  if(!spec.hubs)for(const side of [-1,1])for(const axle of [-1,1])
    wheels.push({across:side*spec.trackWidth/2,along:axle*spec.wheelbase/2})
  const shade=contactShadow(spec,wheels)
  shade.material.opacity=.72
  const fade=new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage)
  shade.geometry.setAttribute('contactFade',fade)
  shade.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float contactFade;\n'+shader.vertexShader.replace(
      '#include <color_vertex>','#include <color_vertex>\nvColor.a*=contactFade;')
  }
  shade.updateMatrixWorld()
  const shadow=add(shade,false,false,false),world=new T.Matrix4()
  let count=0
  return {
    write(ground,lift){
      fade.setX(count,1/(1+5*Math.max(0,lift)))
      shadow.setMatrixAt(count++,world.multiplyMatrices(ground,shade.matrixWorld))
    },
    finish(){
      shadow.visible=count>0
      shadow.count=count
      replacePrefix(fade,count)
      replacePrefix(shadow.instanceMatrix,count)
      count=0
    }
  }
}

// One instance buffer per original primitive, shared by all copies of the
// same car. A rear mirror and an orbit view have their own visible sets.
function fleet(root,{scene,spec,packed,broken},capacity,reflected,lighting,response,pools){
  const parts=[],rig=trafficWheels(spec,capacity)
  const states=instanceValues(capacity,4),panels=trafficPanels(spec,capacity)
  const running={value:0}
  let lamp,daytime,insert
  function add(source,paint=false,lights=false,body=true){
    const mesh=new T.InstancedMesh(source.geometry,source.material,capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.name=spec.id+' · '+source.material.name
    mesh.count=0
    root.add(mesh)
    if(lights)mesh.instanceColor=states
    else if(paint)mesh.instanceColor=instanceValues(capacity,3)
    if(body)parts.push({mesh,local:source.matrixWorld,paint})
    return mesh
  }
  scene?.traverse(node=>{
    if(!node.isMesh)return
    rig.bind(node)
    const m=node.material,paint=m.name==='Paint',lights=m.name==='Brake'||m.name==='Tail'
    if(paint)m.color.set(0xffffff)
    if(m.name==='Headlight'||spec.id==='countach'&&m.name==='Source5'){
      lamp=m
      daytime=m.emissiveIntensity
    }
    if(m.name===inserts[spec.id]?.[0]){
      // Back out the quantization transform of the -Z forward export.
      const [x,y]=headlampPosition(spec)
      const bulb=new T.Vector3(x,y,-inserts[spec.id][1]).applyMatrix4(node.matrixWorld.clone().invert())
      insert=projector(m,bulb,node.scale.x,spec.id==='r35')
    }
    // The light belongs to the imported lens. Give it a solid red core
    // so a driver can see the queue braking even in the rain.
    if(lights){
      m.dispose()
      node.material=brakeLens(node,states,running)
    }
    panels.bind(node)
    add(node,paint,lights)
  })
  const glow=scene&&lampGlow(spec,{...parts[0],states})
  if(glow)parts[0].mesh.add(glow)
  const shadow=pools?.contact?null:fleetShadow(spec,capacity,add)
  const writeShadow=shadow?.write??pools.contact(spec)
  const transform=new T.Matrix4(),ground=new T.Matrix4(),world=new T.Matrix4(),angles=new T.Euler(0,0,0,'YXZ')
  let count=0,shell,distant,reflection,lit=false
  const local=packed?.(root,capacity,lighting,'near')
  const middle=packed?.(root,capacity,lighting,'middle')
  const wrecks=broken?.(root,reflected,lighting)
  function batch(mirror){
    const parent=mirror?reflected:root
    if(packed)return packed(parent,capacity,lighting,mirror?'mirror':'far')
    return distantFleet(parent,shell??=trafficShell(scene),spec,capacity,running,mirror)
  }
  return {
    write(car,x,z,y,lift,fraction,color,far,flash,mirror,level,warm,passing){
      const yaw=lerp(car.prevYaw,car.yaw,fraction)
      const pitch=lerp(car.prevPitch,car.pitch,fraction),roll=lerp(car.prevRoll,car.roll,fraction)
      // Rotate the body about its mass centre, not the ground under its tires.
      const h=car.spec.cgHeight,m=transform.elements
      transform.makeRotationFromEuler(angles.set(pitch,yaw,roll))
      transform.setPosition(x-h*m[4],y+.003+lift+h*(1-m[5]),z-h*m[6])
      if(car.response==='police'){
        color=packed&&['family-sedan','suv'].includes(car.spec.id)?patrol:plain
        response?.write(car,transform,mirror)
      }else if(car.response==='suspect')color=getaways[car.paint??0]
      else if(car.spec.service)response?.write(car,transform,mirror)
      ground.makeRotationFromEuler(angles.set(car.groundPitch,yaw,car.groundRoll)).setPosition(x,y+.003,z)
      writeShadow(ground,lift)
      if(car.wreck&&!warm)return wrecks.write(car,transform,color,fraction,mirror)
      const spin=lerp(car.prevWheelAngle,car.wheelAngle,fraction)
      if(mirror&&reflected){
        // One clustered exterior per make serves the wet road even when
        // its full imported mesh is being shown up close in the main view.
        reflection??=batch(true)
        reflection.write(transform,color,car,spin,flash,level)
      }
      if(far||warm){
        distant??=batch(false)
        distant.write(transform,color,car,spin,flash,level)
        if(!warm)return
      }
      if(middle&&(passing||warm)){
        middle.write(transform,color,car,spin,flash,level)
        if(!warm)return
      }
      if(local)return local.write(transform,color,car,spin,flash,level)
      lightState(states,count,car,flash,level)
      lit||=level>0
      rig.write(count,spin,car.steering)
      panels.write(count,car)
      for(const {mesh,local,paint} of parts){
        mesh.setMatrixAt(count,world.multiplyMatrices(transform,local))
        if(paint)mesh.setColorAt(count,color)
      }
      count++
    },
    finish(night,wet,warm){
      wrecks?.finish(warm)
      if(lamp)lamp.emissiveIntensity=night?6:wet?4:daytime
      if(insert)insert.value=night?7:wet?5:0
      running.value=night?1:0
      if(glow){
        // In a daytime tunnel only individual instances have lights on.
        glow.material.uniforms.fallback.value.x=(night||wet)&&(lamp||insert)?0:1
        glow.visible=lit
        glow.geometry.instanceCount=count
      }
      lit=false
      local?.finish()
      middle?.finish()
      distant?.finish()
      reflection?.finish()
      shadow?.finish()
      rig.finish(count)
      for(const {mesh} of parts){
        mesh.visible=count>0
        mesh.count=count
        replacePrefix(mesh.instanceMatrix,count)
        if(mesh.instanceColor)replacePrefix(mesh.instanceColor,count)
      }
      count=0
    },
    dispose(){reflection?.dispose();wrecks?.dispose()}
  }
}

export function trafficView(root,models,simulation,props,reflected,layout,lighting,response){
  const fleets=new Map()
  const capacity=simulation.cars.length+(simulation.incidents?.fleet?.length??0)
  const gotham=layout?.id==='gotham'
  const pools=capacity&&(gotham||layout?.id==='city')?trafficSpill(root,capacity,gotham):null
  for(const model of models){
    const count=simulation.cars.filter(car=>!car.response&&((car.passenger??car.wreck?.loaded??car.spec)===model.spec||car.cargo===model.spec)).length+
      (simulation.incidents?.capacity(model.spec)??0)
    if(count)fleets.set(model.spec,fleet(root,model,count,reflected,lighting,response,pools))
  }
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),3)
  // Keep the actual chase, orbit and mirror views. Driver heading
  // alone is insufficient when the camera is looking down a side road.
  const views=new Map(),entry=new T.Sphere()
  if(simulation.incidents)simulation.incidents.inView=(p,radius=4)=>{
    entry.center.set(p.x,p.y??p.groundY,p.z)
    entry.radius=radius
    const now=simulation.incidents.traffic.time
    for(const {time,volume,eye} of views.values()){
      if(time>now||now-time>=.5||!volume.intersectsSphere(entry))continue
      if(radius>4||!props?.hidesCar(eye,entry.center,eye.distanceTo(entry.center)))return true
    }
    return false
  }
  function prepare(camera,traffic,fraction,detail,economy,night,mirror,wet=false,hidden,enhanced=false){
    response?.begin()
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const warm=prepare.warming?new Set():null
    if(!warm&&traffic.incidents&&!camera.userData.finishOnly){
      let view=views.get(camera)
      if(!view){
        if(views.size>=6)views.delete(views.keys().next().value)
        view={volume:new T.Frustum(),eye:new T.Vector3()}
        views.set(camera,view)
      }
      view.volume.copy(frustum)
      view.eye.copy(camera.position)
      view.time=traffic.time
    }
    const low=economy||detail==='performance'
    const range=low?153:detail==='quality'?325:220
    const full=low?32:detail==='quality'?82:51
    const reach=low?42:detail==='quality'?105:78
    // Hikari's detailed night pass lights the pavement in the road shader.
    const spill=pools&&(gotham||!enhanced||!night)
    for(let i=0;i<traffic.cars.length;i++){
      const car=traffic.cars[i]
      const x=lerp(car.prevX,car.x,fraction),z=lerp(car.prevZ,car.z,fraction)
      const y=lerp(car.prevGroundY,car.groundY,fraction),lift=lerp(car.prevLift,car.lift,fraction)
      bounds.center.set(x,y+lift+car.spec.cgHeight,z)
      bounds.radius=car.wreck?32:car.spec.length>6?car.spec.length*.61:3
      const d=bounds.center.distanceToSquared(camera.position)
      const tunnel=night||d>range*range?0:layout?.tunnelShade?.(car)??0
      if(warm){
        const spec=car.wreck?.loaded??car.spec
        if(warm.has(spec))continue
        warm.add(spec)
      }else{
        // An approaching car still illuminates the edge of the picture
        // before its bumper enters the camera frustum.
        if(spill&&(night||wet||tunnel)&&d<reach*reach&&!car.loose&&!car.wreck&&!car.overturned&&lift<.3){
          bounds.radius+=spillReach+1
          if(frustum.intersectsSphere(bounds)){
            const fade=1-T.MathUtils.smoothstep(d,.35*reach*reach,reach*reach)
            pools.write(car,x,y,z,fraction,fade*(night?1:Math.max(wet?.23:0,tunnel)))
          }
          bounds.radius-=spillReach+1
        }
        if(d>(car.response?412**2:range*range)||!frustum.intersectsSphere(bounds)||hidden?.(bounds))continue
        if(!car.wreck&&d>900&&props?.hidesCar(camera.position,bounds.center,Math.sqrt(d)))continue
        if(car.response)car.seenAt=traffic.time
      }
      const flash=((traffic.time??0)+i*.139)%.76<.38
      // A single make can straddle a tunnel portal. Keep lens glow
      // individual, even when all those cars use the same draw.
      const level=night?1:Math.max(wet?.8:0,tunnel)
      const palette=car.spec.palette??colors
      const paint=palette[(car.index??i)%palette.length]
      // Keep the grilles, wheels and light clusters on larger vehicles
      // at the same apparent size as those of an approaching sedan.
      const size=low?1:Math.min(1.52,Math.max(1,car.spec.length/5))
      const close=low?19:car.response?44:36
      fleets.get(car.wreck?.loaded??car.spec).write(car,x,z,y,lift,fraction,paint,d>(full*size)**2,flash,mirror&&(warm||d<105**2),level,!!warm,d>(close*size)**2)
    }
    pools?.finish(wet,!!warm)
    for(const group of fleets.values())group.finish(night,wet,warm&&traffic.incidents?.full)
  }
  prepare.dispose=()=>{
    if(simulation.incidents)simulation.incidents.inView=null
    views.clear()
    for(const group of fleets.values())group.dispose()
  }
  return prepare
}
