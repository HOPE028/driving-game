import {Cache} from './vendor/three.core.min.js'

// The garage and both opponents can load the same supplied GLB. Keep the
// decoded images only while a car using this exact specification is alive.
// Texture.clone shares Three's Source (and GPU storage for matching samplers)
// while leaving the texture settings, materials and geometry per driver.
const vehicles=new WeakMap()

export function vehicleImages(loader,spec){
  let shared
  const cabin=new Set()
  loader.register(parser=>{
    const hook={name:'VehicleImages'}
    if(Cache.enabled||!parser.json.images?.length||
      !parser.json.images.every(image=>image.bufferView!=null))return hook
    shared=vehicles.get(spec)
    if(!shared){
      shared={users:0,textures:new Map(),bitmaps:new Set()}
      vehicles.set(spec,shared)
    }
    shared.users++
    const pool=shared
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
    dispose(){
      for(const bitmap of cabin)bitmap.close()
      cabin.clear()
      if(!shared)return
      if(--shared.users===0){
        vehicles.delete(spec)
        for(const bitmap of shared.bitmaps)bitmap.close()
        shared.bitmaps.clear()
        shared.textures.clear()
      }
      shared=null
    }
  }
}
