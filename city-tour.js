import {CityTraffic} from './city-traffic.js'
import {CityCruise} from './city-cruise.js'
import {noteImpact} from './city-rejoin.js'
import {applyContactDamage} from './vehicle-contact.js'
import {collide,hull,settle,speedAfterImpact,syncGround,vehicleHit} from './impact-physics.js'

// Once dislodged, a traffic car travels independently of its lane. Keep
// its braking and lateral tire drag on the ground until it comes to rest.
function coast(car,dt,wet){
  const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
  if(!car.overturned&&car.bottomY-car.groundY<.01){
    const skid=car.vx*c-car.vz*s
    const traction=wet?.7:1
    const friction=Math.max(0,1-4.9*traction*dt/Math.max(.01,car.speed))
    const scrub=Math.sign(skid)*Math.min(Math.abs(skid),3*traction*dt)
    car.vx=(car.vx-c*scrub)*friction
    car.vz=(car.vz+s*scrub)*friction
    car.yawRate*=Math.exp(-1.55*traction*dt)
    car.steering*=Math.exp(-4*dt)
  }
  car.x+=car.vx*dt
  car.z+=car.vz*dt
  car.yaw+=car.yawRate*dt
  speedAfterImpact(car)
  car.wheelAngle-=car.forwardSpeed*dt/car.spec.wheelRadius
}

export class CityTour {
  constructor(specs,props,options={}){
    this.specs=specs
    this.props=props
    this.options=options
    this.cruise=new CityCruise(options.layout)
  }
  reset(){
    this.traffic=new CityTraffic(this.specs,true,this.options.traffic,this.options.spawn,this.options.layout)
    this.cooldown=new WeakMap()
    this.props?.reset()
    this.guide?.reset()
    this.cruise.release()
  }
  obstacles(car,trial){
    for(let i=0;i<4;i++){
      const shape=hull(car)
      const hit=this.props?.contact(shape)??trial.track.wallContact(shape)
      if(!hit)break
      const {vx,vz}=car
      const result=collide(car,null,hit,this.props)
      if(car!==trial.car)noteImpact(car,result,this.traffic.time)
      if(car!==trial.car)continue
      if(result.closing>1)this.cruise.cancel()
      const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
      const dx=result.x-car.x,dz=result.z-car.z
      if(hit.object?.kind==='pylon'){
        if(result.breaks)trial.onContact?.(dx*c-dz*s,dx*s+dz*c,Math.hypot(vx,vz),'pylon',0)
        continue
      }
      if(result.closing<.2)continue
      const speed=Math.hypot(vx-car.vx,vz-car.vz)
      const material=hit.object?.kind==='tree'?'padding':result.breaks?'rail':'concrete'
      trial.impact(dx*c-dz*s,dx*s+dz*c,speed,material,result.slide,{
        nx:hit.nx*c-hit.nz*s,nz:hit.nx*s+hit.nz*c,slide:result.signedSlide,wall:true})
    }
  }
  step(dt,trial){
    const {car,track}=trial,{traffic}=this
    this.props?.step(dt)
    traffic.step(dt,car)
    for(const other of traffic.loose){
      coast(other,dt,car.wetness)
      traffic.recycle(other,car)
    }
    syncGround(car,track.locate(car.x,car.z,trial.road.index))
    for(const other of traffic.cars){
      const hit=vehicleHit(car,other)
      if(!hit)continue
      traffic.dislodge(other)
      const {vx,vz}=car
      const impact=collide(car,other,hit)
      if(impact.closing>1)this.cruise.cancel()
      noteImpact(other,impact,traffic.time)
      if(traffic.time<(this.cooldown.get(other)??0))continue
      if(applyContactDamage(trial,impact,vx,vz))this.cooldown.set(other,traffic.time+.35)
    }
    // Include newly dislodged cars in this very tick, so a line of
    // stationary cars can transmit a shunt through the entire queue.
    for(const a of traffic.loose){
      for(const b of traffic.cars){
        if(a===b||b.loose&&a.index>b.index)continue
        const hit=vehicleHit(a,b)
        if(!hit)continue
        traffic.dislodge(b)
        const impact=collide(a,b,hit)
        noteImpact(a,impact,traffic.time)
        noteImpact(b,impact,traffic.time)
      }
      this.obstacles(a,trial)
      settle(a,track.locate(a.x,a.z,track.trafficLevel?.(a)),dt)
    }
    this.obstacles(car,trial)
    settle(car,track.locate(car.x,car.z,trial.road.index),dt)
  }
}
