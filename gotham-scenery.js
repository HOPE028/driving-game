import {curbFurniture} from './gotham-sidewalk.js'
import {BarrierDamage} from './gotham-barriers.js'
import {Batch,groundTexture,paintDetail,rubberTexture,reserveQuads,packOwnedScenery} from './scenery.js'
import {createShadowGround} from './shadow-ground.js'
import {bindWeather} from './wet-weather.js'
import {cullScenery} from './scenery-culling.js'
import {CityProps} from './city-props.js'
import {midtownWalks} from './gotham-footpaths.js'
import {cityDebris} from './city-debris.js'
import {streets} from './city-scenery.js'
import {images,loadImages} from './monaco-textures.js'
import {gotham} from './gotham-layout.js'
import {loadBuildings} from './gotham-buildings.js'
import {nightAtlas,screenAtlas} from './gotham-art.js'
import {shopGlass} from './gotham-finish.js'
import {windowGlass} from './gotham-skyline.js'
import {buildingRanges,fadeBuilding,trimOrder} from './gotham-detail.js'
import {crownMist} from './gotham-haze.js'
import {architecture} from './gotham-architecture.js'
import {roadworks} from './gotham-pylons.js'
import {riverMirror,shorelineTiles} from './gotham-reflections.js'
import {tideHeight} from './gotham-bay.js'
import {riverLevel} from './gotham-river.js'
import {riverDistricts} from './gotham-river-art.js'
import {buildStreets} from './gotham-streets.js'
import {elevatedLine} from './gotham-rail.js'
import {harbor} from './gotham-harbor.js'
import {landscape} from './gotham-parks.js'
import {buildExpressways,roadClearance} from './gotham-bay-art.js'
import {expresswayMetal} from './gotham-viaduct.js'
import {buildHighway} from './gotham-highway.js'
import {lamps,illumination,nightPaint,river,prepareGothamView} from './gotham-light.js'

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
  const city=nightAtlas(max,true),clock={value:0},rain={value:0}
  const skyline={value:max?1850:1450,whole:true}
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
    city,panes:max?shopGlass():null,signs:screenAtlas(max,clock),
    props:new Batch('Gotham · cornices and streetlights'),
    hardware:new Batch('Gotham · lamp standards and traffic signals'),
    pylons:new Batch('Gotham · delineators'),
    relief:new Batch('Gotham · street furniture'),
    metal:expresswayMetal(max),
    // Keep the underside of the bridge out of the wet road mirror.
    foundation:new Batch('Gotham · piers and shoreline'),
    lights:new Batch('Gotham · lamps'),
    solids:new CityProps(gotham.heightNear)
  }
  b.solids.barriers=new BarrierDamage()
  // Midtown and both waterfronts are built together. Start near the
  // measured face counts so the large arrays rarely have to grow.
  const finishQuads=reserveQuads([
    [b.hardware,330000],[b.relief,max?245000:12000],[b.props,max?85000:54000],
    [b.metal,max?126000:111000],[b.lights,66000],[b.city,30000],[b.foundation,24000]
  ])
  b.frame=streets(b)
  const lightMap=lamps(b,max)
  b.water=river(lightMap,clock,rain,max?tideHeight:null)
  if(max)b.channel=river(lightMap,clock,rain,riverLevel)
  const signals=buildStreets(b,max)
  architecture(b,buildings,max)
  const clear=roadClearance()
  buildHighway(b,max,clear)
  riverDistricts(b,max)
  buildExpressways(b,max,clear)
  harbor(b,max,clear)
  const trees=landscape(root,b,max&&photos,clear,lightMap)
  roadworks(b,gotham.bay)
  curbFurniture(b,gotham)
  const trains=elevatedLine(root,b,max)
  finishQuads()
  b.solids.tag()
  const shadowGround=createShadowGround({road:b.road,paint:b.paint,grass:b.walk})
  const meshes={}
  for(const [key,batch] of Object.entries(b))if(batch instanceof Batch){
    meshes[key]=batch.finish(root,true,key==='relief'||key==='panes'?114:188)
  }
  const weather=bindWeather(scene,meshes,null,max)
  weather.reflected.background.setHex(0x202d43)
  meshes.road.material.defines=max?{DETAILED_PUDDLES:1,NIGHT_CITY:1}:{NIGHT_CITY:1}
  const light=illumination(meshes,lightMap,scans,false,weather)
  for(const key of ['props','metal','lights'])crownMist(b[key].mat,skyline,key)
  const trim=buildingRanges(max).street
  const glass={inner:66,outer:134}
  if(meshes.panes)fadeBuilding(meshes.panes.material,glass)
  fadeBuilding(meshes.relief.material,trim,false,true)
  meshes.relief.traverse(tile=>{tile.renderOrder=trimOrder})
  for(const mesh of Object.values(meshes))packOwnedScenery(mesh)
  b.solids.bind(meshes)
  b.solids.debris=cityDebris(root,max,gotham.heightNear)
  // The inner channel sits 4.15 m above the harbour. Draw it first so
  // only visible water asks for a reflection at its own elevation.
  const mirrors=[]
  if(max){
    const shore=shorelineTiles(meshes)
    for(const key of ['channel','water']){
      meshes[key].renderOrder=key==='channel'?2:3
      mirrors.push(riverMirror(scene,{},meshes[key],shore,false,b[key].bank))
    }
  }
  const removeView=prepareGothamView(scene,{root,meshes,trees,reflected:weather.reflected},mirrors)
  const removeCulling=cullScenery(scene,Object.values(meshes),trees.selectTrees)
  const finish=nightPaint(scene,meshes,lightMap,max)
  const sidewalks=midtownWalks(gotham,b.solids)
  const ranges=[]
  for(const [key,mesh] of Object.entries(meshes)){
    const near=['hardware','pylons','relief','signals','walk','paint','rubber','bloom'].includes(key)
    function add(tile,distance,upper=false){
      const {center,radius}=tile.geometry.boundingSphere
      // High mist takes over from street fog above ten metres. A tile
      // containing a window wall or raised trim must survive that fade.
      const top=tile.geometry.boundingBox?.max.y??center.y+radius
      if(upper&&(key==='city'||top>10))distance=skyline.value
      ranges.push({tile,x:center.x,z:center.z,range:(distance+radius)**2})
    }
    const upper=['city','props','metal','lights'].includes(key)
    const far=upper||key==='foundation'||key==='water'||key==='channel'
    // The camera can trail the driver between 8 m tile checks. Let
    // the per-vertex fade finish before switching off a whole tile.
    const band=mesh.material.userData.buildingBand
    const limit=band?band.outer+24:near?(max?249:173):far?(max?1210:801):max?671:479
    mesh.traverse(tile=>add(tile,limit,upper))
    const mirror=weather.reflected.children.find(m=>m.geometry===mesh.geometry)
    mirror?.traverse(tile=>add(tile,near?83:198))
  }
  let lastX=Infinity,lastZ=Infinity
  return {...weather,finish,signalSite:b.signalSite,sidewalks,lighting:light.lighting,shadowGround,occluders:[],props:b.solids,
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
      for(const mirror of mirrors)mirror.dispose()
      removeCulling()
      removeView()
      trees.dispose?.()
      weather.dispose()
      light.dispose()
      lightMap.dispose()
    }}
}
