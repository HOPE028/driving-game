export {countySigns,countySignPlan} from './gotham-gantries.js'
export {vacant} from './gotham-network.js'
import {highwayLamp,signalMast} from './gotham-lamps.js'
import {offset,vacant} from './gotham-network.js'
import {landAt} from './gotham-geography.js'

const white=0xf5f1dc,amber=0xffbd45,steel=0x687584
const sides=[-1,1]
const xyz=(p,w,y=0)=>[p.x+w*p.nx,p.y+y,p.z+w*p.nz]
function band(batch,a,b,l,r,y,color,uv){
  batch.quad(xyz(a,l,y),xyz(a,r,y),xyz(b,r,y),xyz(b,l,y),color,uv)
}

function parapet(b,{a,b:end,type}){
  const dx=end.x-a.x,dz=end.z-a.z
  const len=Math.hypot(dx,dz),rx=-dz/len,rz=dx/len
  const at=(p,t,y)=>[p.x+rx*t,p.y+y,p.z+rz*t]
  const median=type==='divider',height=median?.91:1.12,width=median?.31:.245
  const color=median?0x9c9990:0x808d9a
  for(const side of sides){
    const t=width*side
    b.metal.quad(at(a,t,0),at(end,t,0),at(end,t*.52,height),at(a,t*.52,height),color)
    if(type==='bridge'){
      b.lights.quad(at(a,t*.68,.83),at(end,t*.68,.83),at(end,t*.64,.88),at(a,t*.64,.88),0xffba62)
    }
  }
  b.metal.quad(at(a,-width*.52,height),at(end,-width*.52,height),at(end,width*.52,height),at(a,width*.52,height),0xbfc1c5)
}

function intersection(road,s){
  if(!road.cuts)return false
  for(const cut of road.cuts)if(Math.abs(cut.s-s)<11.4&&cut.node.arms.length>1)return true
  return false
}

export function distantDeck(b,{a,b:end,road,water}){
  if(!water&&!road.level)return
  const w=road.width
  band(b.metal,a,end,-w,w,0,0x515d69)
  for(const side of sides){
    const s=side*w
    b.metal.quad(xyz(a,s,.8),xyz(end,s,.8),xyz(end,s,-1.12),xyz(a,s,-1.12),steel)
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

function laneGuidance(b,seg){
  const {road,a,b:end}=seg
  if(road.kind==='highway'){
    for(const ramp of road.exits){
      const {heading,p}=ramp.from
      for(const lead of [111,46]){
        const s=p.s-heading*lead
        if(s>=a.s&&s<end.s&&s>6&&s<road.length-6){
          directionArrow(b.paint,road,s,heading,10.6,true)
          if(ramp.lanes===2)directionArrow(b.paint,road,s,heading,6.4,true)
        }
      }
    }
  }else if(road.kind==='ramp'){
    for(let s=Math.ceil((a.s-63)/101)*101+63;s<end.s&&s<road.length-35;s+=101){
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
  const count=Math.max(1,Math.round(len/8))
  for(const sign of sides){
    const at=(t,y,k=0)=>{
      const d=sign*(width*(1-.48*y/height)+.007+k)
      return [a.x+t*dx+nx*d,a.y+(end.y-a.y)*t+y,a.z+t*dz+nz*d]
    }
    b.metal.quad(at(0,.16),at(1,.16),at(1,.19),at(0,.19),0x526070)
    b.metal.quad(at(0,height-.08),at(1,height-.08),at(1,height),at(0,height),0xcbd7dc)
    for(let i=0;i<count;i++){
      const t=i/count,u=t+.048/len
      b.metal.quad(at(t,.01),at(u,.01),at(u,height),at(t,height),0x34424e)
      if(i%2)continue
      const v=(i+.5)/count
      const plate=(batch,w,h,k,color)=>{
        const l=v-w/len,r=v+w/len,y=height-.26
        batch.quad(at(l,y-h,k),at(r,y-h,k),at(r,y+h,k),at(l,y+h,k),color)
      }
      plate(b.metal,.32,.103,.012,0x232832)
      plate(b.lights,.215,.058,.026,divider?amber:0xfff1c9)
    }
  }
}

// Plate girders follow both edge normals on a curve. Keep the flanges
// above six metres on a rising deck and clear of the lower traffic.
function soffit(b,a,end,w){
  if(Math.min(a.y,end.y)<8.22)return
  const n=Math.max(2,Math.ceil(w*.47))
  for(let i=0;i<n;i++){
    const x=w*(2*i/(n-1)-1)*.88
    b.metal.quad(xyz(a,x,-1.095),xyz(end,x,-1.095),xyz(end,x,-1.87),xyz(a,x,-1.87),0x3f4b59)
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

export function paving(b,layout,seg,near){
  const {road,a,b:end,water,ds}=seg,{width:w,kind}=road
  const deck=kind==='highway',slip=kind==='ramp'
  if(slip)forkPaving(b,seg,near)
  const centre=(a.s+end.s)/2
  const mid=road.sample(centre)
  if(!near){
    band(b.road,a,end,-w,w,0,0xffffff,[0,a.s/12,w/6,end.s/12])
    for(const rail of layout.pavement.barriers(seg))parapet(b,rail)
    if(water||mid.y>.15){
      for(const side of sides)b.metal.quad(xyz(a,w*side),xyz(end,w*side),xyz(end,w*side,-1.13),xyz(a,w*side,-1.13),steel)
      band(b.metal,a,end,-w,w,-1.13,0x414852)
      const spacing=water?86:54
      if(Math.floor(a.s/spacing)!==Math.floor(end.s/spacing)&&mid.y>4){
        const p=b.frame(mid.x,mid.z,mid.nx,mid.nz)
        const foot=water?-2.5:0
        if(vacant(layout.network,mid.x,mid.z,3,foot,mid.y-2,road)){
          p.box(0,(foot+mid.y-1.65)/2,0,3.35,mid.y-1.65-foot,3.8,0x656875,b.metal)
          p.box(0,mid.y-1.54,0,w*1.55,1.22,4.22,0x596574,b.metal)
          if(b.ultra){
            p.box(0,foot+.33,0,3.52,.62,3.89,0x3e4145,b.metal)
            p.box(0,mid.y-2.58,0,5.77,.91,4.14,0x3b4553,b.metal)
            for(const s of sides){
              p.box(0,foot+.94,2.01*s,3.37,.33,.12,0xdea243,b.metal)
              p.box(1.72*s,foot+.94,0,.11,.33,3.95,0xdea243,b.metal)
              b.spill(p.at(.64*w*s,mid.y-2,0),13,s<0?0x82c5ff:0xffce96,.62)
            }
          }
          if(!water)b.solid(mid.x,mid.z,3.35,3.8,mid.y-1.6,Math.atan2(-mid.nz,mid.nx))
        }
      }
    }
    if(!road.level&&!water){
      for(const side of sides)band(b.walk,a,end,side*w,side*(w+4.1),-.008,0xd6d7d9)
    }
    // A light on a given station belongs to exactly one tile.
    const every=deck?43:slip?47:road.service?53:kind==='street'?74:53
    for(let s=Math.ceil((a.s+.001)/every)*every;s<=end.s;s+=every){
      if(intersection(road,s))continue
      const p=road.sample(s)
      const side=deck?0:(s/every%2?1:-1)
      if(deck&&(p.y<4||s<60||s>road.length-60))continue
      const pole=offset(p,side*(w+.8))
      if(!vacant(layout.network,pole.x,pole.z,.8,p.y,p.y+11.4,road))continue
      const color=deck?0xffca83:road.service?0x93badd:kind==='street'?0xffbe81:0xbce4ff
      const f=b.frame(pole.x,pole.z,p.nx,p.nz)
      const h=deck?12.1:9.74,len=deck?5.65:3.4
      for(const dir of deck?sides:[-side]){
        const pos=f.at(dir*len,p.y+h-.23,0)
        b.spill(pos,deck?25:road.service?14:20,color,deck?.91:road.service?.58:.9)
        b.halo(pos,deck?7.8:5.67,color,1.36)
      }
      b.poles.push({p,pole,side,color})
    }
    return
  }
  if(b.ultra&&(deck||slip||water)){
    soffit(b,a,end,w)
    for(const rail of layout.pavement.barriers(seg))reflectors(b,rail)
    if(mid.y>4)for(let s=Math.ceil(a.s/132)*132;s<end.s-.4;s+=132){
      const joint=road.sample(s)
      band(b.paint,joint,road.sample(s+.31),-w,w,.009,0x343c46)
      band(b.paint,road.sample(s+.12),road.sample(s+.19),-w,w,.011,0x12191f)
    }
  }
  if(deck||slip)laneGuidance(b,seg)
  if(road.service||road.oneWay||kind==='street'&&w<5.15){
    if(road.oneWay)for(let s=Math.ceil((a.s-32)/83)*83+32;s<end.s&&s<road.length-12;s+=83){
      if(!intersection(road,s))directionArrow(b.paint,road,s,road.oneWay,0,false)
    }
    if(!intersection(road,centre)){
      const f=b.frame(mid.x,mid.z,mid.nx,mid.nz)
      // Grate at the low kerb and an offset utility cover.
      const side=(seg.i%2?1:-1)*(w-.4)
      f.strip(b.paint,side,0,.48,1.12,.016,0x242731)
      for(let i=-3;i<=3;i++)f.strip(b.paint,side,i*.14,.5,.041,.019,steel)
      if(seg.i%3===1){
        for(let i=0;i<12;i++){
          const pt=(k,r)=>f.at(.71+r*Math.cos(k*Math.PI/6),.018,r*Math.sin(k*Math.PI/6))
          b.paint.quad(pt(i,.41),pt(i+1,.41),pt(i+1,.34),pt(i,.34),steel)
        }
        for(let i=-2;i<=2;i++)f.strip(b.paint,.71,.107*i,.52,.056,.018,0x414249)
      }
    }
    return
  }
  const marking=(a,c,l,r,color)=>band(b.paint,a,c,l,r,.014,color)
  const steps=Math.max(1,Math.ceil(ds/6.5))
  for(let j=0;j<steps;j++){
    const start=a.s+j*ds/steps,stop=start+ds/steps
    if(intersection(road,(start+stop)/2))continue
    const p=j?road.sample(start):a,q=j+1===steps?end:road.sample(stop)
    for(const side of sides){
      const edge=side*(w-(slip&&road.lanes===2?.8:.45))
      // Short white dashes mark a traversable edge. Suppress the slip's
      // own boundary until it has cleared the through lanes.
      const s=(start+stop)/2
      const opening=deck&&road.open[side<0?0:1].some(([l,r])=>s>=l&&s<=r)
      if(opening){
        marking(p,road.sample(start+(stop-start)*.45),edge-.12,edge+.12,white)
      }else if(slip){
        if(side<0&&road.open[0].some(([l,r])=>s>=l&&s<=r))continue
        const check=offset(road.sample(s),edge)
        if(vacant(layout.network,check.x,check.z,.25,check.y,check.y,road)){
          marking(p,q,edge-.074,edge+.074,white)
        }
      }else marking(p,q,edge-.074,edge+.074,white)
      if(!slip)marking(p,q,side*(deck?.55:.13)-.07,side*(deck?.55:.13)+.07,amber)
    }
  }
  if(w>7||slip&&road.lanes===2)for(let s=Math.floor(a.s/11)*11;s<end.s;s+=11){
    const start=Math.max(a.s,s),stop=Math.min(end.s,s+4)
    if(stop-start<.001||intersection(road,(start+stop)/2))continue
    const p=road.sample(start),q=road.sample(stop)
    if(slip){
      // The middle stripe starts on the highway lane divider and
      // fans out over the taper with the two lanes of joining traffic.
      const split=s=>-2.03*Math.max(0,1-Math.min(s,road.length-s)/22)**2
      const left=split(start),right=split(stop)
      b.paint.quad(xyz(p,left-.08,.026),xyz(p,left+.08,.026),xyz(q,right+.08,.026),xyz(q,right-.08,.026),white)
      continue
    }
    for(const side of sides)for(const lane of deck?[4.47,8.57]:[4.1]){
      marking(p,q,lane*side-.078,lane*side+.078,white)
    }
  }
}

// Prefer the far right corner, then the opposite pavement. Try a
// longer arm only after checking both sides of the whole intersection.
const mountOptions=[]
const reach=[10.6,12.4,14.2,8.8,16,7,17.8,19.6,5.2,3.4,1.6,0,-2,-4,-6,-8.4,-9.7,-11,-11.8]
for(const offsets of [[1.64,.86,2.54],[3.3,4.1,5]])for(const d of reach){
  for(const foot of [1,-1])for(const away of offsets)mountOptions.push({foot,away,d})
}

export function signalSite(network,frame,width){
  for(const {foot,away,d} of mountOptions){
    const u=(width+away)*foot
    const [x,,z]=frame.at(u,0,d)
    if(!landAt(x,z)||!vacant(network,x,z,.32,0,7.2))continue
    return {u,d:Math.max(6.6,d),anchor:d}
  }
  return null
}

export function furnishings(b,layout,poles,signals,max){
  // Reuse the curved steel masts and individually hooded signal lenses.
  // Halos and light pools were already allocated with the pavement.
  const metal={...b,halo(){},spill(){}}
  for(const {p,pole,side,color} of poles){
    const f=b.frame(pole.x,pole.z,p.nx,p.nz)
    if(max)highwayLamp(metal,f,0,p.y,-side,color)
    else{
      f.box(0,p.y+4.92,0,.15,9.84,.15,steel,b.hardware)
      f.box(0,p.y+9.8,0,side?4:11.5,.18,.25,steel,b.hardware)
    }
  }
  for(const node of signals)for(const [axis,{road,s}] of node.axes.entries()){
    const p=road.sample(s)
    for(const dir of sides){
      if(road.oneWay&&road.oneWay!==dir)continue
      const frame=b.frame(node.x,node.z,dir*p.nx,dir*p.nz)
      const w=road.width
      const stop=Math.max(10.5,node.axes[1-axis].road.width+2.1)
      for(let n=-Math.floor(w);n<=w;n++)frame.strip(b.paint,n,-stop,.5,2.94,.021,white)
      frame.strip(b.paint,road.oneWay?0:w*.5,-stop-2.5,road.oneWay?2*w-.4:w-.3,.38,.022,white)
      const mount=signalSite(layout.network,frame,w)
      if(!mount)continue
      const {u,d,anchor}=mount
      signalMast(b,frame,u,d,node.id*2+axis,undefined,false,road.oneWay?[0]:w>7?[2,6]:[2.65],anchor)
      b.streetName(frame,d,w>7?4:4.95,node.axes[1-axis].road.name)
    }
  }
}
