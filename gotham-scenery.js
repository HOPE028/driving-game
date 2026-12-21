import {Batch,groundTexture,paintDetail,rubberTexture,treesTexture,localIndices,shareColors} from './scenery.js'
import {createShadowGround} from './shadow-ground.js'
import {bindWeather} from './wet-weather.js'
import {cullScenery} from './scenery-culling.js'
import {CityProps} from './city-props.js'
import {cityDebris} from './city-debris.js'
import {streets} from './city-scenery.js'
import {images,loadImages} from './monaco-textures.js'
import {gotham} from './gotham-layout.js'
import {loadBuildings} from './gotham-buildings.js'
import {nightAtlas,screenAtlas} from './gotham-art.js'
import {architecture} from './gotham-architecture.js'
import {buildStreets} from './gotham-streets.js'
import {elevatedLine} from './gotham-rail.js'
import {buildHighway} from './gotham-highway.js'
import {lamps,illumination,nightPaint,river} from './gotham-light.js'

export async function loadGotham(detailed=true){
  const {asphalt,aggregate,concrete}=images
  const [buildings,scans]=await Promise.all([
    loadBuildings(),detailed?loadImages(null,{asphalt,aggregate,concrete}):null
  ])
  return (root,max,scene)=>gothamScenery(root,max,scene,buildings,scans)
}

function gothamScenery(root,max,scene,buildings,scans){
  const overlay={polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}
  const city=nightAtlas(max),clock={value:0}
  const b={
    road:new Batch('Gotham · asphalt',groundTexture('road','drift')),
    paint:new Batch('Gotham · markings',null,{...overlay,...paintDetail()}),
    rubber:new Batch('Gotham · tyre wear',rubberTexture(),{...overlay,transparent:true,depthWrite:false}),
    walk:new Batch('Gotham · sidewalk',city.mat.map,{
      onBeforeCompile(shader){
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          vec2 paving=street.xz/6.4;
          diffuseColor*=textureGrad(map,(fract(paving)*.994+.003)*.25,dFdx(paving)*.2485,dFdy(paving)*.2485);
        `)
      }
    }),
    city,signs:screenAtlas(max,clock),
    props:new Batch('Gotham · cornices and streetlights'),
    relief:new Batch('Gotham · street furniture'),
    metal:new Batch('Gotham · expressway and bridge'),
    // Keep the underside of the bridge out of the wet road mirror.
    foundation:new Batch('Gotham · piers and shoreline'),
    lights:new Batch('Gotham · lamps'),
    trees:new Batch('Gotham · park',treesTexture(),{alphaTest:.34}),
    solids:new CityProps()
  }
  b.frame=streets(b)
  const lightMap=lamps(b,max)
  b.water=river(lightMap,clock)
  const signals=buildStreets(b,max)
  architecture(b,buildings,max)
  buildHighway(b,max)
  const trains=elevatedLine(root,b,max)
  b.solids.tag()
  const shadowGround=createShadowGround({road:b.road,paint:b.paint,grass:b.walk})
  const meshes={}
  for(const [key,batch] of Object.entries(b))if(batch instanceof Batch){
    meshes[key]=batch.finish(root,true,key==='relief'?114:188)
  }
  const weather=bindWeather(scene,meshes,null,max)
  weather.reflected.background.setHex(0x202d43)
  meshes.road.material.defines=max?{DETAILED_PUDDLES:1,NIGHT_CITY:1}:{NIGHT_CITY:1}
  const light=illumination(meshes,lightMap,scans)
  for(const mesh of Object.values(meshes)){
    shareColors(mesh)
    localIndices(mesh)
  }
  b.solids.bind(meshes)
  b.solids.debris=cityDebris(root,max,gotham.heightNear)
  const removeCulling=cullScenery(scene,Object.values(meshes))
  const finish=max?nightPaint(scene,meshes):null
  const ranges=[]
  for(const [key,mesh] of Object.entries(meshes)){
    const near=['relief','signals','walk','paint','rubber','bloom'].includes(key)
    function add(tile,distance){
      const {center,radius}=tile.geometry.boundingSphere
      ranges.push({tile,x:center.x,z:center.z,range:(distance+radius)**2})
    }
    mesh.traverse(tile=>add(tile,near?(max?249:173):max?737:525))
    const mirror=weather.reflected.children.find(m=>m.geometry===mesh.geometry)
    mirror?.traverse(tile=>add(tile,near?83:198))
  }
  let lastX=Infinity,lastZ=Infinity
  return {...weather,finish,lighting:light.lighting,shadowGround,occluders:[],props:b.solids,
    update(time,x,z){
      clock.value=time
      signals(time)
      trains?.(time)
      b.solids.debris.draw(b.solids,x,z)
      if((lastX-x)**2+(lastZ-z)**2<64)return
      lastX=x;lastZ=z
      for(const entry of ranges){
        const visible=(entry.x-x)**2+(entry.z-z)**2<entry.range
        entry.tile.layers.mask=visible?1:0
      }
    },
    dispose(){
      finish?.dispose()
      removeCulling()
      weather.dispose()
      light.dispose()
      lightMap.dispose()
    }}
}
