// Cubic centreline, grade, suspension queries and solid rails shared by
// the two cities. Build spatial indices lazily on the first live drive.
import {contactOverlap} from './vehicle-contact.js'

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const mix=(a,b,t)=>a+(b-a)*t
const clamp=t=>Math.min(1,Math.max(0,t))
const right=(p,w)=>({x:p.x+p.nx*w,z:p.z+p.nz*w,y:p.y})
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

export function deckRails(decks,circles,divided,guardrail=()=>false){
  const rails=[],wallGrid=new Map()
  function rail(a,b,median=false,open=false){
    const yaw=Math.atan2(b.x-a.x,b.z-a.z)
    const wall={x:(a.x+b.x)/2,z:(a.z+b.z)/2,yaw,spec:{width:median?.56:.46,length:dist(a,b)+.04}}
    rails.push({a,b,median,open})
    index(wallGrid,wall,a,b,5)
  }
  for(const {line,width} of decks)for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    for(const side of [-width,width])rail(right(a,side),right(b,side),false,guardrail(line))
    // Only the divided sections of a deck receive a physical median.
    if(divided(line,b))rail(a,b,true)
  }
  for(const {inner,edges} of circles)for(let i=1;i<edges.length;i++){
    const a=edges[i-1],b=edges[i]
    if(inner)rail(a.inner,b.inner)
    if(!a.mouth||a.mouth!==b.mouth)rail(a.outer,b.outer)
  }
  return {rails,contact(car){
    const walls=wallGrid.get(cell(car.x,car.z))
    let best=null
    if(walls)for(const wall of walls){
      const hit=contactOverlap(car,wall)
      if(hit&&(!best||hit.depth>best.depth))best=hit
    }
    return best
  }}
}

export function deckSurface(decks){
  let roadGrid
  return (x,z)=>{
    if(!roadGrid){
      roadGrid=new Map()
      for(const {line,width,name} of decks)for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i]
        index(roadGrid,{a,b,ds:b.s-a.s,dx:b.x-a.x,dz:b.z-a.z,name,width},a,b,width+15)
      }
    }
    const entries=roadGrid.get(cell(x,z))
    let best=null,gap=Infinity,t
    if(entries)for(const segment of entries){
      const {a,dx,dz,ds,width}=segment
      const f=clamp(((x-a.x)*dx+(z-a.z)*dz)/(ds*ds))
      const rx=x-a.x-f*dx,rz=z-a.z-f*dz,d=rx*rx+rz*rz
      if(d>=gap||d>(width+15)**2)continue
      best=segment;gap=d;t=f
    }
    if(!best)return null
    const {a,b,dx,dz,ds,width,name}=best
    const nx=mix(a.nx,b.nx,t),nz=mix(a.nz,b.nz,t),len=Math.hypot(nx,nz)
    const lateral=((x-a.x-t*dx)*nx+(z-a.z-t*dz)*nz)/len
    return {s:a.s+t*ds,index:0,name,nx:nx/len,nz:nz/len,baseY:mix(a.y,b.y,t),height:0,
      grade:mix(a.grade,b.grade,t),curvatureY:mix(a.curvatureY,b.curvatureY,t),
      surface:'asphalt',grip:1,halfWidth:width,barrier:width,lateral}
  }
}
