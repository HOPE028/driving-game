import {Euler,Quaternion,Vector3} from './vendor/three.core.min.js'
import {setImpactPose,speedAfterImpact} from './impact-physics.js'

// The band positions, release points and metal panels are shared by the
// intact truck, the ruptured shell and the simulation. +Z faces the rear.
export const tank={front:-1.984,rear:4.19,height:2.273,width:1.111,radius:1.037}
const {front,rear,height,width,radius}=tank
const length=rear-front
const up=new Vector3(0,1,0),right=new Vector3(1,0,0)
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi))

// Each piece has its own pivot and local support box. Its short axis is
// local Y, so the panels can bounce on edge before falling flat.
export const tankParts=[]
function part(kind,center,half,pitch=0,roll=0,detail={}){
  const pivot=new Vector3(...center)
  const rest=new Quaternion().setFromEuler(new Euler(pitch,0,roll))
  tankParts.push({kind,pivot,rest,half:new Vector3(...half),...detail})
}
const cuts=[front,front+.267*length,front+.733*length,rear]
const arcs=[-2.29,-.73,.73,2.29]
for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  const a=arcs[i],b=arcs[i+1],theta=(a+b)/2
  const from=cuts[j],to=cuts[j+1]
  part('shell',[.89*width*Math.sin(theta),height+.89*radius*Math.cos(theta),(from+to)*.5],
    [.76,.21,(to-from)*.5],0,-theta,{a,b,from,to})
}
for(const end of [front,rear]){
  part('cap',[0,height,end],[width,.248,radius],Math.PI/2)
  part('hatch',[0,3.427,end+(end===front?1.25:-1.25)],[.27,.06,.27])
}
part('ladder',[.76,2.201,4.583],[.216,.045,1.166],Math.PI/2)
part('wheel',[-1.045,.51,3.36],[.51,.176,.51],0,Math.PI/2)

function release(piece,pose,center,car,power,random){
  const {kind,pivot,rest}=piece
  const delta=pivot.clone().sub(center).applyQuaternion(pose)
  const pos=delta.clone().add(new Vector3(car.x,car.groundY+car.lift+car.spec.cgHeight,car.z))
  const rot=pose.clone().multiply(rest)
  const axis=new Vector3(random()-.5,random()-.5,random()-.5).normalize()
  const side=Math.sign(pivot.x)||1
  const along=pivot.z-(front+rear)*.5
  let x=side*(4+random()*5),y=4+random()*5,z=along*(1.3+random())
  if(kind==='cap'){
    x=(random()-.5)*6
    z=Math.sign(along)*(7+3*random())
  }else if(kind==='hatch'){
    y=12+3*random()
    x=(random()-.5)*11
  }else if(kind==='wheel'){
    y=3.8
    z=2.3
  }else if(pivot.y>3){
    x=(random()-.5)*8
    y=9+random()*3
  }
  const v=new Vector3(x,y,z).multiplyScalar(power)
  // A tumbling tank releases a rising panel and a falling panel with
  // different velocities. Take the tangential motion around the CG
  // before rotating local coordinates into the street frame.
  if(car.body){
    const {wp,wr,r}=car.body
    const omega=new Vector3(wp*Math.cos(r),-wp*Math.sin(r),wr)
    v.add(omega.cross(pivot.clone().sub(center)))
  }
  v.applyQuaternion(pose)
  v.x+=car.vx+car.yawRate*delta.z
  v.z+=car.vz-car.yawRate*delta.x
  v.y+=(car.body?.vy??0)+(car.body?.rise??0)
  return {piece,pos,rot,v,axis,spin:4+random()*7,prev:pos.clone(),prior:rot.clone(),bounces:0}
}

// A cab absorbs a lesser frontal strike. A direct hit to the pressure
// vessel or the rear valving needs less closing speed to rupture it.
export function ruptures(car,hit){
  if(car?.spec?.freight!=='tanker'||car.wreck||hit.breaks)return false
  const along=(hit.x-car.x)*Math.sin(car.yaw)+(hit.z-car.z)*Math.cos(car.yaw)
  return hit.closing>=(along<front-.25?24:15)
}

// A broadside loads the wheels on one side, then the sliding tires
// catch. Match the tip to the energy available in the two vehicles'
// closing motion. The road solver takes over pitch, roll and landing.
export function broadside(car,other,hit,time){
  if(!other?.spec||!car.body)return
  const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
  const dx=hit.x-car.x,dz=hit.z-car.z
  const across=dx*c-dz*s,along=dx*s+dz*c
  if(Math.abs(across)<car.spec.width*.3||along<front-.25||along>rear+.15)return
  // Twice the centre-of-mass collision energy per kg of truck.
  const m=other.spec.massKg
  const energy=hit.closing**2*m/(m+car.spec.massKg)
  return {time,across,along,closing:hit.closing,energy,x:car.x,z:car.z,s,c,side:-Math.sign(across)}
}

export function rollTanker(car,strike,time,dt){
  const b=car.body
  const {x,z,s,c,side,energy}=strike
  const age=time-strike.time
  if(!strike.tripped){
    // Absorb the short kick into the suspension before the load shifts
    // over the far wheels. Keep the sideways speed from the collision.
    if(b.wr*side>0)b.wr*=Math.exp(-16*dt)
    const distance=((car.x-x)*c-(car.z-z)*s)*side
    if(age<.285||distance<2.05&&age<.51)return
    const {width,height,cgHeight,trackWidth}=car.spec
    const half=trackWidth*.5
    const inertia=(width**2+height**2)/12+cgHeight**2+half**2
    const omega=Math.min(5.42,Math.sqrt(.32*energy/inertia))
    const slip=car.vx*c-car.vz*s
    const grip=side*clamp(side*slip*.42,0,2.6)
    car.vx-=grip*c
    car.vz+=grip*s
    speedAfterImpact(car)
    b.wr=-side*Math.max(-side*b.wr,omega)
    b.vy=Math.max(b.vy,half*omega*.62)
    strike.tripped=true
  }
  // A truck that rocks back onto its wheels keeps its load. Contact
  // with the pavement after tipping is what starts the rupture.
  if(Math.abs(b.r)>1.39&&b.flightY===null)strike.landed??=time
  return strike.landed!=null&&time-strike.landed>=.18
}

// The pressure pulse is local to the truck's deck. A light car broadside
// to the tank can tip over, while a truck a lane away mostly keeps rolling.
// Release each affected driver once, preserving their forward momentum.
export function scatterTraffic(truck,origin,traffic,layout,power){
  for(const car of traffic.cars){
    if(car===truck||car.wreck||Math.abs(car.groundY-truck.groundY)>2.5)continue
    const x=car.x-origin.x,z=car.z-origin.z,r2=x*x+z*z
    if(r2>=14*14||r2<.01)continue
    if(truck.road?.kind==='highway'){
      if(car.road!==truck.road||car.direction!==truck.direction)continue
    }
    const d=Math.sqrt(r2),nx=x/d,nz=z/d,s=Math.sin(car.yaw),c=Math.cos(car.yaw)
    const side=nx*c-nz*s,rear=nx*s+nz*c
    const exposure=.6+.4*Math.abs(side)
    const kick=Math.min(10,power*exposure*(1-d/14)**2*14600/car.spec.massKg)
    if(!(kick>.72))continue
    traffic.dislodge(car)
    const b=car.body
    const road=layout.locate(car.x,car.z,layout.trafficLevel?.(car)??0)
    car.vx+=nx*kick
    car.vz+=nz*kick
    car.yawRate=clamp(car.yawRate+side*rear*kick*.81,-5,5)
    speedAfterImpact(car)
    const lift=kick*(.21+.43*Math.abs(side))
    setImpactPose(car,road,car.lift,b?.p??0,b?.r??0,
      Math.min(7,(b?.vy??0)+lift),clamp((b?.wp??0)+rear*kick*.24,-5,5),
      clamp((b?.wr??0)-side*kick*1.06,-9,9))
  }
}

export function rupture(car,hit,time,layout){
  const loaded=car.spec
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  const dx=hit.x-car.x,dz=hit.z-car.z
  const across=dx*c-dz*s,along=dx*s+dz*c
  const side=Math.abs(across)>.18?-Math.sign(across):car.index%2?1:-1
  const drive=along>1?-1:1
  const power=.8+.38*clamp((hit.closing-15)/36,0,1)
  const pose=new Quaternion().setFromEuler(new Euler(car.pitch,car.yaw,car.roll,'YXZ'))
  const center=new Vector3(0,loaded.cgHeight,0)
  const origin=new Vector3(0,height,(front+rear)*.5).sub(center).applyQuaternion(pose)
  origin.add(new Vector3(car.x,car.groundY+car.lift+loaded.cgHeight,car.z))
  const level=layout.trafficLevel?.(car)??0
  let seed=(car.x*1571+car.z*127+time*997)|0
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const pieces=tankParts.map(piece=>release(piece,pose,center,car,power,random))

  // The full wheelbase and frame remain solid. Rebuild the inertia for
  // the lighter, lower cab and running gear after the tank has come off.
  const massKg=6280
  const chassis={...loaded,height:2.74,cgHeight:.98,massKg,yawInertia:loaded.yawInertia*massKg/loaded.massKg}
  const b=car.body
  // Preserve the chassis pose as its centre of gravity moves down.
  // On an inverted truck that local change points up in world space.
  const shift=new Vector3(0,chassis.cgHeight-loaded.cgHeight,0).applyQuaternion(pose)
  car.x+=shift.x
  car.z+=shift.z
  car.lift+=loaded.cgHeight-chassis.cgHeight+shift.y
  car.wreck={time,age:0,loaded,chassis,pieces,level,moving:true,
    source:origin.clone(),trail:Array.from({length:16},()=>origin.clone())}
  car.recovery=null
  car.steering=car.signal=0
  car.spec=chassis
  car.body=null
  car.vx+=(side*3.45*c+drive*2.9*s)*power
  car.vz+=(drive*2.9*c-side*3.45*s)*power
  car.yawRate=clamp(car.yawRate*.66+side*drive*power*.89,-2,2)
  speedAfterImpact(car)
  const road=layout.locate(car.x,car.z,level)
  // The long wheelbase resists end-over-end rotation. Vent sideways
  // from the split shell, leaving the heavy front axle close to the road.
  const pitch=drive*power*.23+clamp(b?.wp??0,-.174,.174)
  setImpactPose(car,road,car.lift,b?.p??0,b?.r??0,4.42*power+clamp(b?.vy??0,0,1.28),
    pitch,-side*power*3.67+clamp(b?.wr??0,-.7,.7))
  return origin
}

const turn=new Quaternion(),normal=new Vector3()
function advance(p,dt,layout,level,debris){
  const {pos,v,rot,axis,piece}=p
  p.prev.copy(pos)
  p.prior.copy(rot)
  const tire=piece.kind==='wheel'
  const drag=Math.exp(-dt*(tire?.13:piece.kind==='shell'?.64:.34))
  v.multiplyScalar(drag)
  v.y-=9.81*dt
  pos.addScaledVector(v,dt)
  if(p.rest){
    rot.slerp(p.rest,1-Math.exp(-dt*11))
  }else rot.premultiply(turn.setFromAxisAngle(axis,dt*p.spin))

  const road=layout.locate(pos.x,pos.z,level)
  const floor=road.water?road.tide??0:(road.baseY??0)+(road.height??0)
  // Project the three rotated half axes on the road normal. An end cap
  // landing vertically rests on its rim, then tips down onto its face.
  const grade=road.grade??0,gx=grade*(road.nz??0),gz=-grade*(road.nx??1)
  normal.set(-gx,1,-gz)
  const {x,y,z}=normal.applyQuaternion(turn.copy(rot).invert())
  const half=piece.half
  const low=floor+.012+Math.abs(x)*half.x+Math.abs(y)*half.y+Math.abs(z)*half.z
  if(pos.y>low)return
  if(road.water){p.lost=p.asleep=true;return}
  pos.y=low
  const impact=gx*v.x+gz*v.z-v.y
  if(impact>2&&!p.rest&&p.bounces<(tire?4:2)){
    if(!p.bounces&&piece.kind!=='shell'){
      const speed=Math.hypot(v.x,v.z)||1
      debris?.burst?.('rail',pos.x,floor+.06,pos.z,v.x/speed,v.z/speed,Math.min(12,impact),true,null,level)
    }
    v.y+=impact*(tire?1.56:1.29)
    v.x*=tire?.83:.56
    v.z*=tire?.83:.56
    p.spin*=-.57
    p.bounces++
    return
  }
  if(!p.rest){
    const face=normal.set(1,0,0).applyQuaternion(rot)
    p.rest=new Quaternion().setFromAxisAngle(up,Math.atan2(-face.z,face.x))
    if(y<0)p.rest.multiply(turn.setFromAxisAngle(right,Math.PI))
    normal.set(-gx,1,-gz).normalize()
    p.rest.premultiply(turn.setFromUnitVectors(up,normal))
  }
  const friction=Math.max(0,1-dt*(tire?5:10)/Math.max(.001,Math.hypot(v.x,v.z)))
  v.x*=friction
  v.z*=friction
  v.y=gx*v.x+gz*v.z
  if(!friction&&Math.abs(rot.dot(p.rest))>.999999){
    p.asleep=true
    p.prev.copy(pos)
    p.prior.copy(rot)
  }
}

// Record the fuel source at 5 Hz in world space. Smoke already
// released stays behind when the truck slides or rolls away.
const attitude=new Euler()
export function stepWreck(car,dt,layout,debris){
  const {wreck}=car
  wreck.age+=dt
  if(wreck.age<14){
    const {trail,source}=wreck
    source.set(0,.62,1.57).applyEuler(attitude.set(car.pitch,car.yaw,car.roll,'YXZ'))
    source.x+=car.x
    source.y+=car.groundY+car.spec.cgHeight+car.lift
    source.z+=car.z
    if(Math.floor(wreck.age*5)>Math.floor((wreck.age-dt)*5))trail.unshift(trail.pop().copy(source))
  }
  if(!wreck.moving)return
  wreck.moving=false
  for(const p of wreck.pieces){
    if(p.asleep)continue
    advance(p,dt,layout,wreck.level,debris)
    if(!p.asleep)wreck.moving=true
  }
}
