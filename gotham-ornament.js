import {poster} from './gotham-posters.js'
import {both,tau,bronze,brass,slate,limestone,iron,glass,gold} from './gotham-masonry.js'

// Nonrectangular glass uses the same poster atlas as the flat panes.
// Map each corner from the local window plane before batching.
function pane(b,sample,x,y,z,w,h,tint,level){
  const [u,v,U,V]=poster(sample),corners=b.uv
  return (s,A,B,C,D)=>{
    b.quad(s.at(A[0],A[1],z),s.at(B[0],B[1],z),s.at(C[0],C[1],z),s.at(D[0],D[1],z),
      tint,undefined,level)
    let j=corners.length-8
    for(const p of [A,B,C,D]){
      corners[j++]=u+(U-u)*(.5+(p[0]-x)/w)
      corners[j++]=v+(V-v)*(.5+(p[1]-y)/h)
    }
  }
}
// Wrap stone courses around a tapered drum. Longitudinal segments use
// repeating portions of the same masonry sheet as the flat walls.
export function cladding(s,u,y,v,r,R,h,count,tint,id='ashlar'){
  const rows=Math.ceil(h/6),[x,a,X,A]=poster(id)
  const p=(i,j)=>{
    const t=i*tau/count,q=r+(R-r)*j/rows
    return s.at(u+q*Math.sin(t),y+h*j/rows,v-q*Math.cos(t))
  }
  const mat=s.b.ashlar??s.b.posters
  const span=1/Math.max(1,Math.round(10*count/(tau*r)))
  for(let i=0;i<count;i++){
    const left=x+((i*span+.0001)%1)*(X-x)
    for(let j=0;j<rows;j++)mat.quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),tint,
      [left,a,Math.min(left+span*(X-x),X),A],.78+.22*Math.cos(i*tau/count+.7))
  }
}

export function lunette(s,id,u,y,v,r,h,n=24){
  const draw=pane(s.b.posters,id,u,y+h*.5,v,2*r,h,0xffffff,1)
  const edge=i=>[u+r*Math.cos(i*Math.PI/n),y+h*Math.sin(i*Math.PI/n)]
  for(let i=0;i<n;i+=2)draw(s,[u,y],edge(i),edge(i+1),edge(i+2))
}

export function roundel(s,id,u,y,v,r,glow=1){
  const draw=pane(s.b.posters,id,u,y,v,2*r,2*r,0xffffff,glow)
  const edge=i=>[u+r*Math.cos(i*tau/48),y+r*Math.sin(i*tau/48)]
  for(let i=0;i<48;i+=2)draw(s,[u,y],edge(i),edge(i+1),edge(i+2))
}

// A two-centred pointed window. The round springers meet in a cusp.
// Keep the light behind the stone lip and split the glass with leadwork.
export function lancet(s,u,y,v,w,h,color,stone=limestone){
  const {body,lit,at,box,wall,beam}=s
  const r=w*.5,rise=Math.min(r*1.73,h*.48),top=y+h-rise,reveal=Math.min(.26,r*.18)
  const n=s.max?9:5
  const ornate=s.max&&color
  const glassTint=color===gold?0xfff3e2:color
  const id=s.site.kind==='cathedral'?'mosaic':'leaded'
  const draw=ornate?pane(s.b.posters,id,u,y+h/2,v,w,h,glassTint,1.14):null
  if(draw)draw(s,[u-r,y],[u+r,y],[u+r,top],[u-r,top])
  else wall(u,(y+top)*.5,v,w,top-y,color||glass,color?lit:body,.67)
  for(const k of both){
    box(u+k*(r+reveal*.5),(y+top)*.5,v-.065,reveal,top-y,.3,stone)
    for(let i=0;i<n;i++){
      const arc=(j,d,z)=>{
        const a=j/n*Math.PI/3
        return at(u+k*(2*Math.cos(a)-1)*(r+d),top+Math.sin(a)*(rise+d)/.8660254,v-z)
      }
      const center=at(u,top,v)
      if(draw){
        const point=j=>[u+k*(2*Math.cos(j/n*Math.PI/3)-1)*r,top+Math.sin(j/n*Math.PI/3)*rise/.8660254]
        draw(s,[u,top],point(i),point(i+1),[u,top])
      }else{
        const surface=color?lit:body
        surface.quad(center,arc(i,0,0),arc(i+1,0,0),center,color||glass,undefined,.67)
      }
      body.quad(arc(i,0,.12),arc(i+1,0,.12),arc(i+1,reveal,.12),arc(i,reveal,.12),stone)
    }
    if(s.max&&w>=2.2){
      wall(u+k*w*.248,(y+top)*.5,v-.098,.041,top-y,iron)
      beam([u+k*r*.5,top,v-.08],[u,top+rise*.56,v-.08],.085,bronze,body,0)
    }
  }
  box(u,y,v-.14,w+reveal*3,.23,.56,stone)
  if(s.max&&s.b.panes)s.f.wall(s.b.panes,u,(top+y)/2,v-.045,w-.08,top-y,undefined,0x96cde9)
  if(s.max&&w>3.5){
    s.arch(u,top+rise*.36,v-.16,r*.33,r*.33,.095,bronze,body,14,0,tau)
    for(const k of both)s.arch(u+k*w*.25,top,v-.133,r*.52,r*.54,.094,bronze)
  }
  wall(u,y+h*.5,v-.109,.094,h,iron)
  wall(u,top,v-.112,w,.092,iron)
  for(let j=1;j<4;j++)wall(u,y+(top-y)*j/4,v-.1,w,.048,iron)
}

// Roof with a longitudinal ridge, two pitched ends and a copper cap.
export function hip(s,u,y,v,w,d,rise,ridge,color=slate){
  const {at,box,body}=s
  const a=at(u-w/2,y,v-d/2),b=at(u+w/2,y,v-d/2)
  const c=at(u+w/2,y,v+d/2),e=at(u-w/2,y,v+d/2)
  const l=at(u-ridge/2,y+rise,v),r=at(u+ridge/2,y+rise,v)
  body.quad(a,b,r,l,color)
  body.quad(b,c,r,r,color,undefined,.75)
  body.quad(c,e,l,r,color,undefined,.69)
  body.quad(e,a,l,l,color,undefined,.87)
  if(!s.far&&ridge)box(u,y+rise,v,ridge+.31,.18,.24,bronze)
}

export function pinnacle(s,u,y,v,r,h,tint=limestone,cap=slate){
  s.drum(u,y,v,r,h*.36,tint,r*.93,8)
  s.drum(u,y+h*.36,v,r*1.14,h*.6,cap,.03,8)
  if(s.far)return
  s.drum(u,y+h*.32,v,r*1.23,.31,tint,r*1.23,8)
  s.drum(u,y+h*.94,v,.11,h*.06,brass,.045,6)
  if(!s.near&&h>12)for(let i=0;i<8;i++){
    const a=tau*i/8
    s.drum(u+r*.94*Math.cos(a),y+h*.052,v+r*.94*Math.sin(a),r*.089,h*.218,
      i%4?gold:iron,r*.089,5,i%4?s.lit:s.body)
  }
}

// Raised beds have a physical rim. Planting positions live alongside
// the other county trees so only nearby foliage uses the leaf shaders.
export function bed(s,u,v,w,d,h=.69,tint=slate){
  if(!s.near){
    s.box(u,h*.5,v,w,h,d,tint)
    s.solid(u,v,w,d,h+.1)
    return
  }
  s.box(u,h,v,w+.13,.14,d+.13,limestone)
  s.ground(u,v,w-.35,d-.35,0x2d281e,h+.082,s.body)
  for(const k of both)s.wall(u,h-.19,v+k*(d*.5+.016),w,.044,bronze)
}

export function bench(s,u,v,w,tint=0x905946){
  if(!s.near){
    s.box(u,.48,v,w,.135,.71,tint)
    s.box(u,.82,v+.31,w,.58,.14,tint)
    s.solid(u,v,w,.75,1.09,0)
    return
  }
  for(const k of both){
    s.box(u+k*w*.39,.29,v,.11,.54,.65,iron)
    s.box(u+k*w*.39,.88,v+.42,.1,.55,.1,iron)
    s.box(u+k*w*.45,.68,v,.083,.09,.69,iron)
    s.box(u+k*w*.45,.58,v-.27,.072,.27,.077,iron)
  }
  for(let i=-1;i<=1;i++)s.wall(u,.82+i*.19,v+.21,w,.03,0x281e1d)
}

// A fanlight with a forged grille over a deep set window. Glass and
// masonry are permanent. Only the fine bars and panes are local.
export function fanlight(s,u,y,v,w,h,picture,trim=limestone,power=1){
  const {near,box,wall,at,body,beam}=s
  const r=w*.5,R=Math.min(r,h*.39),H=h-R,top=y+H
  const lip=v-.31
  if(!near){
    if(s.b.ultra&&s.b.fabric&&['hearth','twilight',null].includes(picture)){
      const seed=Math.floor(u*609+y*347+s.site.x*83+s.site.z*41)
      const light=picture==='hearth'?gold:picture?0x91c6ff:null
      s.room(u,y+H*.5,v,w,H,seed,light,power)
    }else if(picture)s.f.wall(s.b.posters,u,y+H*.5,v,w,H,poster(picture),0xffffff,power)
    else wall(u,y+H*.5,v,w,H,glass)
    for(let i=0;i<12;i++){
      const p=j=>at(u+r*Math.cos(j*Math.PI/12),top+R*Math.sin(j*Math.PI/12),v)
      const q=at(u,top,v)
      body.quad(p(i),p(i+1),q,q,glass)
    }
    box(u,y-.09,lip,w+.64,.21,.56,trim)
    return
  }
  if(s.b.panes)s.f.wall(s.b.panes,u,y+H/2,v-.031,w,H,undefined,0x9abcd1)
  for(const k of both)box(u+(r+.08)*k,y+H*.5,v-.087,.22,H+.14,.48,trim)
  s.arch(u,top,lip-.018,r+.19,R+.19,.21,trim,body,12)
  box(u,top+R+.08,v-.14,.36,.45,.62,trim)
  wall(u,y+H*.5,v-.09,.099,H,iron)
  box(u,top,v-.11,w,.14,.26,bronze)
  const rows=Math.ceil(H/2.2)
  for(let j=1;j<rows;j++)wall(u,y+H*j/rows,v-.086,w,.063,iron)
  if(!s.max)return
  for(let i=-2;i<=2;i++)beam([u,top,v-.082],
    [u+(r-.045)*Math.sin(i*Math.PI/6),top+(R-.05)*Math.cos(i*Math.PI/6),v-.082],
    .061,bronze,body,0)
  s.arch(u,top,v-.113,r*.48,R*.48,.061,bronze,body,10)
}
