import {city,roadName} from './city-layout.js'
import {decks,circles,turn} from './city-routes.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const clamp=t=>Math.max(0,Math.min(1,t))
const heading=(a,b)=>Math.atan2(b.z-a.z,b.x-a.x)

// Build only on the first navigation request. Each direction of travel
// has its own edge. Connect a ramp to its actual downtown junction, and
// keep the two ends of a roundabout entrance distinct, even for a U-turn.
let network
function graph(){
  const edges=[],incoming=new Map(),outgoing=new Map(),ports=new Map()
  function link(map,node,edge){
    if(!map.has(node))map.set(node,[])
    map.get(node).push(edge)
  }
  function add(name,from,to,points,exit=0){
    const s=[0]
    for(let j=1;j<points.length;j++)s.push(s[j-1]+distance(points[j-1],points[j]))
    const edge={name,from,to,points,s,length:s.at(-1),exit,
      start:heading(points[0],points[1]),end:heading(points.at(-2),points.at(-1))}
    link(incoming,to,edge)
    link(outgoing,from,edge)
    edges.push(edge)
  }
  for(const road of city.roads){
    const {a,b}=road,name=roadName(road)
    add(name,a,b,[a,b])
    add(name,b,a,[b,a])
  }
  for(const hub of circles)for(const mouth of hub.mouths)ports.set(mouth,{enter:{},leave:{}})
  for(const {name,start,end,line,length} of decks){
    const ramp=!start.h&&city.nodes.find(n=>n.x===start.x-start.dx*city.halfWidth&&n.z===start.z-start.dz*city.halfWidth)
    const a=ports.get(start),b=ports.get(end)
    // Guide on the left, clear of the actual centre barrier on the bay
    // bridge. Blend back to the AI turning arcs at the ends of each deck.
    function lane(side){
      const path=line.map(({x,z,s,nx,nz})=>{
        const d=2*side*clamp(Math.min(s,length-s)/18)
        return {x:x+d*nx,z:z+d*nz}
      })
      if(ramp)path.unshift(ramp)
      return path
    }
    add(name,ramp||a.leave,b.enter,lane(-1))
    add(name,b.leave,ramp||a.enter,lane(1).reverse())
  }
  for(const hub of circles){
    if(!hub.inner){
      // The drift pier is an open apron, including its launch point.
      // Drivers can cut through its centre, traffic stays on the rim.
      for(const m of hub.mouths){
        add(hub.name,ports.get(m).enter,hub,[m,hub])
        add(hub.name,hub,ports.get(m).leave,[hub,m])
      }
      continue
    }
    const angle=m=>Math.atan2(m.dz,m.dx)
    const mouths=[...hub.mouths].sort((a,b)=>angle(a)-angle(b))
    for(const [i,a] of mouths.entries())for(const [j,b] of mouths.entries()){
      const exit=(j-i+mouths.length)%mouths.length||mouths.length
      add(hub.name,ports.get(a).enter,ports.get(b).leave,[a,...turn(a,b),b],exit)
    }
  }
  return {edges,incoming,outgoing}
}

// Match a location to a specific segment, not just a vertex. On a long
// avenue this avoids a 100 m jump when the driver crosses its midpoint.
function project(edge,p){
  const {points,s}=edge
  let error=Infinity,x,z,index,f
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],u=b.x-a.x,v=b.z-a.z
    const t=clamp(((p.x-a.x)*u+(p.z-a.z)*v)/(u*u+v*v))
    const px=a.x+t*u,pz=a.z+t*v,d=(p.x-px)**2+(p.z-pz)**2
    if(d>=error)continue
    error=d;x=px;z=pz;index=i;f=t
  }
  const along=s[index-1]+(s[index]-s[index-1])*f
  return {edge,x,z,along,error,angle:heading(points[index-1],points[index])}
}

function direction(a,b){
  const d=b.start-a.end
  if(Math.cos(d)<-.8)return 'U-turn'
  if(Math.abs(Math.sin(d))<.3)return 'Straight'
  return Math.sin(d)>0?'Right':'Left'
}
function penalty(a,b){
  if(a.exit||b.exit)return 0
  const turn=direction(a,b)
  return turn==='Straight'?0:turn==='U-turn'?200:18
}

// Search backwards once per chosen pin. The cost of a turn includes
// the manoeuvre, while the distance the player sees is always in metres.
// Saving the best continuation from each edge also handles missed exits.
export function planTrip(point,name){
  const {edges,incoming,outgoing}=network??=graph()
  const cost=new Map(),goal=new Map(),pending=new Set()
  const hits=edges.map(e=>project(e,point))
  let nearest=hits[0]
  for(const hit of hits)if(hit.error<nearest.error)nearest=hit
  const target={x:nearest.x,z:nearest.z,name:name||nearest.edge.name}
  for(const hit of hits){
    // A pin on a two-way road is reachable from either lane. Stop in
    // the current lane, never draw a line across a physical median.
    if(distance(hit,nearest)>.03&&
      (hit.edge.exit||hit.edge.name!==nearest.edge.name||distance(hit,nearest)>4.1))continue
    cost.set(hit.edge,hit.along)
    goal.set(hit.edge,hit)
    pending.add(hit.edge)
  }
  while(pending.size){
    let next
    for(const edge of pending)if(!next||cost.get(edge)<cost.get(next))next=edge
    pending.delete(next)
    for(const edge of incoming.get(next.from)){
      const value=edge.length+penalty(edge,next)+cost.get(next)
      if(value>=(cost.get(edge)??Infinity))continue
      cost.set(edge,value)
      pending.add(edge)
    }
  }
  const onward=new Map()
  for(const edge of edges){
    let best=Infinity
    for(const next of outgoing.get(edge.to)){
      const value=penalty(edge,next)+cost.get(next)
      if(value>=best)continue
      best=value
      onward.set(edge,next)
    }
  }

  function route(car){
    const yaw=car.yaw??0
    let best=Infinity,origin
    for(const e of edges){
      const hit=project(e,car)
      if(hit.error>best)continue
      const align=Math.cos(hit.angle+yaw+Math.PI/2)
      const finish=goal.get(e)
      const left=finish&&finish.along>=hit.along?finish.along-hit.along:
        e.length-hit.along+cost.get(onward.get(e))
      // Heading wins over lateral offset when the driver is overtaking.
      // On a shared circular arc prefer the exit leading to the pin.
      const score=hit.error+95*(1-align)+Math.min(12,left*.003)
      if(score<best){best=score;origin=hit}
    }
    const points=[{x:origin.x,z:origin.z}],legs=[]
    let length=0,edge=origin.edge,start=origin.along
    while(edge&&legs.length<=edges.length){
      const end=goal.get(edge)
      const finish=end&&end.along+.001>=start
      const stop=finish?Math.max(start,end.along):edge.length
      const next=finish?null:onward.get(edge)
      for(let i=1;i<edge.points.length;i++){
        if(edge.s[i]>start&&edge.s[i]<=stop)points.push(edge.points[i])
      }
      length+=stop-start
      legs.push({name:edge.name,exit:edge.exit,metres:length,turn:next?direction(edge,next):'Arrive'})
      if(finish){
        if(distance(points.at(-1),end)>.001)points.push({x:end.x,z:end.z})
        break
      }
      edge=next
      start=0
    }
    const arrived=distance(car,target)<20
    return {points,legs,length,target,arrived,cue:cue(legs,length,target)}
  }
  return {target,route}
}

function cue(legs,length,target){
  for(const [i,a] of legs.entries()){
    const b=legs[i+1]
    if(!b)break
    if(a.exit)return {action:'Exit',street:b.name,metres:a.metres}
    if(b.exit){
      const street=legs[i+2]?.name
      return {action:street?'Exit '+b.exit:'Enter',street:street??b.name,metres:a.metres}
    }
    if(a.turn!=='Straight')return {action:a.turn,street:b.name,metres:a.metres}
  }
  return {action:'Ahead',street:target.name,metres:length}
}
