import {city} from './city-layout.js'
import {coastLoop,valleyLoop,exits} from './city-routes.js'

const degree=new Map(city.nodes.map(node=>[node.id,0]))
for(const {a,b} of city.roads){
  degree.set(a.id,degree.get(a.id)+1)
  degree.set(b.id,degree.get(b.id)+1)
}
for(const {x,z,dx,dz} of exits){
  const node=city.nodes.find(n=>n.x===x-dx*city.halfWidth&&n.z===z-dz*city.halfWidth)
  degree.set(node.id,degree.get(node.id)+1)
}
export const signalised=node=>node.signalised??degree.get(node.id)>2

// Seconds on the same simulation clock for the signal heads and the drivers.
// Offset adjacent crossings and leave both approaches red for two seconds.
const phaseTime=(node,axis,time)=>(time+7*node.id+(axis==='x'?14:0))%28
export function green(node,axis,time){
  return !signalised(node)||phaseTime(node,axis,time)<12
}
export function signalPhase(node,axis,time){
  return !green(node,axis,time)?'red':green(node,axis,time+2)?'green':'amber'
}

// At each corner concentric arcs meet the four lanes at the same tangent.
// In left-hand traffic the tightest arc has a 3.5 m radius, leaving room
// for the inside of the body to clear a square curb.
const tangent=9.5
export const stopLine=13

// Density affects the population, never signal timing, reaction speed
// or collision rules. Successive resets reproduce the chosen drive.
const levels={
  empty:{lanes:0,coast:0},
  quiet:{lanes:.34,coast:18},
  normal:{lanes:1.12,coast:49},
  rush:{lanes:1.94,coast:84}
}
const weights={sti:40,s13:32,r35:14,raptor:7,gt3rs:3,countach:1,aventador:2,laferrari:1}
function choose(fleet,sample){
  const total=fleet.reduce((n,c)=>n+(weights[c.id]??1),0)
  let pick=total*sample
  for(const spec of fleet)if((pick-=weights[spec.id]??1)<0)return spec
  return fleet.at(-1)
}

function network(layout){
  const junctions=new Map(layout.nodes.map(node=>[node,{node,exits:[],active:new Set(),waiting:new Set()}]))
  const hand=layout.rightHand?-1:1
  const lanes=[]
  function add(from,to,offset,deck){
    const dx=Math.sign(to.x-from.x),dz=Math.sign(to.z-from.z)
    const reverse=deck&&from===deck.b
    const sx=deck?(reverse?1:0):dx,sz=deck?(reverse?0:-1):dz
    const ex=deck?(reverse?0:-1):dx,ez=deck?(reverse?1:0):dz
    const lane={
      x:from.x+tangent*sx+offset*sz,z:from.z+tangent*sz-offset*sx,
      dx:ex,dz:ez,sx,sz,offset,yaw:Math.atan2(-ex,-ez),axis:ex?'x':'z',
      end:junctions.get(to),deck,reverse,
      length:deck?deck.length-2*(tangent-layout.halfWidth):Math.hypot(to.x-from.x,to.z-from.z)-2*tangent
    }
    junctions.get(from).exits.push(lane)
    lanes.push(lane)
  }
  for(const {a,b,diagonal} of layout.roads)if(!diagonal)for(const offset of [2*hand,6*hand]){
    add(a,b,offset)
    add(b,a,offset)
  }
  const deck=layout.highway
  if(deck)for(const offset of [2*hand,6*hand]){
    add(deck.a,deck.b,offset,deck)
    add(deck.b,deck.a,offset,deck)
  }
  for(const lane of lanes){
    const {dx,dz,end,offset}=lane
    lane.adjacent=lanes.find(l=>l.end===end&&l.dx===dx&&l.dz===dz&&l!==lane)
    for(const exit of end.exits){
      if(exit.offset!==offset||exit.sx*dx+exit.sz*dz<0)continue
      const turn=dz*exit.sx-dx*exit.sz // +1 left, -1 right
      if(turn===0)lane.straight={exit,turn,length:2*tangent}
      else if(!signalised(end.node)||turn===(Math.abs(offset)===6?hand:-hand)){
        const radius=tangent-turn*offset
        lane.bend={exit,turn,radius,length:Math.PI*radius/2}
      }
    }
  }
  if(deck)for(const start of lanes)if(start.deck)commute(start)
  return lanes
}

// Trace legal turns from the highway exit back to its entrance. Use the
// same signal queues as local traffic. Drivers in different lanes can
// take different routes, since only an outside lane can turn right.
function commute(start){
  const back=new Map()
  const queue=[start]
  for(const lane of queue){
    for(const path of [lane.straight,lane.bend]){
      if(!path)continue
      const next=path.exit
      if(next===start){
        lane.returnPath=path
        for(let at=lane;at!==start;){
          const {prior,turn}=back.get(at)
          prior.returnPath=turn
          at=prior
        }
        return
      }
      if(next.deck||back.has(next))continue
      back.set(next,{prior:lane,turn:path})
      queue.push(next)
    }
  }
}

function place(car,dt){
  const {lane,path,s,speed}=car
  let along=s,across=0,angle=0
  if(path.turn&&s>lane.length){
    angle=path.turn*(s-lane.length)/path.radius
    along=lane.length+path.turn*path.radius*Math.sin(angle)
    across=path.turn*path.radius*(1-Math.cos(angle))
  }
  if(car.change){
    const {start,width,length}=car.change
    const t=Math.min(1,(s-start)/length)
    across=width*(t*t*(3-2*t)-1)
    angle=Math.atan(6*t*(1-t)*width/length)
    if(t>=1)car.change=null
  }
  if(lane.deck){
    const dir=lane.reverse?-1:1,d=(lane.deck.length-lane.length)/2+Math.min(s,lane.length)
    const p=lane.deck.sample(lane.reverse?lane.deck.length-d:d)
    const side=dir*(lane.offset+across),ahead=dir*Math.max(0,along-lane.length)
    car.x=p.x-side*p.nx+ahead*p.nz
    car.z=p.z-side*p.nz-ahead*p.nx
    car.yaw=Math.atan2(-dir*p.nz,dir*p.nx)+angle
    car.groundY=car.bottomY=p.y
    car.groundPitch=car.pitch=dir*Math.atan(p.grade)
  }else{
    car.x=lane.x+lane.dx*along+lane.dz*across
    car.z=lane.z+lane.dz*along-lane.dx*across
    car.yaw=lane.yaw+angle
  }
  if(car.yaw-car.prevYaw>Math.PI)car.prevYaw+=2*Math.PI
  if(car.yaw-car.prevYaw< -Math.PI)car.prevYaw-=2*Math.PI
  car.yawRate=(car.yaw-car.prevYaw)/dt
  car.vx=-Math.sin(car.yaw)*speed
  car.vz=-Math.cos(car.yaw)*speed
  const target=car.change?Math.atan(car.spec.wheelbase*car.yawRate/Math.max(1,speed)):
    angle?Math.min(car.spec.steeringLock,Math.atan(car.spec.wheelbase/path.radius))*path.turn:0
  const steer=car.steering??0
  car.steering=steer+(target-steer)*(1-Math.exp(-14*dt))
  car.signal=car.change?Math.sign(car.change.width):lane.length-s<32?path.turn:0
}

function capture(car){
  car.prevX=car.x
  car.prevZ=car.z
  car.prevYaw=car.yaw
  car.prevGroundY=car.groundY
  car.prevWheelAngle=car.wheelAngle
  car.prevLift=car.lift
  car.prevRoll=car.roll
  car.prevPitch=car.pitch
}

// A driver who has crossed the stop line keeps priority until clear.
// Allow neighbours through together, yielding turns across oncoming
// traffic, and keep the crossing clear if the destination lane is backed up.
function canEnter(car,time,distance){
  const {lane,path,spec}=car,{end,axis}=lane
  const arrival=Math.min(2,distance/Math.max(1,car.speed))
  if(!green(end.node,axis,time)||!green(end.node,axis,time+arrival))return false
  const back=path.exit.last
  if(back&&back.s<(back.spec.length+spec.length)/2+3)return false
  // Give a driver who missed a gap a turn before the next uninterrupted
  // platoon. Opposing crossing turns can pass each other on their inside.
  for(const other of end.waiting){
    if(other.lane.axis!==axis||other.lane.dx===lane.dx&&other.lane.dz===lane.dz)continue
    if((path.turn*lane.offset<0)===(other.path.turn*lane.offset<0))continue
    const back=other.path.exit.last
    const turning=phaseTime(end.node,axis,time)>=5
    if(turning===(other.path.turn*lane.offset<0)&&(!back||back.s>10))return false
  }
  for(const other of end.active){
    if(other.lane===lane&&other.path===path&&other.s-car.s>12&&(!back||back.s>17))continue
    if(other.lane===lane||other.path.exit===path.exit)return false
    if(other.lane.axis!==axis)return false
    if(other.lane.dx!==lane.dx||other.lane.dz!==lane.dz){
      if((path.turn*lane.offset<0)!==(other.path.turn*lane.offset<0))return false
    }
  }
  return true
}

const brake=3.6
// Stop for the actual projected footprint, including cars spun across a
// lane. A struck vehicle loses its place in the lane queue immediately.
function clearance(car,other,shift=0){
  const x=other.x-car.x,z=other.z-car.z
  if(Math.abs(x)>70||Math.abs(z)>70)return Infinity
  const u=Math.sin(car.yaw),v=Math.cos(car.yaw),along=-x*u-z*v
  if(along<=0)return Infinity
  const a=Math.abs(Math.sin(other.yaw-car.yaw)),b=Math.abs(Math.cos(other.yaw-car.yaw))
  const {length,width}=other.spec
  if(Math.abs(x*v-z*u+shift)>(car.spec.width+a*length+b*width)/2+.35)return Infinity
  return Math.max(0,along-(car.spec.length+a*width+b*length)/2-2)
}

// Leave enough road to clear a stationary obstruction before the next
// crossing. Reserve a gap in the target lane for the entire manoeuvre.
function pass(car,traffic,room,player){
  const {lane,s}=car,target=lane.adjacent
  if(!target||s<18||lane.length-s<52||car.change||room<29||room>58||car.speed<5)return false
  if(car.ahead?.lane===lane&&car.ahead.s-s<33)return false
  const shift=target.offset-lane.offset
  if(player&&clearance(car,player,shift)<48)return false
  for(const other of traffic.loose)if(clearance(car,other,shift)<48)return false
  let behind=null,ahead=target.last
  while(ahead&&ahead.lane===target&&ahead.s<s){behind=ahead;ahead=ahead.ahead}
  if(ahead?.lane!==target)ahead=null
  if(ahead&&ahead.s-s<33||behind&&s-behind.s<26)return false
  for(const other of traffic.changing)if(other.lane===lane||other.lane===target)return false
  traffic.unlink(car)
  car.lane=target
  car.ahead=ahead
  if(behind)behind.ahead=car
  else target.last=car
  car.path=car.commute&&target.returnPath?target.returnPath:target.straight??target.bend
  car.change={start:s,width:shift,length:26}
  traffic.changing.add(car)
  return true
}

function advance(car,traffic,dt,player){
  const {time,loose,changing}=traffic
  let obstruction=player?clearance(car,player):Infinity
  for(const other of loose)obstruction=Math.min(obstruction,clearance(car,other))
  if(obstruction<59&&(loose.size||!player?.speed||player.speed<3))pass(car,traffic,obstruction,player)
  const {lane,path,spec,speed}=car
  const remaining=lane.length-car.s
  const stop=Math.max(0,remaining-(stopLine-tangent)-spec.length/2-.35)
  let target=car.cruise,room=Infinity
  if(lane.deck)target=Math.min(car.cruise*2.25,Math.sqrt(car.cruise**2+2*brake*Math.max(0,remaining-75)))
  if(!car.crossing&&stop<.5)lane.end.waiting.add(car)
  if(path.turn){
    // Ease down to a comfortable lateral acceleration on the arc.
    target=Math.min(target,Math.sqrt(3*path.radius+2*brake*Math.max(0,remaining)))
  }
  if(!car.crossing&&stop<50&&!canEnter(car,time,stop))room=stop

  // Each lane is a FIFO queue. No sorting or all-pairs traffic scan is
  // needed as drivers stay in their lanes through the junction.
  const ahead=car.ahead
  const entered=ahead&&ahead.lane===path.exit
  if(ahead&&ahead.lane!==lane&&!entered)car.ahead=null
  else if(ahead){
    // Maintain the gap as a platoon crosses the lane boundary. A tail
    // still in the intersection must see its leader on the next road.
    const gap=ahead.s+(entered?lane.length+path.length:0)-car.s-(ahead.spec.length+spec.length)/2-2
    room=Math.min(room,Math.max(0,gap))
    // Leave at least a second of headway while rolling. Settle completely
    // behind a stationary leader instead of creeping for the whole phase.
    target=Math.min(target,gap<.1?0:gap)
  }
  room=Math.min(room,obstruction)
  for(const other of changing)if(car!==other)room=Math.min(room,clearance(car,other))
  target=Math.min(target,Math.sqrt(2*brake*room))
  car.speed=Math.min(room/dt,Math.max(speed-6*dt,Math.min(speed+car.accel*dt,target)))
  car.braking=car.speed<speed-.2*dt||car.speed<.1
  const travel=car.speed*dt
  if(!car.crossing&&travel>stop){
    car.crossing=true
    lane.end.waiting.delete(car)
    lane.end.active.add(car)
  }
  car.s+=travel
}

function initialize(car){
  car.roll=car.pitch=car.lift=car.groundY=car.groundPitch=car.groundRoll=car.wheelAngle=0
  car.body=null
  car.bottomY=0
  car.overturned=false
  car.yawRate=0
  car.change=null
  car.detour=0
  capture(car)
}

function placeCoast(car,dt){
  const t=car.change?.phase??1
  const side=car.change?car.side-car.change.sign*(1-t*t*(3-2*t)):car.side
  const point=car.route.sample(car.s,(2+4*side)*car.direction)
  const angle=car.change?Math.atan(24*t*(1-t)*car.change.sign/car.change.length):0
  const yaw=point.yaw+(car.direction<0?Math.PI:0)+angle
  const delta=Math.atan2(Math.sin(yaw-car.prevYaw),Math.cos(yaw-car.prevYaw))
  car.yaw=dt?car.prevYaw+delta:yaw
  car.yawRate=dt?delta/dt:0
  car.x=point.x
  car.z=point.z
  car.groundY=car.bottomY=point.y
  car.groundPitch=car.pitch=car.direction*point.pitch
  car.entry=point.entry
  car.merge=point.merge
  car.limit=point.speed>17?point.speed*car.pace:point.speed
  car.signal=car.change?.sign??(car.side&&point.merge<300?-1:0)
  car.vx=-Math.sin(yaw)*car.speed
  car.vz=-Math.cos(yaw)*car.speed
  car.steering=Math.atan(car.spec.wheelbase*car.yawRate/Math.max(.1,car.speed))
}

function advanceCoast(car,player,loose,dt){
  const {length}=car.route
  let room=player?clearance(car,player):Infinity
  for(const other of loose)room=Math.min(room,clearance(car,other))
  let obstacle=Math.sqrt(10*room)
  const divided=car.entry>55&&car.merge>310
  const pass=divided&&room>36&&room<64
  let desired=divided&&car.slow?1:0
  if(divided&&car.detour>0)desired=car.side
  if(pass)desired=1-car.side
  let change=desired!==car.side&&!car.change
  if(change){
    const shift=(desired-car.side)*4
    if(player&&clearance(car,player,shift)<65)change=false
    for(const other of loose)if(clearance(car,other,shift)<65)change=false
  }
  let following=Infinity
  // Neighbours in travel order are rebuilt once per tick for the two
  // directions. Search only as far as a full braking distance.
  if(change&&car.behind&&car.behind!==car){
    const back=car.behind,d=((car.s-back.s)*car.direction+length)%length
    if(d<Math.max(22,back.speed*1.5))change=false
  }
  for(let other=car.next;other&&other!==car;other=other.next){
    const d=((other.s-car.s)*car.direction+length)%length
    if(d>135)break
    if(d<Math.max(25,car.speed*1.8))change=false
    if(car.side!==other.side&&!other.change&&!car.change)continue
    const gap=Math.max(0,d-9)
    room=Math.min(room,gap)
    following=Math.min(following,Math.sqrt(other.speed**2+9*gap),gap)
    break
  }
  if(change){
    car.change={phase:0,length:49,sign:desired-car.side}
    car.side=desired
    if(pass)car.detour=124
  }
  if(car.side&&!divided&&!car.change){
    room=Math.min(room,Math.max(0,car.merge-65))
    obstacle=Math.min(obstacle,Math.sqrt(10*room))
  }
  const target=Math.min(car.limit,obstacle,following,room)
  const speed=car.speed
  car.speed=Math.min(room/dt,Math.max(speed-6*dt,Math.min(speed+2*dt,target)))
  if(car.detour>0)car.detour-=car.speed*dt
  car.braking=car.speed<speed-.2*dt||car.speed<.1
  if(car.change&&(car.change.phase+=dt*car.speed/car.change.length)>=1)car.change=null
  car.s=(car.s+dt*car.speed*car.direction+length)%length
  placeCoast(car,dt)
}

export class CityTraffic{
  constructor(spec,coastal=false,density='normal',spawn=city.spawn,layout=city){
    const fleet=Array.isArray(spec)?spec:[spec]
    this.cars=[]
    this.loose=new Set()
    this.changing=new Set()
    this.coast=[]
    this.valley=[]
    this.packs=[[],[],[]]
    this.lanes=network(layout)
    this.time=0
    let seed=319
    this.random=()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      return seed/4294967296
    }
    const level=levels[density]??levels.normal
    if(!level.lanes)return
    for(const lane of this.lanes){
      // Show both directions immediately while keeping the spawn clear.
      const here=spawn===city.spawn&&!lane.end.node.x&&lane.z*(lane.z+lane.length*lane.dz)<0
      const spacing=lane.deck?278:layout.highway?510:130
      const square=layout.rightHand&&spawn===layout.spawn&&lane.dz&&lane.z>spawn.z-220&&
        lane.z<spawn.z-32&&(lane.x===-2||lane.x===6)
      const count=here||square?1:Math.floor(level.lanes*lane.length/spacing+this.random())
      for(let i=count-1;i>=0;i--){
        const start=lane.dz>0?(lane.offset===2?-42:-20):(lane.offset===2?-35:30)
        const s=here?(start-lane.z)/lane.dz:8+(i+.27+this.random()*.46)*(lane.length-22)/count
        if(lane.deck){
          const p=lane.deck.sample(lane.reverse?lane.deck.length-s:s)
          if(Math.hypot(p.x-spawn.x,p.z-spawn.z)<31)continue
        }else if(!here&&Math.hypot(lane.x+s*lane.dx-spawn.x,lane.z+s*lane.dz-spawn.z)<(layout.highway?23:15))continue
        const car={spec:choose(fleet,this.random()),cruise:9.5+this.random()*4.5,s,
          accel:1.8+this.random()*.8,braking:false}
        car.commute=lane.deck?i%3!==0:!!lane.returnPath
        this.enter(car,lane)
        car.speed=Math.min(car.cruise*(lane.deck?1.9:1),Math.sqrt(2*brake*(lane.length-s-7)))
        initialize(car)
        place(car,1)
        car.yawRate=0
        capture(car)
        car.index=this.cars.length
        this.cars.push(car)
      }
    }
    if(!coastal||layout.highway)return
    const section=(route,direction,count,list)=>{
      for(let i=0;i<count;i++){
        const s=(i+this.random()*.45)*route.length/count
        const pos=route.sample(s,2*direction)
        if(Math.hypot(pos.x-spawn.x,pos.z-spawn.z)<24)continue
        const spec=choose(fleet,this.random())
        const slow=spec.id==='raptor'||this.random()<.57
        const pace=(slow?.74:.99)+this.random()*.14
        const car={spec,route,direction,s,slow,pace,side:slow&&pos.entry>75&&pos.merge>310?1:0,
          speed:pos.speed*(pos.speed>17?pace:1)}
        initialize(car)
        placeCoast(car,0)
        capture(car)
        car.index=this.cars.length
        this.cars.push(car)
        list.push(car)
      }
    }
    for(const direction of [-1,1])section(coastLoop,direction,level.coast,this.coast)
    section(valleyLoop,1,Math.round(1.82*level.coast),this.valley)
  }
  unlink(car){
    const lane=car.lane
    if(lane){
      lane.end.active.delete(car)
      lane.end.waiting.delete(car)
      if(lane.last===car)lane.last=car.ahead?.lane===lane?car.ahead:null
      for(const behind of this.cars)if(behind.ahead===car)behind.ahead=car.ahead
      car.lane=car.ahead=null
    }
  }
  dislodge(car){
    if(car.loose)return
    this.unlink(car)
    this.changing.delete(car)
    car.change=null
    car.signal=0
    car.loose=true
    car.braking=true
    car.struckAt=this.time
    this.loose.add(car)
  }
  // Replenish a stopped wreck only when both ends are out of sight.
  recycle(car,player){
    if(this.time-car.struckAt<12||car.speed>.5||Math.hypot(car.x-player.x,car.z-player.z)<360)return
    if(car.direction){
      const s=this.random()*car.route.length
      const pos=car.route.sample(s,2*car.direction)
      if(Math.hypot(pos.x-player.x,pos.z-player.z)<360||
        this.cars.some(o=>Math.hypot(pos.x-o.x,pos.z-o.z)<40))return
      car.s=s
      car.speed=7
      car.side=0
      initialize(car)
      placeCoast(car,0)
    }else{
      const lane=this.lanes[Math.floor(this.random()*this.lanes.length)]
      if(lane.last||Math.hypot(lane.x-player.x,lane.z-player.z)<390||
        this.cars.some(o=>Math.hypot(lane.x+20*lane.sx-o.x,lane.z+20*lane.sz-o.z)<14))return
      this.enter(car,lane)
      car.s=20
      car.speed=5
      initialize(car)
      place(car,1)
      car.yawRate=0
    }
    car.loose=car.braking=false
    capture(car)
    this.loose.delete(car)
  }
  enter(car,lane){
    car.lane=lane
    car.ahead=lane.last
    lane.last=car
    car.crossing=false
    const local=lane.bend&&(!lane.straight||this.random()<.35)?lane.bend:lane.straight
    car.path=car.commute&&lane.returnPath?lane.returnPath:local
  }
  step(dt,player){
    this.time+=dt
    if(this.coast.length){
      const packs=this.packs
      for(const pack of packs)pack.length=0
      for(const c of this.coast)if(!c.loose)packs[c.direction>0?1:0].push(c)
      for(const c of this.valley)if(!c.loose)packs[2].push(c)
      for(const pack of packs){
        pack.sort((a,b)=>(a.s-b.s)*a.direction)
        for(let i=0;i<pack.length;i++){
          pack[i].next=pack[i+1]??pack[0]
          pack[i].behind=pack[i-1]??pack.at(-1)
        }
      }
    }
    for(const car of this.cars){
      capture(car)
      if(car.loose)continue
      if(car.direction){
        advanceCoast(car,player,this.loose,dt)
        car.wheelAngle-=car.speed*dt/car.spec.wheelRadius
        continue
      }
      advance(car,this,dt,player)
      car.wheelAngle-=car.speed*dt/car.spec.wheelRadius
      const {lane,path}=car
      if(car.s>=lane.length+path.length){
        lane.end.active.delete(car)
        if(lane.last===car)lane.last=null
        car.s-=lane.length+path.length
        this.enter(car,path.exit)
      }
      place(car,dt)
      if(!car.change&&this.changing.size)this.changing.delete(car)
    }
  }
}
