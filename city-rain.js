import {tireSpray} from './monaco-spray.js'
import {waveField} from './city-optics.js'
import {trafficFootprint} from './city-wheels.js'

// Sample a moving vehicle in the same frame as its rendered wheels. Keep
// the source identity across changes in distance order and mirror renders.
export function trafficSpray(root,layout){
  const night={value:false},grit=waveField(96)
  const spray=tireSpray(root,grit,false,layout.id,{night,shelter:layout.tunnelShade})
  const poses=new WeakMap(),footprints=new Map()
  const closest=[],ranges=new Float32Array(16)
  const ride={road:{},contacts:[],normal:[1,1,1,1]}
  let count=0,blend=1,trip
  const sample=(a,b)=>a+(b-a)*blend
  const passing={forEachSolid(emit){
    for(let i=0;i<count;i++){
      const car=closest[i],{spec}=car
      let pose=poses.get(car)
      if(!pose){pose={};poses.set(car,pose)}
      pose.x=sample(car.prevX,car.x)
      pose.z=sample(car.prevZ,car.z)
      pose.yaw=sample(car.prevYaw,car.yaw)
      pose.speed=car.speed
      pose.vx=car.vx
      pose.vz=car.vz
      pose.braking=car.braking
      if(!footprints.has(spec))footprints.set(spec,trafficFootprint(spec))
      ride.centers=footprints.get(spec)
      ride.road.baseY=sample(car.prevGroundY,car.groundY)
      ride.road.nx=Math.cos(pose.yaw)
      ride.road.nz=-Math.sin(pose.yaw)
      ride.road.grade=Math.tan(car.groundPitch)
      emit(pose,ride)
    }
  }}
  return {
    warm:spray.warm,
    update(player,traffic,fraction,dt,dark,limit){
      if(trip!==traffic||!limit||!player.wetness){
        spray.clear()
        trip=traffic
        closest.length=0
        if(!limit||!player.wetness)return
      }
      night.value=!!dark
      blend=fraction
      count=0
      for(const car of traffic.cars){
        const d=(car.x-player.x)**2+(car.z-player.z)**2
        if(d>90**2||count===limit&&d>=ranges[limit-1]||car.speed<2.5||
          car.overturned||car.lift>.06||Math.abs(Math.sin(car.roll))>.35)continue
        let i=Math.min(count,limit-1)
        while(i>0&&d<ranges[i-1]){
          closest[i]=closest[i-1]
          ranges[i]=ranges[i-1]
          i--
        }
        closest[i]=car
        ranges[i]=d
        if(count<limit)count++
      }
      spray.update(player,dt,passing)
    },
    dispose(){
      spray.dispose()
      grit.dispose()
    }
  }
}
