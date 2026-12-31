import {corridor,junctions,streetLine} from './gotham-patrols.js'
import {clamp} from './gotham-network.js'

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const run=(road,s,dir)=>dir>0?road.length-s:s
const line=(road,s,dir)=>({road,s,dir,behind:run(road,s,-dir),ahead:run(road,s,dir)})

// Long pursuits can be several kilometres down the motorway. Start
// each local traffic check near the vehicles, not at the dispatch point.
export function pathIndex(path,s){
  let lo=0,hi=path.length
  while(lo<hi){
    const i=(lo+hi)>>1
    if(path[i].s<s)lo=i+1
    else hi=i
  }
  return lo
}

function point(leg,d,deck){
  const {road,s,dir}=leg
  const at=clamp(s+dir*d,0,road.length)
  const p=road.sample(at)
  // Emergency corridor between the inner lanes. Keep the centre
  // barrier clear on divided roads and the outer shoulder clear on ramps.
  const across=deck?dir*(road.from?-Math.min(2.37,Math.max(0,road.width-1.4)):
    road.kind==='highway'?4.45:road.width>=10?4:2.04):0
  return {x:p.x+p.nx*across,y:p.y,z:p.z+p.nz*across,level:road.levelAt?.(at)??road.level??0}
}

// Build only when dispatching a pursuit. All cruisers follow the
// getaway car's actual arc, including a speed limit before each turn.
function makeRoute(from,to,style,length,deck){
  const start=Math.min(length,from.behind-9)
  const end=Math.min(deck?1860:965,to.ahead-(to.road.stop?44:9))
  const bend=from!==to
  if(start<(style==='pass'?94:139)||end<(bend?66:98)||start+end<312)return
  const trim=bend?15:0
  const points=[]
  function add(p){
    const last=points.at(-1)
    const ds=last?dist(last,p):0
    if(last&&ds<.2)return
    p.s=(last?.s??0)+ds
    points.push(p)
  }
  for(let d=-start;d< -trim-.1;d+=3)add(point(from,d,deck))
  add(point(from,-trim,deck))
  const focus=points.at(-1).s+trim
  if(bend){
    const a=points.at(-1),b=point(to,0),c=point(to,trim)
    for(let i=1;i<=20;i++){
      const t=i/20,u=1-t
      add({x:u*u*a.x+2*u*t*b.x+t*t*c.x,y:b.y,z:u*u*a.z+2*u*t*b.z+t*t*c.z})
    }
  }
  for(let d=trim+3;d<end;d+=3)add(point(to,d,deck))
  add(point(to,end,deck))
  // Round survey vertices over a few metres. Preserve the exact
  // station spacing and stay on the inside of the paved bend.
  const path=points.map((p,i)=>{
    const a=points[i-1]??p,b=points[i+1]??p
    return {...p,x:(a.x+2*p.x+b.x)*.25,z:(a.z+2*p.z+b.z)*.25}
  })
  if(!directions(path,0))return
  return {path,style,focus,deck,length:path.at(-1).s,exit:line(to.road,to.s+to.dir*end,to.dir)}
}

function directions(path,start,end=path.length){
  for(let i=start;i<end;i++){
    const a=path[i-1]??path[i],b=path[i+1]??path[i],d=dist(a,b)
    if(d<.1)return
    Object.assign(path[i],{dx:(b.x-a.x)/d,dz:(b.z-a.z)/d,grade:(b.y-a.y)/d})
  }
  let limit=path[end]?.limit??0
  for(let i=end-1;i>=start;i--){
    const p=path[i],q=path[i+1]??p
    const ds=q.s-p.s
    const curve=Math.hypot(p.dx-q.dx,p.dz-q.dz)/Math.max(.1,ds)
    limit=Math.min(Math.sqrt(7.8/Math.max(.002,curve)),Math.sqrt(limit*limit+13*ds))
    p.limit=limit
  }
  return true
}

// A wide player car in the inside lane can overhang the centre
// corridor by a few centimetres. Steer around the corner of the car,
// easing in and out before the front and rear bumpers. Use one line
// for the whole convoy. A blocked lane still requires a full stop.
export function edgeAround(route,front,at,near,shift){
  const space=at-front.s
  const wide=route.deck&&route.exit?.road.kind==='highway'
  if(space<18||space>(wide?90:58)||Math.abs(shift)>(wide?1.06:.68)||Math.abs(at-route.detour)<42)return
  const {path}=route
  // A long wheelbase needs to be parallel before the cabins meet.
  const span=Math.min(wide?42:16,space-11)
  const entry=at-9,leave=at+9
  const i=pathIndex(path,entry-span)
  if(i<1||i===path.length)return
  let j=i
  while(j<path.length&&path[j].s<leave+span){
    const p=path[j++]
    const t=clamp(1-Math.max(entry-p.s,p.s-leave)/span)
    const lateral=t*t*(3-2*t)*shift
    p.x-=near.dz*lateral
    p.z+=near.dx*lateral
  }
  route.detour=at
  directions(path,i-1,Math.min(j+1,path.length))
}

// A county avenue can finish at a fork. Continue through an actual
// surveyed arm, favouring the straightest paved route. A port on an
// elevated road is usable only where it reaches street level.
function continueStreet(layout,exit,join,points){
  const {road,dir}=exit
  if(join.y>.6||road.closed&(dir>0?2:1))return
  const end=dir>0?road.length:0
  const port=road.ports?.[dir>0?1:0].find(p=>p.s===end)
  const cut=road.cuts?.at(dir>0?-1:0)
  const node=port?.node??(dir>0?road.to:road.from)?.node??cut?.node
  if(!node?.arms||dist(node,join)>17)return
  let best=-.38,target,arc
  for(const {road:next,s} of node.arms){
    if(next===road||next.service||next.beach||next.level)continue
    for(const sign of [1,-1]){
      if(next.oneWay&&next.oneWay!==sign||run(next,s,sign)<100)continue
      const to=line(next,s+sign*13,sign)
      const b=point(to,0,false),q=next.sample(to.s)
      const alignment=(join.dx*q.nz-join.dz*q.nx)*sign
      if(alignment<=best||dist(b,join)>29)continue
      const curve=[]
      for(let i=1;i<=12;i++){
        const t=i/12,u=1-t
        const x=u*u*join.x+2*u*t*node.x+t*t*b.x
        const z=u*u*join.z+2*u*t*node.z+t*t*b.z
        const hit=layout.locate(x,z,0)
        if(hit.surface!=='asphalt'||Math.abs(hit.baseY)>.8)break
        curve.push({x,y:hit.baseY,z,level:0})
      }
      if(curve.length===12){best=alignment;target=to;arc=curve}
    }
  }
  if(arc)points.push(...arc)
  return target
}

// Keep a driver following the convoy from reaching an artificial stop
// at the end of the original planning distance. Add to the same route
// so stations, pursuit spacing and the location of a call stay valid.
export function extendRoute(layout,route,car){
  if(!route.exit||car.loose||route.length-car.s>340)return
  let {exit}=route
  let deck=route.deck&&route.streetAt==null
  const {road,dir}=exit
  const {path}=route
  const i=path.length-1
  const join=path[i]
  const points=[join]
  let end=exit.ahead-(road.stop?44:9)
  if(end<1&&layout.county){
    exit=continueStreet(layout,exit,join,points)
    if(!exit){route.exit=null;return}
    end=exit.ahead-9
    if(deck)route.streetAt=join.s
    deck=false
  }else if(end<1){
    route.exit=null
    if(!deck)return
    // A Midtown expressway can feed straight onto a surface street.
    // Require an aligned, adjacent continuation at street level.
    const p=road.sample(dir>0?road.length:0)
    if(Math.abs(p.y)>.3)return
    const grid=streetLine(layout,p,dir*p.nz,-dir*p.nx)
    const q=grid?.sample(0)
    if(!q||dist(p,q)>10||dir*(p.nx*q.nx+p.nz*q.nz)<.97||grid.length<100)return
    // Sample the merge as closely as the approaches. A long chord
    // across the lights misses stopped cars in the yielding checks.
    for(let j=1;j<=10;j++){
      const t=j*.1,u=t*t*(3-2*t)
      const pull=((q.x-join.x)*p.nx+(q.z-join.z)*p.nz)*(u-t)
      points.push({x:join.x+(q.x-join.x)*t+p.nx*pull,
        y:join.y*(1-t),z:join.z+(q.z-join.z)*t+p.nz*pull,level:0})
    }
    exit=line(grid,0,1)
    end=grid.length-9
    route.streetAt=join.s
    deck=false
  }
  end=Math.min(end,deck?1860:965)
  for(let d=3;d<end;d+=3)points.push(point(exit,d,deck))
  points.push(point(exit,end,deck))
  for(let j=1;j<points.length;j++){
    const a=points[j-1],p=points[j],b=points[j+1]??p
    const x=(a.x+2*p.x+b.x)*.25,z=(a.z+2*p.z+b.z)*.25
    const last=path.at(-1),length=Math.hypot(x-last.x,z-last.z)
    if(length>.19)path.push({...p,x,z,s:last.s+length})
  }
  // Recalculate the old braking zone while it is still ahead of the
  // leader. Nothing under a car already in motion changes position.
  const start=pathIndex(path,join.s-260)
  if(!directions(path,start)){
    path.length=i+1
    directions(path,start)
    if(route.streetAt===join.s)route.streetAt=null
    route.exit=null
    return
  }
  route.length=path.at(-1).s
  route.exit=line(exit.road,exit.s+exit.dir*end,exit.dir)
}

// If a camera is looking back or into the junction, move farther up
// the incoming road. Even with no render yet, protect the forward view.
// The whole queue, including the leading car, must clear the sight line.
function approach(from,exit,move,length,deck,player,entry){
  const eye=entry?.observer??player
  for(const want of entry?[length,Math.max(length+172,494+entry.lead)]:[length]){
    const start=Math.min(from.behind-9,want)
    if(entry){
      if(start-entry.lead<54)continue
      let visible=false
      for(const s of entry.stations){
        const p=point(from,s-start,deck)
        const x=p.x-eye.x,z=p.z-eye.z
        const d=Math.hypot(x,z)
        if(d<54||d<442&&(-x*Math.sin(eye.yaw)-z*Math.cos(eye.yaw)>.66*d||
            entry.inView?.({x:p.x,y:p.y+1,z:p.z}))){
          visible=true
          break
        }
      }
      if(visible)continue
    }
    const route=makeRoute(from,exit,move,want,deck)
    if(route)return route
  }
}

export function chaseRoute(layout,player,style,random,entry){
  const main=corridor(layout,player)
  if(!main||main.road.service||main.road.beach)return
  const {road,s,dir}=main
  const deck=!!road.level||road.kind==='highway'||road===layout.highway||!!layout.bay?.roads?.includes(road)
  const length=(deck?365:211)+random()*(deck?80:44)
  const side=random()<.5?1:-1
  const links=deck?[]:junctions(layout,main,player)
  // A suspect can cut across the avenue, turn onto either carriageway
  // or overtake from behind and peel off at a real junction.
  for(const move of new Set([style,'turn','cross','pass','approach'])){
    if(move==='pass'||move==='approach'){
      const sign=move==='pass'?dir:-dir
      if(road.oneWay&&road.oneWay!==sign)continue
      if((road.kind==='ramp'||road.from)&&sign===-1)continue
      const leg=line(road,s,sign)
      const run=move==='pass'?Math.max(length*.62,(entry?.lead??0)+65):length
      const path=approach(leg,leg,move,run,deck,player,entry)
      if(path)return path
      continue
    }
    for(const cross of links){
      for(const sign of [side,-side]){
        const branch=line(cross.road,cross.s,sign)
        const start=move==='peel'?line(road,cross.at,dir):branch
        const exit=move==='turn'||move==='away'?line(road,cross.at,move==='turn'?-dir:dir):branch
        if(start.road.oneWay&&start.road.oneWay!==start.dir)continue
        if(exit.road.oneWay&&exit.road.oneWay!==exit.dir)continue
        const run=move==='peel'?cross.d+Math.max(129,(entry?.lead??0)+63):length
        const path=approach(start,exit,move,run,false,player,entry)
        if(path)return path
      }
    }
  }
}

export function chasePoint(route,s,out={}){
  const {path}=route
  let lo=0,hi=path.length-1
  while(hi-lo>1){
    const i=(hi+lo)>>1
    if(path[i].s>s)hi=i
    else lo=i
  }
  const a=path[lo],b=path[hi],t=clamp((s-a.s)/(b.s-a.s))
  out.x=a.x+(b.x-a.x)*t
  out.z=a.z+(b.z-a.z)*t
  out.y=a.y+(b.y-a.y)*t
  out.dx=a.dx+(b.dx-a.dx)*t
  out.dz=a.dz+(b.dz-a.dz)*t
  out.grade=a.grade+(b.grade-a.grade)*t
  out.level=a.level??0
  out.limit=a.limit+(b.limit-a.limit)*t
  return out
}
