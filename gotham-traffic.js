import {initialize,capture,green,stopLine} from './city-traffic.js'
import {clamp,offset} from './gotham-network.js'

const density={empty:0,quiet:24,normal:48,rush:82}
const sq=(a,b)=>(b.x-a.x)**2+(b.z-a.z)**2

function pose(car,dt){
  const {road,s,direction,side}=car
  const p=road.sample(s)
  const angle=Math.atan2(-p.nz*direction,p.nx*direction)
  const yaw=angle
  const delta=dt?Math.atan2(Math.sin(yaw-car.prevYaw),Math.cos(yaw-car.prevYaw)):0
  car.yaw=dt?car.prevYaw+delta:yaw
  car.yawRate=dt?delta/dt:0
  car.x=p.x+side*p.nx
  car.z=p.z+side*p.nz
  car.level=road.level
  car.groundY=car.bottomY=p.y
  car.pitch=car.groundPitch=direction*Math.atan(p.grade)
  car.vx=-Math.sin(car.yaw)*car.speed
  car.vz=-Math.cos(car.yaw)*car.speed
  car.forwardSpeed=car.speed
  const turn=Math.atan(car.spec.wheelbase*car.yawRate/Math.max(2,car.speed))
  car.steering=clamp(turn,-car.spec.steeringLock,car.spec.steeringLock)
  car.wheelAngle-=car.speed*dt/car.spec.wheelRadius
}

function ahead(car,road,s,sign){
  const cuts=road.cuts
  if(!cuts)return null
  let lo=0,hi=cuts.length
  while(lo<hi){
    const mid=(lo+hi)>>1
    if(cuts[mid].s<s)lo=mid+1
    else hi=mid
  }
  for(let i=sign>0?lo:lo-1;i>=0&&i<cuts.length;i+=sign){
    const cut=cuts[i]
    const distance=sign*(cut.s-s)
    if(distance>115)return null
    if(!cut.node.signalised||distance<stopLine+car.spec.length/2-.5)continue
    const p=road.sample(cut.s),n=cut.node.axis
    const axis=Math.abs(p.nx*n.nx+p.nz*n.nz)>.71?'x':'z'
    return {distance:distance-stopLine-car.spec.length/2,node:cut.node,axis}
  }
  return null
}

// A bounded pool follows the active district. Reuse vehicle instances
// beyond view range and never spawn in front of a nearby moving player.
export class CountyTraffic{
  constructor(specs,amount='normal',spawn,layout){
    this.layout=layout
    this.cars=[]
    this.loose=new Set()
    this.time=0
    this.refresh=-1
    this.check=-1
    this.seed=1959
    this.candidates=[]
    if(!specs.length||!density[amount])return
    this.roadsAt(spawn)
    for(let index=0;index<density[amount];index++){
      const car={index,spec:specs[(index*13+Math.floor(index/7))%specs.length]}
      if(this.respawn(car,spawn,true))this.cars.push(car)
    }
  }
  random(){
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  roadsAt(player){
    this.candidates=[]
    const {segments}=this.layout.network
    for(const seg of segments.around(player.x,player.z,1030)){
      if(seg.road.beach||seg.road.kind==='ramp'||seg.road.length<180)continue
      if(seg.road.kind==='street'&&this.random()<.49)continue
      this.candidates.push(seg)
    }
    this.refresh=this.time+.95
  }
  respawn(car,player,first){
    const list=this.candidates
    for(let i=0;i<60;i++){
      const seg=list[Math.floor(this.random()*list.length)]
      if(!seg)break
      const {road,a,ds}=seg
      const s=a.s+ds*this.random()
      const direction=this.random()<.5?-1:1
      const side=direction*(road.level?[2.5,6.4,10.5][Math.floor(this.random()*3)]:
        road.width>7&&this.random()<.48?6.1:2.35)
      if(s<48||road.length-s<48)continue
      const p=road.sample(s),spot=offset(p,side),d=sq(spot,player)
      if(d<(first?46:525)**2||d>(first&&car.index<8&&i<35?365:1050)**2)continue
      if(this.cars.some(other=>other!==car&&sq(spot,other)<26**2&&Math.abs(p.y-other.groundY)<3))continue
      if(this.layout.wallContact({...spot,yaw:Math.atan2(-p.nz,p.nx),spec:car.spec}))continue
      const pace=this.random()
      const cruise=road.level?23+pace*11:road.kind==='street'?8+pace*3:11+pace*5
      Object.assign(car,{road,s,direction,side,cruise,speed:cruise*.76,goal:cruise,
        braking:false,loose:false,dents:null,nextBurst:0,signal:0,steering:0})
      initialize(car)
      pose(car,0)
      capture(car)
      this.loose.delete(car)
      return true
    }
    return false
  }
  dislodge(car){
    if(car.loose)return
    car.loose=car.braking=true
    car.struckAt=this.time
    this.loose.add(car)
  }
  recycle(car,player){
    if(this.time-car.struckAt<10||sq(car,player)<430**2)return
    if((car.retry??0)>this.time)return
    car.retry=this.time+1
    this.respawn(car,player,false)
  }
  pace(car,player){
    const {road,s,direction}=car
    const remaining=direction>0?road.length-s:s
    const stop=road.closed?30:9
    let goal=Math.min(car.cruise,Math.sqrt(6*Math.max(0,remaining-stop)))
    const signal=ahead(car,road,s,direction)
    if(signal&&!green(signal.node,signal.axis,this.time)){
      goal=Math.min(goal,Math.sqrt(6*Math.max(0,signal.distance-1)))
    }
    const sx=-Math.sin(car.yaw),sz=-Math.cos(car.yaw)
    function follow(other){
      if(other===car||Math.abs(other.groundY-car.groundY)>3.5)return
      const x=other.x-car.x,z=other.z-car.z
      const d=sx*x+sz*z
      if(d<=0||d>100||Math.abs(sx*z-sz*x)>2.55)return
      const gap=d-(car.spec.length+other.spec.length)/2
      const pace=Math.max(0,(other.vx??0)*sx+(other.vz??0)*sz)
      goal=Math.min(goal,Math.sqrt(pace*pace+8*Math.max(0,gap-3-pace*.72)),Math.max(0,(gap-2.5)*.85))
    }
    follow(player)
    for(const other of this.cars)follow(other)
    car.goal=goal
  }
  step(dt,player){
    this.time+=dt
    if(!this.cars.length)return
    if(this.time>this.refresh)this.roadsAt(player)
    const think=this.time>this.check
    if(think)this.check=this.time+.09
    for(const car of this.cars){
      capture(car)
      if(car.loose)continue
      if(think){
        const d=sq(car,player)
        if((d>1120**2||car.speed<.5&&d>520**2)&&this.respawn(car,player,false))continue
        this.pace(car,player)
      }
      car.braking=car.goal<car.speed-.22
      car.speed+=clamp(car.goal-car.speed,-dt*6,dt*2.65)
      car.s=clamp(car.s+car.direction*car.speed*dt,5,car.road.length-5)
      pose(car,dt)
    }
  }
}
