import {Cache,RedFormat,RGFormat} from './vendor/three.core.min.js'

// In the supplied GT-R these two 1-bit PNGs are solid white. Sampling
// them only multiplies the existing factors by one. Match the original
// embedded views and leave the GLB, normal maps and other rigs alone.
function skipWhiteMaps({materials,textures,images,bufferViews}){
  function matches(texture,file){
    const image=images?.[textures?.[texture?.index]?.source]
    const view=bufferViews?.[image?.bufferView]
    return image?.mimeType==='image/png'&&view?.byteLength===596&&view.name===file
  }
  for(const {name,pbrMetallicRoughness:pbr} of materials??[]){
    if(name==='Texture'&&matches(pbr?.metallicRoughnessTexture,'Texture_metallicRoughness.png'))
      delete pbr.metallicRoughnessTexture
    if(name==='GTR_35_2024_INT_LEATHER'&&matches(pbr?.baseColorTexture,'GTR_35_2024_INT_LEATHER_baseColor.png'))
      delete pbr.baseColorTexture
  }
}

// Three uses green for roughness, blue for metalness and red for AO.
// These supplied palettes contain 255 in each channel omitted here.
// The asset tests check every palette entry before any model update.
// Keep the original samples and mipmaps, with no extra canvas conversion.
export function compactSurface({id},material){
  const {name,roughnessMap,metalnessMap,aoMap}=material
  if(!roughnessMap||!metalnessMap||roughnessMap.source!==metalnessMap.source)return
  if(id==='countach'&&name==='Source2'||id==='aventador'&&(name==='Source1'||name==='Source17')){
    material.metalnessMap=null
    roughnessMap.format=RGFormat
  }else if(id==='aventador'&&name==='Source21'||id==='gt3rs'&&name==='Source15'){
    material.roughnessMap=null
  }else if(id==='s13'&&name==='number_tex'&&aoMap?.source===roughnessMap.source){
    material.roughnessMap=material.metalnessMap=null
    aoMap.format=RedFormat
  }
}

// The garage and both opponents can load the same supplied GLB. Keep the
// decoded images only while a car using this exact specification is alive.
// Texture.clone shares Three's Source (and GPU storage for matching samplers)
// while leaving the texture settings, materials and geometry per driver.
const vehicles=new WeakMap()

export function vehicleImages(loader,spec){
  let shared
  function acquire(){
    if(shared)return shared
    shared=vehicles.get(spec)
    if(!shared){
      shared={users:0,textures:new Map(),artwork:new Map(),bitmaps:new Set()}
      vehicles.set(spec,shared)
    }
    shared.users++
    return shared
  }
  const cabin=new Set()
  loader.register(parser=>{
    const hook={name:'VehicleImages'}
    if(spec.rig==='sketchfab-r35')hook.beforeRoot=()=>skipWhiteMaps(parser.json)
    if(Cache.enabled||!parser.json.images?.length||
      !parser.json.images.every(image=>image.bufferView!=null))return hook
    const pool=acquire()
    hook.loadTexture=index=>{
      // Share the promise too. Two opponents can join while the first
      // copy is still decoding. A missing image must remain retryable.
      if(!pool.textures.has(index)){
        const pending=parser.loadTexture(index).then(texture=>{
          if(!texture)pool.textures.delete(index)
          else if(texture.image?.close){
            if(pool.users)pool.bitmaps.add(texture.image)
            else texture.image.close()
          }
          return texture
        },error=>{
          pool.textures.delete(index)
          throw error
        })
        pool.textures.set(index,pending)
      }
      return pool.textures.get(index).then(original=>{
        if(!original)return null
        const copy=original.clone()
        parser.associations.set(copy,{textures:index})
        return copy
      })
    }
    return hook
  })
  return {
    cabin,
    // Fixed artwork can share its canvas and GPU allocation. Keep the
    // wheel's live instruments private to each driver's car.
    layers(create){
      const {artwork}=acquire()
      if(!artwork.has(create))artwork.set(create,create())
      const result={}
      for(const [name,texture] of Object.entries(artwork.get(create)))result[name]=texture.clone()
      return result
    },
    dispose(){
      for(const bitmap of cabin)bitmap.close()
      cabin.clear()
      if(!shared)return
      if(--shared.users===0){
        vehicles.delete(spec)
        for(const bitmap of shared.bitmaps)bitmap.close()
        shared.bitmaps.clear()
        shared.textures.clear()
        shared.artwork.clear()
      }
      shared=null
    }
  }
}
