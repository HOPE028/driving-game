import {CountyTraffic} from './gotham-traffic.js'
import {CityTraffic} from './city-traffic.js'
import {CityCruise} from './city-cruise.js'
import {BarrierDamage} from './gotham-barriers.js'
import {stepWreck} from './gotham-tanker.js'
import {noteImpact} from './city-rejoin.js'
import {applyContactDamage} from './vehicle-contact.js'
import {collide,hull,settle,speedAfterImpact,syncGround,vehicleHit} from './impact-physics.js'

// Traffic exteriors face -Z. Convert the actual contact and the change
// in velocity into that car's frame, including friction from a sideswipe.
// Store two separate dents per vehicle. A graze along the same panel
// neither stacks dozens of points nor makes a deeper fold spring back.
function dentTraffic(car,hit,vx,vz){
  const u=car.vx-vx,v=car.vz-vz,speed=Math.hypot(u,v)
  if(!(speed>1.75))return
  const energy=Math.min(1,(speed-1.75)/21)
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  const dx=hit.x-car.x,dz=hit.z-car.z
  const limit=(n,size)=>Math.min(.5*size,Math.max(-.5*size,n))
  const x=limit(dx*c-dz*s,car.spec.width),z=limit(dx*s+dz*c,car.spec.length)
  const nx=(u*c-v*s)/speed,nz=(v*c+u*s)/speed
  if(!Number.isFinite(x+z)||x*nx+z*nz>=0)return
  const blows=car.dents??[]
  const near=blows.find(p=>(p.x-x)**2+(p.z-z)**2<.69)
  if(near?near.energy>=energy:blows.length===2&&blows[1].energy>=energy)return
  const next=near?blows.filter(p=>p!==near):blows.slice(0,1)
  const point={x,z,nx:nx*energy,nz:nz*energy,energy}
  if(next.length&&next[0].energy>energy)next.push(point)
  else next.unshift(point)
  car.dents=next
  return speed
}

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
    this.civilian=specs.filter(s=>!s.service&&!s.patrol)
    this.props=props
    this.options=options
    this.barriers=props?.barriers??(options.layout?.id==='gotham'?new BarrierDamage():null)
    this.cruise=new CityCruise(options.layout)
  }
  reset(){
    const {traffic,spawn,layout}=this.options
    this.traffic=layout?.county?new CountyTraffic(this.civilian,traffic,spawn,layout):
      new CityTraffic(this.civilian,true,traffic,spawn,layout)
    this.incidents?.reset(this.traffic)
    this.cooldown=new WeakMap()
    this.barriers?.reset()
    this.props?.reset()
    this.activity?.reset()
    this.guide?.reset()
    this.cruise.release()
  }
  clearDents(){
    for(const car of this.traffic.cars)car.dents=car.nextBurst=undefined
  }
  trafficImpact(trial,car,hit,vx,vz){
    const {time}=this.traffic
    noteImpact(car,hit,time)
    if(!trial.damageEnabled||car.wreck)return
    const speed=dentTraffic(car,hit,vx,vz)
    if(!(speed>5)||time<(car.nextBurst??0))return
    car.nextBurst=time+.22
    this.props?.debris?.burst?.('car',hit.x,car.bottomY+.49,hit.z,(car.vx-vx)/speed,
      (car.vz-vz)/speed,speed,false,null,trial.track.trafficLevel?.(car)??0)
  }
  obstacles(car,trial){
    for(let i=0;i<4;i++){
      const shape=hull(car)
      const hit=this.props?.contact(shape)??trial.track.wallContact(shape,this.barriers)
      if(!hit)break
      const {vx,vz}=car
      const breach=hit.panel&&car===trial.car&&this.barriers?.strike(hit.panel,hit,car,this.traffic.time)
      const result=breach||collide(car,null,hit,this.props)
      if(breach){
        const {x,z,nx,nz,closing}=breach
        const debris=this.props?.debris
        debris?.burst?.('rail',x,car.groundY+.7,z,nx,nz,closing,false,null,trial.road.index)
        debris?.burst?.('barrier',x,car.groundY+.45,z,nx,nz,closing,false,null,trial.road.index)
      }
      this.incidents?.impact(result,car.groundY,hit.object,car)
      if(car!==trial.car)this.trafficImpact(trial,car,result,vx,vz)
      if(car!==trial.car)continue
      if(result.closing>1)this.cruise.cancel()
      const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
      const dx=result.x-car.x,dz=result.z-car.z
      if(hit.object?.kind==='pylon'||hit.object?.streetId&&!hit.object.bolted){
        const speed=hit.object.kind==='pylon'?Math.hypot(vx,vz):result.closing
        if(result.breaks)trial.onContact?.(dx*c-dz*s,dx*s+dz*c,speed,hit.object.kind,0)
        continue
      }
      if(result.closing<.2)continue
      // The shear is loud even when a heavy car loses little speed.
      const speed=breach&&!breach.adjacent?Math.max(breach.loss,Math.min(24,.42*breach.closing)):
        Math.hypot(vx-car.vx,vz-car.vz)
      const material=hit.object?.kind==='tree'||hit.object?.kind==='trunk'?'padding':result.breaks?'rail':'concrete'
      trial.impact(dx*c-dz*s,dx*s+dz*c,speed,material,result.slide,{
        nx:hit.nx*c-hit.nz*s,nz:hit.nx*s+hit.nz*c,slide:result.signedSlide??0,wall:true})
    }
  }
  checkConvoy(units){
    for(const unit of units){
      if(unit.loose)continue
      for(const other of this.traffic.cars){
        if(other===unit||other.loose||!vehicleHit(unit,other))continue
        this.traffic.dislodge(unit)
        break
      }
    }
  }
  step(dt,trial,horn=false){
    const {car,track}=trial,{traffic}=this
    this.props?.step(dt)
    traffic.step(dt,car)
    this.incidents?.step(dt,car)
    for(const other of traffic.loose){
      coast(other,dt,car.wetness)
      if(other.wreck)stepWreck(other,dt,track,this.props?.debris)
      if(!other.response)traffic.recycle(other,car)
    }
    if(!trial.water){
      const gap=this.barriers?.departure(car,trial.road)
      if(gap){
        trial.water=track.bay.plunge(trial,gap)
        return
      }
      syncGround(car,track.locate(car.x,car.z,trial.road.index))
    }
    this.activity?.step(dt,car,traffic,horn)
    // An interrupted pursuit hands both cars to the same rigid-body
    // solver as a player collision. Neither snaps back to its route.
    if(this.incidents?.units.length)this.checkConvoy(this.incidents.units)
    if(this.incidents?.responders?.units.length)this.checkConvoy(this.incidents.responders.units)
    const {cars}=traffic
    if(!trial.water)for(let i=0;i<cars.length;i++){
      const other=cars[i]
      const hit=vehicleHit(car,other)
      if(!hit)continue
      traffic.dislodge(other)
      const {vx,vz}=car
      const ox=other.vx,oz=other.vz
      const impact=collide(car,other,hit)
      this.incidents?.impact(impact,car.groundY,null,car,other)
      if(impact.closing>1)this.cruise.cancel()
      this.trafficImpact(trial,other,impact,ox,oz)
      if(traffic.time<(this.cooldown.get(other)??0))continue
      if(applyContactDamage(trial,impact,vx,vz))this.cooldown.set(other,traffic.time+.35)
    }
    // Include newly dislodged cars in this very tick, so a line of
    // stationary cars can transmit a shunt through the entire queue.
    for(const a of traffic.loose){
      for(let i=0;i<cars.length;i++){
        const b=cars[i]
        if(a===b||b.loose&&a.index>b.index)continue
        const hit=vehicleHit(a,b)
        if(!hit)continue
        traffic.dislodge(b)
        const ax=a.vx,az=a.vz,bx=b.vx,bz=b.vz
        const impact=collide(a,b,hit)
        this.incidents?.impact(impact,a.groundY,null,a,b)
        this.trafficImpact(trial,a,impact,ax,az)
        this.trafficImpact(trial,b,impact,bx,bz)
      }
      this.obstacles(a,trial)
      settle(a,track.locate(a.x,a.z,track.trafficLevel?.(a)),dt)
    }
    if(trial.water)return
    this.obstacles(car,trial)
    settle(car,track.locate(car.x,car.z,trial.road.index),dt)
  }
}
