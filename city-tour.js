import {CityTraffic} from './city-traffic.js'
import {applyContactDamage,resolveContact} from './vehicle-contact.js'

// Ambient drivers follow their lanes. Resolve the player's impulse against
// the other car's real mass and footprint, then keep it stopped on its path.
export class CityTour {
  constructor(specs){
    this.specs=specs
  }
  reset(){
    this.traffic=new CityTraffic(this.specs)
    this.cooldown=new WeakMap()
  }
  step(dt,trial){
    const {car}=trial,{traffic}=this
    traffic.step(dt,car)
    for(const other of traffic.cars){
      if(Math.abs(car.x-other.x)>7||Math.abs(car.z-other.z)>7)continue
      const {vx,vz}=car
      const hit=resolveContact(car,{x:other.x,z:other.z,yaw:other.yaw,
        vx:other.vx,vz:other.vz,yawRate:other.yawRate,spec:other.spec})
      if(!hit)continue
      traffic.stop(other)
      if(traffic.time<(this.cooldown.get(other)??0))continue
      if(applyContactDamage(trial,hit,vx,vz))this.cooldown.set(other,traffic.time+.4)
    }
  }
}
