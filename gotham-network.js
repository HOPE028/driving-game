import {position,landAt,beaches} from './gotham-geography.js'
import {streetPlans} from './gotham-boroughs.js'
import {corridors,interchanges,transfers} from './gotham-freeways.js'

export const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)
export const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(n,hi))
const ease=t=>t*t*(3-2*t)
const mix=(a,b,t)=>a+(b-a)*t
const lerp=(a,b,t)=>({x:mix(a.x,b.x,t),z:mix(a.z,b.z,t)})
export const offset=(p,w=0,u=0)=>({x:p.x+p.nx*w+p.nz*u,z:p.z+p.nz*w-p.nx*u,y:p.y})
const empty=[]
const gridSize=96
const cell=x=>Math.floor(x/gridSize)

// One spatial index for tyre queries, bridge supports, local traffic,
// chunk generation and the minimap. Large distances never require a
// city-wide scan during a drive.
export function spatial(){
  const grid=new Map()
  function insert(object,a,b=a,pad=0){
    const r=cell(Math.max(a.x,b.x)+pad),end=cell(Math.max(a.z,b.z)+pad)
    for(let z=cell(Math.min(a.z,b.z)-pad);z<=end;z++){
      for(let x=cell(Math.min(a.x,b.x)-pad);x<=r;x++){
        const key=x+z*65536
        if(!grid.has(key))grid.set(key,[])
        grid.get(key).push(object)
      }
    }
  }
  function at(x,z){return grid.get(cell(x)+cell(z)*65536)??empty}
  function around(x,z,r){
    const nearby=new Set()
    const right=cell(x+r),end=cell(z+r)
    for(let j=cell(z-r);j<=end;j++)for(let i=cell(x-r);i<=right;i++){
      const entries=grid.get(i+j*65536)
      if(entries)for(const entry of entries)nearby.add(entry)
    }
    return nearby
  }
  return {insert,at,around}
}

export function project(a,b,x,z){
  const dx=b.x-a.x,dz=b.z-a.z,d=dx*dx+dz*dz
  return d?clamp(((x-a.x)*dx+(z-a.z)*dz)/d):0
}
export function nearest(road,p){
  let best=Infinity,at=0
  const {line}=road
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],t=project(a,b,p.x,p.z)
    const error=(p.x-mix(a.x,b.x,t))**2+(p.z-mix(a.z,b.z,t))**2
    if(error<best){best=error;at=mix(a.s,b.s,t)}
  }
  return {...road.sample(at),error:Math.sqrt(best)}
}

function curve(points){
  const line=[points[0]]
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1]
    const u=distance(a,b),v=distance(b,c),trim=Math.min(333,.46*u,.46*v)
    const left=lerp(b,a,trim/u),right=lerp(b,c,trim/v)
    const n=Math.max(6,Math.ceil(trim/10))
    for(let j=0;j<=n;j++){
      const t=j/n
      line.push(lerp(lerp(left,b,t),lerp(b,right,t),t))
    }
  }
  line.push(points.at(-1))
  return line
}

function measured(road,points,step){
  const line=road.line=[]
  let before=points[0]
  line.push({...before,s:0})
  for(const p of points.slice(1)){
    const length=distance(before,p),start=line.at(-1).s
    if(length<.01)continue
    const count=Math.ceil(length/step)
    for(let i=1;i<=count;i++){
      const t=i/count
      line.push({...lerp(before,p,t),s:start+t*length})
    }
    before=p
  }
  for(let i=0;i<line.length;i++){
    const p=line[i],a=line[i-1]??p,b=line[i+1]??p
    const len=distance(a,b)||1
    p.nx=(a.z-b.z)/len
    p.nz=(b.x-a.x)/len
    p.y=p.grade=0
  }
  road.length=line.at(-1).s
  road.sample=s=>{
    s=clamp(s,0,road.length)
    let lo=0,hi=line.length-1
    while(hi-lo>1){
      const i=lo+hi>>1
      if(line[i].s<s)lo=i
      else hi=i
    }
    const a=line[lo],b=line[hi],t=(s-a.s)/(b.s-a.s)
    const nx=mix(a.nx,b.nx,t),nz=mix(a.nz,b.nz,t),len=Math.hypot(nx,nz)||1
    return {...lerp(a,b,t),nx:nx/len,nz:nz/len,y:mix(a.y,b.y,t),grade:mix(a.grade,b.grade,t),s}
  }
  road.open=[[],[]]
  return road
}

function lift(road,height){
  const {line}=road
  for(const p of line)p.y=height(p.s)
  for(let i=0;i<line.length;i++){
    const a=line[i-1]??line[i],b=line[i+1]??line[i]
    line[i].grade=(b.y-a.y)/(b.s-a.s)
  }
}

function expressway(road){
  const {closed,level}=road
  road.width=13.65
  road.exits=[]
  measured(road,curve(road.control),36)
  const mark=(u,v)=>nearest(road,position(u,v)).s
  road.bridges=road.spans.map(([x,z,u,v])=>[mark(x,z),mark(u,v)])
  const deck=[0,9,18,18,9,18,9,27][level]
  // Both ends meet Aparo Quay at grade before going under Trigate.
  const apron=road.key==='crosstown'?88:0
  lift(road,s=>{
    let y=deck
    for(const [a,b] of road.bridges){
      const t=clamp(Math.min(s-a,b-s)/Math.min((b-a)*.48,515))
      y+=ease(t)*10
    }
    const descent=road.key==='crosstown'?610:road.key==='brown'?179:deck*12
    if(!(closed&1))y*=ease(clamp((s-apron)/Math.max(155,deck*12)))
    if(!(closed&2))y*=ease(clamp((road.length-s-apron)/Math.max(155,descent)))
    return y
  })
  return road
}

function cubic(a,b,c,d){
  const points=[]
  const steps=Math.max(18,Math.ceil((distance(a,b)+distance(b,c)+distance(c,d))/9))
  for(let i=0;i<=steps;i++){
    const t=i/steps
    const ab=lerp(a,b,t),bc=lerp(b,c,t),cd=lerp(c,d,t)
    points.push(lerp(lerp(ab,bc,t),lerp(bc,cd,t),t))
  }
  return points
}

// Survey-specific setbacks (metres along the two parent roads). Keep
// the toes clear of parallel streets and the urban flyovers clear of
// each other. Levels 100 onward enumerate off/on pairs then transfers.
const setbacks={
  105:[0,-55],107:[-55,0],110:[0,55],111:[0,55],113:[55,0],
  114:[110,0],115:[55,0],117:[-55,-110],118:[0,-15],120:[0,110],
  121:[85,0],122:[165,35],125:[85,0],139:[-85,0],144:[-110,0],
  145:[0,55],159:[55,-55],160:[55,0],166:[55,0],170:[0,-140],
  177:[0,385],183:[0,115],196:[0,55],197:[0,140],201:[-55,0]
}

function shift(end,metres){
  if(!metres)return end
  const {road,p,heading}=end
  const s=clamp(p.s+metres,0,road.length)
  return road.level?endAt(road,s,heading):{road,p:road.sample(s),heading}
}

function gradeLink(from,to,name,number,level){
  const adjust=setbacks[level]
  if(adjust){
    from=shift(from,adjust[0])
    to=shift(to,adjust[1])
  }
  const {p:a,heading:u}=from,{p:b,heading:v}=to
  const lead=Math.min(distance(a,b)*.42,236)
  const c=from.road.level?offset(a,u*lead*.16,lead*u):lerp(a,b,.34)
  const d=to.road.level?offset(b,v*lead*.16,-lead*v):lerp(b,a,.34)
  const road=measured({from,to,kind:'ramp',name,number,level,width:4.6},cubic(a,c,d,b),12)
  // Flat join sections keep the tyres on one plane until the taper
  // is clear of the outer lane. The shoulder opens only on this side.
  const run=Math.min(44,road.length*.13)
  const first=a.y+u*a.grade*run,last=b.y-v*b.grade*run
  lift(road,s=>{
    if(s<run)return a.y+u*a.grade*s
    if(s>road.length-run)return b.y-v*b.grade*(road.length-s)
    const length=road.length-2*run
    const grade=Math.min(length,Math.max(128,Math.abs(first-last)*13.2))
    const at=!from.road.level?(s-run)/grade:!to.road.level?1-(road.length-s-run)/grade:(s-run)/length
    return mix(first,last,ease(clamp(at)))
  })
  for(const [end,sign] of [[from,1],[to,-1]]){
    if(!end.road.level)continue
    const {road:main,p,heading}=end
    const away=sign*heading
    if(sign===1)main.exits.push(road)
    const side=main.open[heading<0?0:1]
    const window=[p.s-away*10,p.s+away*run]
    for(const q of sign===1?road.line:[...road.line].reverse()){
      if(Math.abs((sign===1?0:road.length)-q.s)>road.length*.52)break
      const near=nearest(main,q)
      if(near.error>main.width+road.width+2)break
      window[1]=near.s+away*12
    }
    side.push(window.sort((a,b)=>a-b))
  }
  return road
}

function endAt(road,s,heading){
  const p=road.sample(s)
  return {road,heading,p:{...p,...offset(p,heading*10.6)}}
}

export function closestStreet(streets,p){
  let road,at,best=Infinity
  for(const street of streets){
    const {bounds:b}=street
    if(p.x<b.x-best||p.z<b.z-best||p.x>b.u+best||p.z>b.v+best)continue
    const q=nearest(street,p)
    if(q.error>=best)continue
    at=q;road=street;best=q.error
    if(best<.001)break
  }
  return {road,p:at}
}

function localExits(streets,main,ramps){
  for(const [i,[key,x,z,u,v,name]] of interchanges.entries()){
    const road=main.get(key)
    const exit=closestStreet(streets,position(u,v))
    const p=exit.p
    const foot=nearest(road,p),placement=nearest(road,position(x,z))
    const direction=Math.sign((p.x-foot.x)*foot.nx+(p.z-foot.z)*foot.nz)||1
    // Set a diamond back from the centreline when the mapped street
    // sits immediately underneath it. Do not punch a hole in the deck.
    const s=clamp(foot.s+clamp(placement.s-foot.s,-47,47),600,road.length-600)
    const wing=Math.max(365,foot.y*28)
    const start=endAt(road,s-wing*direction,direction),end=endAt(road,s+wing*direction,direction)
    const across=Math.abs(p.nx*foot.nx+p.nz*foot.nz)<.74
    const sign=Math.sign(across?direction*(foot.nx*p.nz-foot.nz*p.nx):direction*(p.nx*foot.nx+p.nz*foot.nz))||1
    const make=()=>({road:exit.road,p,heading:sign})
    const leave=make(),join=make()
    if(across)join.heading=-sign
    const number=i+1
    ramps.push(gradeLink(start,leave,name,number,100+ramps.length))
    ramps.push(gradeLink(join,end,road.name,null,100+ramps.length))
  }
}

function bypasses(main,ramps){
  for(const [one,two,x,z] of transfers){
    for(const [a,b] of [[main.get(one),main.get(two)],[main.get(two),main.get(one)]]){
      const p=nearest(a,position(x,z)),q=nearest(b,position(x,z))
      for(const direction of [1,-1]){
        const turn=direction*Math.sign(p.nx*q.nz-p.nz*q.nx)
        const approach=p.s-direction*338,merge=q.s+turn*338
        if(approach<140||merge<140||approach>a.length-140||merge>b.length-140)continue
        const from=endAt(a,approach,direction),to=endAt(b,merge,turn)
        if(distance(from.p,to.p)<240)continue
        ramps.push(gradeLink(from,to,b.name,interchanges.length+1+ramps.filter(r=>r.from.road.level&&r.to.road.level).length,100+ramps.length))
      }
    }
  }
}

// Start the climb in the first clear strip between streets. Where a
// slip lies across an intersection, keep that entire junction at grade.
// Only the final six metres of rise constrain headroom under the deck.
function clearance(r,streets){
  const forward=r.kind==='highway'?!(r.closed&1):!r.from.road.level
  const backward=r.kind==='highway'?!(r.closed&2):!r.to.road.level
  for(const sign of [1,-1]){
    if(sign>0?!forward:!backward)continue
    if(sign<0&&r.key==='crosstown')continue
    const from=s=>sign>0?s:r.length-s
    const limit=Math.min(520,r.length*(r.kind==='highway'?.48:.73))
    const gap=r.kind==='highway'?r.width:5
    let start=12,clear=false
    for(let u=0;u<limit;u+=6){
      const p=r.sample(from(u))
      if(u>start+88){clear=true;break}
      for(const {a,b,road,dx,dz} of streets.at(p.x,p.z)){
        if(road.level)continue
        const t=project(a,b,p.x,p.z)
        if((p.x-a.x-dx*t)**2+(p.z-a.z-dz*t)**2<(road.width+gap+3)**2){
          start=u+8
          break
        }
      }
    }
    if(!clear)continue
    const end=Math.min(limit+52,Math.max(start+120,r.kind==='highway'?start+270:limit))
    const h=r.sample(from(end)).y
    if(h<5.5||end-start<h*9.7)continue
    const run=Math.min(h*12.5,end-start),blend=run*.16
    const slope=h/(run-blend)
    // Linear centre with parabolic vertical curves at both ends.
    lift(r,s=>{
      const t=from(s)-start
      if(t<0)return 0
      if(t>=run)return from(s)>end?r.sample(s).y:h
      if(t<blend)return slope*t*t/(2*blend)
      if(t>run-blend)return h-slope*(run-t)**2/(2*blend)
      return slope*(t-blend*.5)
    })
  }
}

export function roadNetwork(){
  const streets=streetPlans()
  for(const road of streets){
    const {line}=road
    road.width=road.kind==='street'?5.7:road.kind==='bridge'?9.4:8.55
    road.level=0
    const x=line.map(p=>p.x),z=line.map(p=>p.z)
    road.bounds={x:Math.min(...x),z:Math.min(...z),u:Math.max(...x),v:Math.max(...z)}
    measured(road,line,74)
  }
  // Reserve an unobstructed slip to each beach before lots are placed.
  // Terminate on dry sand and leave the full length of the beach open.
  for(const beach of beaches){
    const end=beach.point(beach.length/2,-17)
    const {p}=closestStreet(streets,beach.point(beach.length/2,-5))
    const road=measured({kind:'street',name:beach.name,width:5.7,level:0,beach},[p,end],36)
    road.bounds={x:Math.min(p.x,end.x),z:Math.min(p.z,end.z),
      u:Math.max(p.x,end.x),v:Math.max(p.z,end.z)}
    streets.push(road)
  }
  const segments=spatial()
  function add(road,id){
    road.id=id
    const {line}=road
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],dx=b.x-a.x,dz=b.z-a.z,ds=b.s-a.s
      const mid=lerp(a,b,.5)
      const water=!landAt(mid.x,mid.z)
      const segment={a,b,dx,dz,ds,road,mid,water,i}
      segments.insert(segment,a,b,road.width+8)
    }
  }
  streets.forEach(add)
  const highways=corridors().map(expressway)
  for(const road of highways)clearance(road,segments)
  const main=new Map(highways.map(r=>[r.key,r]))
  const ramps=[]
  localExits(streets,main,ramps)
  bypasses(main,ramps)
  for(const ramp of ramps)clearance(ramp,segments)
  const lines=[...streets,...highways,...ramps]
  for(let i=streets.length;i<lines.length;i++)add(lines[i],i)
  return {lines,streets,highways,ramps,segments,main}
}
