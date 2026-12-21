import {poster} from './gotham-posters.js'
import {both,tau,bronze,brass,slate,limestone,iron,glass,gold} from './gotham-masonry.js'

// A two-centred pointed window. The round springers meet in a cusp.
// Keep the light behind the stone lip and split the glass with leadwork.
export function lancet(s,u,y,v,w,h,color,stone=limestone){
  const {body,lit,at,box,wall,beam}=s
  const r=w*.5,rise=Math.min(r*1.73,h*.48),top=y+h-rise,reveal=Math.min(.26,r*.18)
  wall(u,(y+top)*.5,v,w,top-y,glass)
  const n=s.max?9:5
  const pane=color?lit:body
  for(const k of both){
    box(u+k*(r+reveal*.5),(y+top)*.5,v-.065,reveal,top-y,.3,stone)
    if(color)wall(u+k*r*.5,(y+top)*.5,v-.017,r-.092,top-y,color,lit,.67)
    for(let i=0;i<n;i++){
      const arc=(j,d,z)=>{
        const a=j/n*Math.PI/3
        return at(u+k*(2*Math.cos(a)-1)*(r+d),top+Math.sin(a)*(rise+d)/.8660254,v-z)
      }
      const center=at(u,top,v-.017)
      pane.quad(center,arc(i,0,.017),arc(i+1,0,.017),center,color||glass,undefined,.67)
      body.quad(arc(i,0,.12),arc(i+1,0,.12),arc(i+1,reveal,.12),arc(i,reveal,.12),stone)
    }
    if(s.max&&w>=2.2){
      wall(u+k*w*.248,(y+top)*.5,v-.098,.041,top-y,iron)
      beam([u+k*r*.5,top,v-.08],[u,top+rise*.56,v-.08],.085,bronze,body,0)
    }
  }
  box(u,y,v-.14,w+reveal*3,.23,.56,stone)
  if(color&&s.max){
    s.f.wall(s.b.posters,u,(top+y)/2,v-.052,w-.08,top-y,poster('leaded'),color===gold?0xfff3e2:color,1.12)
    if(s.b.panes)s.f.wall(s.b.panes,u,(top+y)/2,v-.069,w-.08,top-y,undefined,0x96cde9)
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
    if(picture)s.f.wall(s.b.posters,u,y+H*.5,v,w,H,poster(picture),0xffffff,power)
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
