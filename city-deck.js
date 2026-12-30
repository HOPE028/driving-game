// Cubic centreline, grade, suspension queries and solid rails shared by
// the two cities. Build spatial indices lazily on the first live drive.
import {contactOverlap} from './vehicle-contact.js'

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const mix=(a,b,t)=>a+(b-a)*t
const clamp=t=>Math.min(1,Math.max(0,t))
// Keep the distance along the deck and the side of the road so the
// reflectors can stay aligned across opposing shoulders and exit tapers.
const right=(p,w)=>({x:p.x+p.nx*w,z:p.z+p.nz*w,y:p.y,s:p.s,side:Math.sign(w)})
const cell=(x,z)=>Math.floor(x/32)+Math.floor(z/32)*1024
function index(grid,entry,a,b,pad){
  const x0=Math.floor((Math.min(a.x,b.x)-pad)/32),x1=Math.floor((Math.max(a.x,b.x)+pad)/32)
  const z0=Math.floor((Math.min(a.z,b.z)-pad)/32),z1=Math.floor((Math.max(a.z,b.z)+pad)/32)
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
    const id=x+z*1024
    if(!grid.has(id))grid.set(id,[])
    grid.get(id).push(entry)
  }
}

export function roadLine(start,curves,profile){
  const line=[]
  const first=curves[0],last=curves.at(-1)
  function add(x,z){
    const d=line.length?dist(line.at(-1),{x,z}):0
    line.push({x,z,s:(line.at(-1)?.s??0)+d})
  }
  add(start.x,start.z)
  for(const [b,c,d] of curves){
    const a=line.at(-1)
    const count=Math.ceil((dist(a,b)+dist(b,c)+dist(c,d))/6)
    for(let i=1;i<=count;i++){
      const t=i/count,u=1-t
      const at=k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k]
      add(at('x'),at('z'))
    }
  }
  const length=line.at(-1).s
  for(const [i,p] of line.entries()){
    const a=i===0?start:i===line.length-1?last[1]:line[i-1]
    const b=i===0?first[0]:i===line.length-1?last[2]:line[i+1]
    const len=dist(a,b)
    p.nx=(a.z-b.z)/len
    p.nz=(b.x-a.x)/len
    const f=profile.findIndex(([t])=>p.s<=t*length)
    const [u,y0]=profile[Math.max(0,f-1)],[v,y1]=profile[Math.max(1,f)]
    const k=(v-u)*length,t=clamp((p.s-u*length)/k)
    p.y=mix(y0,y1,t*t*(3-2*t))
    p.grade=6*(y1-y0)*t*(1-t)/k
    p.curvatureY=6*(y1-y0)*(1-2*t)/(k*k)
  }
  return line
}

export function deckRails(decks,circles,divided,guardrail=()=>false,caps=[]){
  const rails=[],wallGrid=new Map()
  function rail(a,b,median=false,open=false){
    const yaw=Math.atan2(b.x-a.x,b.z-a.z)
    const wall={x:(a.x+b.x)/2,z:(a.z+b.z)/2,y:(a.y+b.y)/2,yaw,spec:{width:median?.56:.46,length:dist(a,b)+.04}}
    wall.panel={a,b,median,open,breakable:true}
    rails.push(wall.panel)
    index(wallGrid,wall,a,b,5)
  }
  for(const {line,width,halfAt,opening} of decks)for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    for(const side of [-1,1]){
      if(opening?.(a,b,side))continue
      rail(right(a,side*(halfAt?.(a.s,side,b.s)??width)),right(b,side*(halfAt?.(b.s,side,a.s)??width)),false,guardrail(line))
    }
    // Only the divided sections of a deck receive a physical median.
    if(divided(line,b))rail(a,b,true)
  }
  for(const {a,b} of caps)rail(a,b)
  for(const {inner,edges} of circles)for(let i=1;i<edges.length;i++){
    const a=edges[i-1],b=edges[i]
    if(inner)rail(a.inner,b.inner)
    if(!a.mouth||a.mouth!==b.mouth)rail(a.outer,b.outer)
  }
  return {rails,contact(car,damage){
    const walls=wallGrid.get(cell(car.x,car.z))
    let best=null
    if(walls)for(const wall of walls){
      // Flyover rails cannot catch a driver on the road underneath.
      if(Math.abs((car.groundY??car.bottomY??car.y??0)-wall.y)>5)continue
      if(damage?.missing(wall.panel))continue
      const hit=contactOverlap(car,wall)
      if(hit&&(!best||hit.depth>best.depth)){
        best=hit
        if(damage)hit.panel=wall.panel
      }
    }
    return best
  }}
}

export function deckSurface(decks){
  let roadGrid
  return (x,z,level=0)=>{
    if(!roadGrid){
      roadGrid=new Map()
      for(const deck of decks)for(let i=1;i<deck.line.length;i++){
        const a=deck.line[i-1],b=deck.line[i]
        index(roadGrid,{a,b,ds:b.s-a.s,dx:b.x-a.x,dz:b.z-a.z,deck},a,b,deck.width+15)
      }
    }
    const entries=roadGrid.get(cell(x,z))
    let best=null,gap=Infinity,t,checked,allowed
    if(entries)for(const segment of entries){
      const {a,dx,dz,ds,deck}=segment
      // The grid groups adjacent segments from the same deck. Check
      // whether this street runs underneath it just once per query.
      if(deck!==checked){
        checked=deck
        allowed=!deck.accept||deck.accept(x,z,level)
      }
      if(!allowed)continue
      const f=clamp(((x-a.x)*dx+(z-a.z)*dz)/(ds*ds))
      const rx=x-a.x-f*dx,rz=z-a.z-f*dz,d=rx*rx+rz*rz
      if(d>(deck.width+15)**2)continue
      // Compare distance as a fraction of pavement width where a narrow
      // slip road meets a wider carriageway. Hold the current level only
      // while over that road, so the player can enter an elevated ramp.
      let score=d
      if(deck.level!=null){
        score=d/(deck.width*deck.width)
        // Prefer the whole deck, never a particular sample on it. A
        // level change mid-span must not drag the wheels back to the
        // last point carrying the previous level on the same slope.
        if((deck.level===level||deck.upperLevel===level)&&score<1.25)score-=2
      }
      if(score>=gap)continue
      best=segment;gap=score;t=f
    }
    if(!best)return null
    const {a,b,dx,dz,ds,deck}=best
    const s=a.s+t*ds
    const nx=mix(a.nx,b.nx,t),nz=mix(a.nz,b.nz,t),len=Math.hypot(nx,nz)
    const lateral=((x-a.x-t*dx)*nx+(z-a.z-t*dz)*nz)/len
    const width=deck.halfAt?.(s,Math.sign(lateral))??deck.width
    const road={s,index:deck.levelAt?.(s)??deck.level??0,name:deck.name,nx:nx/len,nz:nz/len,baseY:mix(a.y,b.y,t),height:0,
      grade:mix(a.grade,b.grade,t),curvatureY:mix(a.curvatureY,b.curvatureY,t),
      surface:'asphalt',grip:1,halfWidth:width,barrier:width,lateral}
    deck.describe?.(road)
    return road
  }
}
