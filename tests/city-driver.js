import {nearest} from '../gotham-network.js'
import {outerLane} from '../gotham-lanes.js'
import {stopLine} from '../city-traffic.js'

// Closed routes for repeatable City Driving runs. Only the steering and
// pedals feed the game. The real signals, traffic and collisions stay live.
function districtLoop(spawn){
  // Use the curb lane for the four left turns. A driver in the inner
  // lane can otherwise cut across through traffic at Hikari Central.
  const corners=[[-6,-691],[-614,-691],[-614,622],[-6,622]]
  const legs=corners.map(([x,z],i)=>{
    const [fromX,fromZ]=corners[(i+3)%4]
    return {x,z,dx:Math.sign(x-fromX),dz:Math.sign(z-fromZ),length:Math.hypot(x-fromX,z-fromZ)}
  })
  const loop=legs.reduce((s,leg)=>s+leg.length,0)
  const approach=spawn.z-legs[0].z
  let turn=0,end=approach
  return function guide({x,z,speed,yaw}){
    let current=legs[turn]
    const distance=()=>(current.x-x)*current.dx+(current.z-z)*current.dz
    if(distance()<1.85){
      turn=(turn+1)%4
      current=legs[turn]
      end+=current.length
    }
    const next=legs[(turn+1)%4],last=legs[(turn+3)%4]
    const {dx,dz}=current
    const left=distance(),offset=4.4+.62*speed-left
    let u=current.x+(offset>0?next.dx:dx)*offset
    // Central starts one lane to the right. Join the curb lane gradually
    // on the opening straight while there is still room to accelerate.
    if(end===approach)u+=(spawn.x-current.x)*Math.max(0,1-(approach+offset)/58)
    const v=current.z+(offset>0?next.dz:dz)*offset
    const error=Math.sin(Math.atan2(x-u,z-v)-yaw)
    let target=Math.min(13.5,Math.sqrt(22+6*Math.max(0,left-12)))
    if(Math.hypot(x-last.x,z-last.z)<15)target=5.1
    if(Math.abs(error)>.3)target=Math.min(target,5.5)
    return {dx,dz,target,steer:4*error,travel:end-left,loop,turnIn:left}
  }
}

function waterfront(layout,harbor){
  // Follow the right-hand lane past the harbor or through East Tunnel.
  // Both loops turn north onto Seventh. The harbor loop rejoins
  // Crosstown via the westbound incline, clear of the through lanes.
  const highway=harbor?layout.bay.artery:layout.highway
  const ramp=harbor&&layout.bay.ramps.find(r=>r.access?.name==='Seventh Avenue'&&
    !r.access.exit&&r.access.side===1)
  const entry=harbor?ramp.to.s:0,length=highway.length-entry
  const east=highway.sample(highway.length)
  // The exit feeds two westbound lanes. Move to the curb lane
  // before entering the grid so the right turn never cuts across
  // a driver going straight through the light on Seventh.
  const westZ=east.z-(harbor?6:2)
  const turn=length+east.x-2
  const north=turn+westZ-(harbor?ramp.access.at.z:highway.north.z)
  const incline=north+(harbor?2-ramp.access.end.x:0)
  const loop=incline+(harbor?ramp.length:0)
  const approach=left=>Math.min(12,Math.sqrt(19+5*Math.max(0,left-9)))
  function sample(s){
    if(s<0)s+=loop
    if(s>=loop)s-=loop
    if(s<length){
      const p=highway.sample(entry+s)
      const f=harbor?Math.min(1,s/(ramp.to.station-entry)):1
      const exit=harbor?Math.max(0,Math.min(1,(s-length+200)/125)):0
      const lane=2+16*(1-f*f*(3-2*f))+4*exit*exit*(3-2*exit)
      return {x:p.x+lane*p.nx,z:p.z+lane*p.nz,dx:p.nz,dz:-p.nx,
        speed:Math.min(24,12+(length-s)*.2,15+s*.2)}
    }
    if(s<turn)return {x:2+turn-s,z:westZ,dx:-1,dz:0,
      speed:approach(turn-s)}
    if(s<north)return {x:2,z:westZ+turn-s,dx:0,dz:-1,
      speed:s-turn<10?5:harbor?approach(north-s):12}
    if(s<incline)return {x:2+north-s,z:ramp.access.at.z,dx:-1,dz:0,speed:5}
    const q=ramp.sample(s-incline)
    return {x:q.x,z:q.z,dx:q.nz,dz:-q.nx,speed:Math.min(17,6+(s-incline)*.36)}
  }
  // Starting stations in city-starts.js.
  const start=harbor?highway.crossLength+590-entry:1115
  return followLoop(sample,start,loop,turn,harbor?north:Infinity)
}

// Trigate to Aparo, Brown Bridge and Somerset. Stay on the upper
// roads to exercise the widest skyline, including both river crossings.
function countyLoop(layout){
  const ramps=[54,57,53,46].map(number=>layout.network.ramps.find(r=>r.number===number))
  const legs=[]
  let loop=0
  function add(road,start,sign,length,entry,exit){
    legs.push({road,start,sign,at:loop,length,entry,exit})
    loop+=length
  }
  for(const [i,ramp] of ramps.entries()){
    const entry=ramps.at(i-1)
    const {road,p,heading}=entry.to
    if(road!==ramp.from.road||heading!==ramp.from.heading)throw Error('Disconnected county route')
    add(road,p.s,heading,heading*(ramp.from.p.s-p.s),entry,ramp)
    add(ramp,0,1,ramp.length)
  }
  const start=nearest(legs[0].road,layout.spawn).s-legs[0].start
  function sample(s){
    if(s<0)s+=loop
    if(s>=loop)s-=loop
    const {road,start,sign,at,length,entry,exit}=legs.findLast(leg=>leg.at<=s)
    const u=s-at,left=length-u,p=road.sample(start+sign*u)
    const ramp=road.kind==='ramp'
    // Stay in the outside through lane where Somerset narrows. Move
    // into the parallel lane only at the two ramps used by this leg.
    let lane
    if(ramp)lane=road.laneOffsets.at(-1)
    else{
      const link=u<left?entry:exit
      const end=u<left?entry.to:exit.from
      const parallel=end.centre+link.laneOffsets.at(-1)
      const run=Math.min(245,end.run*.78,length/2)
      const t=Math.min(1,Math.min(u,left)/run)
      lane=parallel+(outerLane(road,p.s,sign)-parallel)*t*t*(3-2*t)
    }
    const speed=ramp?15:Math.min(25,15+Math.min(u,left)*.12)
    return {x:p.x+sign*lane*p.nx,z:p.z+sign*lane*p.nz,
      dx:sign*p.nz,dz:-sign*p.nx,speed}
  }
  return followLoop(sample,start,loop)
}

function followLoop(sample,start,loop,turn=Infinity,north=Infinity){
  let station=start,passes=0
  return function guide({x,z,speed,yaw,yawRate}){
    // Refine the projection of the actual car, including at the corner.
    for(let i=0;i<4;i++){
      const p=sample(station)
      const offset=(x-p.x)*p.dx+(z-p.z)*p.dz
      if(Math.abs(offset)<.03)break
      station+=Math.min(7,Math.max(-3,offset))
      if(Math.abs(turn-station)<2.3)station=turn+3
      if(Math.abs(north-station)<2.3)station=north+3
      if(station>=loop){station-=loop;passes++}
    }
    const p=sample(station)
    const reach=Math.min(14,4.2+.53*speed)
    const aim=sample(station+reach),ahead=sample(station+reach*1.7)
    const error=Math.sin(Math.atan2(x-aim.x,z-aim.z)-yaw)
    const bend=Math.acos(Math.max(-1,Math.min(1,p.dx*ahead.dx+p.dz*ahead.dz)))
    let target=Math.min(p.speed,ahead.speed+1,Math.sqrt(5.7*reach*1.7/Math.max(.015,bend)))
    if(Math.abs(error)>.42)target=Math.min(target,5.2)
    return {dx:p.dx,dz:p.dz,target,steer:(3.6+.07*speed)*error-.057*yawRate,
      travel:passes*loop+station-start,loop,
      leftTurn:station>turn&&station<north?north-station:Infinity}
  }
}

function followingSpeed(car,lead,distance,speed){
  const gap=.5*(car.spec.length+lead.spec.length)+2.2
  return Math.sqrt(Math.max(0,distance-gap)*6+.7*Math.max(0,speed)**2)
}

export function cityDriver(track,nextLight,route={},harbor=false){
  const layout=track.tour.options.layout
  const guide=layout.county?countyLoop(layout):layout.highway?waterfront(layout,harbor):districtLoop(track.spawn)
  return function drive({car}){
    const {x,z,speed}=car
    const {traffic}=track.tour
    const {dx,dz,steer,target,travel,loop,leftTurn=Infinity,turnIn=Infinity}=guide(car)
    // Keep the same 200 m sections across passes, even if the car cuts a
    // corner or waits at a red light. The odometer stays independent.
    route.lap=Math.max(route.lap||1,1+Math.floor(travel/loop))
    route.metres=Math.max(0,travel-(route.lap-1)*loop)
    const light=nextLight(car,traffic.time,layout)
    let limit=target
    if(light?.green===false&&light.distance>speed*speed*.078-1)
      limit=Math.min(limit,Math.sqrt(Math.max(0,light.distance-2)*6))
    for(const c of traffic.cars){
      const along=dx*(c.x-x)+dz*(c.z-z)
      const side=dx*(c.z-z)-dz*(c.x-x)
      if(along<=0||along>84||Math.abs(c.groundY-car.groundY)>4)continue
      // The left turn onto the ramp crosses both southbound lanes.
      // Yield before steering across the middle of the road.
      if(leftTurn>4&&leftTurn<38&&Math.abs(side+6)<3.5&&
         along>leftTurn-3&&along<leftTurn+Math.max(10,c.vz*3.4)){
        limit=Math.min(limit,Math.sqrt(Math.max(0,leftTurn-9)*6))
        continue
      }
      // Allow space to brake before an oncoming car enters its turn.
      // Waiting until it crosses can leave us nose to nose on green.
      if(Math.abs(side)<5&&c.path?.turn*c.lane?.offset<0&&
         c.lane.dx*dx+c.lane.dz*dz<-.9&&
         (c.crossing||c.speed>1&&c.lane.length-c.s<2*c.speed)){
        const node=c.lane.end.node
        const junction=dx*(node.x-x)+dz*(node.z-z)
        if(junction>stopLine){
          const room=junction-stopLine-1-car.spec.length/2
          limit=Math.min(limit,Math.sqrt(Math.max(0,room)*6))
          continue
        }
      }
      if(along>56)continue
      const roll=dx*c.vx+dz*c.vz
      // At Hikari's left turns the car ahead can be on the next street
      // while we still face the intersection. Follow it across the bend.
      if(turnIn<22&&side<0&&side> -24&&Math.abs(along-turnIn)<2.5){
        limit=Math.min(limit,followingSpeed(car,c,Math.hypot(along,side),dz*c.vx-dx*c.vz))
      }
      if(Math.abs(side)>2.48||roll<-3.5){
        // Oncoming traffic turning across this lane can still have green.
        const cross=dx*c.vz-dz*c.vx
        if(along<34&&Math.abs(side)<12&&Math.abs(cross)>1&&
           Math.abs(side+cross*along/Math.max(2,speed-roll))<3.8)
          limit=Math.min(limit,Math.sqrt(Math.max(0,along-8)*4))
        continue
      }
      limit=Math.min(limit,followingSpeed(car,c,along,roll))
    }
    return {steer:Math.max(-1,Math.min(1,steer)),throttle:limit-speed>.37,brake:limit-speed<-.25&&speed>.28}
  }
}
