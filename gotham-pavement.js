import {wearingCourse} from './gotham-asphalt.js'
import {kerbSlabs} from './gotham-stone.js'
export {countySigns,countySignPlan} from './gotham-gantries.js'
export {vacant} from './gotham-network.js'
import {dividerFace,barrierDrain,girderSkin,viaductPier,accessCover,utilityVault} from './gotham-viaduct.js'
import {walkCorners,walkSites} from './gotham-walk.js'
import {streetEdges,streetPaint,curbstones,junctionGuides} from './gotham-crossings.js'
import {roadLamp} from './gotham-optics.js'
import {agingLamp} from './gotham-lamplight.js'
import {highwayLamp,signalMast} from './gotham-lamps.js'
import {dividerCount,dividers} from './gotham-lanes.js'
import {offset,vacant,bridgeSupport,drivewayAt} from './gotham-network.js'
import {landAt} from './gotham-geography.js'

const white=0xf5f1dc,amber=0xffbd45,steel=0x687584
const sides=[-1,1]
const xyz=(p,w,y=0)=>[p.x+w*p.nx,p.y+y,p.z+w*p.nz]
function band(batch,a,b,l,r,y,color,uv){
  batch.quad(xyz(a,l,y),xyz(a,r,y),xyz(b,r,y),xyz(b,l,y),color,uv)
}

// Road crests, paint, joints and the far silhouette follow the same
// widths as tyre contact. Samples on a street have no variable shoulders.
function ribbon(batch,a,b,w,y,color,uv,inset=0){
  batch.quad(xyz(a,-(a.left??w)+inset,y),xyz(a,(a.right??w)-inset,y),
    xyz(b,(b.right??w)-inset,y),xyz(b,-(b.left??w)+inset,y),color,uv)
}

function parapet(b,{a,b:end,type}){
  const dx=end.x-a.x,dz=end.z-a.z
  const len=Math.hypot(dx,dz),rx=-dz/len,rz=dx/len
  const at=(p,t,y)=>[p.x+rx*t,p.y+y,p.z+rz*t]
  const median=type==='divider',height=median?.91:1.12,width=median?.31:.245
  const color=median?0x9c9990:0x808d9a
  for(const side of sides){
    const t=width*side
    if(b.ultra){
      const point=(u,h)=>{
        const d=t*(1-.48*h/height)
        return [a.x+u*dx+rx*d,a.y+u*(end.y-a.y)+h,a.z+u*dz+rz*d]
      }
      dividerFace(b,point,a,len,side,median?0xb1aca3:0xa9a9a5,height)
    }else b.metal.quad(at(a,t,0),at(end,t,0),at(end,t*.52,height),at(a,t*.52,height),color)
    if(type==='bridge'){
      b.lights.quad(at(a,t*.68,.83),at(end,t*.68,.83),at(end,t*.64,.88),at(a,t*.64,.88),0xffba62)
    }
  }
  b.metal.quad(at(a,-width*.52,height),at(end,-width*.52,height),at(end,width*.52,height),at(a,width*.52,height),0xbfc1c5)
}

function intersection(road,s){
  if(road.kind==='ramp')return road.controls?.some(a=>s>a.bar-.4)
  if(!road.cuts)return false
  for(const {node,s:at} of road.cuts){
    if(Math.abs(at-s)>(node.legs>=5?18.4:node.signalised?13.6:11.4))continue
    if(node.arms.length>1||node.slips)return true
  }
  return false
}

export function distantDeck(b,{a,b:end,road,water}){
  if(!water&&!road.level)return
  const w=road.width
  ribbon(b.metal,a,end,w,0,0x515d69)
  for(const side of sides){
    const l=side<0?-(a.left??w):a.right??w,r=side<0?-(end.left??w):end.right??w
    b.metal.quad(xyz(a,l,.8),xyz(end,r,.8),xyz(end,r,-1.12),xyz(a,l,-1.12),steel)
  }
}

// Lay the arrow on the sampled grade so the nose stays on a crest.
// u is measured to the driver's right, including on the return lanes.
function directionArrow(paint,road,station,dir,lane,exit){
  const at=(u,d)=>xyz(road.sample(station+dir*d),dir*(lane+u),.031)
  const ink=0xf8f5e8
  paint.quad(at(-.17,-3.34),at(.17,-3.34),at(.17,1.64),at(-.17,1.64),ink)
  const tip=at(0,3.53)
  paint.quad(at(-.79,1.47),at(.79,1.47),tip,tip,ink)
  if(!exit)return
  paint.quad(at(0,-1.42),at(0,-2.03),at(1.27,-.19),at(1,.07),ink)
  const fork=at(1.62,1.42)
  paint.quad(at(.45,.26),at(1.61,-.51),fork,fork,ink)
}

function laneArrow(paint,road,station,dir,lane,sign){
  const at=(u,d)=>xyz(road.sample(station+dir*d),dir*(lane+sign*u),.035)
  const ink=0xfff7de
  paint.quad(at(-.17,-3.8),at(.17,-3.8),at(.17,-.1),at(-.17,-.1),ink)
  paint.quad(at(-.17,-.1),at(.17,-.2),at(.86,1.2),at(.52,1.36),ink)
  const tip=at(1.32,3.32)
  paint.quad(at(-.14,1.64),at(1.36,.81),tip,tip,ink)
}

function laneGuidance(b,seg){
  const {road,a,b:end}=seg
  if(road.kind==='highway'){
    for(const [l,r] of road.narrows)for(const dir of sides){
      for(const lead of [318,229,167]){
        const s=(dir>0?l:r)-lead*dir
        if(s>=a.s&&s<end.s)laneArrow(b.paint,road,s,dir,10.6,-1)
      }
    }
    for(const {exit,heading,p,run,centre,lanes,local,through,total} of road.connections){
      // Shorter paired exits share a collector. Keep its arrow straight
      // where the same lane can bypass the first branch.
      const leads=exit?[Math.min(155,run*.62),43]:[Math.min(246,run*.73)]
      for(const lead of leads){
        const s=p.s-heading*(exit?lead:-lead)
        if(s<a.s||s>=end.s||s<6||s>road.length-6)continue
        if(!exit&&(run<300||road.halfAt(s+heading*160,heading)>=road.halfAt(s,heading)-.5))continue
        if(local)for(const lane of [2.5,6.4])directionArrow(b.paint,road,s,heading,lane,false)
        for(let i=0;i<lanes;i++){
          const lane=centre+(i-(lanes-1)*.5)*3.8
          if(lane+1.6>road.halfAt(s,heading))continue
          if(total-lanes+i<through){
            if(exit)directionArrow(b.paint,road,s,heading,lane,true)
          }else laneArrow(b.paint,road,s,heading,lane,exit?1:-1)
        }
      }
    }
  }else if(road.kind==='ramp'){
    for(let s=Math.ceil((a.s-63)/101)*101+63;s<end.s&&s<road.length-35;s+=101){
      if(road.controls&&s>=road.controls[0].bar-23)continue
      for(const lane of road.laneOffsets)directionArrow(b.paint,road,s,1,lane,false)
    }
  }
}

const point=(p,up=0)=>[p.x,p.y+up,p.z]
function between(a,b,t){
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t}
}

// One owner tile per fork. Carry asphalt out to the barrier on the
// outside and right up to the striped nose between the two decks.
function forkPaving(b,{road,i},near){
  for(const fork of road.forks){
    const {sign,flare,stripes,wedge,rails,tip}=fork
    if(i!==(sign>0?1:road.line.length-1))continue
    if(!near){
      // Overlap the chord edges slightly on bends. Adjacent decks use
      // different sampling intervals, so coincident endpoints alone
      // would leave fine slivers of sky along the curves.
      const underside=p=>[p[0],p[1]-1.13,p[2]]
      for(const strip of [flare,wedge]){
        let left,right,at
        for(const {a,b:edge,u,gap} of strip){
          const q=fork.main.sample(u)
          const x=.18*fork.side*q.nx,z=.18*fork.side*q.nz
          // Start under both ribbons and finish beneath the crash cushion.
          const overlap=edge===tip.b?.42:strip===wedge&&!left?-1.6:0
          const shift=overlap*sign*fork.side
          const dx=shift*q.nz,dz=-shift*q.nx
          const l=[a.x-x+dx,a.y-.006,a.z-z+dz]
          const r=[edge.x+x+dx,edge.y-.006,edge.z+z+dz]
          if(left){
            b.road.quad(left,right,r,l,0xffffff,[0,at/12,(gap+.36)/12,u/12])
            if(rails.length)b.metal.quad(underside(left),underside(right),underside(r),underside(l),0x414852)
          }
          left=l;right=r;at=u
        }
      }
      for(const rail of rails)parapet(b,rail)
      if(rails.length){
        // Close the two exposed edges of the taper.
        for(const [a,c] of [[tip.a,tip.b],[flare[0].a,flare.at(-1).b]]){
          b.metal.quad(point(a),point(c),point(c,-1.13),point(a,-1.13),steel)
        }
      }
      continue
    }
    const entry=flare[0]
    const start=fork.main.sample(entry.u),end=road.sample(sign>0?0:road.length)
    const width=fork.side*fork.main.halfAt(entry.u,fork.side)
    const edge=road.width-(road.lanes===2?.8:.45)
    b.paint.quad(xyz(start,width-fork.side*.83,.021),xyz(start,width-fork.side*.67,.021),
      xyz(end,edge+.08,.021),xyz(end,edge-.08,.021),white)
    // A pair of diverging white lines begins on the shared pavement.
    // Paint chevrons in the widening gore, perpendicular to traffic.
    function row(t,u){
      const {a,c}=t
      return point(between(a,c,u),.038)
    }
    const limits=stripes.map(({a,b:c,gap,u})=>{
      const p=fork.main.sample(u),d=fork.side*.74
      return {a:{x:a.x-p.nx*d,y:a.y,z:a.z-p.nz*d},c:{x:c.x+p.nx*d,y:c.y,z:c.z+p.nz*d},w:gap+1.48}
    })
    for(let j=1;j<limits.length;j++){
      const l=limits[j-1],r=limits[j]
      for(const side of [0,1]){
        const ink=side?.18:-.18
        b.paint.quad(row(l,side),row(r,side),row(r,side-ink/r.w),row(l,side-ink/l.w),white)
      }
      if(r.w<1.5||stripes[j].d-stripes[j-1].d<1.5)continue
      const v={a:between(l.a,r.a,.3),c:between(l.c,r.c,.3)}
      for(const side of [.09,.91]){
        const a=row(v,side),c=row(r,.5)
        const shift=p=>[p[0],p[1]+.002,p[2]]
        b.paint.quad(a,c,shift(row({a:between(l.a,r.a,.84),c:between(l.c,r.c,.84)},.5)),
          shift(row(l,side)),white)
      }
    }
    if(!rails.length)continue
    const {a,c}=limits.at(-1)
    const span=Math.hypot(c.x-a.x,c.z-a.z)
    const mid=between(tip.a,tip.b,.5)
    const frame=b.frame(mid.x,mid.z,sign*(c.x-a.x)/span,sign*(c.z-a.z)/span)
    frame.box(0,mid.y+.67,-.06,1.94,.97,.52,0x202633,b.metal)
    if(sign>0)b.exitMarker(frame,mid.y,road.number)
    for(const side of sides){
      for(const y of [.48,.89]){
        const u=side*.84,h=mid.y+y
        frame.wall(b.lights,u,h,-.34,.09,.16,undefined,0xfff6b9,1.25)
        b.lights.quad(frame.at(0,h-.24,-.34),frame.at(u*.86,h+.04,-.34),
          frame.at(u*.86,h+.23,-.34),frame.at(0,h-.05,-.34),amber)
      }
    }
  }
}

// Inset reflectors and precast joints stop at the actual parapet ends.
// Generate them only in the near pass, using the existing metal and lamp batches.
function reflectors(b,{a,b:end,type}){
  const dx=end.x-a.x,dz=end.z-a.z,len=Math.hypot(dx,dz)
  if(len<2)return
  const nx=-dz/len,nz=dx/len,divider=type==='divider'
  const width=divider?.31:.245,height=divider?.91:1.12
  const count=Math.max(1,Math.round(len/7.8))
  for(const sign of sides){
    const at=(t,y,k=0)=>{
      const d=sign*(width*(1-.48*y/height)+.007+k)
      return [a.x+t*dx+nx*d,a.y+(end.y-a.y)*t+y,a.z+t*dz+nz*d]
    }
    b.metal.quad(at(0,.16),at(1,.16),at(1,.19),at(0,.19),0x575652)
    b.metal.quad(at(0,height-.08),at(1,height-.08),at(1,height),at(0,height),0xcbd7dc)
    for(let i=0;i<count;i++){
      const t=i/count,u=t+.026/len
      b.metal.quad(at(t,.01),at(u,.01),at(u,height),at(t,height),0x34424e)
      if(!divider&&i===0&&len>5&&(Math.abs(Math.floor(a.x+3*a.z))%4===0||count>=3)){
        barrierDrain(b.metal,at,.25/count,len)
      }
      if(i%2)continue
      const v=(i+.5)/count
      const plate=(batch,w,h,k,color)=>{
        const l=v-w/len,r=v+w/len,y=height-.26
        batch.quad(at(l,y-h,k),at(r,y-h,k),at(r,y+h,k),at(l,y+h,k),color)
      }
      plate(b.metal,.285,.11,.01,0x3c4348)
      plate(b.metal,.251,.093,.022,0x16191e)
      plate(b.lights,.168,.043,.036,divider?amber:0xffedbb)
    }
  }
}

// A recessed stud sits in the gap between dashes. Follow the local
// grade and expose the small sloped reflector to approaching traffic.
function roadStud(b,p,lateral,dir){
  const at=(x,z,h)=>{
    const u=lateral+x,d=z*dir
    return [p.x+u*p.nx+d*p.nz,p.y+h+p.grade*d,p.z+u*p.nz-d*p.nx]
  }
  const A=at(-.104,-.099,.008),B=at(.104,-.099,.008)
  const C=at(.078,-.023,.044),D=at(-.078,-.023,.044)
  const E=at(-.092,.087,.009),F=at(.092,.087,.009)
  b.metal.quad(A,B,C,D,0x808480)
  b.metal.quad(D,C,F,E,0x626566)
  b.metal.quad(A,D,E,E,0x343940)
  b.metal.quad(F,C,B,B,0x343940)
  b.lights.quad(at(-.065,-.092,.021),at(.065,-.092,.021),
    at(.062,-.035,.048),at(-.062,-.035,.048),0xfff0cc,undefined,.87)
}

// Plate girders follow both edge normals on a curve. Keep the flanges
// above six metres on a rising deck and clear of the lower traffic.
function soffit(b,a,end,w){
  if(Math.min(a.y,end.y)<8.22)return
  const n=Math.max(2,Math.ceil(w*.47))
  for(let i=0;i<n;i++){
    const x=w*(2*i/(n-1)-1)*.88
    girderSkin(b.metal,xyz(a,x,-1.87),xyz(end,x,-1.87),xyz(end,x,-1.095),xyz(a,x,-1.095),0x63717c)
    band(b.metal,a,end,x-.195,x+.195,-1.88,0x646e76)
  }
  if(Math.floor(a.s/9)!==Math.floor(end.s/9)){
    const f=b.frame(a.x,a.z,a.nx,a.nz)
    f.box(0,a.y-1.44,0,1.94*w,.48,.26,0x687384,b.metal)
    if(Math.floor(a.s/9)%3===0)for(const sign of sides){
      f.box(w*.66*sign,a.y-1.89,.05,.38,.09,1.68,0x344151,b.metal)
      f.strip(b.lights,w*.66*sign,.05,.22,1.47,a.y-1.96,0xc2e3ff)
    }
  }
}

function onRail(pole,rails){
  for(const {a,b,type} of rails){
    if(type==='divider')continue
    const dx=b.x-a.x,dz=b.z-a.z
    const t=((pole.x-a.x)*dx+(pole.z-a.z)*dz)/(dx*dx+dz*dz)
    if(t<0||t>1)continue
    const x=a.x+dx*t,z=a.z+dz*t
    if((x-pole.x)**2+(z-pole.z)**2>.42**2)continue
    pole.x=x
    pole.z=z
    return true
  }
  return false
}

export function paving(b,layout,seg,near){
  const {road,a,b:end,water,ds}=seg,{width:w,kind}=road
  const deck=kind==='highway',slip=kind==='ramp'
  if(slip)forkPaving(b,seg,near)
  const centre=(a.s+end.s)/2
  const mid=road.sample(centre)
  if(!near){
    if(b.ultra)wearingCourse(b.road,seg,deck||slip?null:streetEdges(layout.network,seg,8))
    else ribbon(b.road,a,end,w,0,0xffffff,[0,a.s/12,((a.left??w)+(a.right??w))/12,end.s/12])
    const rails=layout.pavement.barriers(seg)
    for(const rail of rails)parapet(b,rail)
    if(water||mid.y>.15){
      for(const side of sides){
        const l=side<0?-(a.left??w):a.right??w,r=side<0?-(end.left??w):end.right??w
        if(b.ultra)girderSkin(b.metal,xyz(a,l,-1.13),xyz(end,r,-1.13),xyz(end,r),xyz(a,l),0x819199)
        else b.metal.quad(xyz(a,l),xyz(end,r),xyz(end,r,-1.13),xyz(a,l,-1.13),steel)
      }
      ribbon(b.metal,a,end,w,-1.13,0x414852)
      const support=bridgeSupport(layout.network,seg)
      if(support){
        const p=b.frame(mid.x,mid.z,mid.nx,mid.nz)
        const {foot}=support
        if(b.ultra){
          viaductPier(b,p,mid,w,foot)
          for(const s of sides)b.spill(p.at(.64*w*s,mid.y-2,0),13,s<0?0x82c5ff:0xffce96,.62)
        }else{
          p.box(0,(foot+mid.y-1.65)/2,0,3.35,mid.y-1.65-foot,3.8,0x656875,b.metal)
          p.box(0,mid.y-1.54,0,w*1.55,1.22,4.22,0x596574,b.metal)
        }
        if(!water)b.solid(mid.x,mid.z,3.35,3.8,mid.y-1.6,Math.atan2(-mid.nz,mid.nx))
      }
    }
    if(!road.level&&!water){
      for(const side of sides)band(b.walk,a,end,side*w,side*(w+4.1),-.008,0xd6d7d9,b.ultra?kerbSlabs(a,end):undefined)
      // The bank and the road turn on different radii. Continue the
      // sett course under the promenade so the city base never peeks
      // through at a bend. Ramps, beach slips and driveways sit above.
      if(road.quay)band(b.walk,a,end,w+4,w+8.1,-.036,0xb8b4ad,
        b.ultra?[1024,1024+a.s,1028.1,1024+end.s]:undefined)
    }
    // A light on a given station belongs to exactly one tile.
    const every=deck?43:slip?47:road.service?53:kind==='street'?74:53
    for(let s=Math.ceil((a.s+.001)/every)*every;s<=end.s;s+=every){
      if(intersection(road,s))continue
      const p=road.sample(s)
      const divided=deck&&rails.some(rail=>rail.type==='divider')
      const mounts=deck?(divided?[0]:sides):[s/every%2?1:-1]
      const spec=roadLamp(road,s,p)
      const {color,length,height,gain,reach,half,radius,intensity}=spec
      const seed=water||!b.max?0:agingLamp(road,s,p)
      for(const side of mounts){
        // As the median ends, switch to inward-facing shoulder lights.
        // Use the actual guardrail on raised decks, never a fork opening.
        if(drivewayAt(road,s,side,1.55))continue
        const mounted=water||p.y>.48
        const edge=side<0?p.left??w:p.right??w
        const pole=offset(p,side*(edge+(mounted?0:.8)))
        if(mounted&&side&&!onRail(pole,rails))continue
        if(!vacant(layout.network,pole.x,pole.z,.8,p.y,p.y+height,road))continue
        const f=b.frame(pole.x,pole.z,p.nx,p.nz)
        for(const dir of side?[-side]:sides){
          const pos=f.at(dir*length,p.y+height-.23,0)
          const beam={nx:p.nx*dir,nz:p.nz*dir,half,y:p.y}
          b.spill(pos,reach,color,gain,seed,beam)
          b.halo(pos,radius,color,intensity,true)
        }
        b.poles.push({p,pole,side,color,spec})
      }
    }
    return
  }
  if(b.ultra&&(deck||slip||water)){
    soffit(b,a,end,deck?Math.min(a.left,a.right,end.left,end.right):w)
    for(const rail of layout.pavement.barriers(seg))reflectors(b,rail)
    if(mid.y>4)for(let s=Math.ceil(a.s/132)*132;s<end.s-.4;s+=132){
      const joint=road.sample(s)
      ribbon(b.paint,joint,road.sample(s+.31),w,.009,0x343c46)
      ribbon(b.paint,road.sample(s+.12),road.sample(s+.19),w,.011,0x12191f)
    }
  }
  if(deck||slip)laneGuidance(b,seg)
  if(b.ultra&&(deck||slip&&road.lanes===2)){
    for(let s=Math.ceil((a.s-7.5)/11)*11+7.5;s<end.s;s+=11){
      if(intersection(road,s))continue
      const p=road.sample(s)
      if(slip)roadStud(b,p,0,1)
      else for(const side of sides){
        const n=dividerCount(side<0?p.left:p.right)
        for(let i=0;i<n;i++)roadStud(b,p,dividers[i]*side,side)
      }
    }
  }
  let edges
  if(!deck&&!slip){
    edges=streetEdges(layout.network,seg)
    if(b.ultra&&!water&&!road.beach&&!road.service){
      curbstones(b,seg,edges)
      if(ds>2.5&&seg.i%4===1&&!intersection(road,centre)&&!road.oneWay&&w>5.15){
        const side=seg.i%8===1?-1:1
        const f=b.frame(mid.x,mid.z,mid.nx,mid.nz)
        const clear=(u,r)=>{
          if(!edges)return true
          const span=edges(a,end,side*u,r)
          return span.length===2&&span[0]===0&&span[1]===1
        }
        if(clear(1.39,.56)){
          f.strip(b.metal,side*1.39,0,.873,.873,.012,0xd5d3d2,accessCover)
        }
        if(clear(w+1.12,.6)){
          f.strip(b.metal,side*(w+1.12),0,.98,.596,.014,0xdededa,utilityVault)
        }
      }
    }
  }
  if(road.service||road.oneWay||kind==='street'&&w<5.15){
    if(road.oneWay)for(let s=Math.ceil((a.s-32)/83)*83+32;s<end.s&&s<road.length-12;s+=83){
      if(intersection(road,s))continue
      const clear=edges?.(road.sample(s-3.5),road.sample(s+3.6),0,.95)
      if(!clear||clear[0]===0&&clear[1]===1)directionArrow(b.paint,road,s,road.oneWay,0,false)
    }
    if(!intersection(road,centre)){
      const f=b.frame(mid.x,mid.z,mid.nx,mid.nz)
      // Grate at the low kerb and an offset utility cover.
      const side=(seg.i%2?1:-1)*(w-.4)
      f.strip(b.paint,side,0,.48,1.12,.016,0x242731)
      for(let i=-3;i<=3;i++)f.strip(b.paint,side,i*.14,.5,.041,.019,steel)
      if(seg.i%3===1&&b.ultra){
        f.strip(b.metal,.71,0,.87,.87,.018,0xd5d3d2,accessCover)
      }else if(seg.i%3===1){
        for(let i=0;i<12;i++){
          const pt=(k,r)=>f.at(.71+r*Math.cos(k*Math.PI/6),.018,r*Math.sin(k*Math.PI/6))
          b.paint.quad(pt(i,.41),pt(i+1,.41),pt(i+1,.34),pt(i,.34),steel)
        }
        for(let i=-2;i<=2;i++)f.strip(b.paint,.71,.107*i,.52,.056,.018,0x414249)
      }
    }
    return
  }
  if(!deck&&!slip)return streetPaint(b.paint,seg,edges)
  const marking=(a,c,l,r,color)=>band(b.paint,a,c,l,r,.014,color)
  const steps=Math.max(1,Math.ceil(ds/6.5))
  for(let j=0;j<steps;j++){
    const start=a.s+j*ds/steps,stop=start+ds/steps
    if(intersection(road,(start+stop)/2))continue
    const p=j?road.sample(start):a,q=j+1===steps?end:road.sample(stop)
    for(const side of sides){
      const s=(start+stop)/2
      if(deck){
        const opening=road.open[side<0?0:1].some(([l,r])=>s>=l&&s<=r)
        if(!opening){
          const edge=p=>side*((side<0?p.left:p.right)-.75)
          b.paint.quad(xyz(p,edge(p)-.088,.016),xyz(p,edge(p)+.088,.016),
            xyz(q,edge(q)+.088,.016),xyz(q,edge(q)-.088,.016),white)
        }
      }else{
        const edge=side*(w-(road.lanes===2?.8:.45))
        if(side<0&&road.open[0].some(([l,r])=>s>=l&&s<=r))continue
        const check=offset(road.sample(s),edge)
        if(vacant(layout.network,check.x,check.z,.25,check.y,check.y,road)){
          marking(p,q,edge-.074,edge+.074,white)
        }
      }
      if(deck)marking(p,q,side*.55-.07,side*.55+.07,amber)
    }
  }
  if(w>7||slip&&road.lanes===2)for(let s=Math.floor(a.s/11)*11;s<end.s;s+=11){
    const start=Math.max(a.s,s),stop=Math.min(end.s,s+4)
    if(stop-start<.001||intersection(road,(start+stop)/2))continue
    const p=road.sample(start),q=road.sample(stop)
    if(slip){
      marking(p,q,-.08,.08,white)
      continue
    }
    for(const side of sides){
      // Check both ends. Each surveyed segment has only one taper.
      const half=side<0?Math.min(p.left,q.left):Math.min(p.right,q.right)
      const n=dividerCount(half)
      for(let i=0;i<n;i++){
        const lane=dividers[i],ink=lane>12?.119:.078
        marking(p,q,lane*side-ink,lane*side+ink,white)
      }
    }
  }
}

// Prefer the far right corner, then the opposite pavement. Try a
// longer arm only after checking both sides of the whole intersection.
const mountOptions=[]
const reach=[24.6,26.4,28.2,22.8,20,18,16,14,12,10,8,6.6,4,2,0,-2,-4,-6,-9]
for(const offsets of [[1.64,.86,2.54],[3.3,4.1,5]])for(const d of reach){
  for(const foot of [1,-1])for(const away of offsets)mountOptions.push({foot,away,d})
}

const compactOptions=[...mountOptions].sort((a,b)=>Math.abs(a.d-11)-Math.abs(b.d-11))
// Allocate all the masts at a junction together. A skew ramp may
// otherwise drive its nameplate through the neighbouring signal head.
function occupied(frame,depth,u,spans){
  const foot=frame.at(u,0,depth),end=frame.at(u<0?7.4:-.68,0,depth)
  const dx=end[0]-foot[0],dz=end[2]-foot[2]
  for(const span of spans){
    const x=foot[0]-span.x,z=foot[2]-span.z
    const t=x*span.nx+z*span.nz,d=x*span.nz-z*span.nx
    const a=dx*span.nx+dz*span.nz,b=dx*span.nz-dz*span.nx
    if(Math.min(t,t+a)>span.length+.7||Math.max(t,t+a)<-.7)continue
    if(Math.min(d,d+b)>.86||Math.max(d,d+b)<-.86)continue
    if(Math.abs(a)<1e-6)return true
    const lo=Math.max(0,Math.min((-.7-t)/a,(span.length+.7-t)/a))
    const hi=Math.min(1,Math.max((-.7-t)/a,(span.length+.7-t)/a))
    if(Math.min(d+b*hi,d+b*lo)<=.86&&Math.max(d+b*hi,d+b*lo)>=-.86)return true
  }
  return false
}

const arrangements=new WeakMap()
export function signalMount(network,frame,approach){
  const {node}=approach
  if(!arrangements.has(node)){
    const result=new Map(),spans=[]
    const corners=node.heads.flatMap(a=>walkSites(network,a))
    for(const a of node.heads){
      const {point:p,dir,road}=a
      const f=frame(p.x,p.z,dir*p.nx,dir*p.nz)
      const mount=signalSite(network,f,road.width,node.legs>=5||road.level,spans,corners)
      result.set(a,mount)
      if(!mount)continue
      const {u,d}=mount
      const [x,,z]=f.at(u,0,d),sign=Math.sign(-u)
      spans.push({x,z,nx:sign*dir*p.nx,nz:sign*dir*p.nz,length:Math.abs(u-(u<0?7.4:-.68))})
    }
    arrangements.set(node,result)
  }
  return arrangements.get(node).get(approach)
}

function signalSite(network,frame,width,compact,spans,corners){
  let pier,fallback
  for(const {foot,away,d} of compact?compactOptions:mountOptions){
    const u=(width+away)*foot
    const [x,,z]=frame.at(u,0,d)
    if(corners.some(p=>(p.x-x)**2+(p.z-z)**2<1)||!vacant(network,x,z,.32,0,7.2))continue
    const shore=landAt(x,z)
    if(!shore&&(pier||away>1))continue
    const depth=Math.max(6.6,d)
    let clear=true
    for(let t=Math.min(u,-.68);t<Math.max(u,7.4);t+=.46){
      const [x,,z]=frame.at(t,0,depth)
      if(!vacant(network,x,z,.3,4.12,7.15)){
        clear=false
        break
      }
    }
    if(!clear)continue
    if(occupied(frame,depth,u,spans)){
      fallback??={u,d:depth,anchor:d,pier:!shore}
      continue
    }
    if(shore)return {u,d:depth,anchor:d}
    // A waterfront T can stand entirely on bridge decking. Extend
    // the concrete support plinth over the rail on that approach.
    pier={u,d:depth,anchor:d,pier:true}
  }
  return pier??fallback
}

export function furnishings(b,layout,poles,signals,max){
  // Reuse the curved steel masts and individually hooded signal lenses.
  // Halos and light pools were already allocated with the pavement.
  const metal={...b,halo(){},spill(){}}
  for(const {p,pole,side,color,spec} of poles){
    const f=b.frame(pole.x,pole.z,p.nx,p.nz)
    if(max)highwayLamp(metal,f,0,p.y,-side,color,spec)
    else{
      const {height,length}=spec
      f.box(0,p.y+height/2,0,.15,height,.15,steel,b.hardware)
      f.box(-side*length*.5,p.y+height,0,side?length:2*length,.18,.19,steel,b.hardware)
      for(const dir of side?[-side]:sides){
        f.box(dir*length,p.y+height-.19,0,1.08,.1,.39,color,b.lights)
      }
    }
  }
  for(const a of signals){
    const {point:p,road,node,dir,axis}=a
    const frame=b.frame(p.x,p.z,p.nx*dir,p.nz*dir)
    const w=road.width,slip=road.kind==='ramp',single=slip||road.oneWay
    if(a.yield){
      yieldMarkings(b,layout.network,a,frame)
      continue
    }
    const lanes=single?[0]:w>7?[2,6]:[w*.5]
    const mount=signalMount(layout.network,b.frame,a)
    if(!mount)continue
    const {u,d,anchor}=mount
    if(mount.pier)frame.box(u-Math.sign(u)*.49,-.44,anchor,1.71,.97,1.53,steel,b.metal)
    signalMast(b,frame,u,d,node.firstRow+axis,undefined,false,lanes,anchor)
    const centre=single?2.59:w>7?4:4.95
    b.streetName(frame,d,centre,a.street)
    frame.box(centre,6.72,d-.15,1.04,.13,.66,steel,b.hardware)
    frame.strip(b.lights,centre,d-.34,.88,.26,6.65,0xfff1cb)
    // Zebra stripes run across the street, but never the opposing
    // traffic on a through avenue crossing a ramp.
    if(!slip&&a.zebra){
      if(b.walkLights)walkCorners(b,layout.network,a,frame)
      const count=Math.floor(w-.3)
      for(let i=-count;i<=count;i++)frame.strip(b.paint,i,2.39,.48,2.61,.026,white)
    }
    frame.strip(b.paint,single?0:w*.5,0,single?2*w-.58:w-.39,.44,.029,white)
    if(!slip)junctionGuides(b,layout.network,a)
  }
}

function yieldMarkings(b,network,a,f){
  const {road,dir,bar,point:p}=a
  const ramp=road.kind==='ramp',single=ramp||road.oneWay,w=road.width
  const width=single?Math.min(5.6,2*w-.5):w-.44
  const mid=single?0:w/2,steps=Math.floor(width/.83)
  const at=(u,d)=>xyz(road.sample(bar+dir*d),dir*(mid+u),.037)
  for(let i=0;i<steps;i++){
    const u=width*((i+.5)/steps-.5),tip=at(u,-.74)
    b.paint.quad(at(u-.29,0),at(u+.29,0),tip,tip,white)
  }
  // Hollow give-way triangle and merging lane edge. Follow the ramp
  // profile so paint cannot float off the climbing section.
  const triangle=(batch,at,x,y,size,ink)=>{
    const tip=at(x,y-size)
    batch.quad(at(x-size,y+size*.72),at(x+size,y+size*.72),tip,tip,ink)
  }
  if(ramp){
    for(const sign of sides){
      const d=sign*1.25
      b.paint.quad(at(d,-5),at(d*.8,-5.15),at(0,-8.2),at(0,-8.72),white)
    }
    b.paint.quad(at(-1.25,-5),at(1.25,-5),at(1.01,-5.24),at(-1.01,-5.24),white)
    for(let d=1.8;d<a.stop-6;d+=4){
      const q=road.sample(bar+d),s=road.sample(bar+d+1.62)
      const target=road.to.p
      const side=(target.x-q.x)*q.nx+(target.z-q.z)*q.nz>0?1:-1
      band(b.paint,q,s,side*3.46-.084,side*3.46+.084,.024,white)
    }
  }
  for(const d of [-1.1,-3.8,-6.4,-9.2,-12.3,-15.4])for(const u of [w+.88,-w-.88,w+1.88,-w-1.88]){
    const [x,,z]=f.at(u,0,d)
    if(!vacant(network,x,z,.3,p.y,p.y+3.4))continue
    f.box(u,p.y+1.56,d,.089,3.12,.089,steel,b.hardware)
    triangle(b.hardware,(x,y)=>f.at(x,y,d-.05),u,p.y+2.82,.64,0xf8f2e0)
    triangle(b.hardware,(x,y)=>f.at(x,y,d-.07),u,p.y+2.82,.59,0xe32228)
    triangle(b.lights,(x,y)=>f.at(x,y,d-.09),u,p.y+2.82,.41,white)
    return
  }
}
