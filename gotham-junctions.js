import {closestStreet,distance,offset,project,spatial} from './gotham-network.js'

// Roads cross many times in projection. Only the street network splits
// at geometric intersections. Motorway ports are explicit and directional.
export function countyJunctions(network){
  const {streets,segments,highways,ramps}=network
  const points=new Map(),nodes=[],signals=spatial()
  function node(p){
    const key=Math.round(p.x*100)+':'+Math.round(p.z*100)
    if(!points.has(key)){
      const result={x:p.x,z:p.z,id:nodes.length,arms:[],signalised:false}
      points.set(key,result)
      nodes.push(result)
    }
    return points.get(key)
  }
  function pin(r,s,n){
    r.cuts.push({s,node:n})
    if(!n.arms.some(a=>a.road===r))n.arms.push({road:r,s})
  }
  for(const road of streets){
    road.cuts=[]
    pin(road,0,node(road.line[0]))
    pin(road,road.length,node(road.line.at(-1)))
  }
  for(const road of streets){
    const {line}=road
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],dx=b.x-a.x,dz=b.z-a.z
      const near=segments.around((a.x+b.x)/2,(a.z+b.z)/2,(b.s-a.s)/2)
      for(const {a:c,dx:u,dz:v,ds,road:other} of near){
        if(other.service||other.level||other.id<=road.id)continue
        const den=dx*v-dz*u
        if(Math.abs(den)<1e-6)continue
        const x=c.x-a.x,z=c.z-a.z
        const t=(x*v-z*u)/den,f=(x*dz-z*dx)/den
        if(t< -1e-7||t>1.0000001||f< -1e-7||f>1.0000001)continue
        const n=node({x:a.x+t*dx,z:a.z+t*dz})
        pin(road,a.s+(b.s-a.s)*t,n)
        pin(other,c.s+ds*f,n)
      }
    }
  }
  for(const ramp of ramps)for(const end of [ramp.from,ramp.to]){
    if(end.road.level)continue
    end.node=node(end.p)
    pin(end.road,end.p.s,end.node)
  }
  for(const road of highways){
    road.ports=[[],[]]
    for(const flag of [1,2]){
      const closed=!!(road.closed&flag)
      const s=flag===1?(closed?33:0):road.length-(closed?33:0)
      const p=road.sample(s)
      if(!closed){
        const landing=closestStreet(streets,p)
        const n=node(landing.p)
        pin(landing.road,landing.p.s,n)
        for(const ports of road.ports)ports.push({s,node:n})
      }else{
        // Join directions in the clear area in front of the barricade.
        const turn={...p,turn:true}
        for(const ports of road.ports)ports.push({s,node:turn})
      }
    }
  }
  for(const ramp of ramps)for(const end of [ramp.from,ramp.to]){
    if(!end.road.level)continue
    const ports=end.road.ports[end.heading===1?1:0]
    const port=ports.find(q=>Math.abs(q.s-end.p.s)<.05)
    end.node=port?.node??end.p
    if(!port)ports.push({s:end.p.s,node:end.node})
  }
  for(const road of streets){
    road.cuts.sort((a,b)=>a.s-b.s)
    road.cuts=road.cuts.filter((p,i,list)=>!i||p.s-list[i-1].s>.001)
  }
  for(const n of nodes){
    if(n.arms.length<2)continue
    const choice=n.arms.find(({road,s})=>road.width>=8&&s>19&&s<road.length-19)
    if(!choice)continue
    const first=choice.road.sample(choice.s)
    const second=n.arms.find(({road,s})=>{
      const p=road.sample(s)
      return s>19&&s<road.length-19&&Math.abs(first.nx*p.nx+first.nz*p.nz)<.43
    })
    if(!second)continue
    if([...signals.around(n.x,n.z,44)].some(p=>distance(n,p)<44))continue
    n.signalised=true
    n.axes=[choice,second]
    n.axis=first
    n.signalOffset=(n.id*7)%28
    signals.insert(n,n,n,140)
  }
  const connectors=[]
  // A few survey lines end inside a road's outer lane. Join across
  // asphalt only, with no automatic links across water or decks.
  for(const n of nodes.slice()){
    if(n.arms.length!==1)continue
    const {road:owner,s:station}=n.arms[0]
    if(station>.001&&station<owner.length-.001)continue
    let best=Infinity,meeting
    for(const {road,a,b,dx,dz,ds} of segments.at(n.x,n.z)){
      if(road.service||road.level||road===n.arms[0].road)continue
      const t=project(a,b,n.x,n.z),p={x:a.x+dx*t,z:a.z+dz*t}
      const d=distance(p,n)
      if(d<.02||d>road.width-.2||d>=best)continue
      best=d;meeting={p,road,s:a.s+t*ds}
    }
    if(!meeting)continue
    const {p,road,s}=meeting
    const crossing=node(p)
    pin(road,s,crossing)
    connectors.push({a:n,b:crossing,name:road.name})
    road.cuts.sort((a,b)=>a.s-b.s)
  }
  return {nodes,signals,guide(add){
    function section(road,start,end,side){
      const a=start.s,b=end.s
      if(b-a<.001)return
      const path=[road.sample(a)]
      for(const p of road.line)if(p.s>a+.001&&p.s<b-.001)path.push(p)
      path.push(road.sample(b))
      if(side===0){
        // Navigation follows right-hand traffic in both directions.
        const side=road.oneWay?0:2
        if(road.oneWay!==-1)add(road.name,start.node,end.node,path.map(p=>offset(p,side)),0,null,road)
        if(road.oneWay!==1)add(road.name,end.node,start.node,path.reverse().map(p=>offset(p,-side)),0,null,road)
      }else{
        // Keep through traffic in the middle lane. Every ramp port
        // meets the outer lane at its own elevation and travel heading.
        const line=path.map(p=>{
          const t=Math.max(0,1-Math.min(p.s-a,b-p.s)/128)
          return offset(p,side*(6.4+4.2*t*t*(3-2*t)))
        })
        for(const [pt,port] of [[line[0],start],[line.at(-1),end]]){
          if(port.node.id!=null||port.node.turn)Object.assign(pt,port.node)
        }
        if(side>0)add(road.name,start.node,end.node,line,0,null,road)
        else add(road.name,end.node,start.node,line.reverse(),0,null,road)
      }
    }
    for(const road of streets){
      const {cuts}=road
      for(let i=1;i<cuts.length;i++)if(cuts[i].s>cuts[i-1].s+.001)section(road,cuts[i-1],cuts[i],0)
    }
    for(const {name,a,b} of connectors){
      add(name,a,b,[a,b]);add(name,b,a,[b,a])
    }
    for(const road of highways)road.ports.forEach((ports,i)=>{
      ports.sort((a,b)=>a.s-b.s)
      for(let j=1;j<ports.length;j++)section(road,ports[j-1],ports[j],i===0?-1:1)
    })
    for(const r of ramps){
      const name=r.entry?'Entrance '+r.entry+' · '+r.destination:r.destination
      add(name,r.from.node,r.to.node,r.line,0,r.number,r)
    }
  }}
}
