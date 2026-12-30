import {strideAt} from './city-sidewalks.js'
import {crowdView} from './gotham-crowd.js'
import {loadCharacters} from './gotham-characters.js'
import {streetActivity} from './gotham-walking.js'

export async function loadPedestrians(detailed=true){
  const characters=await loadCharacters(detailed)
  if(!characters.length)return null
  return (root,streets,max,city)=>{
    const {reflected,props,sidewalks,finish}=streets
    const view=crowdView(root,reflected,characters,finish.streetLight,max)
    const activity=streetActivity(sidewalks,props,sidewalks.height??city.heightNear,view.actor)
    const pose={}
    return {
      activity,
      prepare(renderer,camera,hidden){view.prepare(renderer,camera,props,hidden)},
      update(time,car,traffic,enhanced,low){
        const {x,z}=car,rain=!!car.wetness
        const radius=low?67:enhanced?185:max?138:95
        const density=low?.42:enhanced?1:max?.89:.64
        for(const p of sidewalks.people??sidewalks.nearby(x,z,radius)){
          if(p.fall||Math.abs(p.x-x)>radius+12||Math.abs(p.z-z)>radius+12)continue
          const at=p.pose??strideAt(p,time-(p.delay??0),pose)
          const d=(at.x-x)**2+(at.z-z)**2
          if(d>radius*radius||p.rank>density&&d>53**2)continue
          if(!p.pose)at.y=sidewalks.height&&d<69**2?sidewalks.height(at.x,at.z):p.y
          view.add(p,at,time,d,rain,low)
        }
        for(const p of activity.fallen){
          const pos=p.fall.points[0],d=(pos.x-x)**2+(pos.z-z)**2
          if(d<=radius*radius)view.add(p,p.pose,time,d,rain,low,p.fall)
        }
        view.finish(car,rain&&max&&!low)
      },
      dispose(){activity.reset();view.dispose()}
    }
  }
}
