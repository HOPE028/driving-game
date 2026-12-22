import {Texture,SRGBColorSpace} from './vendor/three.core.min.js'
import {loadImages} from './monaco-textures.js'

function surface(image){
  const texture=new Texture(image)
  texture.colorSpace=SRGBColorSpace
  texture.anisotropy=8
  texture.needsUpdate=true
  return texture
}

// Only for single-owner bitmaps decoded by the county pack loaders.
// The main view, mirrors and rain use one context. Once the upload is
// complete they all use the GPU copy. If we drive away before then,
// disposing the tile must still release its unopened bitmap.
function release(texture){
  const image=texture.image
  texture.onUpdate=null
  texture.removeEventListener('dispose',unseen)
  if(!image?.close)return
  texture.image={width:image.width,height:image.height}
  image.close()
}
function unseen(event){
  release(event.target)
}

export function countyPhoto(image){
  const texture=surface(image)
  texture.flipY=false
  texture.onUpdate=release
  texture.addEventListener('dispose',unseen)
  return texture
}

// Load exactly one facade sheet. A cached client can keep its old
// material if a deploy or a network interruption delays the new file.
export async function wallSheet(plus){
  async function load(bays){
    // The 4K sheet alone decodes to 64 MiB. Give the county ownership
    // of its own bitmap so it can be closed as soon as GL has it.
    if(typeof createImageBitmap==='function'){
      const file=await fetch(new URL('./textures/county/'+bays,import.meta.url))
      if(!file.ok)throw Error('Facade sheet unavailable')
      try{
        const image=await createImageBitmap(await file.blob(),{
          imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'
        })
        return countyPhoto(image)
      }catch{
        // Retain the image-element path on browsers without WebP
        // bitmap decoding or support for orientation options.
      }
    }
    const source=await loadImages(null,{bays},'county/')
    return surface(source.bays)
  }
  if(plus){
    try{return await load('bays-4k.webp')}catch{}
  }
  return load('bays.webp').catch(()=>null)
}
