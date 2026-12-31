import {initialize,capture} from './city-traffic.js'
import {clamp} from './gotham-network.js'
import {chaseRoute,chasePoint,extendRoute} from './gotham-chase-route.js'
import {makeRoom,pose,RescueDispatch,safeEntry} from './gotham-dispatch.js'
import {broadside,rollTanker,rupture,ruptures,scatterTraffic} from './gotham-tanker.js'

const sq=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,(a.groundY??0)-(b.groundY??0))

// One moving scene, shared by the traffic simulation, pedestrians,
// helicopter, lights and audio. Everything runs on the vehicle clock.
export class StreetIncidents{
  constructor(layout,specs,mode='full',density='normal',random=Math.random){
    this.layout=layout
    this.random=random
    this.chaos=mode==='chaos'
    this.full=this.chaos||mode==='full'
    this.units=[]
    this.cues=[]
    this.blasts=[]
    this.contacts=[]
    this.rolling=new Map()
    this.interval=this.chaos?12:density==='rush'?32:density==='quiet'?71:46
    if(mode==='off'||density==='empty'||!specs.length)return
    const available=names=>names.map(id=>specs.find(s=>s.id===id)).filter(Boolean)
    this.suspects=available(['estate-car','s13','delivery-van','r35','family-minivan','gt3rs','raptor'])
    const marked=specs.find(s=>s.patrol)
    this.patrolCars=available([marked?.id??'family-sedan','suv','sti'])
    const fallback=specs.find(s=>!s.freight&&!s.service&&!s.patrol)
    if(!fallback)return
    if(!this.suspects.length)this.suspects.push(fallback)
    if(!this.patrolCars.length)this.patrolCars.push(fallback)
    // Reserve the maximum for each shell. The actual formation changes
    // on every dispatch without reallocating instance buffers in play.
    const services=this.full?specs.filter(s=>s.service):[]
    if(services.length)this.responders=new RescueDispatch(this,services)
    this.fleet=[...this.suspects,...this.patrolCars,...services]
  }
  capacity(spec){
    return this.fleet?.filter(item=>spec===item).length??0
  }
  reset(traffic){
    if(this.traffic){
      this.clear()
      if(this.responders)this.remove(this.responders.units)
    }
    this.traffic=traffic
    traffic.incidents=this
    this.cues.length=0
    this.blasts.length=0
    this.contacts.length=0
    this.rolling.clear()
    this.burned=new WeakSet()
    this.nextBlast=0
    this.crash=this.disturbance=this.shot=null
    this.serial=this.voiceAt=this.witnessAt=0
    this.previous=this.pending=null
    this.first=true
    this.attempts=0
    this.next=(this.chaos?2:7)+this.random()*6
    this.responders?.reset()
  }
  remove(units){
    const {cars,loose}=this.traffic
    for(const car of units){
      const i=cars.indexOf(car)
      if(i>=0)cars.splice(i,1)
      loose.delete(car)
    }
    units.length=0
  }
  clear(){
    this.remove(this.units)
    this.route=this.stop=this.flare=null
  }
  cue(kind,x,y,z,power,voice){
    const cue={kind,x,y,z,power,voice,time:this.traffic.time,id:++this.serial}
    this.cues.push(cue)
    if(this.cues.length>12)this.cues.shift()
    return cue
  }
  cry(pose,y,voice,power,witness=false){
    if(!this.full)return
    const {time}=this.traffic
    // A bystander must never mask the reaction to a direct hit.
    if(time<(witness?this.witnessAt:this.voiceAt))return
    if(!witness)this.voiceAt=time+.22
    this.witnessAt=Math.max(this.witnessAt,time+(witness?3.2:.46))
    this.cue(witness?'alarm':power>.51?'scream':'hurt',pose.x,y,pose.z,power,voice)
  }
  explode(x,y,z,power,fuel=false,tanker=null,hit=null){
    const {time}=this.traffic
    if(!this.full||!fuel&&time<this.nextBlast)return false
    this.nextBlast=time+(this.chaos?1.35:3.4)
    const blast=this.cue('blast',x,y,z,power)
    blast.fuel=fuel
    if(fuel&&Number.isFinite(tanker?.yaw)){
      blast.yaw=tanker.yaw
      const along=(hit.x-x)*Math.sin(blast.yaw)+(hit.z-z)*Math.cos(blast.yaw)
      blast.origin=clamp(along/3,-1,1)
    }
    blast.radius=14+power*18
    this.blasts.push(blast)
    if(this.blasts.length>4)this.blasts.shift()
    this.responders?.request('fire',blast)
    return true
  }
  ignite(car,hit,y){
    const {time}=this.traffic
    this.burned.add(car)
    let point={x:hit.x,y:y+1.8,z:hit.z}
    const power=1.56+clamp((hit.closing-20)/105,0,.32)
    if(Number.isFinite(car.x+car.z+car.yaw)){
      this.traffic.dislodge(car)
      point=rupture(car,hit,time,this.layout)
      scatterTraffic(car,point,this.traffic,this.layout,power)
    }
    this.explode(point.x,point.y,point.z,power,true,car,hit)
  }
  rollovers(dt,time){
    for(const [car,strike] of this.rolling){
      if(!car.loose||!car.body||car.wreck||!this.traffic.loose.has(car)||
        strike.landed==null&&time-strike.time>3){
        this.rolling.delete(car)
        continue
      }
      const ready=rollTanker(car,strike,time,dt)
      if(strike.landed===time){
        this.cue('collision',car.x,car.groundY+.32,car.z,1)
        this.contact(car.x,car.groundY+.23,car.z,1,car.vx,car.vz,car.speed)
      }
      if(!ready)continue
      this.rolling.delete(car)
      // Reproject the original hit onto the moving truck for the first seam.
      const {across,along,closing}=strike
      const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
      const x=car.x+c*across+s*along,z=car.z-s*across+c*along
      this.ignite(car,{x,z,closing},car.groundY)
    }
  }
  contact(x,y,z,power,vx,vz,slide){
    this.contacts.push({x,y,z,time:this.traffic.time,power,vx,vz,slide})
    if(this.contacts.length>6)this.contacts.shift()
  }
  impact(hit,y,object,a,b){
    const {time}=this.traffic
    if(hit.closing<.4||hit.closing<4&&!(hit.slide>8))return
    // Chaos schedules more incidents. It does not turn a hard collision
    // into an incendiary event. A second loaded tanker can rupture even
    // during the cooldown for unrelated street explosions.
    let ignited=false
    if(this.full&&hit.closing>=15){
      for(const car of [a,b]){
        if(!ruptures(car,hit)||this.burned.has(car)||this.rolling.has(car))continue
        const strike=broadside(car,car===a?b:a,hit,time)
        if(strike){
          if(strike.energy>=100){
            this.traffic.dislodge(car)
            car.recovery=null
            this.rolling.set(car,strike)
          }
          continue
        }
        this.ignite(car,hit,y)
        ignited=true
      }
    }
    if(!ignited&&!hit.breaks&&!this.contacts.some(p=>time-p.time<.19&&sq(p,hit)<9)){
      const power=clamp((hit.closing-4)/26)
      const vx=((a?.vx??0)+(b?.vx??0))*.5,vz=((a?.vz??0)+(b?.vz??0))*.5
      this.contact(hit.x,y+.49,hit.z,power,vx,vz,hit.slide??0)
      // The player's own bodywork already has a dedicated impact channel.
      if(a?.loose&&b?.loose&&hit.closing>5)this.cue('collision',hit.x,y+.49,hit.z,power)
    }
    if(hit.closing<8)return
    if(!hit.breaks)this.traffic.alertDrivers?.(hit.x,y,hit.z)
    if(hit.closing>13&&(!object||object.bolted))this.responders?.request('medic',{...hit,y,yaw:a?.yaw})
    if(time-this.crash?.time<.35)return
    if(object?.kind==='pylon'||object?.streetId&&!object.bolted&&!object.shards)return
    this.crash={x:hit.x,y:y+.6,z:hit.z,time,radius:Math.min(21,5+.62*hit.closing)}
  }
  warning(){
    const {time}=this.traffic
    const blast=this.blasts.at(-1)
    if(time-blast?.time<.9)return blast
    if(time-this.shot?.time<.65)return this.shot
    if(time-this.crash?.time<.65)return this.crash
    if(time-this.disturbance?.time<.55)return this.disturbance
  }
  dispatch(player){
    const {traffic,random}=this
    // Keep the same cast when a queue forces another approach.
    const plan=this.pending??=formation(this,player)
    const {members,stations}=plan
    const options=['turn','pass','peel','cross','away','approach']
    const style=this.attempts?options[(this.attempts-1)%options.length]:plan.style
    const route=chaseRoute(this.layout,player,style,random,{stations,lead:stations[0],inView:this.inView})
    this.next=traffic.time+.84+random()*1.1
    this.attempts++
    if(!route)return
    const speed=(route.deck?36:22.5)*plan.pace
    // Never materialise a unit in a queue, on top of the driver, or
    // around a bend that brings the start back beside the camera.
    const convoy=[]
    let index=0
    for(const c of traffic.cars){
      index=Math.max(index,c.index+1)
      // An existing queue can straddle the middle of a junction.
      // Approach from another side until it clears. Stopped parallel
      // traffic either side of the emergency lane can still yield.
      if(c.speed>1)continue
      for(const p of route.path){
        if(p.s>route.focus)break
        if(sq(c,p)>4.1**2||Math.abs(c.groundY-p.y)>2.4)continue
        if(c.path?.progress||Math.abs(Math.sin(c.yaw)*p.dx+Math.cos(c.yaw)*p.dz)<.83)return
      }
    }
    for(let i=0;i<members.length;i++){
      const spec=members[i]
      const car={index:index+i,spec,response:i?'police':'suspect',unit:i,signal:0,
        paint:plan.paint,s:stations[i],speed,cruise:speed,steering:0,point:{}}
      initialize(car)
      pose(car,route,0)
      car.speed=Math.min(speed,car.point.limit)
      pose(car,route,0)
      if(!safeEntry(car,player,traffic,route))return
      capture(car)
      convoy.push(car)
    }
    this.previous={...plan,style:route.style}
    this.pending=null
    this.route=route
    this.attempts=0
    this.units.push(...convoy)
    traffic.cars.push(...convoy)
    this.start=this.think=traffic.time
    this.diversions=this.full?(this.chaos?2:this.first||random()<.49?1:0):0
    this.dropAt=traffic.time+1.2
    this.first=false
  }
  step(dt,player){
    const {traffic,units,route,random}=this
    const {time}=traffic
    while(this.blasts.length&&time-this.blasts[0].time>4.6)this.blasts.shift()
    while(this.contacts.length&&time-this.contacts[0].time>1.85)this.contacts.shift()
    if(this.rolling.size)this.rollovers(dt,time)
    if(!this.fleet)return
    this.responders?.step(dt,player)
    if(this.flare&&time>=this.flare.end){
      const {x,y,z}=this.flare
      this.explode(x,y,z,this.chaos?1.06:.83)
      this.flare=null
    }
    if(!route){
      if(time>=this.next)this.dispatch(player)
      return
    }
    const age=time-this.start
    const suspect=units[0]
    if(time>=this.think){
      this.think=time+.1
      if(age>5&&units.every(c=>{
        const distance=sq(c,player)
        if(distance>438**2&&time-(c.seenAt??this.start)>1&&
            (c.s>route.focus||c.loose||age>40))return true
        // A shunt can leave a cruiser behind. Keep the wreck in
        // view until the driver passes it or looks away for a while.
        return age>27&&c.speed<.5&&time-(c.stopped??time)>4&&time-(c.seenAt??this.start)>5&&
          distance>(age>44?42:144)**2
      })){
        this.clear()
        this.next=time+this.interval*(.69+random()*.78)
        return
      }
      extendRoute(this.layout,route,suspect)
      makeRoom(traffic,units,route,player)
    }
    // A collision releases the suspect into the rigid-body simulation.
    // Follow the actual stopping spot, even when it is outside the lane.
    // The rear units continue to respect the officer ahead of them.
    if(suspect.loose){
      const stop=this.stop??={at:suspect.s,point:{},time}
      if((stop.x!==suspect.x||stop.z!==suspect.z)&&time>=stop.time){
        stop.x=suspect.x
        stop.z=suspect.z
        stop.time=time+.05
        const p=chasePoint(route,stop.at,stop.point)
        const slide=(suspect.x-p.x)*p.dx+(suspect.z-p.z)*p.dz
        stop.at=clamp(stop.at+clamp(slide,-5,5),0,route.length)
      }
    }
    let leader
    for(const car of units){
      if(!car.loose){
        const hold=Math.min(car.hold??Infinity,this.stop?this.stop.at-7.6:Infinity)
        const burst=car.unit?1.09:1+this.previous.burst*clamp((car.s-route.focus+7)/34)
        let target=Math.min(car.cruise*burst,car.point.limit,Math.sqrt(18*Math.max(0,hold-car.s)))
        const end=route.length-car.s
        if(leader){
          const gap=leader.s-car.s
          target=Math.min(target,Math.max(0,leader.speed+(gap-7-leader.speed*.61)*.7),
            Math.sqrt(leader.speed**2+15*Math.max(0,gap-7)))
        }
        const speed=car.speed
        const brake=this.stop?clamp(speed*speed/Math.max(.1,2*(hold-car.s)),12,17):10
        car.speed=Math.max(0,speed+clamp(target-speed,-dt*brake,dt*4.3))
        if(this.stop&&car.s>=hold-.03&&car.speed<.9)car.speed=0
        car.braking=car.speed<speed-.3*dt||car.speed<.3
        car.s+=Math.min(end,car.speed*dt)
        pose(car,route,dt)
        leader=car
      }
      if(car.speed<1)car.stopped??=time
      else car.stopped=null
      if(car.unit){
        const fade=car.loose?time-car.struckAt:time-(car.stopped??time)
        car.siren=clamp(1-age/95)*clamp(1-fade/3)*clamp(age*2)
      }
    }
    if(this.diversions&&!suspect.loose&&suspect.speed>10&&time>=this.dropAt&&time>=this.nextBlast&&
        range(player,suspect)<(this.chaos?76:52)){
      // Leave a burning charge on the actual road behind the getaway.
      // It keeps its momentum briefly, even if the car hits something.
      const from=chasePoint(route,suspect.s-suspect.spec.length*.5)
      const end=chasePoint(route,suspect.s+suspect.speed*.24)
      this.flare={from,x:end.x,y:end.y+.14,z:end.z,time,end:time+.64}
      this.dropAt=time+3.1
      this.diversions--
    }
  }
}

function formation(events,player){
  const {random,previous,suspects,patrolCars}=events
  const styles=['cross','away','turn','peel','pass']
  let style=styles[Math.floor(random()*styles.length)]
  if(previous?.style===style)style=styles[(styles.indexOf(style)+2)%styles.length]
  let suspect=suspects[Math.floor(random()*suspects.length)]
  if(previous?.members[0]===suspect)suspect=suspects[(suspects.indexOf(suspect)+1)%suspects.length]
  const cars=patrolCars.slice()
  let count=Math.min(cars.length,1+Math.floor(random()*3)+(events.chaos?1:0))
  if(count===previous?.members.length-1)count=count%cars.length+1
  const members=[suspect]
  while(members.length<=count){
    const n=Math.floor(random()*cars.length)
    members.push(cars.splice(members.length===1&&cars[0].patrol?0:n,1)[0])
  }
  const heavy=['delivery-van','family-minivan','raptor'].includes(suspect.id)
  const pace=(heavy?.91:1.04)+random()*.13
  const stations=[0]
  const gap=(player.level>0?31:20)*pace
  for(let i=count;i>0;i--)stations.unshift(stations[0]+gap*(.84+.3*random()))
  return {style,members,stations,pace,burst:(heavy?.04:.12)*random(),paint:Math.floor(7*random())}
}
