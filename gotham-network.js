import {esplanades} from './gotham-esplanade.js'
import {terminal} from './gotham-terminal.js'
import {position,landAt,beaches,piers as wharves} from './gotham-geography.js'
import {mainSpan} from './gotham-bridges.js'
import {planLanes} from './gotham-lanes.js'
import {streetProfile,backStreets} from './gotham-blocks.js'
import {streetPlans} from './gotham-boroughs.js'
import {corridors,interchanges,transfers,returnAccess} from './gotham-freeways.js'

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

export function vacant(network,x,z,pad,bottom,top,except=null,joining=null){
  for(const {road,a,b,dx,dz,span} of network.segments.at(x,z)){
    if(road===except||road===joining)continue
    const f=project(a,b,x,z),h=a.y+(b.y-a.y)*f
    if(h>top+1.2||h<bottom-4)continue
    if((x-a.x-dx*f)**2+(z-a.z-dz*f)**2<((span??road.width)+pad)**2)return false
  }
  return true
}

// Ground use and bridge rendering must reserve the very same support.
// Spacing follows the deck station, even on the outside of tight curves.
const piers=new WeakMap()
export function bridgeSupport(network,seg){
  const {a,b,road,water}=seg
  const step=water?86:54
  if(Math.floor(a.s/step)===Math.floor(b.s/step))return
  if(piers.has(seg))return piers.get(seg)
  if(water&&mainSpan(road,(a.s+b.s)/2))return
  const mid=road.sample((a.s+b.s)/2),foot=water?-2.5:0
  const pier=mid.y>4&&vacant(network,mid.x,mid.z,3,foot,mid.y-2,road)?
    {x:mid.x,z:mid.z,rx:mid.nx,rz:mid.nz,width:3.52,depth:4.02,foot}:null
  piers.set(seg,pier)
  return pier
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

function measured(road,points,step,retainHeight=false){
  const line=road.line=[]
  let before=points[0]
  line.push({...before,s:0})
  for(const p of points.slice(1)){
    const length=distance(before,p),start=line.at(-1).s
    if(length<.01)continue
    const count=Math.ceil(length/step)
    for(let i=1;i<=count;i++){
      const t=i/count
      line.push({...lerp(before,p,t),s:start+t*length,y:retainHeight?mix(before.y,p.y,t):0})
    }
    before=p
  }
  for(let i=0;i<line.length;i++){
    const p=line[i],a=line[i-1]??p,b=line[i+1]??p
    const len=distance(a,b)||1
    p.nx=(a.z-b.z)/len
    p.nz=(b.x-a.x)/len
    p.y??=0
    p.grade=retainHeight?(b.y-a.y)/(b.s-a.s):0
  }
  road.length=line.at(-1).s
  road.sample=(s,style)=>{
    s=clamp(s,0,road.length)
    let lo=0,hi=line.length-1
    while(hi-lo>1){
      const i=lo+hi>>1
      if(line[i].s<s)lo=i
      else hi=i
    }
    const a=line[lo],b=line[hi],t=(s-a.s)/(b.s-a.s)
    const nx=mix(a.nx,b.nx,t),nz=mix(a.nz,b.nz,t),len=Math.hypot(nx,nz)||1
    const p={...lerp(a,b,t),nx:nx/len,nz:nz/len,y:mix(a.y,b.y,t),grade:mix(a.grade,b.grade,t),s}
    // A short Hermite arc through the surveyed endpoints takes the
    // kinks out of ramp paint. Stay within 10 cm of the actual deck.
    // Tyres, barriers, route lengths and grades keep the original chord.
    if(style==='paint'&&road.kind==='ramp'&&t>0&&t<1){
      const k=t*(1-t),d=b.s-a.s
      const dx=k*((a.nz*(1-t)-b.nz*t)*d-(b.x-a.x)*(1-2*t))
      const dz=k*((b.nx*t-a.nx*(1-t))*d-(b.z-a.z)*(1-2*t))
      const w=.1/Math.max(.1,Math.hypot(dx,dz))
      p.x+=dx*w
      p.z+=dz*w
    }
    if(road.halfAt){
      p.left=mix(a.left,b.left,t)
      p.right=mix(a.right,b.right,t)
    }
    return p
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
  104:[145,0],105:[0,-170],107:[-55,0],110:[0,55],111:[0,55],113:[55,0],
  114:[110,0],115:[55,0],118:[95,-15],120:[145,135],
  121:[110,0],122:[165,35],125:[85,0],128:[145,0],139:[-85,0],144:[-165,0],
  145:[0,55],149:[0,115],159:[55,-55],160:[55,0],166:[55,0],169:[0,-185],170:[0,-140],
  177:[0,385]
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
  return road
}

// Resolve both edges of a fork once. The guardrails, hatched gore and
// tyre surface all use these same coordinates, including on banked spans.
function fork(ramp,end,sign){
  const {road:main,heading:side,p}=end
  const away=sign*side
  const along=d=>sign>0?d:ramp.length-d
  // The projected shoulder station is very close to the slip station.
  // Two tangent corrections avoid a full-road search at every sample.
  function row(d,edge){
    const s=along(d),b=offset(ramp.sample(s),edge*ramp.width)
    let u=p.s+d*away
    for(let i=0;i<2;i++){
      const q=main.sample(u)
      u+=(b.x-q.x)*q.nz-(b.z-q.z)*q.nx
    }
    const q=main.sample(u),a=offset(q,side*main.halfAt(q.s,side))
    const gap=side*((b.x-a.x)*q.nx+(b.z-a.z)*q.nz)
    return {a,b,gap,d,s,u}
  }
  // Splay the outside rail gradually from the through shoulder.
  const outer=row(0,1),start=outer.u-away*end.flare
  const base=offset(main.sample(start),side*main.halfAt(start,side))
  const flare=[{a:base,b:base,u:start,gap:0}]
  for(let i=1;i<6;i++){
    const t=i/6,u=mix(start,outer.u,t)
    const a=offset(main.sample(u),side*main.halfAt(u,side))
    const b={...lerp(base,outer.b,t),y:mix(base.y,outer.b.y,t)}
    flare.push({a,b,u,gap:outer.gap*t})
  }
  flare.push(outer)
  // Trace the inside wedge from the first painted stripe to the crash
  // cushion. Stop at the first split, even if the ramp later loops back.
  const stripes=[]
  let last=row(0,-1)
  for(let d=4;d<ramp.length/2;d+=4){
    const next=row(d,-1)
    for(const gap of [-1.35,0,3]){
      if(last.gap<gap&&next.gap>=gap){
        const t=(gap-last.gap)/(next.gap-last.gap)
        stripes.push(row(mix(last.d,d,t),-1))
      }
    }
    if(next.gap>=3)break
    if(next.gap> -1.35)stripes.push(next)
    last=next
  }
  const tip=stripes.at(-1)
  const interval=(a,b)=>a<b?[a,b]:[b,a]
  main.open[side<0?0:1].push(interval(start,tip.u))
  ramp.open[0].push(interval(along(0),tip.s))
  const wedge=stripes.slice(stripes.findIndex(t=>t.gap>=-.05))
  return {main,sign,side,flare,stripes,wedge,tip}
}

// Use the outgoing carriageway beyond the merge, so a turn across a
// bend is labelled for the road the driver will actually follow.
function destination(end){
  const {road,p,heading}=end
  const q=road.sample(p.s+heading*320)
  const x=q.nz*heading,z=-q.nx*heading
  const compass=Math.abs(z)>Math.abs(x)?(z>0?'S':'N'):(x>0?'E':'W')
  const name=road.name.replace('Expressway','Expy').replace('Parkway','Pkwy')
  return name+' '+compass
}

// Move each motorway end out to its parallel lanes. Remove the
// original departure angle at the mouth, blend back into the surveyed
// bend, and retain the original crossing heights on the rest of the slip.
function align(ramp){
  const points=ramp.line
  for(const sign of [1,-1]){
    const end=sign>0?ramp.from:ramp.to
    const {road,p,heading}=end
    if(!road.level)continue
    const start=sign>0?points[0]:points.at(-1)
    const length=Math.min(87,ramp.length*.36)
    const slope=sign*(start.nz*p.nx-start.nx*p.nz)
    for(const q of points){
      const d=sign>0?q.s:ramp.length-q.s
      if(d>=length)continue
      const t=d/length
      const push=heading*(end.centre-10.6)*(1-ease(t))-slope*d*(1-t)**2
      q.x+=push*p.nx
      q.z+=push*p.nz
    }
  }
  measured(ramp,points,12,true)
  const line=ramp.line
  for(const [q,e] of [[line[0],ramp.from],[line.at(-1),ramp.to]]){
    if(!e.road.level)continue
    q.nx=e.p.nx*e.heading
    q.nz=e.p.nz*e.heading
  }
}

function connect(road){
  const {from,to}=road
  // A 9.2 m deck fits two 3.8 m freeway lanes and 0.8 m shoulders.
  // Street slips retain one lane and wide refuges at the landing.
  road.laneOffsets=from.road.level&&to.road.level?[-1.9,1.9]:[0]
  road.lanes=road.laneOffsets.length
  road.destination=to.road.level?destination(to):road.name
  road.forks=[]
  if(from.road.level){
    from.road.exits.push(road)
    road.forks.push(fork(road,from,1))
  }
  if(to.road.level)road.forks.push(fork(road,to,-1))
}

function endAt(road,s,heading){
  const p=road.sample(s)
  return {road,heading,p:{...p,...offset(p,heading*10.6)}}
}

// A signed station measures distance along the surveyed centreline.
// Positive follows the survey, negative uses the opposite carriageway.
function port(main,key,station){
  return endAt(main.get(key),Math.abs(station),Math.sign(station))
}

// Follow the outside lane through the taper before crossing another
// road. Both climbing and descending slips start to the driver's right.
function taper(end,sign,run,spread){
  const {road,heading:h,p}=end
  const points=[]
  const count=Math.ceil(run/9)
  for(let i=0;i<=count;i++){
    const t=i/count
    const q=road.sample(p.s+sign*h*run*t)
    points.push(offset(q,h*(10.6+spread*t*(1.14-.14*t))))
  }
  return points
}

function extend(a,b,len){
  return lerp(a,b,1+len/distance(a,b))
}

function sweep(a,b,pull){
  const first=a.at(-1),last=b.at(-1)
  const lead=Math.min(distance(first,last)*pull,410)
  return cubic(first,extend(a.at(-2),first,lead),extend(b.at(-2),last,lead),last)
}

// Split a cloverleaf at the back of the turn so the two halves meet
// tangentially even at an oblique crossing.
function loop(a,b,radius){
  const first=a.at(-1),last=b.at(-1),len=distance(first,last)
  const mid=lerp(first,last,.5)
  const x=first.x-last.x,z=first.z-last.z
  mid.x-=z*radius
  mid.z+=x*radius
  const arm=len*(.16+.42*radius)
  const c=extend(a.at(-2),first,arm),d=extend(b.at(-2),last,arm)
  const u={x:mid.x+x*.55,z:mid.z+z*.55},v={x:mid.x-x*.55,z:mid.z-z*.55}
  return [...cubic(first,c,u,mid),...cubic(mid,v,d,last).slice(1)]
}

// Ease into and out of a steady gradient. This keeps the apex broad
// enough to carry all six lanes of a lower deck beneath a flyover.
function climb(d,run){
  const t=clamp(d/run),bend=.18
  if(t<bend)return t*t/(2*bend*(1-bend))
  if(t>1-bend)return 1-(1-t)**2/(2*bend*(1-bend))
  return (t-bend*.5)/(1-bend)
}

function transfer(main,level,[number,one,enter,two,leave,top=0,pull=.42,run=108,spread=24]){
  const from=port(main,one,enter),to=port(main,two,leave)
  const a=taper(from,1,run,spread),b=taper(to,-1,run,spread)
  const turn=pull<0
  const arc=turn?loop(a,b,-pull):sweep(a,b,pull)
  const form=turn?'loop':top>Math.max(from.p.y,to.p.y)?'flyover':'link'
  const points=[...a,...arc.slice(1,-1),...b.reverse()]
  const road=measured({from,to,kind:'ramp',name:to.road.name,number,level,form,width:4.6},points,12)
  const start=road.line[a.length-1].s,end=road.line[road.line.length-b.length].s
  const up=a.at(-1).y,down=b[0].y
  const length=end-start
  const rise=Math.abs(top-up),fall=Math.abs(top-down)
  const scale=Math.min(17,length/Math.max(.01,rise+fall))
  lift(road,s=>{
    if(s<start)return from.road.sample(from.p.s+from.heading*run*s/start).y
    if(s>end)return to.road.sample(to.p.s-to.heading*run*(road.length-s)/(road.length-end)).y
    if(!top)return mix(up,down,ease((s-start)/length))
    if(s-start<rise*scale)return mix(up,top,climb(s-start,rise*scale))
    if(end-s<fall*scale)return mix(down,top,climb(end-s,fall*scale))
    return top
  })
  return road
}

// Measure each slip from the outer lane towards its own street junction.
// The bend is a fraction of the chord. The flat section at the street
// end can pass under a viaduct before the grade begins.
function accessRamp(main,heading,street,at,name,number,level,spec){
  const [station,flat,bend=0,peak=0,run=92,spread=21]=spec
  const sign=number?1:-1
  const port=endAt(main,station,heading),goal=street.sample(at)
  const arm=taper(port,sign,run,spread),tip=arm.at(-1)
  const c=lerp(goal,tip,.34)
  c.x-=(goal.z-tip.z)*bend
  c.z+=(goal.x-tip.x)*bend
  const b=extend(arm.at(-2),tip,Math.min(242,distance(tip,goal)*.39))
  const line=[...arm,...cubic(tip,b,c,goal).slice(1)]
  const along=(goal.x-c.x)*goal.nz-(goal.z-c.z)*goal.nx
  const way=at<16?1:at>street.length-16?-1:Math.sign(along)||1
  const local={road:street,p:goal,heading:way*sign}
  const from=number?port:local,to=number?local:port
  const form=peak>tip.y?'flyover':'slip'
  const road=measured({from,to,kind:'ramp',name,number,level,width:4.6,form},number?line:line.reverse(),12)
  const join=road.line[number?arm.length-1:road.line.length-arm.length].s
  const shoulder=number?join:road.length-join
  const top=peak||tip.y,rise=top-tip.y
  const scale=Math.min(14,(road.length-shoulder-flat)/(top+rise))
  lift(road,s=>{
    const d=number?s:road.length-s
    if(d<shoulder)return main.sample(station+heading*sign*run*d/shoulder).y
    if(d-shoulder<rise*scale)return mix(tip.y,top,climb(d-shoulder,rise*scale))
    return top*climb(road.length-d-flat,top*scale)
  })
  return road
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
  for(const [i,[key,x,z,u,v,name,off,on]] of interchanges.entries()){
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
    const level=100+ramps.length
    ramps.push(off?accessRamp(road,direction,exit.road,p.s,name,number,level,off)
      :gradeLink(start,leave,name,number,level))
    ramps.push(on?accessRamp(road,direction,exit.road,p.s,road.name,null,level+1,on)
      :gradeLink(join,end,road.name,null,level+1))
  }
}

function oppositeExits(streets,ramps){
  const byName=new Map(streets.map(r=>[r.name,r]))
  for(const [id,street,at,off,on] of returnAccess){
    const original=ramps[(id-1)*2]
    const {road,heading}=original.from
    const landing=byName.get(street)
    const level=100+ramps.length
    const exit=accessRamp(road,-heading,landing,at,original.name,id+'B',level,off)
    const entry=accessRamp(road,-heading,landing,at,road.name,null,level+1,on)
    ramps.push(exit,entry)
    ramps[(id-1)*2+1].entry=original.number
    entry.entry=exit.number
  }
}

function bypasses(main,ramps){
  for(const spec of transfers){
    const [number,a,s,b,t]=spec,level=100+ramps.length
    const road=spec.length===5
      ?gradeLink(port(main,a,s),port(main,b,t),main.get(b).name,number,level)
      :transfer(main,level,spec)
    ramps.push(road)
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

// Commercial driveways cross the sidewalk but are outside the traffic
// graph. Give each one a real mouth on its road and reserve the complete
// approach so a tree, parking bay or lamp cannot grow across it.
function dockAccess(streets){
  const quays=streets.filter(r=>r.quay)
  const yard=streets.find(r=>r.name==='Tricorner Yards')
  const plots=spatial(),byPier=new Map()
  function opening(road,p,target,side,half){
    const mouth=half+2.18
    const a=offset(p,side*road.width)
    const dx=target.x-a.x,dz=target.z-a.z,length=Math.hypot(dx,dz)
    const plot={x:(a.x+target.x)/2,z:(a.z+target.z)/2,rx:-dz/length,rz:dx/length,
      width:2*mouth+1.5,depth:length+2.4}
    const dock={s:p.s,side,half,mouth,length,plot}
    road.driveways??=[]
    road.driveways.push(dock)
    plots.insert(plot,a,target,54)
    return dock
  }
  for(const pier of wharves){
    const {road,p}=closestStreet(quays,pier)
    if(p.error>36||p.nx*pier.nx+p.nz*pier.nz<.9)continue
    const dock=opening(road,p,pier,1,Math.min(6.55,pier.width*.35))
    byPier.set(pier,{...dock,road})
  }
  for(const gate of terminal){
    if(gate.type==='gate'&&gate.number!==7)opening(yard,nearest(yard,gate),gate,-gate.s,7.8)
  }
  return {plots,byPier}
}

export function drivewayAt(road,s,side,pad=0){
  if(road.driveways)for(const d of road.driveways){
    if(d.side===side&&Math.abs(s-d.s)<d.mouth+pad)return true
  }
  return false
}

export function roadNetwork(){
  const blocks=[],streets=streetPlans(blocks)
  for(const road of streets){
    const {line}=road
    road.width=streetProfile(road)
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
      segment.span=road.halfAt?Math.max(a.left,b.left,a.right,b.right):road.width
      segments.insert(segment,a,b,segment.span+8)
    }
  }
  streets.forEach(add)
  const highways=corridors().map(expressway)
  for(const road of highways)clearance(road,segments)
  const main=new Map(highways.map(r=>[r.key,r]))
  const ramps=[]
  localExits(streets,main,ramps)
  bypasses(main,ramps)
  oppositeExits(streets,ramps)
  for(const ramp of ramps)if(!ramp.form)clearance(ramp,segments)
  planLanes(highways,ramps)
  for(const ramp of ramps){
    align(ramp)
    connect(ramp)
  }
  for(const road of highways)for(const side of road.open)side.sort((a,b)=>a[0]-b[0])
  const lines=[...streets,...highways,...ramps]
  for(let i=streets.length;i<lines.length;i++)add(lines[i],i)
  // Keep the pre-existing alley addresses independent of the extra
  // freight streets. Their property numbers also seed walls and shops.
  const extension=streets.filter(road=>road.freight).length
  const service=backStreets(blocks,segments,road=>{
    road.parcelId=lines.length-extension
    measured(road,road.line,34)
    add(road,lines.length)
    lines.push(road)
  })
  const network={lines,streets,highways,ramps,segments,main,service,docks:dockAccess(streets)}
  network.docks.walks=esplanades(network)
  return network
}
