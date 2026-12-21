// Road sections, junctions and parapets share coordinates in metres.
// +Z points south. A road's right vector is (nx,nz), tangent (nz,-nx).
import {contactOverlap} from './vehicle-contact.js'

export const exits=[
  {x:0,z:-705,dx:0,dz:-1,halfWidth:10},
  {x:620,z:-84,dx:1,dz:0,halfWidth:10}
]

const pi=Math.PI
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const p=(x,z)=>({x,z})
const mix=(a,b,t)=>a+(b-a)*t
const clamp=t=>Math.min(1,Math.max(0,t))
const right=(p,w)=>({x:p.x+p.nx*w,z:p.z+p.nz*w,y:p.y})
const cell=(x,z)=>Math.floor(x/32)+Math.floor(z/32)*1024
let roadGrid,wallGrid
function index(grid,entry,a,b,pad){
  const x0=Math.floor((Math.min(a.x,b.x)-pad)/32),x1=Math.floor((Math.max(a.x,b.x)+pad)/32)
  const z0=Math.floor((Math.min(a.z,b.z)-pad)/32),z1=Math.floor((Math.max(a.z,b.z)+pad)/32)
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
    const id=x+z*1024
    if(!grid.has(id))grid.set(id,[])
    grid.get(id).push(entry)
  }
}

// A radial approach meets a flat chord across the circle. This leaves a
// real opening in the rail without gaps or coplanar asphalt under the join.
function hub(name,x,z,y,outer,inner){
  return {name,x,z,y,outer,inner,radius:(outer+inner)/2,mouths:[],edges:[]}
}
const north=hub('Kōyō Circle',0,-900,3,58,20)
const east=hub('Minato Circle',850,-84,3,58,20)
const temple=hub('Maple Pass',-595,-970,26,40,11)
const dock=hub('Harbour Drift Pier',965,432,1,55,0)
export const circles=[north,east,temple,dock]
function mouth(h,dx,dz,w){
  const length=Math.sqrt(h.outer*h.outer-w*w)
  const p={x:h.x+dx*length,z:h.z+dz*length,y:h.y,h,dx,dz,w,length}
  h.mouths.push(p)
  return p
}

// End the carriageways at a radial chord. The map lines continue to the
// middle of the circulating lanes so the dashboard shows connected roads.
export const routes=[],decks=[]
function road(name,start,width,curves,profile){
  const line=[],path=[]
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
  function join(p){
    if(p.h)path.push({x:p.h.x+p.dx*p.h.radius,z:p.h.z+p.dz*p.h.radius,y:p.y})
  }
  join(start)
  path.push(...line)
  join(last[2])
  routes.push(Object.assign(path,{name,halfWidth:width}))
  decks.push({name,line,width,length})
  return line
}

const approach=[[0,0],[.16,0],[.92,3],[1,3]]
road('North Ramp',exits[0],10,[[p(0,-750),p(0,-795),mouth(north,0,1,10)]],approach)
road('East Ramp',exits[1],10,[[p(680,-84),p(730,-84),mouth(east,-1,0,10)]],approach)
const bay=road('Bay Expressway',mouth(north,0,-1,10),10,[
  [p(0,-1025),p(0,-1090),p(0,-1160)],
  [p(0,-1304),p(116,-1420),p(260,-1420)],
  [p(600,-1420),p(930,-1420),p(1270,-1420)],
  [p(1436,-1420),p(1570,-1286),p(1570,-1120)],
  [p(1570,-820),p(1250,-750),p(1250,-450)],
  [p(1250,-248),p(1109,-84),mouth(east,1,0,10)]
],[[0,3],[.21,24],[.45,24],[.65,8],[.8,14],[1,3]])
const coast=road('Shrine Coast',mouth(north,1,0,6.5),6.5,[
  [p(180,-900),p(170,-1050),p(288,-1050)],
  [p(390,-1050),p(435,-895),p(520,-895)],
  [p(680,-895),p(770,-855),p(770,-755)],
  [p(770,-590),p(950,-620),p(950,-520)],
  [p(950,-390),p(850,-355),mouth(east,0,-1,6.5)]
],[[0,3],[.23,12],[.52,1],[.7,6],[1,3]])
road('Maple Pass',mouth(north,-1,0,7),7,[
  [p(-135,-900),p(-160,-813),p(-240,-813)],
  [p(-360,-813),p(-355,-970),mouth(temple,1,0,7)]
],[[0,3],[.86,26],[1,26]])
road('Harbour Road',mouth(east,0,1,7),7,[
  [p(850,135),p(965,148),mouth(dock,0,-1,7)]
],[[0,3],[.5,1],[1,1]])

for(const h of circles){
  const path=[]
  const steps=96
  const angles=new Set(Array.from({length:steps+1},(_,i)=>i*2*pi/steps))
  for(const m of h.mouths){
    const center=Math.atan2(m.dz,m.dx),half=Math.asin(m.w/h.outer)
    for(const a of [center-half,center+half])angles.add(a<0?a+2*pi:a)
  }
  for(const a of [...angles].sort((x,y)=>x-y)){
    const x=Math.cos(a),z=Math.sin(a)
    const at=r=>({x:h.x+x*r,z:h.z+z*r,y:h.y})
    const m=h.mouths.find(m=>x*m.dx+z*m.dz>=m.length/h.outer-1e-8)
    const edge={inner:at(h.inner),outer:at(m?m.length/(x*m.dx+z*m.dz):h.outer),mouth:m,x,z}
    h.edges.push(edge)
    path.push(at(h.radius))
  }
  routes.push(Object.assign(path,{name:h.name,halfWidth:h.outer-h.radius}))
}

// Only a live city drive needs the collision geometry and spatial indices.
// Garage previews and the phone use the much smaller map lines alone.
let rails
export function routeRails(){
  if(rails)return rails
  rails=[]
  wallGrid=new Map()
  function rail(a,b,median=false){
    const yaw=Math.atan2(b.x-a.x,b.z-a.z)
    const wall={x:(a.x+b.x)/2,z:(a.z+b.z)/2,yaw,spec:{width:median?.56:.46,length:dist(a,b)+.04}}
    rails.push({a,b,median})
    index(wallGrid,wall,a,b,5)
  }
  for(const {line,width} of decks)for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    for(const side of [-width,width])rail(right(a,side),right(b,side))
    // A separate median protects the bridge lanes, ending before the curves.
    if(line===bay&&b.x>274&&b.x<1250&&b.z< -1419.99)rail(a,b,true)
  }
  for(const {inner,edges} of circles)for(let i=1;i<edges.length;i++){
    const a=edges[i-1],b=edges[i]
    if(inner)rail(a.inner,b.inner)
    if(!a.mouth||a.mouth!==b.mouth)rail(a.outer,b.outer)
  }
  return rails
}

export function routeContact(car){
  if(!wallGrid)routeRails()
  const walls=wallGrid.get(cell(car.x,car.z))
  let best=null
  if(walls)for(const wall of walls){
    const hit=contactOverlap(car,wall)
    if(hit&&(!best||hit.depth>best.depth))best=hit
  }
  return best
}

export function routeSurface(x,z){
  if(z>exits[0].z&&x<exits[1].x)return null
  for(const h of circles){
    const dx=x-h.x,dz=z-h.z,r=Math.sqrt(dx*dx+dz*dz)
    if(r>h.outer+10||h.mouths.some(m=>dx*m.dx+dz*m.dz>m.length))continue
    return {s:0,index:0,name:h.name,nx:r?-dx/r:1,nz:r?-dz/r:0,baseY:h.y,height:0,
      grade:0,curvatureY:0,surface:'asphalt',grip:1,halfWidth:h.outer-h.radius,
      barrier:h.outer-h.radius,lateral:h.radius-r}
  }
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
export const routeHeight=(x,z)=>routeSurface(x,z)?.baseY??0
export const routeName=(x,z)=>routeSurface(x,z)?.name

// Both directions keep left. Drivers entering from the east take the long
// clockwise arc to the north exit. Drivers entering from the north turn
// clockwise through one quadrant instead. Tangent arcs ease into the ring.
function turn(h,sign){
  const radius=h.radius,points=[]
  function bend(mouth,exit){
    const R=mouth.length
    const a=(R*R-radius*radius)/(2*radius),angle=Math.atan(a/R)
    const curve=[]
    for(let i=1;i<=14;i++){
      const t=i/14*(pi/2-angle)
      const u=R-a*Math.sin(t),v=sign*a*(1-Math.cos(t))
      curve.push(exit?p(-v,-u):p(u,v))
    }
    return {curve,angle}
  }
  const east=bend(h.mouths.find(m=>m.dx===1),false)
  const north=bend(h.mouths.find(m=>m.dz===-1),true)
  points.push(...east.curve)
  const end=(sign===1?1.5*pi:-.5*pi)-sign*north.angle
  for(let i=1;i<70;i++){
    const angle=mix(sign*east.angle,end,i/70)
    points.push(p(Math.cos(angle)*radius,Math.sin(angle)*radius))
  }
  points.push(...north.curve.reverse())
  return points.map(p=>({x:h.x+p.x,z:h.z+p.z,y:h.y,grade:0,speed:7}))
}

function lane(sign){
  function drive(line,speed,reverse){
    const path=line.map(({x,y,z,s,grade})=>{
      const d=Math.min(s,line.at(-1).s-s)
      return {x,y,z,grade:reverse?-grade:grade,speed:Math.min(speed,Math.sqrt(49+4*d))}
    })
    return reverse?path.reverse():path
  }
  const path=[...drive(bay,26,false),...turn(east,sign),...drive(coast,14,true),...turn(north,sign)]
  let length=0
  for(let i=0;i<path.length;i++){
    const a=path.at(i-1),b=path[(i+1)%path.length],d=dist(a,b)
    const q=path[i]
    q.nx=(a.z-b.z)/d
    q.nz=(b.x-a.x)/d
    q.s=length
    length+=dist(q,b)
  }
  path.push({...path[0],s:length})
  return {path,length}
}
let outward,inward
export const coastLoop={
  get length(){return (outward??=lane(1)).length},
  // Negative offsets travel towards decreasing s. Scale the shorter leg
  // to the same lap parameter and let the caller flip pitch and yaw.
  sample(s,offset=2){
    const loop=coastLoop.length
    const {path,length}=offset<0?(inward??=lane(-1)):outward
    const d=((s%loop+loop)%loop)*length/loop
    let i=0,j=path.length-1
    while(j-i>1){
      const mid=(i+j)>>1
      if(path[mid].s<=d)i=mid
      else j=mid
    }
    const a=path[i],b=path[j],t=(d-a.s)/(b.s-a.s)
    const nx=mix(a.nx,b.nx,t),nz=mix(a.nz,b.nz,t)
    const grade=mix(a.grade,b.grade,t)
    // Distance along the divided section, in the direction of travel.
    // Either end can be the merge back to a single circulating lane.
    const bayLength=bay.at(-1).s
    const entry=d>bayLength?-1:offset<0?bayLength-d:d
    return {x:mix(a.x,b.x,t)-offset*nx,z:mix(a.z,b.z,t)-offset*nz,y:mix(a.y,b.y,t),
      entry,merge:entry<0?-1:bayLength-entry,
      yaw:Math.atan2(-nz,nx),pitch:Math.atan(grade),grade,speed:mix(a.speed,b.speed,t)}
  }
}
