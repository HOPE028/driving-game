import * as T from 'three'
import {sunDirection} from './effects.js'
import {city as hikari} from './city-layout.js'
import {tourCourse} from './tracks.js'
import {CityTour} from './city-tour.js'
import {cityScenery} from './city-scenery.js'
import {loadTrafficModels,trafficView} from './city-vehicles.js'
import {cityHud} from './city-hud.js'
import {waypoints} from './city-waypoint.js'
import {cityAudio} from './city-audio.js'
import {trafficSpray} from './city-rain.js'
import {mapLighting} from './night-lighting.js'
import {StreetIncidents} from './gotham-incidents.js'
import {emergencyLights} from './gotham-response.js'
import {explosionView} from './gotham-burst.js'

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
  const city=options.layout??hikari
  const spawn=options.spawn??city.spawn
  const [models,scenery,pedestrians,signal,helicopters]=await Promise.all([
    options.traffic==='empty'?[]:loadTrafficModels(city,options),
    city.county?import('./gotham-world.js').then(m=>m.loadCounty(city,options.spawn??city.spawn,options.full,options.ultra)):
    city.id==='gotham'?import('./gotham-scenery.js').then(m=>m.loadGotham(options.full)):cityScenery,
    city.id==='gotham'?import('./gotham-people.js').then(m=>m.loadPedestrians(options.full)):null,
    city.id==='gotham'?import('./gotham-signal.js').then(m=>m.loadSignal()).catch(error=>console.warn('Gotham signal could not load',error)):null,
    city.id==='gotham'?import('./gotham-helicopters.js').then(m=>m.loadHelicopters()).catch(error=>console.warn('Gotham helicopters could not load',error)):null
  ])
  return (scene,id,max)=>{
    const root=new T.Group()
    root.name=tourCourse(city.id).name
    scene.add(root)
    const ultra=!!options.ultra&&max
    const parked=models.map(m=>m.parking).filter(Boolean)
    const streets=scenery(root,max,scene,ultra,parked)
    const crowd=pedestrians?.(root,streets,max,city)
    const launch=city.id==='gotham'?{...spawn,groundY:spawn.y??city.locate(spawn.x,spawn.z,spawn.level).baseY}:spawn
    const projector=signal?.(streets.signalSite,root)
    const aircraft=helicopters?.(root,city,launch,streets.finish.streetLight)
    if(projector)streets.finish.signal=projector
    const tour=new CityTour(models.map(model=>model.spec),streets.props,options)
    if(city.id==='gotham')tour.incidents=new StreetIncidents(city,tour.specs,options.action,options.traffic)
    const puddles=ultra?streets.reflected:null
    const response=tour.incidents?.fleet&&emergencyLights(root,puddles,streets.finish.streetLight,tour.incidents,options.reducedMotion)
    const fire=tour.incidents?
      explosionView(root,puddles,streets.finish.streetLight,tour.incidents,options.reducedMotion):null
    tour.activity=crowd?.activity
    tour.guide=waypoints(city)
    const hud=cityHud(tour.guide,city)
    let landmarks=city===hikari
    const prior=scene.onBeforeRender
    let prepare,ambience,spray,blend=1,detail,economy,enhanced,wet=false
    scene.onBeforeRender=function(renderer,active,camera,target,...rest){
      // These two Hikari batches first appear after leaving the start.
      // Link and upload under the loading screen in the driving target's
      // colour space, even if the rear mirror renders first.
      if(landmarks&&(!target||target.isCityView)){
        landmarks=false
        for(const mesh of [streets.meshes.shrines,streets.meshes.fence]){
          renderer.compile(mesh,camera,scene)
          renderer.properties.get(mesh.material).currentProgram.getUniforms()
          renderer.initTexture(mesh.material.map)
        }
      }
      streets.daylight?.(renderer,camera,scene.userData.quality,enhanced&&!wet&&!scene.userData.night,tour.traffic.time)
      const hidden=streets.viewFor?.(camera)
      const exterior=camera.userData.exterior
      prepare?.(camera,tour.traffic,blend,detail,economy||exterior,scene.userData.night,enhanced&&wet&&!exterior,wet,hidden,enhanced)
      crowd?.prepare(renderer,camera,hidden)
      prior.call(this,renderer,active,camera,target,...rest)
    }
    return {...city,spawn:options.spawn??city.spawn,tour,ultra,mapDetail:max?'max':'performance',sunDirection:sunDirection(id),
      streets:streets.finish,lighting:streets.lighting??mapLighting(streets.meshes,[root]),
      shadowGround:streets.shadowGround,occluders:streets.occluders,reflected:streets.reflected,
      clipCamera:(car,eye)=>streets.props.clipCamera(car,eye),
      setWet:streets.setWet,economy:streets.economy,setRearLights:streets.setRearLights,
      updateCity(car,fraction,tier,low,graphics,dt=0){
        prepare??=trafficView(root,models,tour.traffic,streets.props,puddles,city,streets.finish?.streetLight,response)
        response?.update(tour.traffic.time,fraction)
        enhanced=ultra&&graphics==='max'&&!low&&(scene.userData.quality?.level??0)<3
        wet=!!car.wetness
        fire?.update(tour.traffic.time,car,enhanced&&wet)
        blend=fraction
        detail=tier
        economy=low
        const limit=low?0:enhanced?16:graphics==='max'?10:5
        if(wet&&limit&&models.length)spray??=trafficSpray(root,city)
        spray?.update(car,tour.traffic,fraction,dt,scene.userData.night,limit)
        streets.update(tour.traffic.time,car.x,car.z,tour.traffic,fraction,enhanced,car)
        streets.people?.update(tour.traffic.time,car,tour.traffic,scene.userData.night,enhanced,low)
        crowd?.update(tour.traffic.time,car,tour.traffic,enhanced,low)
        projector?.update(tour.traffic.time,car)
        aircraft?.update(tour.traffic.time,car,tour.incidents)
        if(city.county)return
        if(scene.fog&&city.night){
          const edge=Math.max(-car.x-522,car.x-735,-car.z-557,car.z-553)
          const open=Math.min(1,Math.max(0,edge/229))
          scene.fog.density=wet?.00338-open*.00125:.00251-open*.00104
        }else if(scene.fog){
          const coast=Math.max(0,Math.min(1,Math.max(-car.z-595,Math.abs(car.x)-510,car.z-536)/250))
          const clear=enhanced?.00345-.00178*coast:.0039-.00175*coast
          scene.fog.density=(wet?.0057-.0021*coast:clear)*(scene.userData.night?1.2:1)
        }
      },
      warmTraffic(draw){
        // Draw one instance of each make under the loading screen, using
        // the actual lights, render target, wheel rig and rain shaders.
        // No synthetic positions are written to the simulation.
        if(!prepare||!models.length)return
        // The zero-time setup step can't emit spray. Link its empty draw
        // here so the first moving car doesn't stall the driving camera.
        spray?.warm()
        prepare.warming=true
        fire?.warm(true)
        try{draw()}finally{
          fire?.warm(false)
          prepare.warming=false
        }
      },
      quietHorns(){ambience?.quiet()},
      updateCityAudio(sound,car,cockpit,horn){
        if(!sound.driving||!sound.ctx||!sound.driveMix)return ambience?.quiet()
        if(ambience&&ambience.ctx!==sound.ctx){ambience.dispose();ambience=null}
        ambience??=cityAudio(sound,streets.props)
        // The waterfront expressway already has its own tunnel mix.
        ambience.update(car,tour.traffic,cockpit,city===hikari?city.tunnelShade(car):0,horn,aircraft?.near)
      },
      updateHud(car,trip){hud(car,tour.traffic,trip)},
      dispose(){
        scene.onBeforeRender=prior
        ambience?.dispose()
        spray?.dispose()
        hud.dispose()
        prepare?.dispose()
        response?.dispose()
        fire?.dispose()
        crowd?.dispose()
        projector?.dispose()
        streets.dispose()
        release(root)
      }
    }
  }
}
