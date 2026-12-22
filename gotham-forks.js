import {shoulderSections} from './gotham-lanes.js'
import {offset,vacant} from './gotham-network.js'

const white=0xf5f1dc
const sides=[-1,1]
const mix=(a,c,t)=>[a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t,a[2]+(c[2]-a[2])*t]
const length=(a,c)=>Math.hypot(c[0]-a[0],c[2]-a[2])
const inset=road=>road.lanes===2?.8:.45

// Each end consists of a lane-side point followed by the shoulder-side
// point. Use identical ends for the independent ramp, taper and mainline.
function edge(road,p,side){
  const deck=road.kind==='highway'
  const width=deck?(side<0?p.left:p.right)-.75:road.width-inset(road)
  const half=deck?.088:.074
  const at=w=>[p.x+p.nx*side*w,p.y+.024,p.z+p.nz*side*w]
  return [at(width-half),at(width+half)]
}
function line(paint,a,c){
  paint.quad(a[0],a[1],c[1],c[0],white)
}

export function shoulderLine(paint,network,road,side,p,q){
  function section(l,r){
    if(r-l<.001)return
    if(road.kind==='ramp'){
      const s=(l+r)*.5
      const point=offset(road.sample(s),side*(road.width-inset(road)))
      // The mainline's broad-phase width includes the whole auxiliary
      // lane. Only unrelated roads can interrupt the edge near a fork.
      let joining
      for(const fork of road.forks){
        if((fork.sign>0?s:road.length-s)<fork.tip.d+48)joining=fork.main
      }
      if(!vacant(network,point.x,point.z,.25,point.y,point.y,road,joining))return
    }
    line(paint,edge(road,l===p.s?p:road.sample(l,'paint'),side),edge(road,r===q.s?q:road.sample(r,'paint'),side))
  }
  shoulderSections(road,side,p.s,q.s,section)
}

// Work along the centre of the painted island. A strip may consist of
// several short samples near the tip and long chords in the middle. The
// chevrons stay the same width and pitch through both, including on bends.
function hatch(paint,rows){
  let j=rows.length-1
  function cross(d){
    while(j>1&&rows[j-1].d>d)j--
    const a=rows[j-1],b=rows[j],t=(d-a.d)/(b.d-a.d)
    const l=mix(a.l,b.l,t),r=mix(a.r,b.r,t),width=length(l,r)
    return {l,r,width,mid:mix(l,r,.5)}
  }
  for(let d=rows[j].d-1.1;d>1.5;d-=3.6){
    const top=cross(d),inner=cross(d-.49)
    const run=Math.min(1.44,.42*top.width)
    if(d<run+.54||run<.62)break
    const end=cross(d-run),base=cross(d-run-.49)
    if(base.width<1.06)break
    for(const s of sides){
      const wing=p=>mix(p.l,p.r,s>0?1-.17/p.width:.17/p.width)
      paint.quad(wing(base),wing(end),top.mid,inner.mid,white)
    }
  }
}

export function forkLines(paint,road,fork){
  const {main,side,sign,flare,stripes}=fork
  const outer=edge(main,main.sample(flare[0].u),side)
  const start=edge(road,road.sample(sign>0?0:road.length),1)
  line(paint,outer,start)
  let last
  const rows=[]
  for(const {s,u} of stripes){
    const p=main.sample(u)
    const a=edge(main,p,side),c=edge(road,road.sample(s,'paint'),-1)
    const mid=mix(a[1],c[1],.5)
    if(!last){
      // The two lines share one sharp point even when the two roads
      // have different shoulder widths. There is no paint underneath.
      const cut=w=>[mid[0]+side*p.nx*w,mid[1],mid[2]+side*p.nz*w]
      a[0]=cut(-.087)
      c[0]=cut(.087)
      a[1]=c[1]=mid
    }else{
      if(side*((c[1][0]-a[1][0])*p.nx+(c[1][2]-a[1][2])*p.nz)<.03)continue
      if(length(last.mid,mid)<.001)continue
      line(paint,last.a,a)
      line(paint,last.c,c)
    }
    const d=last?last.d+length(last.mid,mid):0
    rows.push({d,l:a[1],r:c[1]})
    last={a,c,mid,d}
  }
  hatch(paint,rows)
}

// The divider ends square to the split while each parapet leaves it
// at a different angle. Close the corners with tapered cast end pieces
// tied to the same two points as the solid nose, including on a grade.
export function endCaps(b,a,c){
  const cap=0xa6acaf
  for(const p of [a,c]){
    const top=[p.x,p.y+1.128,p.z]
    const at=(i,y,r)=>[p.x+r*Math.cos(i*Math.PI/4),p.y+y,p.z+r*Math.sin(i*Math.PI/4)]
    let lo=at(0,-.038,.28),hi=at(0,1.128,.153)
    for(let i=1;i<=8;i++){
      const l=at(i,-.038,.28),h=at(i,1.128,.153)
      b.metal.quad(lo,l,h,hi,cap,undefined,.72+.27*Math.sin(i*Math.PI/4))
      b.metal.quad(hi,h,top,top,cap)
      lo=l
      hi=h
    }
  }
}

// Reinforced pad, side channels, reflector trays and the two support
// brackets under the exit number. All remain within the 3 m divider.
export function crashPad(b,f,y){
  const box=(x,h,z,w,t,d,c)=>f.box(x,y+h,z,w,t,d,c,b.metal)
  const strip=(x,h,z,w,t,c)=>f.wall(b.metal,x,y+h,z,w,t,undefined,c)
  box(0,.59,-.084,2.33,1.058,.39,0x43515b)
  box(0,.596,-.297,1.975,.984,.069,0x171e24)
  for(const height of [.105,1.087]){
    box(0,height,-.311,2.34,.054,.069,0xa6aeb0)
    for(const x of [-.91,-.34,.34,.91])strip(x,height,-.357,.032,.032,0x434955)
  }
  for(const side of sides){
    box(side*1.091,.596,-.296,.155,.925,.081,0x232936)
    for(let i=0;i<6;i++){
      const x=side*1.091,h=.228+i*.147
      strip(x,h,-.348,.132,.109,0x454850)
      strip(x,h+.03,-.356,.102,.018,0x848b90)
    }
    for(const h of [.365,.586,.807]){
      strip(.858*side,h,-.346,.144,.202,0x65717a)
      strip(.858*side,h,-.356,.119,.178,0x0c1520)
      f.wall(b.lights,.858*side,y+h,-.365,.072,.121,undefined,0xffebac,1.19)
    }
    for(const h of [.32,.712]){
      const point=(x,v)=>f.at(x*side,y+h+v,-.349)
      b.lights.quad(point(0,-.143),point(.745,.115),point(.745,.297),point(0,.039),0xffb534)
      b.metal.quad(point(0,-.168),point(.745,.09),point(.745,.115),point(0,-.143),0x53412d)
    }
  }
}
