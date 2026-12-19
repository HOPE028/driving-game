import {images} from './monaco-textures.js'

// Keep this manifest free of browser dependencies. The local game server
// uses the same file names for its explicit public asset list.
export const artwork={
  grass:'aerial_grass_rock_diff_1k.jpg',
  sand:'coast_sand_01_diff_1k.jpg',
  litter:'forest_floor_diff_1k.jpg',
  bark:'pine_bark_diff_1k.jpg',
  red:'red_sand_diff_1k.jpg',
  redRelief:'red_sand_nor_gl_1k.jpg',
  snow:'snow_02_diff_1k.jpg',
  snowRelief:'snow_02_nor_gl_1k.jpg',
  mist:'spruit_sunrise.jpg',
  dusk:'venice_sunset.jpg'
}

export function sources(id){
  const from=key=>'tracks/'+artwork[key]
  const files=Object.fromEntries(Object.entries(images).map(([key,file])=>[key,'monaco/'+file]))
  if(id!=='bahrain')files.wood=from('bark')
  if(id==='bahrain')files.sky=from('dusk')
  if(id==='kelo'||id==='drift')files.sky=from('mist')
  files.field=from(({mesa:'red',kelo:'snow',bahrain:'sand',drift:'litter'})[id]??'grass')
  if(id==='mesa'||id==='kelo'){
    // Sand and packed snow have their own surface normals.
    delete files.asphalt
    files.aggregate=from(id==='mesa'?'redRelief':'snowRelief')
  }
  return files
}
