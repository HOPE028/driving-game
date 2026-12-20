// These are the existing exterior-only exports of the garage cars. Their
// chassis transforms, textures, trim, windows and wheels are baked into GLB.
import * as T from 'three'
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js'
import {MeshoptDecoder} from './vendor/utils/meshopt_decoder.module.js'
import {CARS} from './cars.js'
import {contactShadow} from './vehicle-shadow.js'
import {replacePrefix} from './buffer-updates.js'

const colors=[0xf7f6ef,0x223249,0xbfc9d0,0x1f252c,0xdd2830,0xeeeae3,0x336cba,0x555e6c,0xf1bc50,0x98a9b2,0x165952].map(hex=>new T.Color(hex))
const stopped=new T.Color(0xff3020).multiplyScalar(2),tail=new T.Color(0x941218)

export async function loadTrafficModels(){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const models=await Promise.allSettled(['sti','s13','r35'].map(async id=>{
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
  const parts=[]
  function add(source,paint=false,lights=false){
    const mesh=new T.InstancedMesh(source.geometry,source.material,capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.name=spec.id+' · '+source.material.name
    mesh.count=0
    root.add(mesh)
    parts.push({mesh,local:source.matrixWorld,paint,lights})
  }
  scene.traverse(node=>{
    if(!node.isMesh)return
    const m=node.material,paint=m.name==='Paint',lights=m.name==='Brake'||m.name==='Tail'
    if(paint)m.color.set(0xffffff)
    // The light belongs to the imported lens. Give it a solid red core
    // so a driver can see the queue braking even in the rain.
    if(lights){
      m.dispose()
      node.material=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide})
    }
    add(node,paint,lights)
  })
  const wheels=[]
  for(const side of [-1,1])for(const axle of [-1,1])
    wheels.push({across:side*spec.trackWidth/2,along:axle*spec.wheelbase/2})
  const shade=contactShadow(spec,wheels)
  shade.material.opacity=.72
  shade.updateMatrixWorld()
  add(shade)
  const transform=new T.Matrix4(),world=new T.Matrix4()
  let count=0
  return {
    write(x,z,yaw,color,brake){
      transform.makeRotationY(yaw).setPosition(x,.003,z)
      for(const {mesh,local,paint,lights} of parts){
        mesh.setMatrixAt(count,world.multiplyMatrices(transform,local))
        if(paint||lights)mesh.setColorAt(count,paint?color:brake?stopped:tail)
      }
      count++
    },
    finish(){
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

export function trafficView(root,models,simulation){
  const fleets=new Map()
  for(const model of models){
    const count=simulation.cars.filter(car=>car.spec===model.spec).length
    fleets.set(model.spec,fleet(root,model,count))
  }
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),3)
  return function prepare(camera,traffic,fraction,detail,economy){
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const range=economy||detail==='performance'?143:detail==='quality'?325:220
    for(let i=0;i<traffic.cars.length;i++){
      const car=traffic.cars[i]
      const x=T.MathUtils.lerp(car.prevX,car.x,fraction),z=T.MathUtils.lerp(car.prevZ,car.z,fraction)
      bounds.center.set(x,.8,z)
      if(bounds.center.distanceToSquared(camera.position)>range*range||!frustum.intersectsSphere(bounds))continue
      const yaw=T.MathUtils.lerp(car.prevYaw,car.yaw,fraction)
      fleets.get(car.spec).write(x,z,yaw,colors[i%colors.length],car.braking)
    }
    for(const group of fleets.values())group.finish()
  }
}
