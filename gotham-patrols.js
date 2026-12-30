import {project,distance} from './gotham-network.js'
import {roadSample} from './gotham-expressway.js'

const clamp=(t,low,high)=>Math.max(low,Math.min(high,t))

// Find a flight corridor on the actual survey. The original city has
// independent blocks joined at corners, the county has measured roads.
export function streetLine(layout,position,dx,dz){
  const links=layout.roads
  const {x,z}=position
  let closest,score=Infinity
  for(const {a,b} of links){
    const u=b.x-a.x,v=b.z-a.z,length=Math.hypot(u,v)
    if(!length||Math.abs(u*dx+v*dz)<length*.88)continue
    const t=project(a,b,x,z)
    const d=(x-a.x-t*u)**2+(z-a.z-t*v)**2
    if(d>=score)continue
    score=d
    closest=u*dx+v*dz>0?[a,b]:[b,a]
  }
  if(!closest||score>18**2)return
  for(const dir of [-1,1]){
    for(let i=0;i<12;i++){
      const p=dir===1?closest.at(-1):closest[0]
      let next,alignment=.87
      for(const {a,b} of links){
        const q=a===p?b:b===p?a:null
        if(!q)continue
        const u=q.x-p.x,v=q.z-p.z
        const k=dir*(u*dx+v*dz)/Math.hypot(u,v)
        if(k>alignment){next=q;alignment=k}
      }
      if(!next)break
      if(dir===1)closest.push(next)
      else closest.unshift(next)
    }
  }
  let length=0
  const line=closest.map(({x,z},i)=>{
    const a=closest[i-1]??closest[i],b=closest[i+1]??closest[i]
    const d=Math.hypot(a.x-b.x,a.z-b.z)
    length+=Math.hypot(x-a.x,z-a.z)
    return {x,z,y:0,grade:0,nx:(a.z-b.z)/d,nz:(b.x-a.x)/d,s:length}
  })
  return {width:8,length,line,sample:s=>roadSample(line,s)}
}

export function corridor(layout,position){
  const {x,z,yaw}=position,dx=-Math.sin(yaw),dz=-Math.cos(yaw)
  const y=position.groundY??position.y??layout.locate(x,z,position.level).baseY
  let best=Infinity,route
  function check(road,a,b){
    const u=b.x-a.x,v=b.z-a.z,d=Math.hypot(u,v)
    const dot=(dx*u+dz*v)/d
    if(Math.abs(dot)<.64)return
    const t=project(a,b,x,z)
    const score=(x-a.x-u*t)**2+(z-a.z-v*t)**2+(a.y+(b.y-a.y)*t-y)**2+52*(1-Math.abs(dot))
    if(score>=best||score>40**2)return
    best=score
    route={road,s:a.s+(b.s-a.s)*t,dir:Math.sign(dot)}
  }
  if(layout.county){
    for(const {road,a,b} of layout.network.segments.around(x,z,36))if(!road.service)check(road,a,b)
  }else{
    const surface=streetLine(layout,position,dx,dz)
    for(const road of [surface,layout.highway,...layout.bay.roads]){
      if(!road)continue
      for(let i=1;i<road.line.length;i++)check(road,road.line[i-1],road.line[i])
    }
  }
  return route
}

// Meet the driver at a real intersection. In Midtown each side of a
// block is its own edge. County roads have measured junction stations.
export function junctions(layout,main,player){
  const {road,s,dir}=main
  const choices=[]
  const look=clamp(44+(player.speed??0)*3.7,44,148)
  if(layout.county)void layout.junctions
  const nodes=layout.county?road.cuts:road.line
  for(const node of nodes??[]){
    const d=(node.s-s)*dir
    if(d<17||d>219||node.y>1)continue
    function cross(r,u){
      if(!r||r===road||r.service||r.beach||r.level||r.oneWay||r.length<255)return
      const p=road.sample(node.s),q=r.sample(u)
      if(distance(p,q)>2||Math.abs(p.nx*q.nx+p.nz*q.nz)>.48)return
      choices.push({road:r,s:u,d,at:node.s,score:Math.abs(d-look)})
    }
    if(layout.county){
      for(const arm of node.node?.arms??[])cross(arm.road,arm.s)
    }else{
      const r=streetLine(layout,node,node.nx,node.nz)
      const hit=r?.line.find(p=>distance(p,node)<.01)
      if(hit)cross(r,hit.s)
    }
  }
  return choices.sort((a,b)=>a.score-b.score)
}

// Enter along a surveyed cross street. At bridges and dead ends, fly
// up from behind instead. Never cut a diagonal through a tower block.
function flightLine(layout,position,news,random){
  const main=corridor(layout,position)
  if(!main)return
  const {road,s,dir}=main
  const deck=road.level||road.kind==='highway'||road.from||road.sample(s).y>2
  const sign=random()<.5?1:-1
  if(!deck){
    const cuts=junctions(layout,main,position)
    if(news)cuts.reverse()
    for(const cut of cuts){
      const want=news?280:177
      for(const d of [sign,-sign]){
        const from=d>0?cut.road.length-cut.s:cut.s
        if(from<want+18||cut.road.length-from<65)continue
        const p=cut.road.sample(cut.s+d*want)
        const x=p.x-position.x,z=p.z-position.z
        const forward=-x*Math.sin(position.yaw)-z*Math.cos(position.yaw)
        if(forward>.53*Math.hypot(x,z))continue
        return {road:cut.road,s:cut.s,dir:d,side:true}
      }
    }
  }
  return {road,s,dir,side:false}
}

// Travel round a narrow racetrack above the carriageway, opening
// into a wider arc over the water. The initial phase is on the inbound
// leg. The news crew has a separate height, heading and flight time.
export function patrolPlan(layout,position,news=false,random=()=>.42){
  const route=flightLine(layout,position,news,random)
  if(!route)return
  const {road,s,dir}=route
  const depth=road.sample(s).y
  const bridge=depth>18
  const reach=news?728:421
  const ahead=dir>0?road.length-s:s
  const lo=-Math.min(reach,Math.max(0,road.length-ahead-15))
  const hi=Math.min(reach,Math.max(0,ahead-15))
  if(hi-lo<78)return
  const middle=(hi+lo)/2,span=(hi-lo)/2
  const approach=route.side?1:-1
  const station=clamp(approach*(news?280+72*random():177+43*random()),lo+7,hi-7)
  const arc=Math.asin((station-middle)/span)
  const offset=route.side?arc:Math.PI-arc
  const frequency=clamp((news?32:bridge?29:21+4*random())/span,.026,.175)
  const side=bridge?(news?121:-92):0
  const width=bridge?35:Math.min(4.1,Math.max(1.1,road.width*.46))
  return function at(t){
    const phase=offset-t*frequency
    const station=middle+span*Math.sin(phase)
    const q=road.sample(s+dir*station)
    const dx=q.nz*dir,dz=-q.nx*dir
    const lateral=side-width*Math.cos(phase)
    const x=q.x-dz*lateral,z=q.z+dx*lateral
    const altitude=news?112:bridge?37:27.4
    const height=Math.max(q.y,depth)+altitude+2.9*Math.sin(t*.32)+2*Math.sin(phase)
    const turn=-Math.cos(phase),across=-.22*Math.sin(phase)
    const yaw=Math.atan2(dx*turn-dz*across,dz*turn+dx*across)
    const bank=.14*Math.sin(phase)+.035*Math.sin(t*.7)
    const pitch=.074*Math.abs(turn)+.031*Math.cos(t*.48)
    const sweep=-width*frequency*Math.sin(phase),speed=turn*span*frequency
    return {x,y:height,z,yaw,bank,pitch,vx:dx*speed-dz*sweep,vz:dz*speed+dx*sweep,
      aimX:q.x+dx*(31*turn+12*Math.sin(.61*t))-dz*(bridge?0:5*Math.sin(.54*t)),
      aimY:q.y,aimZ:q.z+dz*(31*turn+12*Math.sin(.61*t))+dx*(bridge?0:5*Math.sin(.54*t))}
  }
}
