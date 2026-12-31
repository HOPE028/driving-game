// This entry point and its dependencies are only requested by Max. The
// driver pays for one venue module, one sky and that venue's surface scans.
import {DoubleSide} from 'three'
import {Batch} from './scenery.js'
import {driftCourse,trackInfo} from './tracks.js'
import {loadImages} from './monaco-textures.js'
import {createGardens} from './monaco-gardens.js'
import {sceneryScale} from './pacing.js'
import {createCrowd} from './monaco-crowd.js'
import {spectator,seatBanks,walkingMotion,footShadows} from './monaco-spectators.js'
import {lighting} from './monaco-light.js'
import {cityCamera} from './monaco-post.js'
import {tireSpray} from './monaco-spray.js'
import {rail,textureFactory} from './max-common.js'
import {sources} from './max-textures.js'
import {finishes} from './max-surfaces.js'
import {animation,flagMap} from './max-life.js'
import {builders} from './max-structures.js'
import {shoots} from './max-leaves.js'
import {botany,woodland} from './max-plants.js'
import {landscape} from './max-landscape.js'
import {verges} from './max-verges.js'

const mood={
  tsukuba:{fog:0xb1c9d6,density:.00108,balance:[1.08,1.12,1.22],sunHeight:.527},
  monza:{fog:0xc6bdad,density:.00135,balance:[1.33,1.18,1.03],sunHeight:.527,wash:[1.04,.98,.93]},
  bahrain:{fog:0xe1ad87,density:.00094,balance:[1.15,.96,.93],floor:.514,wash:[1.15,.83,.61]},
  eifel:{fog:0x9fb9c5,density:.00093,balance:[.92,1.21,1.34],sunHeight:.527,wash:[.95,1,1.13]},
  mesa:{fog:0xe3b793,density:.00106,balance:[1.14,1.17,1.19],sunHeight:.527,wash:[1.08,.99,.93]},
  kelo:{fog:0xd0deec,density:.00142,balance:[1.41,1.29,1.34],floor:.31,wash:[.92,.97,1.13]},
  drift:{fog:0xd8b897,density:.00119,balance:[1.72,1.23,1.02],floor:.31,wash:[1.15,.95,.79]}
}
const tiles={terrain:465,relief:80,props:116,paddock:85,metal:118,glass:195,timber:142,grass:324}
const tileSize=key=>tiles[key]??210

function begin(scene,b,helpers){
  const {id}=b.track,{title}=b.map
  b.textures=b.map.textures()
  b.textures.shoot=shoots(id,helpers.randomSequence)
  Object.assign(b.textures.sky.userData,mood[id])
  for(const [key,label] of Object.entries({
    terrain:'Ridges',masonry:'Masonry',timber:'Timber',glass:'Reflective glass',lights:'Lighting',
    relief:'Trackside fittings'
  }))b[key]=new Batch(title+' · '+label)
  b.fabric=new Batch(title+' · Banners',flagMap(id))
  b.fabric.mat.userData.vertexMotion=true
  b.life=animation(scene,b,helpers.randomSequence)
  const tools=builders(b,helpers),flora=botany(id,title)
  const gardens=createGardens(scene,b,helpers,flora)
  const plantings=[]
  b.plant=(...args)=>plantings.push(args)
  const crowd=b.crowd=createCrowd(scene,b,helpers,true)
  b.tools=tools
  const sites=[]
  b.stageSite=(p,x)=>sites.push({p,x})
  const camera=cityCamera(scene)
  const spray=b.track.surface?null:tireSpray(scene,b.textures.stucco,false,title)
  let light,forest,ridges,seconds=0,scale=1
  return {
    sky:b.textures.sky,camera,spray,
    get spectators(){return crowd.spectators},
    selectTrees(frustum,eye,helpers){
      gardens.selectTrees(frustum,eye,helpers)
      crowd.select(frustum,helpers)
      if(!forest)return
      const mat=ridges?.material
      const solid=eye&&ridges?.visible&&ridges.layers.test(eye.layers)&&mat.visible&&mat.depthWrite&&
        !mat.transparent&&!mat.wireframe&&!mat.alphaTest&&!scene.overrideMaterial&&mat.side===DoubleSide
      forest.select(frustum,solid?eye:null,helpers,scale)
    },
    finish(){
      b.map.build(scene,b,tools,sites)
      b.sites?.plant()
      const {groves,cover}=landscape(b,tools)
      if(groves.length){
        forest=woodland(scene,b,groves,tools.randomSequence,cover)
        b.life.add(forest)
      }
      for(const [position,kind,h,...args] of plantings){
        if(!tools.occupied(position[0],position[2],Math.min(3,h*.19))){
          flora.plant(gardens,position,kind,h,...args)
        }
      }
      plantings.length=0
      gardens.finish()
      crowd.finish()
      // Surface shaders are installed after packing and also read UVs on
      // untextured batches, including the window frames and light strips.
      for(const batch of Object.values(b))if(batch instanceof Batch)batch.shaderInputs=true
      // These finishes project from world position. Fittings also use
      // the vertical UV for the emissive strips on the walls.
      for(const batch of [b.terrain,b.paddock,b.masonry,b.timber,b.grit])if(batch)batch.shaderInputs='world'
      for(const batch of [b.props,b.relief])if(batch)batch.shaderInputs='height'
    },
    prepare(meshes,reflected,ground){
      ridges=meshes.terrain
      light=lighting(scene,b,meshes,gardens,crowd,reflected)
      b.life.add(verges(scene,b,tools,ground,light.sun))
      scene.userData.sunAtlas=light
      if(reflected)reflected.userData.sunAtlas=light
    },
    get lightRival(){return light.lightRival},
    park(){light?.park();camera.release();spray?.clear()},
    update(dt,eye,graphics,s,wet,sound,speed,renderer,view){
      seconds+=dt
      scale=sceneryScale(graphics,scene.userData.quality)
      gardens.update(seconds,wet,eye,scale)
      crowd.update(seconds,eye,'max',scale)
      crowd.listen(sound,view.root,speed)
      b.life.update(seconds,eye,wet)
      light.update(renderer,eye,wet,view,graphics,s)
    },
    dispose(){
      delete scene.userData.sunAtlas
      camera.dispose()
      spray?.dispose()
      light?.dispose()
      b.life.dispose()
      gardens.dispose()
      crowd.dispose()
      for(const tex of Object.values(b.textures))tex.dispose()
    }
  }
}

export async function loadMaxMap(id,progress){
  const title=(id==='drift'?driftCourse:trackInfo(id)).name
  const venue=id==='mesa'||id==='kelo'?import('./max-stages.js'):
    id==='eifel'?import('./max-eifel.js'):id==='drift'?import('./max-kirisame.js'):import('./max-circuits.js')
  const paddock=['mesa','kelo','drift'].includes(id)?null:import('./max-paddock.js')
  const [images,{build},grid]=await Promise.all([loadImages(progress,sources(id),''),venue,paddock])
  return {title,tileSize,rail,spectator,seatBanks,walkingMotion,footShadows,begin,build,
    textures:textureFactory(images,title),finishes:finishes(id),sunWash:mood[id].wash,pit:grid?.pit}
}
