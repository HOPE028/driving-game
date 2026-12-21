// Road sections, junctions and parapets share coordinates in metres.
// +Z points south. A road's right vector is (nx,nz), tangent (nz,-nx).
import {roadLine,deckRails,deckSurface} from './city-deck.js'

export const exits=[
  {x:0,z:-705,dx:0,dz:-1,halfWidth:10},
  {x:620,z:-84,dx:1,dz:0,halfWidth:10},
  {x:-628,z:64,dx:-1,dz:0,halfWidth:10},
  {x:121,z:636,dx:0,dz:1,halfWidth:10}
]

const pi=Math.PI
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const p=(x,z)=>({x,z})
const mix=(a,b,t)=>a+(b-a)*t

// A radial approach meets a flat chord across the circle. This leaves a
// real opening in the rail without gaps or coplanar asphalt under the join.
function hub(name,x,z,y,outer,inner){
  return {name,x,z,y,outer,inner,radius:(outer+inner)/2,mouths:[],edges:[]}
}
const north=hub('Kōyō Circle',0,-900,3,58,20)
const east=hub('Minato Circle',850,-84,3,58,20)
const temple=hub('Maple Pass',-595,-970,26,40,11)
// Leave space for a wide wet slide and the car's overhang before the
// circulating lane. Keep the same entry radius as the other approaches.
const dock=hub('Harbour Drift Pier',965,432,1,62,0)
const west=hub('Cedar Circle',-844,64,3,55,20)
const mill=hub('Inari Mill',-1140,805,5,57,23)
const south=hub('Lantern Circle',121,852,3,56,19)
export const circles=[north,east,temple,dock,west,mill,south]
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
  const line=roadLine(start,curves,profile),path=[]
  const length=line.at(-1).s,last=curves.at(-1)
  function join(p){
    if(p.h)path.push({x:p.h.x+p.dx*p.h.radius,z:p.h.z+p.dz*p.h.radius,y:p.y})
  }
  join(start)
  path.push(...line)
  join(last[2])
  routes.push(Object.assign(path,{name,halfWidth:width}))
  decks.push({name,line,width,length,start,end:last[2]})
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

// The western shore is land. A winding mountain road and a low farm
// road connect the two old turning circles to a second way around town.
road('West Ramp',exits[2],10,[[p(-680,64),p(-740,64),mouth(west,1,0,10)]],approach)
road('South Ramp',exits[3],10,[[p(121,687),p(121,741),mouth(south,0,-1,10)]],approach)
const ridge=road('Hinoki Pass',mouth(temple,-1,0,7),7,[
  [p(-815,-970),p(-884,-1160),p(-1080,-1160)],
  [p(-1260,-1160),p(-1425,-1110),p(-1425,-938)],
  [p(-1425,-736),p(-1080,-902),p(-1080,-755)],
  [p(-1080,-596),p(-1465,-786),p(-1465,-575)],
  [p(-1465,-421),p(-1230,-410),p(-1105,-410)],
  [p(-944,-410),p(-844,-342),p(-844,-213)],
  [p(-844,-151),p(-844,-70),mouth(west,0,-1,7)]
],[[0,26],[.25,49],[.4,47],[.72,21],[.96,3],[1,3]])
const valley=road('Inari Valley',mouth(west,0,1,7),7,[
  [p(-844,247),p(-957,239),p(-957,339)],
  [p(-957,450),p(-805,453),p(-805,528)],
  [p(-805,690),p(-1140,508),mouth(mill,0,-1,7)]
],[[0,3],[.38,1.5],[.71,7],[1,5]])
// A quieter high-speed detour bypasses the village and its junctions.
road('Nishi Expressway',mouth(west,-1,0,10),10,[
  [p(-1228,64),p(-1570,-59),p(-1570,317)],
  [p(-1570,683),p(-1530,805),mouth(mill,-1,0,10)]
],[[0,3],[.4,24],[.59,24],[1,5]])
const viaduct=road('Hoshino Bridge',mouth(mill,1,0,10),10,[
  [p(-835,805),p(-939,1075),p(-684,1075)],
  [p(-568,1075),p(-396,1075),p(-282,1075)],
  [p(-99,1075),p(-128,852),mouth(south,-1,0,10)]
],[[0,5],[.35,18],[.65,18],[1,3]])
const market=road('Fish Market',mouth(south,1,0,7),7,[
  [p(318,852),p(354,1008),p(479,1008)],
  [p(637,1008),p(700,870),p(827,870)],
  [p(1051,870),p(965,717),mouth(dock,0,1,7)]
],[[0,3],[.21,5],[.5,2],[1,1]])

for(const h of circles){
  const path=[]
  const steps=h.steps=96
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
let walls
const barriers=()=>walls??=deckRails(decks,circles,
  (line,b)=>line===bay&&b.x>274&&b.x<1250&&b.z< -1419.99,
  line=>line===ridge||line===valley||line===market)
export const routeRails=()=>barriers().rails
export function routeContact(car){
  // Hikari has a single drivable surface here. A 2D probe (for example,
  // a recovery position) belongs to the local deck, including in the hills.
  if(car.groundY==null&&car.bottomY==null&&car.y==null)car={...car,groundY:routeHeight(car.x,car.z)}
  return barriers().contact(car)
}
const surface=deckSurface(decks)

export function routeSurface(x,z){
  if(z>exits[0].z&&x<exits[1].x&&x>exits[2].x&&z<exits[3].z)return null
  for(const h of circles){
    const dx=x-h.x,dz=z-h.z,r=Math.sqrt(dx*dx+dz*dz)
    if(r>h.outer+10||h.mouths.some(m=>dx*m.dx+dz*m.dz>m.length))continue
    return {s:0,index:0,name:h.name,roundabout:true,nx:r?-dx/r:1,nz:r?-dz/r:0,baseY:h.y,height:0,
      grade:0,curvatureY:0,surface:'asphalt',grip:1,halfWidth:h.outer-h.radius,
      barrier:h.outer-h.radius,lateral:h.radius-r}
  }
  return surface(x,z)
}
export const routeHeight=(x,z)=>routeSurface(x,z)?.baseY??0
export const routeName=(x,z)=>routeSurface(x,z)?.name

// A tangent into and out of the clockwise ring, in the local frame
// of each mouth. A driver may go right around to the same road.
export const ringRadius=h=>h===dock?h.outer-13:h.radius
function turn(from,to,sign=1){
  const h=from.h,radius=ringRadius(h),points=[]
  function bend(mouth,exit){
    const R=mouth.length
    const a=(R*R-radius*radius)/(2*radius),angle=Math.atan(a/R)
    const curve=[]
    for(let i=1;i<=14;i++){
      const t=i/14*(pi/2-angle)
      const u=R-a*Math.sin(t),v=(exit?-sign:sign)*a*(1-Math.cos(t))
      curve.push(p(mouth.dx*u-mouth.dz*v,mouth.dz*u+mouth.dx*v))
    }
    return {curve,angle}
  }
  const first=bend(from,false),last=bend(to,true)
  points.push(...first.curve)
  const start=Math.atan2(from.dz,from.dx)+sign*first.angle
  let end=Math.atan2(to.dz,to.dx)-sign*last.angle
  if(sign*(end-start)<0)end+=sign*2*pi
  const steps=Math.ceil(Math.abs(end-start)*radius/1.65)
  for(let i=1;i<steps;i++){
    const angle=mix(start,end,i/steps)
    points.push(p(Math.cos(angle)*radius,Math.sin(angle)*radius))
  }
  points.push(...last.curve.reverse())
  return points.map(p=>({x:h.x+p.x,z:h.z+p.z,y:h.y,grade:0,speed:7}))
}

function lane(legs,sign=1){
  const path=[]
  const roads=legs.map(([line,speed,reverse])=>{
    const {start,end,length}=decks.find(d=>d.line===line)
    const path=line.map(({x,y,z,s,grade})=>{
      const d=Math.min(s,length-s)
      return {x,y,z,grade:reverse?-grade:grade,speed:Math.min(speed,Math.sqrt(49+4*d)),
        entry:speed>20?(reverse?length-s:s):-1,merge:speed>20?(reverse?s:length-s):-1}
    })
    return reverse?{path:path.reverse(),from:end,to:start}:{path,from:start,to:end}
  })
  for(const [i,road] of roads.entries()){
    path.push(...road.path,...turn(road.to,roads[(i+1)%roads.length].from,sign))
  }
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

function interpolate(route,d,offset){
  const {path}=route
  let i=0,j=path.length-1
  while(j-i>1){
    const mid=(i+j)>>1
    if(path[mid].s<=d)i=mid
    else j=mid
  }
  const a=path[i],b=path[j],t=(d-a.s)/(b.s-a.s)
  const nx=mix(a.nx,b.nx,t),nz=mix(a.nz,b.nz,t)
  const grade=mix(a.grade,b.grade,t)
  const entry=a.entry>=0&&b.entry>=0?mix(a.entry,b.entry,t):-1
  const merge=entry<0?-1:mix(a.merge,b.merge,t)
  return {x:mix(a.x,b.x,t)-offset*nx,z:mix(a.z,b.z,t)-offset*nz,y:mix(a.y,b.y,t),
    entry:offset<0?merge:entry,merge:offset<0?entry:merge,
    yaw:Math.atan2(-nz,nx),pitch:Math.atan(grade),grade,speed:mix(a.speed,b.speed,t)}
}

// Traffic uses the same tangents and grade samples as the road mesh.
// Measure the actual centre of the left lane, including through a turn,
// so the wheels travel at the indicated speed even on the tightest arc.
function leftLane(points){
  let length=0
  const path=points.map((p,i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
    const d=dist(a,b)
    const nx=p.nx??(a.z-b.z)/d,nz=p.nz??(b.x-a.x)/d
    return {...p,x:p.x-2*nx,z:p.z-2*nz,nx,nz,entry:-1}
  })
  for(const [i,p] of path.entries()){
    if(i)length+=dist(path[i-1],p)
    p.s=length
  }
  const line={path,length}
  return {length,points:path,sample:(s,side=0)=>interpolate(line,s,side*4)}
}

export function trafficRoad(deck,sign,limit,trim){
  const {line,start,end}=deck
  const points=line.map(({x,y,z,nx,nz,grade})=>({x,y,z,nx:sign*nx,nz:sign*nz,grade:sign*grade,speed:limit}))
  // Grid crossings start just beyond the zebra. A ramp has a straight
  // and level apron, so shorten the first section to that same tangent.
  if(!start.h){
    points[0].x+=trim*start.dx
    points[0].z+=trim*start.dz
  }
  if(sign<0)points.reverse()
  return {...leftLane(points),name:deck.name,sign,limit,from:sign<0?end:start,to:sign<0?start:end}
}

const arcs=new Map()
export function trafficTurn(from,to){
  if(!arcs.has(from))arcs.set(from,new Map())
  const paths=arcs.get(from)
  if(paths.has(to))return paths.get(to)
  const first={x:from.x,y:from.y,z:from.z,nx:from.dz,nz:-from.dx,grade:0,speed:7}
  const last={x:to.x,y:to.y,z:to.z,nx:-to.dz,nz:to.dx,grade:0,speed:7}
  const radius=ringRadius(from.h),r=radius+2
  // Project each entry onto a shared distance round the circle. Once
  // the bend meets the ring, all approaches now agree on metres and gaps.
  const a=(from.length**2-radius**2)/(2*radius)
  const angle=Math.atan(a/from.length)
  const station=(Math.atan2(from.dz,from.dx)+angle)*r-(Math.PI/2-angle)*(a-2)
  const arc={...leftLane([first,...turn(from,to),last]),station,perimeter:2*Math.PI*r}
  paths.set(to,arc)
  return arc
}

const bayLegs=[[bay,26],[coast,14,true]]
let outward,inward,valleyPath
export const coastLoop={
  get length(){return (outward??=lane(bayLegs)).length},
  // Negative offsets travel towards decreasing s. Scale the shorter leg
  // to the same lap parameter and let the caller flip pitch and yaw.
  sample(s,offset=2){
    const loop=coastLoop.length
    const path=offset<0?(inward??=lane(bayLegs,-1)):outward
    return interpolate(path,((s%loop+loop)%loop)*path.length/loop,offset)
  }
}
const valleyLegs=[[ridge,16],[valley,14],[viaduct,25],[market,14]]
export const valleyLoop={
  get length(){
    // Keep the centre of the drift pier open. Follow the outside of
    // the circle before heading back up to the temple on the left.
    valleyPath??=lane([...valleyLegs,...valleyLegs.map(([l,v])=>[l,v,true]).reverse()])
    return valleyPath.length
  },
  sample(s,offset=2){
    const loop=valleyLoop.length
    return interpolate(valleyPath,(s%loop+loop)%loop,offset)
  }
}
