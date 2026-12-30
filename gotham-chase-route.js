import {corridor,streetLine} from './gotham-patrols.js'
import {clamp} from './gotham-network.js'

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const run=(road,s,dir)=>dir>0?road.length-s:s
const line=(road,s,dir)=>({road,s,dir,behind:run(road,s,-dir),ahead:run(road,s,dir)})

// Meet the driver at a real intersection. In Midtown each side of a
// block is its own edge. County roads have measured junction stations.
function junctions(layout,main,player){
  const {road,s,dir}=main
  const choices=[]
  const look=clamp(44+(player.speed??0)*3.7,44,148)
  const nodes=layout.county?road.cuts:road.line
  for(const node of nodes??[]){
    const d=(node.s-s)*dir
    if(d<17||d>219||node.y>1)continue
    function cross(r,u){
      if(!r||r===road||r.service||r.beach||r.level||r.oneWay||r.length<255)return
      const p=road.sample(node.s),q=r.sample(u)
      if(dist(p,q)>2||Math.abs(p.nx*q.nx+p.nz*q.nz)>.48)return
      choices.push({road:r,s:u,d,at:node.s,score:Math.abs(d-look)})
    }
    if(layout.county){
      for(const arm of node.node?.arms??[])cross(arm.road,arm.s)
    }else{
      const r=streetLine(layout,node,node.nx,node.nz)
      const hit=r?.line.find(p=>dist(p,node)<.01)
      if(hit)cross(r,hit.s)
    }
  }
  return choices.sort((a,b)=>a.score-b.score)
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

// Build only when dispatching a pursuit. Both cruisers follow the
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
  for(let i=0;i<path.length;i++){
    const a=path[i-1]??path[i],b=path[i+1]??path[i],d=dist(a,b)
    if(d<.1)return
    Object.assign(path[i],{dx:(b.x-a.x)/d,dz:(b.z-a.z)/d,grade:(b.y-a.y)/d})
  }
  let limit=0
  for(let i=path.length-1;i>=0;i--){
    const p=path[i],q=path[i+1]??p
    const ds=q.s-p.s
    const curve=Math.hypot(p.dx-q.dx,p.dz-q.dz)/Math.max(.1,ds)
    limit=Math.min(Math.sqrt(7.8/Math.max(.002,curve)),Math.sqrt(limit*limit+13*ds))
    p.limit=limit
  }
  return {path,style,focus,deck,length:path.at(-1).s}
}

export function chaseRoute(layout,player,style,random){
  const main=corridor(layout,player)
  if(!main||main.road.service||main.road.beach)return
  const {road,s,dir}=main
  const deck=!!road.level||road.kind==='highway'||road===layout.highway||!!layout.bay?.roads?.includes(road)
  const length=(deck?365:211)+random()*(deck?80:44)
  const side=random()<.5?1:-1
  const links=deck?[]:junctions(layout,main,player)
  // Try a different approach when this block is short or one-way.
  for(const move of new Set([style,'approach','cross','pass','turn'])){
    if(move==='turn'||move==='cross'){
      for(const cross of links){
        for(const sign of [side,-side]){
          const start=line(cross.road,cross.s,sign)
          const exit=move==='cross'?start:line(road,cross.at,-dir)
          if(exit.road.oneWay&&exit.road.oneWay!==exit.dir)continue
          const path=makeRoute(start,exit,move,length,false)
          if(path)return path
        }
      }
    }else{
      const sign=move==='pass'?dir:-dir
      if(road.oneWay&&road.oneWay!==sign)continue
      if((road.kind==='ramp'||road.from)&&sign===-1)continue
      const leg=line(road,s,sign)
      const path=makeRoute(leg,leg,move,move==='pass'?length*.56:length,deck)
      if(path)return path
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
