import {city,roadName} from './city-layout.js'
import {decks,circles,trafficTurn} from './city-routes.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const clamp=t=>Math.max(0,Math.min(1,t))
const heading=(a,b)=>Math.atan2(b.z-a.z,b.x-a.x)

// Build only on the first navigation request. Each direction of travel
// has its own edge. Connect a ramp to its actual downtown junction, and
// keep the two ends of a roundabout entrance distinct, even for a U-turn.
const networks=new WeakMap()
function graph(layout){
  const edges=[],incoming=new Map(),outgoing=new Map(),ports=new Map()
  const blocks=layout.county?new Map():null
  function link(map,node,edge){
    if(!map.has(node))map.set(node,[])
    map.get(node).push(edge)
  }
  function add(name,from,to,points,exit=0,ramp,road){
    const s=[0]
    for(let j=1;j<points.length;j++)s.push(s[j-1]+distance(points[j-1],points[j]))
    // County expressways carry faster through traffic. Use relative
    // travel time for path selection and metres for the driver's cues.
    const motorway=road?.kind==='highway'||(road?.kind==='ramp'&&road.from.road.level&&road.to.road.level)
    const weight=motorway?.5:road?.kind==='ramp'?.8:1
    const edge={name,from,to,points,s,length:s.at(-1),exit,ramp,weight,road,
      start:heading(points[0],points[1]),end:heading(points.at(-2),points.at(-1))}
    if(layout.county){
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
      for(const p of points){
        left=Math.min(left,p.x);right=Math.max(right,p.x)
        top=Math.min(top,p.z);bottom=Math.max(bottom,p.z)
      }
      edge.bounds={left,top,right,bottom}
      // Include a 64 m margin so the nearest legal lane survives a
      // block boundary even on viaducts, bridges and divided roads.
      for(let i=Math.floor((left-64)/192);i<=Math.floor((right+64)/192);i++){
        for(let j=Math.floor((top-64)/192);j<=Math.floor((bottom+64)/192);j++){
          link(blocks,i+65536*j,edge)
        }
      }
    }
    link(incoming,to,edge)
    link(outgoing,from,edge)
    edges.push(edge)
  }
  const junctions=new Set()
  function street(name,a,b){
    // Two-way streets have an inner lane two metres either side of
    // the stripe. Use a unit normal on diagonal streets like Broadway.
    const lane=(layout.rightHand?-2:2)/distance(a,b)
    const dx=lane*(b.x-a.x),dz=lane*(b.z-a.z)
    const at=(p,side)=>({x:p.x+side*dz,z:p.z-side*dx})
    add(name,a,b,[at(a,1),at(b,1)])
    add(name,b,a,[at(b,-1),at(a,-1)])
    junctions.add(a)
    junctions.add(b)
  }
  if(layout.bay){
    layout.guideRoads(street)
    layout.bay.guide(add)
    if(layout.county)for(const node of layout.junctions.nodes)junctions.add(node)
    return {edges,incoming,outgoing,junctions,blocks}
  }
  for(const road of layout.roads)street(roadName(road),road.a,road.b)
  for(const hub of circles)for(const mouth of hub.mouths)ports.set(mouth,{enter:{},leave:{}})
  for(const {name,start,end,line} of decks){
    const ramp=!start.h&&city.nodes.find(n=>n.x===start.x-start.dx*city.halfWidth&&n.z===start.z-start.dz*city.halfWidth)
    const a=ports.get(start),b=ports.get(end)
    // Guide on the left, clear of the actual centre barrier on the bay
    // bridge. Stay left all the way through the roundabout mouths, where
    // oncoming traffic now leaves the circle while the driver enters.
    function lane(side){
      const path=line.map(({x,z,nx,nz})=>({x:x+2*side*nx,z:z+2*side*nz}))
      if(ramp)path.unshift({x:ramp.x-2*side*start.dz,z:ramp.z+2*side*start.dx})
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
        const at=side=>({x:m.x+side*2*m.dz,z:m.z-side*2*m.dx})
        add(hub.name,ports.get(m).enter,hub,[at(-1),hub])
        add(hub.name,hub,ports.get(m).leave,[hub,at(1)])
      }
      continue
    }
    const angle=m=>Math.atan2(m.dz,m.dx)
    const mouths=[...hub.mouths].sort((a,b)=>angle(a)-angle(b))
    for(const [i,a] of mouths.entries())for(const [j,b] of mouths.entries()){
      const exit=(j-i+mouths.length)%mouths.length||mouths.length
      add(hub.name,ports.get(a).enter,ports.get(b).leave,trafficTurn(a,b).points,exit)
    }
  }
  return {edges,incoming,outgoing,junctions}
}

// Match a location to a specific segment, not just a vertex. On a long
// avenue this avoids a 100 m jump when the driver crosses its midpoint.
function project(edge,p){
  const {points,s}=edge
  let error=Infinity,x,z,index,f
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],u=b.x-a.x,v=b.z-a.z
    const n=u*u+v*v
    const t=n?clamp(((p.x-a.x)*u+(p.z-a.z)*v)/n):0
    const px=a.x+t*u,pz=a.z+t*v,d=(p.x-px)**2+(p.z-pz)**2
    if(d>=error)continue
    error=d;x=px;z=pz;index=i;f=t
  }
  const along=s[index-1]+(s[index]-s[index-1])*f
  const a=points[index-1],b=points[index]
  const height=(a.y??0)*(1-f)+(b.y??0)*f
  return {edge,x,z,along,error,height,angle:heading(a,b)}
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

// The two travel lanes meet at a corner, away from the centre of
// the intersection. Round that corner so the route never cuts back over
// the centre stripe. The cue still counts down to the crossing itself.
function corner(points,edge,next,trim){
  const a=edge.points.at(-1),b=next.points[0]
  const dx=Math.cos(edge.end),dz=Math.sin(edge.end)
  const x=a.x-trim*dx,z=a.z-trim*dz
  const u=b.x+trim*Math.cos(next.start),v=b.z+trim*Math.sin(next.start)
  // A diagonal crossing needs the intersection of the two offset
  // lane tangents. Dividing their summed normals by 1 + cos(turn)
  // keeps a gentle bend on the correct side of the centre stripe.
  const dot=Math.cos(next.start-edge.end),node=edge.to
  const cx=dot<-.8?(a.x+b.x)/2+dx*4:node.x+(a.x+b.x-2*node.x)/(1+dot)
  const cz=dot<-.8?(a.z+b.z)/2+dz*4:node.z+(a.z+b.z-2*node.z)/(1+dot)
  let length=0
  for(let i=0;i<=10;i++){
    const q=i/10,r=1-q
    const p={x:r*r*x+2*q*r*cx+q*q*u,z:r*r*z+2*q*r*cz+q*q*v}
    const d=distance(points.at(-1),p)
    if(d>.0001)points.push(p)
    if(i)length+=d
  }
  return length
}

// A county trip can span thousands of junctions. A priority queue keeps
// the cost of a new pin independent of the size of the search frontier.
function frontier(cost){
  const heap=[]
  return {
    get size(){return heap.length},
    add(edge){
      const score=cost.get(edge)
      let i=heap.length
      while(i){
        const parent=(i-1)>>1
        if(heap[parent].score<=score)break
        heap[i]=heap[parent];i=parent
      }
      heap[i]={score,edge}
    },
    take(){
      const next=heap[0],tail=heap.pop()
      if(heap.length){
        let i=0
        while(2*i+1<heap.length){
          let child=i*2+1
          if(child+1<heap.length&&heap[child+1].score<heap[child].score)child++
          if(heap[child].score>=tail.score)break
          heap[i]=heap[child];i=child
        }
        heap[i]=tail
      }
      return next.score===cost.get(next.edge)?next.edge:null
    }
  }
}

// Search backwards once per chosen pin. The cost of a turn includes
// the manoeuvre, while the distance the player sees is always in metres.
// Saving the best continuation from each edge also handles missed exits.
export function planTrip(point,name,layout=city){
  if(!networks.has(layout))networks.set(layout,graph(layout))
  const {edges,incoming,outgoing,junctions,blocks}=networks.get(layout)
  const cost=new Map(),goal=new Map(),pending=layout.county?frontier(cost):new Set()
  const hits=edges.map(e=>project(e,point))
  let nearest=hits[0]
  const score=hit=>hit.error+(layout.county&&point.y!=null?6*(point.y-hit.height)**2:0)
  for(const hit of hits)if(score(hit)<score(nearest))nearest=hit
  const target={x:nearest.x,z:nearest.z,name:name||nearest.edge.name}
  for(const hit of hits){
    // A pin on a two-way road is reachable from either lane. Stop in
    // the current lane, never draw a line across a physical median.
    if(distance(hit,nearest)>.03&&
      (hit.edge.exit||hit.edge.name!==nearest.edge.name||distance(hit,nearest)>4.1))continue
    if(layout.county&&Math.abs(nearest.height-hit.height)>2)continue
    cost.set(hit.edge,hit.along*hit.edge.weight)
    goal.set(hit.edge,hit)
    pending.add(hit.edge)
  }
  while(pending.size){
    let next
    if(layout.county){
      next=pending.take()
      if(!next)continue
    }else{
      for(const edge of pending)if(!next||cost.get(edge)<cost.get(next))next=edge
      pending.delete(next)
    }
    for(const edge of incoming.get(next.from)){
      const value=edge.length*edge.weight+penalty(edge,next)+cost.get(next)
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

  // If the driver has pinned a specific exit, stay on its approach
  // all the way to the fork. Never trace through a turnaround or
  // across a surface junction at the end of the motorway.
  if(layout.county&&nearest.edge.ramp){
    const main=nearest.edge.road.from.road
    let next=nearest.edge
    while(next.from.id==null&&!next.from.turn){
      const prev=incoming.get(next.from).find(edge=>edge.road===main)
      if(!prev)break
      onward.set(prev,next)
      next=prev
    }
  }

  function route(car){
    const yaw=car.yaw??0
    const current=layout.county?car.suspension?.road?.roadId:null
    let best=Infinity,origin
    const nearby=blocks?.get(Math.floor(car.x/192)+65536*Math.floor(car.z/192))
    function search(list){
      for(const e of list){
        if(e.bounds){
          const b=e.bounds,dx=Math.max(b.left-car.x,0,car.x-b.right),dz=Math.max(b.top-car.z,0,car.z-b.bottom)
          if(dx*dx+dz*dz>best)continue
        }
        const hit=project(e,car)
        if(hit.error>best)continue
        const align=Math.cos(hit.angle+yaw+Math.PI/2)
        const finish=goal.get(e)
        const left=finish&&finish.along>=hit.along?(finish.along-hit.along)*e.weight:
          (e.length-hit.along)*e.weight+cost.get(onward.get(e))
        // Heading wins over lateral offset when the driver is overtaking.
        // On a shared circular arc prefer the exit leading to the pin.
        // A street beneath a viaduct can be closer in plan than the lane
        // in front. Only compare heights in cities with stacked roads.
        const height=car.groundY??(layout.county?car.y:null)
        const rise=layout.bay&&height!=null?height-hit.height:0
        // A highway can run flush with a local lane at its ends.
        const mismatch=current!=null&&e.road?.id!==current?25:0
        const score=hit.error+mismatch+5*rise*rise+95*(1-align)+Math.min(12,left*.003)
        if(score<best){best=score;origin=hit}
      }
    }
    if(nearby)search(nearby)
    if(!nearby||best>=64*64)search(edges)
    const points=[{x:origin.x,z:origin.z}],legs=[]
    let length=0,edge=origin.edge,start=origin.along,previous
    while(edge&&legs.length<=edges.length){
      const end=goal.get(edge)
      const finish=end&&end.along+.001>=start
      const stop=finish?Math.max(start,end.along):edge.length
      const next=finish?null:onward.get(edge)
      const turn=next?.ramp?'Exit '+next.ramp:next?direction(edge,next):'Arrive'
      const bend=next&&junctions.has(edge.to)&&
        (turn!=='Straight'||distance(edge.points.at(-1),next.points[0])>.001)
      const trim=bend?Math.min(7.5,stop-start,goal.get(next)?.along??(layout.county?next.length/2:Infinity)):0
      // The through line stays in its lane at untaken exits. Use
      // the ramp approach only when the route actually changes deck.
      const depart=next?.road?.kind==='ramp',join=previous?.road?.kind==='ramp'
      for(let i=1;i<edge.points.length;i++){
        if(edge.s[i]<=start||edge.s[i]>stop-trim)continue
        const p=edge.points[i]
        points.push(depart&&p.depart||join&&p.join||p)
      }
      length+=stop-start
      legs.push({name:edge.name,exit:edge.exit,metres:length,turn})
      if(finish){
        if(distance(points.at(-1),end)>.001)points.push({x:end.x,z:end.z})
        break
      }
      if(bend)length+=corner(points,edge,next,trim)-trim
      previous=edge
      edge=next
      start=trim
    }
    const sameDeck=!layout.bay||car.groundY==null||Math.abs(car.groundY-nearest.height)<4
    const arrived=sameDeck&&distance(car,target)<20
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
