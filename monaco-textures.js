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

export async function loadImages(progress,manifest=images,prefix='monaco/'){
  const files=Object.entries(manifest)
  let done=0,failed=false
  const entries=await Promise.all(files.map(async ([key,file])=>{
    const source=new Image()
    source.src=new URL('./textures/'+prefix+file,import.meta.url)
    try{await source.decode()}catch(error){
      failed=true
      throw error
    }
    if(failed)return
    progress?.(++done,files.length)
    if(key!=='sky')return [key,source]
    // Only the upper hemisphere is visible. Limit its GPU residency to
    // 16 MB before mipmaps, including on browsers with a 4K texture limit.
    const sky=document.createElement('canvas')
    sky.width=4096
    sky.height=1024
    const ctx=sky.getContext('2d',{alpha:false})
    ctx.drawImage(source,0,0,source.width,source.height/2,0,0,sky.width,sky.height)
    return [key,sky]
  }))
  return Object.fromEntries(entries)
}
