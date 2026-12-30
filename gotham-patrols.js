import {project} from './gotham-network.js'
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

// Two independent sorties. On the high bridges the approach is above
// the water, outside the towers and suspension cables. In street canyons
// a slow turn at the end stays within the width of the carriageway.
export function patrolPlan(layout,position,news=false){
  const route=corridor(layout,position)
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
  const start=clamp(news?393:bridge?174:152,lo+8,hi-5)
  const offset=Math.asin((start-middle)/span)
  const frequency=clamp((news?33:19)/span,.032,.19)
  const side=bridge?(news?118:-64):0
  const width=bridge?26:Math.min(4.1,Math.max(1.1,road.width*.46))
  return function at(t){
    const phase=offset-t*frequency
    const station=middle+span*Math.sin(phase)
    const q=road.sample(s+dir*station)
    const dx=q.nz*dir,dz=-q.nx*dir
    const lateral=side-width*Math.cos(phase)
    const x=q.x-dz*lateral,z=q.z+dx*lateral
    const altitude=news?98:bridge?34:24.4
    const height=Math.max(q.y,depth)+altitude+2.9*Math.sin(t*.32)+2*Math.sin(phase)
    const turn=-Math.cos(phase),across=-.22*Math.sin(phase)
    const yaw=Math.atan2(dx*turn-dz*across,dz*turn+dx*across)
    const bank=.14*Math.sin(phase)+.035*Math.sin(t*.7)
    const pitch=.074*Math.abs(turn)+.031*Math.cos(t*.48)
    return {x,y:height,z,yaw,bank,pitch,vx:dx*turn*span*frequency,vz:dz*turn*span*frequency,
      aimX:q.x+dx*(31*turn+12*Math.sin(.61*t))-dz*(bridge?0:5*Math.sin(.54*t)),
      aimY:q.y,aimZ:q.z+dz*(31*turn+12*Math.sin(.61*t))+dx*(bridge?0:5*Math.sin(.54*t))}
  }
}
