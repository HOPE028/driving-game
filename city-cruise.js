import {city} from './city-layout.js'
import {decks} from './city-routes.js'
import {nextLight,yieldAhead} from './city-signals.js'

const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))
const routes=new Map(decks.map(d=>[d.name,d]))

// Approach a stop on a constant deceleration curve, then ease down to
// walking pace for the last few metres. Speeds in the simulation are m/s.
function approach(space,speed,rate){
  const ease=.65*rate
  return Math.min(speed+space*.72,Math.sqrt((speed+ease)**2+2*rate*Math.max(0,space))-ease)
}

function openRoad(car,road,layout){
  if(road.surface!=='asphalt')return 3.3
  if(!road.name)return 38/3.6
  // Maple Pass and its summit circle share a name. The slow limit
  // belongs to the circle itself, even when entering from the far end.
  if(road.roundabout)return 7.5
  let speed=road.halfWidth>=9?80/3.6:54/3.6
  const deck=routes.get(road.name)
  if(deck&&layout===city){
    const forward=road.nx*Math.cos(car.yaw)-road.nz*Math.sin(car.yaw)>0
    const left=forward?deck.length-road.s:road.s
    speed=Math.min(speed,approach(left,(forward?deck.end:deck.start).h?7.5:38/3.6,2.2))
  }
  // On a bend throttle back rather than trying to correct the steering.
  if(Math.abs(car.yawRate)>.015&&car.speed>3){
    speed=Math.min(speed,Math.sqrt((car.wetness?2.8:3.5)*car.speed/Math.abs(car.yawRate)))
  }
  return speed
}

// Only follow cars in front of our own bumper, at our own road level.
// On curves measure sideways separation from the projected arc. Ignore
// oncoming traffic in the next lane and vehicles already clearing our path.
function trafficPace(car,road,cars,pace,rate){
  const sin=-Math.sin(car.yaw),cos=-Math.cos(car.yaw)
  const curve=clamp(car.yawRate/Math.max(car.speed,5),-.15,.15)
  const reach=Math.max(28,car.speed*4+18)
  for(const other of cars){
    const x=other.x-car.x,z=other.z-car.z
    if(Math.abs(x)>reach||Math.abs(z)>reach)continue
    const d=x*sin+z*cos
    if(d<=0||d>reach||Math.abs(road.baseY-other.groundY)>4+Math.abs(road.grade)*d)continue
    const angle=other.yaw-car.yaw
    const along=Math.abs(Math.cos(angle)),across=Math.abs(Math.sin(angle))
    const width=(car.spec.width+other.spec.width*along+other.spec.length*across)*.5
    const lateral=z*sin-x*cos
    const offset=d*clamp(curve*d/2,-.45,.45)
    const margin=other.speed<.2||along<.95?.09:.38
    if(Math.abs(lateral+offset)>width+margin)continue
    const gap=d-(car.spec.length+other.spec.length*along+other.spec.width*across)*.5
    const lead=Math.max(0,other.vx*sin+other.vz*cos)
    const safe=approach(gap-3-.91*lead,lead,rate)
    pace=Math.min(pace,Math.max(0,safe))
  }
  return pace
}

// An extra accelerator for relaxed drives. Nothing is latched on. Feed
// pedals to the existing drivetrain at its fixed timestep and leave all
// steering, gearing, tire grip and collision response with the driver.
export class CityCruise {
  constructor(layout=city){
    this.layout=layout
    this.release()
  }
  release(){
    this.held=this.blocked=this.active=false
    this.throttle=this.trim=0
    this.next=-1
    this.reason=''
  }
  cancel(){
    if(this.held){
      this.active=false
      this.blocked=true
    }
  }
  pace(car,road,traffic){
    const rate=car.wetness?2.25:2.65
    let goal=openRoad(car,road,this.layout)
    this.reason='Cruise'
    const light=nextLight(car,traffic.time,this.layout)
    const mark=yieldAhead(car,this.layout,road)
    if(mark)goal=Math.min(goal,approach(mark.distance,6.4,rate))
    if(light&&(!light.green||light.amber&&light.metres>car.speed*car.speed/9+1)){
      const stop=approach(light.metres-2.3,0,rate)
      if(stop<goal){this.reason='Signal';goal=Math.max(0,stop)}
    }
    const safe=trafficPace(car,road,traffic.cars,goal,rate)
    if(safe<goal)this.reason='Traffic'
    return safe
  }
  pedals(input,car,road,traffic,dt){
    if(!input.cruise){
      if(this.held)this.release()
      return input
    }
    this.held=true
    if(input.brake||input.handbrake||car.gear<0||car.parts?.disabled||car.overturned||
      car.rocketBurn||car.rocketSpool||car.forwardSpeed< -1||car.drifting)this.cancel()
    if(input.throttle||this.blocked){
      this.active=false
      this.next=-1
      this.throttle=this.trim=0
      return input
    }
    if(!this.active)this.command=car.speed
    this.active=true
    if(traffic.time>=this.next){
      this.goal=this.pace(car,road,traffic)
      this.next=traffic.time+.045
    }
    const v=car.speed
    this.command=Math.min(this.goal,Math.min(this.command,v+1.5)+(car.wetness?2.05:2.45)*dt)
    const error=this.command-v
    const stop=this.goal<.15
    if(stop||Math.abs(error)>2)this.trim=0
    else this.trim=clamp(this.trim+error*dt*.16,-.13,.25)
    const demand=.1+error*.165+this.trim
    const brake=stop?clamp(.12+v*.12,.12,.88):clamp(-demand-.07,0,.85)
    this.throttle=brake?0:Math.min(this.throttle+1.3*dt,clamp(demand,0,.41))
    // The foot brake alone requests reverse at rest in this game.
    // Use the parking brake to hold a queue, then let it off on green.
    const handbrake=brake&&v<.45?.21:0
    return {...input,throttle:this.throttle,brake,handbrake}
  }
}
