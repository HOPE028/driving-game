// Original CC0 photographs and scans. Only the Max module loads these files.
// The local multiplayer server uses this same list as its asset allowlist.
export const images={
  sky:'kloofendal_48d_partly_cloudy.jpg',
  cliffs:'aerial_rocks_02_diff_1k.jpg',
  asphalt:'asphalt_02_diff_1k.jpg',
  aggregate:'asphalt_02_nor_gl_1k.jpg',
  concrete:'concrete_wall_007_diff_1k.jpg',
  stucco:'plastered_wall_03_diff_1k.jpg',
  wood:'palm_tree_bark_diff_1k.jpg',
  leaves:'island_tree_03_leaves_diff_1k.jpg',
  cutout:'island_tree_03_leaves_alpha_1k.jpg'
}

// A multiplayer guest keeps the home course ready to restore. Its photos
// and the host's may be identical, including the 4096 × 1024 sky canvas.
// Share only the image. Each track still owns its GPU texture and settings.
const loading=new Map(),decoded=new Map()

async function readImage(url,sky){
  const source=new Image()
  source.src=url
  await source.decode()
  if(!sky)return source
  // Only the upper hemisphere is visible. Limit its GPU residency to
  // 16 MB before mipmaps, including on browsers with a 4K texture limit.
  const canvas=document.createElement('canvas')
  canvas.width=4096
  canvas.height=1024
  const ctx=canvas.getContext('2d',{alpha:false})
  ctx.drawImage(source,0,0,source.width,source.height/2,0,0,canvas.width,canvas.height)
  return canvas
}

async function sharedImage(url,sky){
  const id=(sky?'sky ':'')+url.href
  const cached=decoded.get(id)?.deref()??loading.get(id)
  if(cached)return cached
  const task=readImage(url,sky)
  loading.set(id,task)
  try{
    const image=await task
    // Unused courses must not keep any of their images alive.
    if(typeof WeakRef==='function')decoded.set(id,new WeakRef(image))
    return image
  }finally{
    loading.delete(id)
  }
}

export async function loadImages(progress,manifest=images,prefix='monaco/'){
  const files=Object.entries(manifest)
  let done=0,failed=false
  const entries=await Promise.all(files.map(async ([key,file])=>{
    const url=new URL('./textures/'+prefix+file,import.meta.url)
    try{
      const image=await sharedImage(url,key==='sky')
      if(!failed)progress?.(++done,files.length)
      return [key,image]
    }catch(error){
      failed=true
      throw error
    }
  }))
  return Object.fromEntries(entries)
}
