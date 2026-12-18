// Ford Raptor 2017 by Samantha Smith (CC BY 4.0). See CREDITS.md.
// All face offsets refer to the original indexed Sketchfab export.
import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'
import {mirrorUV,plateTexture} from './optics.js'
import {fit,sections} from './raptor-mesh.js'
import {raptorCabin} from './raptor-cabin.js'
import {raptorWheels} from './raptor-wheels.js'

function assemblies(scene){
  scene.updateMatrixWorld(true)
  // Undo the presentation angle and FBX unit transform. The chassis
  // uses -X left, Z up and Y forward. The game uses +X left and +Z forward.
  const toCar=new T.Matrix4().set(-1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,0,1)
    .multiply(scene.getObjectByName('chassis').matrixWorld.clone().invert())
  const parts={}
  scene.traverse(m=>{
    if(!m.isMesh)return
    const name=m.name.replace(/_\d+_0$/,'')
    const g=m.geometry
    // There are ten UV channels but no textures in this file.
    for(const key in g.attributes)if(key!=='normal'&&key!=='position')g.deleteAttribute(key)
    parts[name]=g.applyMatrix4(new T.Matrix4().multiplyMatrices(toCar,m.matrixWorld))
  })
  return parts
}

const finishes={
  Paint:[0x475567,.26,.61],Trim:[0x1d2026,.64,.09],Graphite:[0x454a52,.42,.38],
  Steel:[0xb9bec6,.32,.76],Mirror:[0xc2c6cc,.07,1],Glass:[0x09101d,.2,.3],
  LampCover:[0x303944,.15,.24],Amber:[0xff7109,.23,.2,1.9],
  Headlight:[0xddeeff,.2,.31,2.1],Brake:[0xb50711,.26,.15,.58],Tail:[0xc10612,.22,.19,.42]
}
function exterior(model,parts){
  const groups=new Map()
  function batch(part,finish){
    const g=parts[part]
    const pieces=typeof finish==='string'?[[finish,g]]:sections(g,finish)
    for(const [role,mesh] of pieces){
      if(!groups.has(role))groups.set(role,[])
      groups.get(role).push(mesh)
    }
  }
  batch('bodyshell','Paint')
  batch('bonnet',face=>face<=120?'Paint':'Trim')
  batch('boot',face=>{
    if(face===182)return 'Paint'
    if([5837,6386,6746,7059].includes(face))return 'Trim' // FORD lettering
    return face<1700?'Steel':'Graphite'
  })
  for(const side of ['dside','pside']){
    batch('door_'+side+'_f',face=>{
      if(face===0)return 'Mirror'
      if([1498,1523,1452].includes(face))return 'Paint'
      return [8126,7697,3868,3803].includes(face)?'Graphite':'Trim'
    })
    batch('door_'+side+'_r',face=>face===1993||face===1997?'Paint':'Trim')
  }
  batch('chassis',(face,box)=>{
    if(face===100||face===1011)return 'Tail'
    if(face>=35206||face===26806||face===26874)return 'Steel'
    if(box.min.y>125)return 'Glass'
    return 'Trim'
  })
  batch('bumper_f',face=>{
    if(face===20176)return 'Plate'
    if(face===12309)return 'Graphite' // raised grille letters
    if(face===304||face===1222||face===1990)return 'Steel'
    return [5961,6073,6761,12396].includes(face)?'Graphite':'Trim'
  })
  batch('bumper_r',face=>face===9686?'Plate':face===7726||face===7787?'Graphite':'Trim')
  batch('misc_b',face=>face===0||face===1184?'Steel':'Trim')
  batch('suspension_rr','Graphite')
  batch('transmission_r','Trim')
  batch('windscreen',face=>[0,1074,1128].includes(face)?'Glass':'Trim')
  for(const side of ['lf','rf','lr','rr'])batch('window_'+side,'Glass')
  batch('light',face=>face===4685?'Glass':face>=4523?'Amber':'LampCover')
  batch('drl',face=>face<170?'Headlight':face<606?'Tail':'Amber')
  batch('headlight_l','Headlight')
  batch('extralight_1','Amber')
  batch('tailight_l','Tail')
  for(const side of ['l','m','r'])batch('brakelight_'+side,'Brake')
  batch('indicator_lr','Tail')
  batch('reversinglight_r','Steel')
  batch('nonemi','Graphite')
  for(const [name,list] of groups){
    if(name==='Plate'){
      // Apply the game plate to the two faces already in the bumpers.
      for(const g of list){
        g.computeBoundingBox()
        const {min,max}=g.boundingBox,p=g.attributes.position
        const uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
        for(let i=0;i<p.count;i++){
          const u=(p.getX(i)-min.x)/(max.x-min.x)
          uv.setXY(i,min.z>0?u:1-u,(p.getY(i)-min.y)/(max.y-min.y))
        }
        g.setAttribute('uv',uv)
      }
      const plates=new T.Mesh(fit(mergeGeometries(list)),new T.MeshBasicMaterial({map:plateTexture(),side:T.DoubleSide}))
      plates.name='Body_Plate'
      model.add(plates)
      continue
    }
    const [color,roughness,metalness,intensity]=finishes[name]
    const material=new T.MeshStandardMaterial({name,color,roughness,metalness,side:T.DoubleSide,
      transparent:name==='Glass'||name==='LampCover'})
    if(intensity){
      material.emissive.set(color)
      material.emissiveIntensity=intensity
    }
    const mesh=new T.Mesh(fit(list.length===1?list[0]:mergeGeometries(list)),material)
    if(name==='Mirror')mirrorUV(mesh,true,1.134)
    mesh.name='Body_'+name
    model.add(mesh)
  }
}

export function prepareRaptor(scene,spec){
  const model=new T.Group(),parts=assemblies(scene)
  exterior(model,parts)
  raptorWheels(model,spec,parts)
  raptorCabin(model,parts)
  return model
}
