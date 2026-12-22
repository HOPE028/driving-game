import {stopPosition} from './gotham-crossings.js'
import {closestStreet,distance,nearest,offset,project,spatial} from './gotham-network.js'

const dot=(a,b)=>a.nx*b.nx+a.nz*b.nz
const legs=n=>n.arms.reduce((k,{s,road:r})=>k+Number(s>4)+Number(s<r.length-4),0)

// A typical Diamond block is 290 m. At 38 km/h a driver takes one
// cycle between avenues and half a cycle to reach the diagonal. Opposite
// directions can share the same green, even at the crossing on Sixth.
function theatreOffset(heads){
  const square=heads.find(a=>a.road.name==='Times Square')
  const sixth=heads.find(a=>a.road.name==='Diamond 6 St')
  if(square&&sixth)return 14*(1-square.axis)
  if(!heads.some(a=>/^Diamond [2-5] Ave$/.test(a.road.name)))return
  if(square)return 14*square.axis
  if(sixth)return 14*(1-sixth.axis)
}

// Count actual approaches, including the incoming slip but never the
// outgoing one. On a bend use the tangent at the stop bar. The averaged
// tangent at the common vertex can point between two different streets.
function streetControls(nodes,ramps,signals,segments){
  for(const ramp of ramps)if(!ramp.to.road.level){
    const n=ramp.to.node
    n.slips??=[]
    n.slips.push(ramp)
  }
  const candidates=[]
  for(const n of nodes){
    n.legs=legs(n)
    const slips=n.slips??[]
    if(n.legs<3&&!slips.length)continue
    const arms=n.arms.filter(a=>!a.road.beach)
    const avenues=arms.filter(a=>a.road.width>=8).length
    const complex=n.legs>=5
    const sideStreet=n.legs===3&&arms.some(a=>Math.min(a.s,a.road.length-a.s)<4)
    const incoming=[]
    function add(road,s,dir){
      const room=dir>0?s:road.length-s
      if(room<12||road.oneWay&&road.oneWay!==dir)return
      const p=road.sample(s-dir*18)
      incoming.push({road,s,dir,nx:p.nx*dir,nz:p.nz*dir,room})
    }
    for(const {road,s} of arms)for(const dir of [1,-1])add(road,s,dir)
    for(const r of slips)add(r,r.length,1)
    const crossing=incoming.some(a=>a.road.kind==='ramp'&&
      incoming.some(c=>c.road!==a.road&&Math.abs(dot(a,c))<.73))
    const priority=complex?5:slips.length&&(n.legs>=3||crossing)?4:
      avenues>=2&&n.legs>=3?3:avenues&&n.legs===4?2:0
    if(priority||sideStreet||slips.length)candidates.push({n,incoming,priority})
  }
  // A junction with five or more legs takes precedence over an ordinary
  // crossing a few metres away. Do not stack two sets of stop bars.
  candidates.sort((a,b)=>b.priority-a.priority||a.n.id-b.n.id)
  let row=0
  for(const {n,incoming,priority} of candidates){
    const close=priority<5&&[...signals.around(n.x,n.z,41)].some(p=>distance(n,p)<41)
    const heads=[]
    incoming.sort((a,b)=>Number(!!a.road.level)-Number(!!b.road.level)||b.road.width-a.road.width)
    for(const a of incoming){
      // Co-linear streets from adjacent districts sometimes share their
      // final metres. Hang a single set of heads over the combined mouth.
      const lead=heads.find(h=>dot(a,h)>.94)
      if(lead)a.lead=lead
      else heads.push(a)
    }
    if(priority&&!close&&heads.length>=2){
      let phases=0
      for(const a of heads){
        if(a.axis!=null)continue
        a.axis=phases++
        let opposite,match=-.945
        for(const b of heads)if(b.axis==null&&dot(a,b)<match){
          match=dot(a,b)
          opposite=b
        }
        if(opposite)opposite.axis=a.axis
      }
      if(phases>=2){
        n.signalised=true
        n.phaseCount=phases
        n.firstRow=row
        row+=phases
        const offset=phases===2?theatreOffset(heads):undefined
        n.signalOffset=offset??n.id*7%(14*phases)
        n.heads=heads
        signals.insert(n,n,n,150)
      }
    }
    n.approaches=[]
    for(const a of incoming){
      const {road,s,dir}=a
      const ramp=road.kind==='ramp'
      const minor=Math.min(s,road.length-s)<4
      if(!n.signalised&&!ramp&&(!minor||n.slips||n.legs!==3||a.lead))continue
      if(!n.signalised&&!ramp&&incoming.filter(b=>b.road!==road).length<2)continue
      a.axis=(a.lead??a).axis
      a.yield=!n.signalised
      // Name the cross street even at shallow forks. An outgoing
      // one-way can be the cross street without an incoming head.
      let cross,best=-Infinity
      for(const other of n.arms)if(other.road!==road){
        const p=other.road.sample(other.s)
        const score=1-Math.abs(dot(p,a))+other.road.width*.027
        if(score>best){cross=other.road;best=score}
      }
      a.street=(cross??road.to?.road??n.arms[0].road).name
      const wide=Math.max(0,...n.arms.map(b=>b.road===road?0:b.road.width))
      let stop=Math.max(14,wide+5.3)+(n.legs>=5?5:0)
      if(a.yield&&ramp){
        // Put the teeth before the asphalt overlaps, even on a shallow
        // merge where the two roads are parallel for a long distance.
        while(stop<Math.min(190,s*.45)){
          const p=road.sample(s-stop)
          if(p.y>1||nearest(road.to.road,p).error>road.to.road.width+3)break
          stop+=2
        }
      }
      a.stop=Math.min(a.room-2,stop)
      if(!ramp&&!a.lead){
        const position=stopPosition(segments,a,a.stop)
        a.stop=position.stop
        a.zebra=position.zebra&&!a.yield
      }
      a.bar=s-dir*a.stop
      a.point=road.sample(a.bar)
      a.node=n
      n.approaches.push(a)
      road.controls??=[]
      road.controls.push(a)
    }
  }
}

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
    if(!port)ports.push({s:end.p.s,node:end.node,connection:end})
  }
  for(const road of streets){
    road.cuts.sort((a,b)=>a.s-b.s)
    road.cuts=road.cuts.filter((p,i,list)=>!i||p.s-list[i-1].s>.001)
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
  streetControls(nodes,ramps,signals,segments)
  for(const road of [...streets,...ramps])road.controls?.sort((a,b)=>a.bar-b.bar)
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
        // Guide each highway section through the junction. Only move
        // to a parallel lane on the exposed side of a merge or exit.
        const line=path.map(p=>{
          const q=offset(p,side*6.4)
          for(const port of [start,end]){
            const e=port.connection
            if(!e||e.exit!==(side>0?port===end:port===start))continue
            const t=1-Math.abs(p.s-port.s)/Math.min(245,e.run*.82,(b-a)*.5)
            if(t<=0)continue
            const shift=6.4+(e.centre-6.4)*t*t*(3-2*t)
            q[e.exit?'depart':'join']=offset(p,side*shift)
          }
          return q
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
