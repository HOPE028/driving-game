// This GLB packs all positions and normals before tangents and textures.
// Fetch just that prefix, including the original credit, for the phone.
import {Group} from 'three'
import {frontLighting,sideDucts} from './batmobile-intakes.js'
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js'

export const geometryBytes=1682012

export async function phoneBatmobile(url){
  const response=await fetch(url,{headers:{Range:'bytes=0-'+(geometryBytes-1)}})
  if(!response.ok)throw Error('Batmobile preview unavailable')
  // Stop reading once we have the geometry even on a server ignoring Range.
  const bytes=new Uint8Array(geometryBytes),reader=response.body.getReader()
  try{
    let offset=0
    while(offset<geometryBytes){
      const {done,value}=await reader.read()
      if(done)throw Error('Incomplete Batmobile preview')
      bytes.set(value.subarray(0,geometryBytes-offset),offset)
      offset+=value.length
    }
  }finally{reader.cancel()}
  const loader=new GLTFLoader()
  loader.register(({json})=>({
    name:'BatmobilePreview',
    beforeRoot(){
      for(const mesh of json.meshes)for(const p of mesh.primitives){
        delete p.attributes.TANGENT
        delete p.attributes.TEXCOORD_0
      }
      json.materials=json.materials.map(({name})=>({name,doubleSided:true}))
    }
  }))
  const {scene}=await loader.parseAsync(bytes.buffer,'')
  scene.scale.multiplyScalar(.51)
  scene.rotation.y+=Math.PI
  scene.position.set(0,.62725,.0754)
  scene.updateMatrixWorld(true)
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const m=mesh.material
    m.metalness=.55
    m.roughness=.33
    if(['Capo','Chasis','PlacasLateralesFrontales','Backside'].includes(m.name))m.name='Paint'
    else if(m.name==='LuzDelantera')frontLighting(mesh,mesh.matrixWorld)
    else if(m.name.startsWith('Luz'))m.emissive.set(0xc9210a)
    else if(m.name.startsWith('Ruedas')){
      m.color.set(0x18191d)
      m.roughness=.74
    }else m.color.set(m.name==='Habitaculo'?0x101820:0x454854)
  })
  const model=new Group(),ducts=sideDucts()
  ducts.rotation.y=Math.PI
  return model.add(scene,ducts)
}
