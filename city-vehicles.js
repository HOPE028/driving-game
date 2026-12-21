// These are the existing exterior-only exports of the garage cars. Their
// chassis transforms, textures, trim, windows and wheels are baked into GLB.
import * as T from 'three'
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js'
import {MeshoptDecoder} from './vendor/utils/meshopt_decoder.module.js'
import {CARS} from './cars.js'
import {contactShadow} from './vehicle-shadow.js'
import {replacePrefix} from './buffer-updates.js'
import {trafficWheels} from './city-wheels.js'
import {brakeLens,distantFleet,instanceValues,lightState} from './city-fleet-detail.js'

const colors=[0xf7f6ef,0x223249,0xbfc9d0,0x1f252c,0xdd2830,0xeeeae3,0x336cba,0x555e6c,0xf1bc50,0x98a9b2,0x165952].map(hex=>new T.Color(hex))
const {lerp}=T.MathUtils
export const trafficModels=['sti','s13','r35','raptor','gt3rs','countach','aventador','laferrari']

export async function loadTrafficModels(){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const models=await Promise.allSettled(trafficModels.map(async id=>{
    const {scene}=await loader.loadAsync('./models/phone/'+id+'.glb')
    scene.updateMatrixWorld(true)
    return {scene,spec:CARS.find(car=>car.id===id)}
  }))
  const ready=models.filter(m=>m.status==='fulfilled')
  if(!ready.length)throw models[0].reason
  return ready.map(m=>m.value)
}

// One instance buffer per original primitive, shared by all copies of the
// same car. A rear mirror and an orbit view have their own visible sets.
function fleet(root,{scene,spec},capacity){
  const parts=[],rig=trafficWheels(spec,capacity)
  const states=instanceValues(capacity,3)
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
  scene.traverse(node=>{
    if(!node.isMesh)return
    rig.bind(node)
    const m=node.material,paint=m.name==='Paint',lights=m.name==='Brake'||m.name==='Tail'
    if(paint)m.color.set(0xffffff)
    // The light belongs to the imported lens. Give it a solid red core
    // so a driver can see the queue braking even in the rain.
    if(lights){
      m.dispose()
      node.material=brakeLens(node,states)
    }
    add(node,paint,lights)
  })
  const wheels=[]
  for(const side of [-1,1])for(const axle of [-1,1])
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
  const shadow=add(shade,false,false,false)
  const transform=new T.Matrix4(),ground=new T.Matrix4(),world=new T.Matrix4(),angles=new T.Euler(0,0,0,'YXZ')
  let count=0,shadows=0,distant
  return {
    write(car,x,z,y,lift,fraction,color,far,flash){
      const yaw=lerp(car.prevYaw,car.yaw,fraction)
      const pitch=lerp(car.prevPitch,car.pitch,fraction),roll=lerp(car.prevRoll,car.roll,fraction)
      // Rotate the body about its mass centre, not the ground under its tires.
      const h=spec.cgHeight,m=transform.elements
      transform.makeRotationFromEuler(angles.set(pitch,yaw,roll))
      transform.setPosition(x-h*m[4],y+.003+lift+h*(1-m[5]),z-h*m[6])
      ground.makeRotationFromEuler(angles.set(car.groundPitch,yaw,car.groundRoll)).setPosition(x,y+.003,z)
      fade.setX(shadows,1/(1+5*Math.max(0,lift)))
      shadow.setMatrixAt(shadows++,world.multiplyMatrices(ground,shade.matrixWorld))
      const spin=lerp(car.prevWheelAngle,car.wheelAngle,fraction)
      if(far){
        distant??=distantFleet(root,scene,spec,capacity)
        distant.write(transform,color,car,spin,flash)
        return
      }
      lightState(states,count,car,flash)
      rig.write(count,spin,car.steering)
      for(const {mesh,local,paint} of parts){
        mesh.setMatrixAt(count,world.multiplyMatrices(transform,local))
        if(paint)mesh.setColorAt(count,color)
      }
      count++
    },
    finish(){
      distant?.finish()
      shadow.visible=shadows>0
      shadow.count=shadows
      replacePrefix(fade,shadows)
      replacePrefix(shadow.instanceMatrix,shadows)
      shadows=0
      rig.finish(count)
      for(const {mesh} of parts){
        mesh.visible=count>0
        mesh.count=count
        replacePrefix(mesh.instanceMatrix,count)
        if(mesh.instanceColor)replacePrefix(mesh.instanceColor,count)
      }
      count=0
    }
  }
}

export function trafficView(root,models,simulation,props){
  const fleets=new Map()
  for(const model of models){
    const count=simulation.cars.filter(car=>car.spec===model.spec).length
    fleets.set(model.spec,fleet(root,model,count))
  }
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),3)
  return function prepare(camera,traffic,fraction,detail,economy){
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const low=economy||detail==='performance'
    const range=low?153:detail==='quality'?325:220
    const full=low?32:detail==='quality'?82:51
    for(let i=0;i<traffic.cars.length;i++){
      const car=traffic.cars[i]
      const x=lerp(car.prevX,car.x,fraction),z=lerp(car.prevZ,car.z,fraction)
      const y=lerp(car.prevGroundY,car.groundY,fraction),lift=lerp(car.prevLift,car.lift,fraction)
      bounds.center.set(x,y+lift+car.spec.cgHeight,z)
      const d=bounds.center.distanceToSquared(camera.position)
      if(d>range*range||!frustum.intersectsSphere(bounds))continue
      if(d>900&&props?.hidesCar(camera.position,bounds.center,Math.sqrt(d)))continue
      const flash=((traffic.time??0)+i*.139)%.76<.38
      fleets.get(car.spec).write(car,x,z,y,lift,fraction,colors[i%colors.length],d>full*full,flash)
    }
    for(const group of fleets.values())group.finish()
  }
}
