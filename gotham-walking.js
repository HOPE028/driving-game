import {strideAt,stepAside,react} from './city-sidewalks.js'
import {advanceFall,fallFrom,pedestrianHit} from './gotham-falls.js'
import {StreetCrimes} from './gotham-crimes.js'

const sq=(x,z)=>x*x+z*z

function clear(p){
  p.fall=p.move=p.look=p.facing=p.pose=p.watch=p.glance=p.alarm=p.heard=null
  p.crime=null
  p.hooded=false
  p.delay=p.offsetX=p.offsetZ=p.steps=0
}

// A shot or crash reaches people at different times. Stay on the
// pavement and use the same swept clearance check as an evasive step.
function takeCover(p,pose,incidents,time,props,actor,source){
  if(source&&p.heard!==source){
    p.heard=source
    const dx=pose.x-source.x,dz=pose.z-source.z
    const d=Math.hypot(dx,dz)
    if(!p.alarm&&d<(source.radius??42)&&Math.abs(source.y-p.y)<3.4&&!props.hidesCar?.(
      {x:pose.x,y:p.y+1.42,z:pose.z},source,d)){
      const start=source.time+d/343+.076+p.coat*.32
      p.alarm={source,start,until:start+1.48+p.style*1.76}
    }
  }
  const alarm=p.alarm
  if(!alarm||time<alarm.start)return
  if(time>=alarm.until){p.alarm=null;return}
  if(alarm.acted)return
  alarm.acted=true
  p.glance=null
  const {x,z}=alarm.source
  p.look={x,z,until:alarm.until}
  const along=(pose.x-x)*p.dx+(pose.z-z)*p.dz
  const distance=(along<0?-1:1)*(.69+1.43*p.style)
  const u=p.dx*distance,v=p.dz*distance
  let blocked=false
  props.query(pose.x+Math.min(0,u)-.33,pose.z+Math.min(0,v)-.33,
    pose.x+Math.max(0,u)+.33,pose.z+Math.max(0,v)+.33,()=>{blocked=true})
  if(!blocked&&!p.move&&!p.partner&&p.span>4&&
      Math.hypot(pose.x+u-p.x,pose.z+v-p.z)<p.span*.5)p.move={x:u,z:v,until:alarm.until}
  const gunfire=alarm.source.kind==='shot'
  if(gunfire||alarm.source.radius>15&&p.style>.69)
    incidents.cry(pose,p.y+1.35,actor(p).id,gunfire?.65:.38,true)
}

// Notice a short horn even when audio is muted. The angle is relative
// to the walk at the time of the sound. Keep walking and release the
// glance before responding again, even if the driver leans on the horn.
function listen(p,pose,car,time,props){
  const dx=car.x-pose.x,dz=car.z-pose.z
  const d=Math.hypot(dx,dz)
  if(d>16+12*p.style||Math.abs((car.groundY??0)-p.y)>2.5)return
  if(props.hidesCar?.({x:pose.x,y:p.y+1.5,z:pose.z},{x:car.x,y:(car.groundY??0)+1,z:car.z},d))return
  const angle=Math.atan2(dx*pose.dz-dz*pose.dx,dx*pose.dx+dz*pose.dz)
  const start=time+(p.role==='phone'?.32:.1)+.22*p.coat
  p.glance={angle:Math.max(-1.04,Math.min(1.04,angle)),start,until:start+.91+.67*p.style}
}

// Turn toward a nearby collision after a short reaction time. A falling
// person can travel along the footpath, so track the moving torso and
// give people in its path the same obstruction checks as a passing car.
function notice(p,pose,time,fallen,props){
  for(const {fall} of fallen){
    if(fall.asleep||fall.age>1.8||p.watch)continue
    const q=fall.points[0]
    if(Math.abs(p.y-fall.ground)>1.6||sq(q.x-pose.x,q.z-pose.z)>9**2)continue
    p.watch={fall,start:time+.105+.18*p.style,until:time+2.55+1.7*p.coat}
  }
  const watch=p.watch
  if(!watch||time<watch.start)return
  if(time>watch.until){p.watch=null;return}
  const {fall,until}=watch
  const {x,z}=fall.points[0],v=fall.velocity[0]
  if(!fall.asleep&&(!p.move||p.move.until<=time)&&v.x*v.x+v.z*v.z>3){
    stepAside(p,pose,{x,z,vx:v.x,vz:v.z,groundY:fall.ground,yaw:Math.atan2(-v.x,-v.z),
      spec:{width:.75,length:1.4}},props,time)
  }
  p.look={x,z,until}
}

// Only the simulation clock advances reactions or contacts. A candidate
// refresh has a generous margin for both traffic speed and path length.
// Slow approaches give people time to move. A late swerve can still
// reach them before they have cleared the bonnet.
export function streetActivity(sidewalks,props,terrain,actor){
  const near=[],vehicles=[],fallen=new Set()
  const crimes=new StreetCrimes()
  let next=0,lastX=Infinity,lastZ=Infinity,sounding=false
  function reset(){
    crimes.reset()
    for(const p of near)clear(p)
    for(const p of fallen)clear(p)
    near.length=vehicles.length=next=0
    sounding=false
    fallen.clear()
  }
  function refresh(car,traffic){
    const {x,z}=car
    lastX=x;lastZ=z
    next=traffic.time+.12
    for(const p of near)if(!p.fall&&sq(p.x-x,p.z-z)>52**2)clear(p)
    near.length=vehicles.length=0
    for(const p of sidewalks.people??sidewalks.nearby(x,z,52)){
      if(sq(p.x-x,p.z-z)<=52**2)near.push(p)
    }
    vehicles.push(car)
    for(const other of traffic.cars){
      if(sq(other.x-x,other.z-z)<78**2)vehicles.push(other)
    }
  }
  function step(dt,car,traffic,horn=false){
    const {time,incidents}=traffic
    const refreshGround=time>=next||sq(car.x-lastX,car.z-lastZ)>8**2
    if(refreshGround)refresh(car,traffic)
    const honked=horn&&!sounding
    sounding=horn
    crimes.step(time,near,car,props,terrain,actor,incidents,honked)
    const warning=incidents?.warning()
    for(const p of near){
      if(p.fall)continue
      if(p.look?.until>time)p.delay=(p.delay??0)+dt
      const pose=strideAt(p,time-(p.delay??0),p.pose??={})
      if(refreshGround&&sidewalks.height)p.y=terrain(pose.x,pose.z)
      if(incidents&&(p.alarm||warning))takeCover(p,pose,incidents,time,props,actor,warning)
      for(const other of vehicles){
        if(other!==car&&!other.loose&&!other.response)continue
        const radius=p.role==='phone'?5.1:5.7+3.1*p.style
        if(sq(other.x-pose.x,other.z-pose.z)<radius*radius)stepAside(p,pose,other,props,time)
      }
      if(fallen.size||p.watch){
        notice(p,pose,time,fallen,props)
        if(p.watch&&!p.watch.called&&time>p.watch.start+.42){
          p.watch.called=true
          incidents?.cry(pose,p.y+1.35,actor(p).id,.55,true)
        }
      }
      if(p.move||p.look||p.facing!=null)react(p,pose,time,dt)
      if(p.glance&&(p.glance.until<time||pose.moving||p.watch))p.glance=null
      if(honked&&!p.glance&&!pose.moving&&!p.watch)listen(p,pose,car,time,props)
      if(p.move&&sidewalks.height)p.y=terrain(pose.x,pose.z)
      for(const other of vehicles){
        const hit=pedestrianHit(p,pose,other,dt)
        if(!hit)continue
        const character=actor(p)
        p.fall=fallFrom(p,pose,character,time,!!car.wetness,hit)
        const force=Math.min(1,(hit.lift-.86)/3.74)
        incidents?.cry(pose,p.y+1.35,character.id,force)
        if(force>.25)incidents?.responders?.request('medic',{x:pose.x,z:pose.z,y:p.y,yaw:other.yaw})
        if(force>.51)p.fall.voice=character.id
        fallen.add(p)
        break
      }
    }
    for(const p of fallen){
      const center=p.fall.points[0]
      // Keep the real pose until the driver has left the whole block.
      // Recycling only happens beyond the longest pedestrian view.
      if(sq(center.x-car.x,center.z-car.z)>211**2&&sq(p.x-car.x,p.z-car.z)>211**2){
        clear(p)
        fallen.delete(p)
      }else{
        const {fall}=p
        advanceFall(fall,dt,terrain,props,vehicles)
        if(fall.voice&&fall.age>.86&&center.y-fall.ground<.4){
          incidents?.cry(center,center.y,fall.voice,.34)
          fall.voice=null
        }
      }
    }
  }
  return {reset,step,fallen,crimes}
}
