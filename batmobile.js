// Ander Artola's model with smaller textures. See CREDITS.md.
// The file's front is +Z, left is +X. Scale the 1.3-unit front tire
// to 663 mm and center the axles at the origin.
import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'
import {frontLighting,sideDucts} from './batmobile-intakes.js'
import {padded} from './driver-cabin.js'
import {fitCockpit} from './batmobile-cabin.js'
import {reverseLampPosition,tailLampPosition} from './headlights.js'

const frame=new T.Matrix4().makeScale(.51,.51,.51).setPosition(0,.62725,-.0754)
const corners={RuedaDelanteraDecha:'FR',RuedaDelanteraIzq:'FL',RuedaTraseraDecha:'RR',RuedaTraseraIzq:'RL'}

function add(model,name,geometry,material){
  const part=new T.Mesh(geometry,material)
  part.name=name
  model.add(part)
  return part
}

function fitWheel(model,corner,mesh){
  const hub=new T.Group(),wheel=new T.Group()
  hub.name='Hub'+corner
  wheel.name='Wheel'+corner
  const g=mesh.geometry
  g.computeBoundingBox()
  g.boundingBox.getCenter(hub.position)
  g.translate(-hub.position.x,-hub.position.y,-hub.position.z)
  mesh.name=corner+'_Tire'
  wheel.add(mesh)
  hub.add(wheel)
  model.add(hub)
}

function armor(model){
  // Splitter, rocker guards and tail plate share one deformable paint
  // surface. Subdivide along each rail for localized impact deformation.
  const panels=[
    new T.BoxGeometry(1.26,.037,.103,36,2,4).translate(0,.258,2.159),
    new T.BoxGeometry(1.34,.044,.115,36,3,4).translate(0,.432,-2.262)
  ]
  const pods=[],glass=[]
  for(const side of [-1,1]){
    panels.push(new T.BoxGeometry(.055,.047,1.63,3,3,36).translate(side*.905,.313,.015),
      new T.BoxGeometry(.072,.039,.38,3,4,9).rotateY(-side*1.18).translate(side*.768,.267,2.089),
      new T.BoxGeometry(.066,.045,.41,3,4,9).rotateY(side*.77).translate(side*.793,.478,-2.149))
    pods.push(padded(.212,.096,.138,.024).translate(side*.948,.949,.427),
      padded(.21,.024,.052,.01).rotateZ(side*.34).translate(side*.828,.9,.427))
    // Crop opposite sides of the shared rear camera, with the nozzle
    // just inside each inner edge and a clear view down the road.
    const pane=new T.PlaneGeometry(.181,.072)
    const uv=pane.attributes.uv
    for(let i=0;i<uv.count;i++)
      uv.setXY(i,.5+side*.18+(.5-uv.getX(i))*.64,.12+.53*uv.getY(i))
    glass.push(pane.rotateY(Math.PI-side*.07).translate(side*.947,.949,.355))
  }
  add(model,'Body_Paint',mergeGeometries(panels),new T.MeshStandardMaterial({name:'Paint'}))
  add(model,'Body_Pods',mergeGeometries(pods),new T.MeshStandardMaterial({color:0x171a21,metalness:.6}))
  add(model,'Body_Mirror',mergeGeometries(glass),new T.MeshStandardMaterial({name:'Mirror',color:0x8c9fb8,metalness:.94,roughness:.09}))
}

// Keep the clear segments low in the rear armor. The outer housings
// stay red when the driver brakes while backing up.
function tailLights(model){
  const spec={id:'batmobile'}
  const [x,y,z]=reverseLampPosition(spec)
  const [rx,ry,rz]=tailLampPosition(spec)
  const mounts=[],clear=[],red=[]
  for(const s of [-1,1]){
    mounts.push(padded(.165,.062,.048,.01).translate(s*x,y,z+.032),
      padded(.152,.09,.039,.012).translate(s*rx,ry,rz+.012))
    for(const u of [-1,0,1]){
      clear.push(padded(.038,.032,.018,.005).translate(s*x+u*.044,y,z+.006))
      red.push(padded(.034,.045,.014,.005).translate(s*rx+u*.039,ry,rz-.009))
    }
  }
  add(model,'Body_TailMounts',mergeGeometries(mounts),new T.MeshStandardMaterial({
    name:'TailMounts',color:0x15181e,roughness:.34,metalness:.57}))
  add(model,'Body_Reverse',mergeGeometries(clear),new T.MeshStandardMaterial({
    name:'Reverse',color:0x526071,emissive:0xd8edff,emissiveIntensity:0,roughness:.21}))
  add(model,'Body_Running',mergeGeometries(red),new T.MeshStandardMaterial({
    name:'Running',color:0x790405,emissive:0xff0a02,emissiveIntensity:.07,roughness:.17}))
}

export function prepareBatmobile(scene,remote,emblem){
  const model=new T.Group(),tinted=[]
  model.userData.shell=[]
  scene.updateMatrixWorld(true)
  const parts=[]
  scene.traverse(item=>{if(item.isMesh)parts.push(item)})
  for(const mesh of parts){
    const role=mesh.name.split('_')[0],material=mesh.material
    mesh.geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(frame,mesh.matrixWorld))
    mesh.position.set(0,0,0)
    mesh.quaternion.identity()
    mesh.scale.setScalar(1)
    if(corners[role]){
      fitWheel(model,corners[role],mesh)
      continue
    }
    mesh.name='Body_'+role
    if(role==='Habitaculo'||role==='Chasis'){
      // The chassis includes a solid horizontal lid at window height.
      model.userData.shell.push(mesh)
    }
    if(['Chasis','Capo','Backside','PlacasLateralesFrontales'].includes(role))tinted.push(material)
    if(role==='LuzTrasera')material.name='Tail'
    if(role==='LuzDelantera')model.userData.intake=frontLighting(mesh)
    model.add(mesh)
  }
  model.userData.tint=color=>{
    const finish=new T.Color(color)
    for(const material of tinted)material.color.copy(finish).multiplyScalar(3).addScalar(.88)
  }
  armor(model)
  tailLights(model)
  model.add(sideDucts())
  if(!remote)fitCockpit(model,emblem)
  return model
}
