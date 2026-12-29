import {Batch,groundTexture,paintDetail,rubberTexture,packScenery} from './scenery.js'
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
import {windowGlass} from './gotham-skyline.js'
import {buildingRanges,fadeBuilding,trimOrder} from './gotham-detail.js'
import {crownMist} from './gotham-haze.js'
import {architecture} from './gotham-architecture.js'
import {roadworks} from './gotham-pylons.js'
import {riverDistricts} from './gotham-river-art.js'
import {buildStreets} from './gotham-streets.js'
import {elevatedLine} from './gotham-rail.js'
import {harbor} from './gotham-harbor.js'
import {landscape} from './gotham-parks.js'
import {buildExpressways,roadClearance} from './gotham-bay-art.js'
import {buildHighway} from './gotham-highway.js'
import {lamps,illumination,nightPaint,river} from './gotham-light.js'

export async function loadGotham(detailed=true){
  const {asphalt,aggregate,concrete,wood,leaves,cutout}=images
  const [buildings,scans,photos]=await Promise.all([
    loadBuildings(),detailed?loadImages(null,{asphalt,aggregate,concrete}):null,
    detailed?loadImages(null,{wood,leaves,cutout}):null
  ])
  return (root,max,scene)=>gothamScenery(root,max,scene,buildings,scans,photos)
}

function gothamScenery(root,max,scene,buildings,scans,photos){
  const overlay={polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}
  const city=nightAtlas(max),clock={value:0},rain={value:0}
  const skyline={value:max?1210:801}
  windowGlass(city.mat,null,null,skyline)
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
    hardware:new Batch('Gotham · lamp standards and traffic signals'),
    pylons:new Batch('Gotham · delineators'),
    relief:new Batch('Gotham · street furniture'),
    metal:new Batch('Gotham · expressway and bridge'),
    // Keep the underside of the bridge out of the wet road mirror.
    foundation:new Batch('Gotham · piers and shoreline'),
    lights:new Batch('Gotham · lamps'),
    solids:new CityProps(gotham.heightNear)
  }
  b.frame=streets(b)
  const lightMap=lamps(b,max)
  b.water=river(lightMap,clock,rain)
  const signals=buildStreets(b,max)
  architecture(b,buildings,max)
  buildHighway(b,max)
  const clear=roadClearance()
  riverDistricts(b,max)
  buildExpressways(b,max,clear)
  harbor(b,max,clear)
  const trees=landscape(root,b,max&&photos,clear,lightMap)
  roadworks(b,gotham.bay)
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
  const light=illumination(meshes,lightMap,scans,false,weather)
  for(const key of ['props','metal','lights'])crownMist(b[key].mat,skyline,key)
  const trim=buildingRanges(max).street
  fadeBuilding(meshes.relief.material,trim,false,true)
  meshes.relief.traverse(tile=>{tile.renderOrder=trimOrder})
  for(const mesh of Object.values(meshes))packScenery(mesh)
  b.solids.bind(meshes)
  b.solids.debris=cityDebris(root,max,gotham.heightNear)
  const removeCulling=cullScenery(scene,Object.values(meshes),trees.selectTrees)
  const finish=nightPaint(scene,meshes,lightMap,max)
  const ranges=[]
  for(const [key,mesh] of Object.entries(meshes)){
    const near=['hardware','pylons','relief','signals','walk','paint','rubber','bloom'].includes(key)
    function add(tile,distance){
      const {center,radius}=tile.geometry.boundingSphere
      ranges.push({tile,x:center.x,z:center.z,range:(distance+radius)**2})
    }
    const far=['city','foundation','props','metal','lights','water'].includes(key)
    // The camera can trail the driver between 8 m tile checks. Let
    // the per-vertex fade finish before switching off a whole tile.
    const limit=key==='relief'?trim.outer+24:near?(max?249:173):far?skyline.value:max?671:479
    mesh.traverse(tile=>add(tile,limit))
    const mirror=weather.reflected.children.find(m=>m.geometry===mesh.geometry)
    mirror?.traverse(tile=>add(tile,near?83:198))
  }
  let lastX=Infinity,lastZ=Infinity
  return {...weather,finish,lighting:light.lighting,shadowGround,occluders:[],props:b.solids,
    update(time,x,z,traffic,fraction,enhanced,car){
      clock.value=time
      rain.value=+!!car.wetness
      trees.update?.(time,x,z,!!car.wetness)
      b.updateLamps()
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
      finish.dispose()
      removeCulling()
      trees.dispose?.()
      weather.dispose()
      light.dispose()
      lightMap.dispose()
    }}
}
