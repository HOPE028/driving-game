import * as T from 'three'
import {sunDirection} from './effects.js'
import {city} from './city-layout.js'
import {CityTour} from './city-tour.js'
import {cityScenery} from './city-scenery.js'
import {loadTrafficModels,trafficView} from './city-vehicles.js'
import {cityHud} from './city-hud.js'
import {mapLighting} from './night-lighting.js'

function release(root){
  root.removeFromParent()
  const owned=new Set()
  root.traverse(node=>{
    if(node.isInstancedMesh)owned.add(node)
    if(node.geometry)owned.add(node.geometry)
    if(!node.material)return
    for(const material of [node.material].flat()){
      if(owned.has(material))continue
      owned.add(material)
      for(const value of Object.values(material)){
        if(value?.isTexture&&!value.isRenderTargetTexture)owned.add(value)
      }
    }
  })
  for(const resource of owned){
    resource.dispose()
    resource.source?.data?.close?.()
  }
}

// Load the local exterior files before releasing the existing circuit.
// A failed load leaves the garage and its last race selection intact.
export async function loadCity(options={}){
  const models=options.traffic==='empty'?[]:await loadTrafficModels()
  return (scene,id,max)=>{
    const root=new T.Group()
    root.name='Hikari City'
    scene.add(root)
    const streets=cityScenery(root,max,scene)
    const tour=new CityTour(models.map(model=>model.spec),streets.props,options)
    const hud=cityHud()
    const prior=scene.onBeforeRender
    let prepare,blend=1,detail,economy
    scene.onBeforeRender=function(renderer,active,camera,...rest){
      prepare?.(camera,tour.traffic,blend,detail,economy,scene.userData.night)
      prior.call(this,renderer,active,camera,...rest)
    }
    return {...city,spawn:options.spawn??city.spawn,tour,mapDetail:max?'max':'performance',sunDirection:sunDirection(id),
      lighting:mapLighting(streets.meshes,[root]),
      shadowGround:streets.shadowGround,occluders:streets.occluders,reflected:streets.reflected,
      clipCamera:(car,eye)=>streets.props.clipCamera(car,eye),
      setWet:streets.setWet,economy:streets.economy,setRearLights:streets.setRearLights,
      updateCity(car,fraction,tier,low){
        prepare??=trafficView(root,models,tour.traffic,streets.props)
        blend=fraction
        detail=tier
        economy=low
        streets.update(tour.traffic.time,car.x,car.z)
        if(scene.fog){
          const coast=Math.max(0,Math.min(1,Math.max(-car.z-595,Math.abs(car.x)-510,car.z-536)/250))
          scene.fog.density=(car.wetness?.0057-.0021*coast:.0039-.00175*coast)*(scene.userData.night?1.2:1)
        }
      },
      updateHud(car,trip){hud(car,tour.traffic,trip)},
      dispose(){
        scene.onBeforeRender=prior
        streets.dispose()
        release(root)
      }
    }
  }
}
