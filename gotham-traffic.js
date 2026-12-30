import {initialize,capture,green,stopLine,chooseTraffic,openingSpeed,pullOver} from './city-traffic.js'
import {clamp,offset} from './gotham-network.js'
import {contactOverlap} from './vehicle-contact.js'

const density={empty:0,quiet:48,normal:96,rush:156}
const bandFor=index=>index<density.quiet?10:(index-density.quiet)%10
const sq=(a,b)=>(b.x-a.x)**2+(b.z-a.z)**2

// The survey corners are exact junctions. Round the traffic lanes
// inside the road width without moving any of those junctions. A
// constant-radius arc also keeps the inside and outside lanes apart.
const curbs=new WeakMap()
function streetShape(road){
  let shape=curbs.get(road)
  if(shape)return shape
  const {line}=road,parts=[],corners=[]
  for(let i=1;i<line.length;i++){
    const p=line[i],a=line[i-1],ds=p.s-a.s
    const nx=(a.z-p.z)/ds,nz=(p.x-a.x)/ds
    const part={a,nx,nz}
    if(parts.length){
      const last=parts.at(-1)
      const sweep=Math.atan2(last.nx*nz-last.nz*nx,last.nx*nx+last.nz*nz)
      if(Math.abs(sweep)>.0001){
        const tan=Math.tan(Math.abs(sweep)/2)
        const radius=Math.sign(sweep)*Math.min(road.width+(Math.abs(sweep)>1.58?1.3:4.7),
          Math.min(a.s-last.a.s,ds)*.49/tan)
        const trim=Math.abs(radius)*tan
        const x=a.x-trim*last.nz+last.nx*radius,z=a.z+trim*last.nx+last.nz*radius
        const bend={x,z,start:a.s-trim,end:a.s+trim,nx:last.nx,nz:last.nz,sweep,radius}
        part.entry=last.exit=bend
        if(Math.abs(sweep)>.22)corners.push(bend)
      }
    }
    parts.push(part)
  }
  shape={parts,corners}
  curbs.set(road,shape)
  return shape
}

function laneEnd(road,s,direction,side){
  if(road.level||road.quay){
    const p=road.sample(s)
    return {...offset(p,side),nx:p.nx*direction,nz:p.nz*direction,grade:p.grade*direction}
  }
  const {parts}=streetShape(road)
  let lo=0,hi=parts.length
  while(hi-lo>1){
    const i=(lo+hi)>>1
    if(parts[i].a.s>s)hi=i
    else lo=i
  }
  const {a,nx,nz,entry,exit}=parts[lo]
  const bend=entry&&s<entry.end?entry:exit&&s>exit.start?exit:null
  if(bend){
    const theta=bend.sweep*(s-bend.start)/(bend.end-bend.start)
    const c=Math.cos(theta),v=Math.sin(theta)
    const u=c*bend.nx-v*bend.nz,w=c*bend.nz+v*bend.nx
    return {x:bend.x+(side-bend.radius)*u,z:bend.z+(side-bend.radius)*w,
      y:0,nx:direction*u,nz:direction*w,grade:0}
  }
  return {x:a.x+nz*(s-a.s)+nx*side,z:a.z-nx*(s-a.s)+nz*side,
    y:0,nx:direction*nx,nz:direction*nz,grade:0}
}

// The first few metres of a loop can be nearly straight. Brake for
// the tightest part before leaving the motorway, not at the apex.
const rampLimits=new WeakMap()
function rampLimit(road){
  if(road.kind!=='ramp')return road.level?29:12
  if(rampLimits.has(road))return rampLimits.get(road)
  let bend=0
  for(let i=1;i<road.line.length;i++){
    const a=road.line[i-1],b=road.line[i]
    bend=Math.max(bend,Math.hypot(b.nx-a.nx,b.nz-a.nz)/(b.s-a.s))
  }
  const limit=Math.min(29,Math.sqrt(3.8/Math.max(.001,bend)))
  rampLimits.set(road,limit)
  return limit
}

// Follow the carriageway arc while taking or joining a parallel lane.
// A chord between the two endpoints would cut across the parapet on
// long bends. Complete the lateral move well before the gore.
function weave(car,road,end,direction,side){
  const drop=car.road===road
  const exit=road.kind==='ramp'
  const port=drop?null:exit?road.from:car.road.to
  const main=drop?road:port.road
  const heading=drop?direction:port.heading
  const at=drop?end:port.p.s
  const available=(at-car.s)*heading
  const run=drop?Math.min(172,available):Math.min(270,port.run*.78,exit?available:Infinity)
  if(run<18)return
  const start=drop||exit?at-run*heading:car.road.length
  const finish=drop?end:exit?0:at+heading*run
  const straight=heading*(exit||drop?car.side:side)
  const parallel=drop?heading*side:port.centre+(exit?side:car.side)
  const points=[],count=Math.max(12,Math.ceil(run/6))
  let length=0,last
  for(let i=0;i<=count;i++){
    const t=i/count,along=exit||drop?1-t:t
    const p=main.sample(at+heading*run*(exit||drop?-along:along))
    const u=drop?along:clamp((along-.29)/.71)
    const shift=parallel+(straight-parallel)*u*u*(3-2*u)
    const q=offset(p,shift*heading)
    if(last)length+=Math.hypot(q.x-last.x,q.z-last.z)
    last={...q,s:length,level:main.level,nx:p.nx*heading,nz:p.nz*heading,grade:p.grade*heading}
    points.push(last)
  }
  for(let i=1;i<count;i++){
    const p=points[i],a=points[i-1],b=points[i+1]
    const d=Math.hypot(b.x-a.x,b.z-a.z)
    p.nx=(a.z-b.z)/d;p.nz=(b.x-a.x)/d
  }
  const limit=exit?rampLimit(road):29
  return {start,road,end:finish,direction,side,length,points,limit,signal:exit?-1:1,
    progress:0,index:1,decelerate:exit?length*.62:0}
}

// Trim both lanes and connect their tyre paths with a tangent curve.
function link(layout,car,at,road,station,direction,side){
  const from=car.road,dir=car.direction
  if(from.kind==='highway'&&road.kind==='ramp'||road.kind==='highway')return weave(car,road,station,direction,side)
  const trim=from.kind==='highway'?17:12
  const start=at-dir*trim,end=station+direction*trim
  if((start-car.s)*dir<0||end<9||end>road.length-9)return
  const a=laneEnd(from,start,dir,car.side),b=laneEnd(road,end,direction,side)
  const cosine=a.nx*b.nx+a.nz*b.nz
  if(cosine<-.59)return
  const chord=Math.hypot(b.x-a.x,b.z-a.z)
  const tangent=chord*(1.04+.32*(1-cosine))
  const points=[]
  let length=0,bend=0,last=a
  for(let i=0;i<=12;i++){
    const t=i/12,u=1-t,k=t*t*(1+2*u),m=tangent*u*u*t,n=tangent*t*t*u
    const x=a.x+(b.x-a.x)*k+a.nz*m-b.nz*n
    const z=a.z+(b.z-a.z)*k-a.nx*m+b.nx*n
    const dx=6*t*u*(b.x-a.x)+tangent*(a.nz*u*(1-3*t)+b.nz*t*(3*t-2))
    const dz=6*t*u*(b.z-a.z)-tangent*(a.nx*u*(1-3*t)+b.nx*t*(3*t-2))
    const scale=Math.hypot(dx,dz)
    if(scale<.5)return
    const nx=-dz/scale,nz=dx/scale,level=i<6?from.level:road.level
    const hit=layout.locate(x,z,level)
    if(hit.surface!=='asphalt'||Math.abs(hit.baseY-(a.y+(b.y-a.y)*t))>1.2)return
    if(i){
      const ds=Math.hypot(x-last.x,z-last.z)
      bend=Math.max(bend,Math.hypot(nx-last.nx,nz-last.nz)/ds)
      length+=ds
    }
    last={x,z,nx,nz,y:hit.baseY,grade:a.grade+(b.grade-a.grade)*t,level,s:length}
    points.push(last)
  }
  if(bend>.36)return
  const turn=a.nz*b.nx-a.nx*b.nz
  const signal=from.kind==='highway'&&road.kind==='ramp'?-1:
    from.kind==='ramp'&&road.kind==='highway'?1:Math.abs(turn)>.13?Math.sign(turn):0
  const limit=Math.min(Math.sqrt(3.8/Math.max(bend,.001)),rampLimit(road))
  return {start,road,end,direction,side,length,points,limit,signal,progress:0,index:1}
}

function pathPoint(path,progress=path.progress){
  const {points}=path
  let index=path.index
  while(index<points.length-1&&points[index].s<progress)index++
  if(progress===path.progress)path.index=index
  const a=points[index-1],b=points[index]
  const t=(progress-a.s)/(b.s-a.s)
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,y:a.y+(b.y-a.y)*t,
    nx:a.nx+(b.nx-a.nx)*t,nz:a.nz+(b.nz-a.nz)*t,level:b.level,grade:a.grade+(b.grade-a.grade)*t}
}

function cruising(road,pace){
  return road.kind==='highway'?23+pace*11:road.kind==='ramp'?Math.min(rampLimit(road),15+pace*5):
    road.kind==='street'?8+pace*3:11+pace*5
}

function advance(car,distance){
  const {path,direction}=car
  if(path){
    const left=direction*(path.start-car.s)
    if(distance>left){
      car.s=path.start
      path.progress+=distance-left
      if(path.progress<path.length)return false
      car.road=path.road
      car.direction=path.direction
      car.side=path.side
      car.cruise=cruising(path.road,car.pace)
      car.s=path.end+(path.progress-path.length)*path.direction
      car.signal=0
      car.path=null
      return true
    }
  }
  const inset=car.road.kind==='ramp'?0:5
  car.s=clamp(car.s+direction*distance,inset,car.road.length-inset)
  return false
}

function pose(car,dt){
  const turning=car.path?.progress>0
  const p=turning?pathPoint(car.path):laneEnd(car.road,car.s,car.direction,car.side)
  const yaw=Math.atan2(-p.nz,p.nx)
  const delta=dt?Math.atan2(Math.sin(yaw-car.prevYaw),Math.cos(yaw-car.prevYaw)):0
  car.yaw=dt?car.prevYaw+delta:yaw
  car.yawRate=dt?delta/dt:0
  car.x=p.x
  car.z=p.z
  car.level=turning?p.level:car.road.level
  car.groundY=car.bottomY=p.y
  car.pitch=car.groundPitch=Math.atan(p.grade)
  car.vx=-Math.sin(car.yaw)*car.speed
  car.vz=-Math.cos(car.yaw)*car.speed
  car.forwardSpeed=car.speed
  const turn=Math.atan(car.spec.wheelbase*car.yawRate/Math.max(2,car.speed))
  car.steering=clamp(turn,-car.spec.steeringLock,car.spec.steeringLock)
  car.wheelAngle-=car.speed*dt/car.spec.wheelRadius
}

function travelPoint(car,travel){
  const {path,direction}=car
  const start=path?(path.start-car.s)*direction:Infinity
  if(travel<start){
    const s=clamp(car.s+direction*travel,0,car.road.length)
    return laneEnd(car.road,s,direction,car.side)
  }
  const along=path.progress+travel-start
  return along<path.length?pathPoint(path,along):
    laneEnd(path.road,path.end+path.direction*(along-path.length),path.direction,path.side)
}

// A short, last-resort bumper check between AI decisions. The player's
// car and loose vehicles are always handled by the impact solver.
function blocked(car,travel){
  let next
  for(const other of car.nearby){
    if(other.loose||sq(car,other)>(8+travel)**2)continue
    if(!next){
      const p=travelPoint(car,travel)
      next={x:p.x,z:p.z,y:p.y,yaw:Math.atan2(-p.nz,p.nx),spec:car.spec}
    }
    if(Math.abs(next.y-other.groundY)<2.8&&contactOverlap(next,other))return true
  }
  return false
}

// A driver caught in the emergency corridor may edge out of the
// junction at walking pace. Check the actual turning arc against the
// whole queue, including the stopped cruisers and the player's car.
function canClear(car,cars,player){
  const spec={length:car.spec.length+.4,width:car.spec.width+.24}
  for(const travel of [.65,1.55]){
    const p=travelPoint(car,travel)
    const next={x:p.x,z:p.z,yaw:Math.atan2(-p.nz,p.nx),spec}
    for(let i=-1;i<cars.length;i++){
      const other=i<0?player:cars[i]
      if(other===car||Math.abs(p.y-other.groundY)>2.8||sq(next,other)>8**2)continue
      if(contactOverlap(next,other))return false
    }
  }
  return true
}

// Predict a few seconds of travel only for pairs within braking range.
// Keep a scratch strip per car, shared by all its neighbours this tick.
const horizon=12
function forecast(car,time){
  if(car.forecastAt===time)return car.forecast
  car.forecastAt=time
  const points=car.forecast??=new Float64Array(4*(horizon+1))
  points[0]=car.x;points[1]=car.z;points[2]=car.groundY
  const {path,direction}=car
  const start=path?(path.start-car.s)*direction:Infinity
  let travel=0,speed=car.speed
  for(let i=1;i<=horizon;i++){
    const target=path&&travel>=start?Math.min(path.limit,car.goal):car.goal
    speed+=clamp(target-speed,-1.95,.84)
    travel+=speed*.34
    const p=travelPoint(car,travel)
    const k=i*4
    points[k]=p.x;points[k+1]=p.z;points[k+2]=p.y;points[k+3]=travel
  }
  return points
}

// If the paths cross between two samples, compare the closest points
// at the same instant. Through traffic has priority over a merging car.
function yieldSpeed(car,other,time,x,z){
  const a=forecast(car,time),b=forecast(other,time)
  let u=x,v=z
  for(let i=4;i<a.length;i+=4){
    const dx=a[i]-a[i-4],dz=a[i+1]-a[i-3],rx=b[i]-b[i-4],rz=b[i+1]-b[i-3]
    const du=rx-dx,dv=rz-dz
    const t=clamp(-(u*du+v*dv)/Math.max(.0001,du*du+dv*dv))
    const near=(u+t*du)**2+(v+t*dv)**2
    u=b[i]-a[i];v=b[i+1]-a[i+1]
    if(near>30||Math.abs(a[i+2]-b[i+2])>2.9)continue
    // A stationary forecast has no direction. Use the actual headings
    // on a motorway or once both opposing cars have entered their turns.
    // Keep yielding to through traffic before the second turn starts.
    const span=Math.hypot(dx,dz)*Math.hypot(rx,rz)
    const oppositeTurns=car.direction!==other.direction&&car.path?.progress>0&&other.path?.progress>0
    const aligned=span<.001&&car.road===other.road&&(car.road.kind==='highway'||oppositeTurns)?
      Math.cos(car.yaw-other.yaw):(dx*rx+dz*rz)/Math.max(.001,span)
    if(Math.abs(aligned)>.85&&near>7.8)continue
    const turning=!!car.signal
    if(aligned>.66){
      if(x*Math.sin(car.yaw)+z*Math.cos(car.yaw)>0&&!turning)break
    }else if(b[i+3]>1){
      if(!turning&&other.signal||turning===!!other.signal&&car.index<other.index)break
    }
    const distance=a[i-1]+t*(a[i+3]-a[i-1])
    return Math.sqrt(5.5*Math.max(0,distance-4))
  }
  return Infinity
}

// At a shallow crossing, a car on the side street can point almost
// straight at the player. Stop before its front corner enters the
// player's lane, then release as the rear of the player clears it.
function crossingSpeed(car,player,sx,sz,x,z){
  const px=-Math.sin(player.yaw),pz=-Math.cos(player.yaw)
  const facing=px*sx+pz*sz,across=px*sz-pz*sx
  if(!(facing<-.72)||Math.abs(across)<.16)return Infinity
  // Distances along each heading to the intersection of the two paths.
  const travel=(px*z-pz*x)/across
  if(travel<=0)return Infinity
  const ahead=facing*travel-(px*x+pz*z)
  const end=.5*player.spec.length+2
  if(ahead< -end||ahead>end+3*Math.max(0,player.forwardSpeed??0))return Infinity
  // Project the two half widths and 80 cm of clearance onto this path.
  const width=.5*(player.spec.width-facing*car.spec.width)+.8
  const room=travel-width/Math.abs(across)-.5*car.spec.length
  return Math.sqrt(6*Math.max(0,room-.5))
}

function ahead(car,road,s,sign){
  const controls=road.controls
  if(!controls)return null
  const bumper=s+sign*car.spec.length/2
  let best=null
  for(const a of controls){
    if(a.dir!==sign)continue
    const distance=sign*(a.bar-bumper)
    if(distance<-.5||distance>115||best&&distance>=best.distance)continue
    best={distance,node:a.node,axis:a.axis,yield:a.yield}
  }
  return best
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
    this.local=[]
    this.corridor=[]
    this.approach=[]
    if(!specs.length||!density[amount])return
    // Junctions are lazy. Resolve them before indexing the ramp toes.
    this.junctions=layout.junctions
    this.entries=new Map()
    for(const r of layout.network.ramps){
      if(r.from.road.level)continue
      const {node}=r.from
      if(!this.entries.has(node))this.entries.set(node,[])
      this.entries.get(node).push(r)
    }
    this.roadsAt(spawn)
    // Keep the model draw independent of route choices. A missing exterior
    // must not move junctions, change the seed or strand a recycled car.
    const route={deck:spawn.level>0}
    const freight=specs.filter(s=>s.freight),passengers=specs.filter(s=>!s.freight)
    if(!passengers.length)return
    const variety=Math.abs(Math.floor(spawn.x*31)+Math.floor(spawn.z*17))%997/997
    for(let index=0;index<density[amount];index++){
      const spec=chooseTraffic(passengers,(variety+index*.61803399)%1,route,0)
      // Reserve alternate shells for a few pool slots. The same driver
      // can return to a passenger car when the highway is out of view.
      const cargo=freight[index%10]
      const car={index,nearby:[],spec,cargo,passenger:spec}
      if(this.respawn(car,spawn,true))this.cars.push(car)
    }
  }
  random(){
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  // Pick a legal lane through a real junction. A ramp that meets the
  // end of an avenue can continue along another arm of the same node.
  toStreet(car,at,node,preferred){
    const stages=preferred?[{road:preferred.road,s:preferred.p.s},...node.arms]:node.arms
    for(const {road,s} of stages){
      if(road===car.road||road.beach||road.length<90)continue
      const sign=preferred?.road===road?preferred.heading:1
      for(const dir of [sign,-sign]){
        if(road.oneWay&&dir!==road.oneWay)continue
        if((dir>0?road.length-s:s)<46)continue
        const outside=road.width>7&&Math.abs(car.side)>5
        const path=link(this.layout,car,at,road,s,dir,road.oneWay?0:dir*(outside?6.1:2.35))
        if(!path)continue
        if(car.road.kind!=='ramp'&&path.signal>0&&Math.abs(car.side)>5)continue
        if(car.road.kind==='avenue'&&path.signal<0&&Math.abs(car.side)<5)continue
        return path
      }
    }
  }
  plan(car){
    const {road,s,direction:dir}=car
    if(car.spec?.freight)return null
    if(road.kind==='ramp'){
      const {to}=road
      if(to.road.level)return link(this.layout,car,road.length,to.road,to.p.s,to.heading,to.heading*(road.lanes===2&&car.side<0?6.4:10.6))
      return this.toStreet(car,road.length,to.node,to)
    }
    if(road.kind==='highway'){
      let next
      const inner=Math.abs(car.side)<9
      if(Math.abs(car.side)>5)for(const ramp of road.exits){
        if(inner&&ramp.lanes<2)continue
        const {heading,p}=ramp.from
        const gap=(p.s-s)*dir
        if(heading!==dir||gap<64||next&&(next.start-s)*dir<gap||this.random()>.56)continue
        next=link(this.layout,car,p.s,ramp,0,1,ramp.laneOffsets[inner?0:ramp.lanes-1])??next
      }
      if(!inner){
        for(const [l,r] of road.narrows){
          const at=dir>0?l-148:r+148
          if((at-s)*dir<18||next&&(next.start-at)*dir<=0)continue
          next=weave(car,road,at,dir,6.4*dir)
        }
        if(!next&&dir===1&&road.terminal){
          const ramp=road.exits.find(r=>r.from.local)
          next=weave(car,ramp,0,1,ramp.laneOffsets[0])
        }
      }
      if(next)return next
      const end=dir>0?road.length:0
      const port=road.ports[dir>0?1:0].find(p=>p.s===end)
      if(port?.node.arms)return this.toStreet(car,end,port.node)
      return null
    }
    const cuts=road.cuts
    for(let i=dir>0?0:cuts.length-1;i>=0&&i<cuts.length;i+=dir){
      const {node,s:at}=cuts[i]
      const distance=(at-s)*dir
      if(distance<26)continue
      const remaining=dir>0?road.length-at:at
      const entries=this.entries.get(node)
      if(entries&&this.random()<.68){
        for(const ramp of entries){
          const path=link(this.layout,car,at,ramp,0,1,0)
          if(path)return path
        }
      }
      if(node.arms.length<2||remaining>65&&this.random()>.19)continue
      const path=this.toStreet(car,at,node)
      if(path)return path
    }
    return null
  }
  roadsAt(player){
    this.candidates.length=0
    this.local.length=this.corridor.length=this.approach.length=0
    const sx=-Math.sin(player.yaw),sz=-Math.cos(player.yaw)
    const height=player.groundY??player.y??0
    const approach=this.time===0,reach=approach?225:650
    const {segments}=this.layout.network
    for(const seg of segments.around(player.x,player.z,1030)){
      if(seg.road.beach||seg.road.length<180)continue
      // Ramps are surveyed every nine metres, main lanes every 36.
      // Avoid filling a one-lane slip with most of the district's pool.
      if(seg.road.kind==='ramp'&&this.random()<.88)continue
      if(seg.road.service)continue
      // Collect before thinning secondary streets. Otherwise a whole
      // neighbourhood can miss its own traffic while a flyover fills up.
      const x=seg.mid.x-player.x,z=seg.mid.z-player.z
      const range=x*x+z*z
      if(range<reach*reach&&(approach||range>355**2)){
        this.local.push(seg)
        if(Math.abs(sx*z-sz*x)<24&&Math.abs(seg.a.y-height)<8&&
          Math.abs(seg.dx*sx+seg.dz*sz)>.84*seg.ds){
          this.corridor.push(seg)
          if(approach&&Math.abs(sx*x+sz*z-28)<seg.ds*.5+10)this.approach.push(seg)
        }
      }
      if(seg.road.kind==='street'&&this.random()<.49)continue
      this.candidates.push(seg)
    }
    this.refresh=this.time+.95
  }
  respawn(car,player,first){
    // Light retains the former Normal distribution. Place some of the
    // extra drivers on the approach and its side streets, then refill
    // outside even the 325 m Quality view, including the rear mirror.
    const band=bandFor(car.index)
    const close=band<5
    const extra=car.index>=density.normal
    const neighbour=first&&[density.quiet,density.normal].some(i=>car.index===i||car.index===i+1)
    for(let i=0;i<120;i++){
      const beside=neighbour&&i<32&&this.approach.length
      const motorway=car.cargo&&first&&car.index<2&&player.level&&this.corridor.length&&i<42
      const list=motorway?this.corridor:beside?this.approach:band<(extra?3:2)&&i<18&&this.corridor.length?this.corridor:
        close&&i<40&&this.local.length?this.local:this.candidates
      const seg=list[Math.floor(this.random()*list.length)]
      if(!seg)break
      const {road,a,ds}=seg
      const s=a.s+ds*this.random()
      const ramp=road.kind==='ramp'
      const cargo=road.kind==='highway'&&car.cargo
      const spec=cargo||car.passenger||car.spec
      if(motorway&&!cargo)continue
      const direction=motorway?Math.sign(seg.dz*Math.cos(player.yaw)+seg.dx*Math.sin(player.yaw))*(car.index?1:-1):
        road.oneWay??((ramp||this.random()>=.5)?1:-1)
      const side=cargo?6.4*direction:ramp?road.laneOffsets[road.lanes===2&&this.random()>.5?1:0]:road.oneWay?0:direction*(road.level?[2.5,6.4,10.6][Math.floor(this.random()*3)]:
        road.width>7&&this.random()<.48?6.1:2.35)
      if(s<48||road.length-s<48)continue
      if(!ramp&&Math.abs(side)>9){
        if(direction===1&&road.terminal&&s>road.terminal.p.s-72)continue
        if(road.narrows.some(([l,r])=>s>l-252&&s<r+252))continue
      }
      const spot=laneEnd(road,s,direction,side),d=sq(spot,player)
      if(motorway){
        const ahead=(player.x-spot.x)*Math.sin(player.yaw)+(player.z-spot.z)*Math.cos(player.yaw)
        if(ahead<62||ahead>172||Math.abs(spot.y-player.y)>8)continue
      }
      if(beside){
        // Populate neighbouring lanes at launch. The driver's own lane
        // retains the full 46 m clear run, including on curved bridges.
        const dx=spot.x-player.x,dz=spot.z-player.z,c=Math.cos(player.yaw),s=Math.sin(player.yaw)
        const forward=-dx*s-dz*c,side=Math.abs(dx*c-dz*s)
        if(forward<19||forward>40||side<3.45||side>13||Math.abs(spot.y-(player.y??0))>3)continue
      }else if(d<(first?46:close?355:525)**2||d>(first&&car.index<8&&i<35?365:1050)**2)continue
      if(!beside&&first&&band===0&&i<14&&
        (player.x-spot.x)*Math.sin(player.yaw)+(player.z-spot.z)*Math.cos(player.yaw)<42)continue
      const space=beside?9:i<22?26:i<43?20:i<60?14:9
      if(this.cars.some(other=>{
        if(other===car||Math.abs(spot.y-other.groundY)>=3)return false
        // On the same road, a long following distance applies along
        // the lane. Parallel traffic can draw level in the next lane.
        const parallel=extra&&road===other.road&&Math.abs(side-other.side)>3.4
        const margin=parallel?8:Math.max(space,(spec.length+other.spec.length)*.5+2)
        return sq(spot,other)<margin*margin
      }))continue
      if(this.layout.wallContact({...spot,yaw:Math.atan2(-spot.nz,spot.nx),spec}))continue
      const pace=this.random()
      const cruise=cargo?18.5+pace*5.7:cruising(road,pace)
      const speed=first&&Math.abs(spot.y-(player.y??0))<5&&spot.nx*Math.cos(player.yaw)-spot.nz*Math.sin(player.yaw)>.67?
        openingSpeed(cruise*.76,spot,player):cruise*.76
      Object.assign(car,{road,s,direction,side,pace,cruise,speed,goal:cruise,spec,
        braking:false,loose:false,dents:null,nextBurst:0,signal:0,steering:0,
        shoulder:0,yieldUntil:0,clearUntil:0})
      initialize(car)
      this.incidents?.burned?.delete(car)
      car.path=this.plan(car)
      car.nearby.length=0
      car.forecastAt=-1
      if(car.path){
        const approach=(car.path.start-s)*direction
        car.speed=Math.min(car.speed,Math.sqrt(car.path.limit**2+4*(approach+(car.path.decelerate??0))))
      }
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
  pace(car,player,positions){
    const {road,s,direction}=car
    const remaining=direction>0?road.length-s:s
    const stop=(road.closed&(direction>0?2:1))?33:stopLine+car.spec.length*.5+3
    const {path}=car
    const distance=path?Math.max(0,direction*(path.start-s)):remaining-stop
    const target=path?.limit??0
    const brakeAt=distance+Math.max(0,(path?.decelerate??0)-(path?.progress??0))
    const cruise=path?.progress>0&&path.road.kind==='highway'?cruising(path.road,car.pace):car.cruise
    let goal=Math.min(cruise,Math.sqrt(target*target+6*Math.max(0,brakeAt)))
    if(!road.level&&!road.quay)for(const corner of streetShape(road).corners){
      const start=direction>0?corner.start:corner.end,end=direction>0?corner.end:corner.start
      if((end-s)*direction<0)continue
      const ahead=Math.max(0,(start-s)*direction)
      goal=Math.min(goal,Math.sqrt(3.9*Math.abs(corner.radius-car.side)+6*ahead))
    }
    car.signal=path&&distance<Math.max(34,3.4*car.speed)?path.signal:0
    const signal=path?.progress>0?null:ahead(car,road,s,direction)
    const yielding=signal?.yield&&signal.distance<=distance+1
    if(yielding){
      goal=Math.min(goal,Math.sqrt(5.5**2+6*Math.max(0,signal.distance-1)))
    }else if(signal&&signal.distance<=distance+1&&!green(signal.node,signal.axis,this.time)){
      goal=Math.min(goal,Math.sqrt(6*Math.max(0,signal.distance-1)))
    }
    const sx=-Math.sin(car.yaw),sz=-Math.cos(car.yaw)
    const time=this.time
    car.nearby.length=0
    function follow(other){
      if(other===car||other.response&&!other.loose||Math.abs(other.groundY-car.groundY)>3.5)return
      const x=other.x-car.x,z=other.z-car.z
      if(Math.abs(x)>200||Math.abs(z)>200)return
      const d=sx*x+sz*z
      if(d< -135||d>146)return
      const sideways=Math.abs(sx*z-sz*x)
      if(sideways>136)return
      if(other===player&&d>0&&d<72&&(road.kind==='street'||road.kind==='avenue')){
        goal=Math.min(goal,crossingSpeed(car,player,sx,sz,x,z))
      }
      if(other!==player&&x*x+z*z<21**2)car.nearby.push(other)
      if(yielding&&other.road!==road&&signal.distance<32&&other.speed>1){
        const ox=signal.node.x-other.x,oz=signal.node.z-other.z
        const eta=(ox*(other.vx??0)+oz*(other.vz??0))/(other.speed**2)
        if(eta>-.35&&eta<3.8&&Math.hypot(ox-eta*other.vx,oz-eta*other.vz)<10){
          goal=Math.min(goal,Math.sqrt(6*Math.max(0,signal.distance-1)))
        }
      }
      // A car joining the outer lane must first let through traffic
      // pass. Account for closing speed even with a car still behind.
      if(path&&other.path&&path.road===other.path.road&&path.side===other.path.side&&
          Math.abs(path.end-other.path.end)<55&&!other.loose){
        // Two slips can feed the same lane. Establish a following
        // distance in that lane before their centre lines meet.
        const first=other.path
        const gap=distance+path.length-path.progress-(first.start-other.s)*other.direction-
          first.length+first.progress+(first.end-path.end)*path.direction
        if(gap>0&&distance<95&&gap<11+car.speed*1.5){
          goal=Math.min(goal,Math.max(0,(gap-7)*.72))
        }
      }
      if(path&&path.road===other.road&&other.side===path.side&&!other.loose){
        const approach=distance+path.length*.5-path.progress
        const eta=approach/Math.max(4,car.speed)
        const delta=(other.s-path.end)*path.direction+path.length*.5
        const projected=delta+other.speed*eta
        // Once committed to yielding, hold that decision until the
        // vehicle passes. Re-evaluating only the ETA causes both cars
        // to alternate braking and accelerating beside the gore.
        if(delta<5&&approach>10&&(path.wait===other||
            approach>22&&eta<5.8&&projected> -14-other.speed*1.4&&projected<10+car.speed)){
          path.wait=other
          goal=Math.min(goal,Math.sqrt(5*Math.max(0,approach-24)))
        }
      }
      if(other.path?.wait===car&&sideways>2.8)return
      if(d< -10)return
      if(other!==player&&!other.loose&&
          (car.road!==other.road||car.signal||other.signal)&&
          x*x+z*z<(15+Math.max(car.speed,other.speed)*4)**2){
        goal=Math.min(goal,yieldSpeed(car,other,time,x,z))
      }
      // On bends the lead car can be outside a straight sight line.
      // The signed station is a more reliable gap on the same lane.
      const same=road===other.road&&other.side===car.side&&!other.loose&&
        !path?.progress&&!other.path?.progress
      const along=same?Math.min((other.s-s)*direction,Math.hypot(x,z)):d
      if(along<=0||!same&&sideways>2.55)return
      const gap=along-(car.spec.length+other.spec.length)/2
      const pace=same?other.speed:Math.max(0,(other.vx??0)*sx+(other.vz??0)*sz)
      goal=Math.min(goal,Math.sqrt(pace*pace+8*Math.max(0,gap-3-pace*.72)),Math.max(0,(gap-2.5)*.85))
    }
    follow(player)
    const cx=car.x,cz=car.z
    for(let i=0;i<this.cars.length;i++){
      if(!positions||Math.abs(positions[2*i]-cx)<=200&&Math.abs(positions[2*i+1]-cz)<=200)follow(this.cars[i])
    }
    car.goal=time<car.yieldUntil?Math.min(goal,car.giveWay):goal
    if(time<car.clearUntil&&car.goal<1.9&&canClear(car,this.cars,player))car.goal=1.9
  }
  step(dt,player){
    this.time+=dt
    if(!this.cars.length)return
    if(this.time>this.refresh)this.roadsAt(player)
    const think=this.time>this.check
    // The driver loop needs a 200 m neighbourhood, in lane priority
    // order. Scan contiguous coordinates before touching any AI state.
    // Refresh each slot after it moves, including off-screen respawns.
    const {cars}=this
    if(think){
      this.check=this.time+.09
      if(!this.positions||this.positions.length<cars.length*2)this.positions=new Float64Array(2*(cars.length+8))
      for(let i=0;i<cars.length;i++){
        this.positions[2*i]=cars[i].x
        this.positions[2*i+1]=cars[i].z
      }
    }
    for(let i=0;i<cars.length;i++){
      const car=cars[i]
      capture(car)
      if(car.loose||car.response)continue
      if(think){
        const d=sq(car,player)
        const range=bandFor(car.index)<5?740:1120
        if((d>range**2||car.speed<.5&&d>520**2)&&this.respawn(car,player,false)){
          this.positions[2*i]=car.x
          this.positions[2*i+1]=car.z
          continue
        }
        this.pace(car,player,this.positions)
      }
      car.braking=car.goal<car.speed-.22
      const brake=car.speed-car.goal>4?9:6
      car.speed+=clamp(car.goal-car.speed,-dt*brake,dt*2.65)
      if(car.speed&&car.nearby.length&&blocked(car,car.speed*dt)){
        car.braking=true
        car.speed=car.goal=0
      }
      if(advance(car,car.speed*dt))car.path=this.plan(car)
      pose(car,dt)
      if(car.yieldUntil)pullOver(car,this.time,dt)
      if(think){
        this.positions[2*i]=car.x
        this.positions[2*i+1]=car.z
      }
    }
  }
}
