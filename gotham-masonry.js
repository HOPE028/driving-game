import {courtSlabs} from './gotham-stone.js'
import {shadeEdge} from './gotham-finish.js'
import {roomMap} from './gotham-facades.js'
import {tier} from './gotham-skyline.js'
import {poster} from './gotham-posters.js'

export const iron=0x222a38,slate=0x465268,bronze=0x9e7844,limestone=0xd9c8ad,
  glass=0x17283b,gold=0xffc575,ice=0xa5e3ff,brass=0xe2b566,coal=0x13151e
export const both=[-1,1],tau=2*Math.PI

// The shaft's glazing and its floor pitch are shared by the distant
// silhouette and the road model. Insets such as skybridges have their
// own seed so their lights never copy an adjacent shaft.
const elevations={
  uptown:{style:'glass',variant:0,profile:{pitch:3.65,group:'office'}},
  wayne:{style:'deco',variant:0,profile:{pitch:3.84}},
  news:{style:'deco',variant:1,profile:{pitch:3.75}},
  diamond:{style:'deco',variant:3,profile:{pitch:3.81}},
  heights:{style:'terrace',variant:0,profile:{pitch:3.58}},
  plaza:{style:'stone',variant:2,profile:{pitch:3.4}}
}

// A site's origin is the threshold at street level. Positive depth runs
// into the building. Keep the same frame for every distance and map icon.
export function workshop(b,site,pass,max,identity=site){
  const {x,z,rx,rz,width:w,depth:d,height:h,approach}=site
  const near=pass==='detail',far=pass==='far'
  const f=b.frame(x-rz*d/2,z+rx*d/2,rx,rz)
  const {at}=f,body=near?b.relief:far?b.metal:b.props,lit=b.lights
  function box(u,y,v,W,H,D,color,mat=body){
    f.box(u,y,v,W,H,D,color,mat)
  }
  function wall(u,y,v,W,H,color,mat=body,power=1){
    f.wall(mat,u,y,v,W,H,undefined,color,power)
  }
  function ground(u,v,W,D,color,y=.06,mat=b.walk){
    f.strip(mat,u,v,W,D,y,color,b.ultra&&mat===b.walk?courtSlabs(u,v,W,D):undefined)
  }
  function level(y,W,H,D,k,color=0xffffff,u=0,v=d/2){
    const [a,,c]=at(u,0,v)
    const lot=b.fabric?elevations[identity.kind]:null
    const seed=lot?Math.round((y+v)*8+W+u*71+k*7381):Math.round(y*8+W)
    tier(b,b.frame(a,c,rx,rz),y,W,D,H,k,seed,!far,color,undefined,lot)
  }
  function solid(u,v,W,D,H,opaque=H){
    const [a,,c]=at(u,0,v)
    b.solid(a,c,W,D,H,Math.atan2(-rz,rx),opaque)
    const spread=Math.min(3,.25+H*.185)
    if(opaque>0&&W>.6)shadeEdge(b,f,u,v-D/2,W+spread,spread,.082,.73)
  }
  function sign(u,y,v,width){
    const [a,,c]=at(u,0,0)
    b.caption(b.frame(a,c,rx,rz),identity,y,v,width)
  }
  function art(id,u,y,v,W,H,light=1){
    f.wall(b.posters,u,y,v,W,H,poster(id),0xffffff,light)
    if(b.panes&&['furnace','hearth','twilight'].includes(id)){
      f.wall(b.panes,u,y,v-.039,W,H,undefined,0xb2daf8)
    }
  }
  // Keep a room's light and furnishings still as its recess comes into view.
  function room(u,y,v,W,H,seed=0,color=seed%3===1?null:seed%3?ice:gold,gain=1){
    if(!b.fabric){
      wall(u,y,v,W,H,color||glass,color?lit:body,color?.53:1)
      return
    }
    f.wall(b.city,u,y,v,W,H,roomMap(seed),color||glass,(color?.63:.27)*gain)
  }
  const decorated=b.ultra&&b.fabric&&near
  const tenant=(u,y)=>Math.floor(u*803+y*269+x*61+z*353)
  // A continuous band of rusticated blocks, including fractional end bays.
  function stone(u,y,v,W,H,color=0xffffff,finish='ashlar'){
    const [x0,y0,x1,y1]=poster(finish)
    const nx=Math.ceil(W/10),ny=Math.ceil(H/6)
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const a=W/nx,t=H/ny
      f.wall(b.ashlar??b.posters,u-W/2+(i+.5)*a,y-H/2+(j+.5)*t,v,a,t,[x0,y0,x1,y1],color)
    }
  }
  function halo(u,y,v,r,color,brightness=.78){
    b.halo(at(u,y,v),r,color,brightness)
  }
  function wash(u,y,v,r,color,brightness=.78){
    if(!b.bloom)return halo(u,y,v,r,color,brightness)
    // The halo shader uses this aspect ratio for flat wall fixtures.
    f.wall(b.bloom,u,y,v,r*2,r*2,[-1,-2,1,2],color,brightness)
  }
  function glow(u,y,v,r,color,gain=.76){
    if(!near&&!far)b.spill(at(u,y,v),r,color,gain)
  }
  function beam(a,c,width,tint,mat=body,depth=width){
    const [x,y]=a,[X,Y]=c
    const l=Math.hypot(X-x,Y-y)||1
    const u=(y-Y)/l*width/2,t=(X-x)/l*width/2
    const p=(pt,s,j)=>at(pt[0]+u*s,pt[1]+t*s,pt[2]+depth*j*.5)
    const A=p(a,1,-1),B=p(a,-1,-1),C=p(c,-1,-1),D=p(c,1,-1)
    mat.quad(A,B,C,D,tint)
    if(depth>0){
      const E=p(a,1,1),F=p(a,-1,1),G=p(c,-1,1),H=p(c,1,1)
      mat.quad(A,D,H,E,tint,undefined,.78)
      mat.quad(B,F,G,C,tint,undefined,.44)
      mat.quad(E,H,G,F,tint,undefined,.65)
    }
  }
  function arch(u,y,v,r,rise,border,color,mat=body,count=max?16:10,open=0,close=Math.PI){
    const point=(i,t)=>{
      const a=open+(close-open)*i/count
      return at(u+(r-t)*Math.cos(a),y+(rise-t)*Math.sin(a),v)
    }
    for(let i=0;i<count;i++)mat.quad(point(i,0),point(i+1,0),point(i+1,border),point(i,border),color)
  }
  function drum(u,y,v,r,H,color,top=r,count=max?16:10,mat=body,ratio=1){
    const point=(a,R,Y)=>at(u+R*Math.sin(a),y+Y,v-R*ratio*Math.cos(a))
    for(let i=0;i<count;i++){
      const a=i*tau/count,c=(i+1)*tau/count
      const A=point(a,top,H),B=point(c,top,H)
      mat.quad(point(a,r,0),point(c,r,0),B,A,color,undefined,mat===lit?1:.78+.22*Math.cos(a+.7))
      if(top>.01&&H>0&&top>=r)mat.quad(A,B,at(u,y+H,v),at(u,y+H,v),color)
    }
  }
  function dome(u,y,v,r,H,tint,bands=7,ratio=1){
    const n=far?10:max?24:16
    for(let j=0;j<bands;j++){
      const a=j*Math.PI/(2*bands),c=(j+1)*Math.PI/(2*bands)
      drum(u,y+H*Math.sin(a),v,r*Math.cos(a),H*(Math.sin(c)-Math.sin(a)),tint,r*Math.cos(c),n,body,ratio)
    }
  }
  // A window has a deep stone or metal reveal with an inset casement.
  // Draw the arched glass with a fan so it clears the two springers.
  function window(u,y,v,W,H,light,trim=limestone,rounded=false){
    const t=Math.min(.27,W*.089),r=W*.5,rise=rounded?Math.min(r,H*.4):0
    const top=y+H-rise
    if(decorated)room(u,(y+top)/2,v,W-.1,top-y,tenant(u,y),light)
    else wall(u,(y+top)/2,v,W-.1,top-y,glass)
    if(rounded){
      for(let i=0;i<12;i++){
        const p=k=>at(u+Math.cos(k*Math.PI/12)*r,top+rise*Math.sin(k*Math.PI/12),v)
        body.quad(p(i),p(i+1),at(u,top,v),at(u,top,v),glass)
      }
      arch(u,top,v-.14,r+.12,rise+.12,t,trim)
      for(let j=-2;j<=2;j++){
        const a=j*Math.PI/6
        beam([u,top,v-.08],[u+(r-.09)*Math.sin(a),top+(rise-.09)*Math.cos(a),v-.08],.071,bronze,body,0)
      }
    }else box(u,top,v-.1,W+.19,t,.37,trim)
    for(const s of both){
      box(u+s*r,(y+top)*.5,v-.1,t,top-y,.38,trim)
      if(light&&!decorated)wall(u+s*W*.222,(y+top)/2,v-.04,W*.39,top-y-.25,light,lit,.67)
    }
    wall(u,(y+top)/2,v-.112,.075,top-y,iron)
    for(const j of [.64,.96])wall(u,y+(top-y)*j,v-.13,W,.1,iron)
    box(u,y,v-.2,W+.45,.2,.56,trim)
  }
  function doors(u,y,v,width,casing=bronze,light=gold){
    const W=width*.5
    box(u,y+1.9,v+.13,width+.32,3.81,.48,casing)
    for(const side of both){
      const a=u+W*.5*side
      wall(a,y+1.9,v-.13,W-.13,3.53,glass)
      wall(a,y+3.27,v-.16,W-.22,.51,light,lit,.67)
      if(decorated&&W>.49)room(a,y+1.65,v-.16,W-.37,2.24,tenant(a,y),light,.39)
      else wall(a,y+1.65,v-.16,W-.37,2.24,0x304359)
      if(b.panes)f.wall(b.panes,a,y+1.65,v-.178,W-.37,2.24,undefined,0xa4d0e9)
      box(a,y+1.4,v-.23,W-.23,.084,.16,casing)
      box(u+side*.22,y+1.46,v-.31,.056,.81,.07,brass)
      wall(a,y+.26,v-.2,W-.21,.17,casing)
    }
    box(u,y+3.85,v-.14,width+.64,.21,.81,casing)
  }
  function stairs(u,v,width,n,step=.17,depth=.44,tint=limestone){
    for(let i=0;i<n;i++){
      const y=(n-i)*step,Z=v-(i+.5)*depth
      box(u,y*.5,Z,width,y,depth+.012,tint)
      wall(u,y-.052,Z-depth*.5-.017,width,.052,slate)
    }
  }
  function column(u,v,y,H,r,tint=limestone){
    drum(u,y,v,r,H,tint,r*.84,max?14:8)
    for(const [a,k,t] of [[0,1.46,.26],[.27,1.23,.32],[H-.76,1.08,.24],[H-.54,1.28,.4]]){
      drum(u,y+a,v,r*k,t,tint,r*k,12)
    }
    box(u,y+H-.09,v,r*2.72,.25,r*2.72,tint)
  }
  // Each face uses its own threshold. Side windows stay inset even on
  // the shortest lot and the rear reads correctly from a passing flyover.
  // Positive angles turn the wing's horizontal axis into the site.
  // Its own wall, lighting and collision coordinates turn together.
  function wing(u,v,width,depth,angle=0){
    const [x,,z]=at(u,0,v),a=Math.cos(angle),c=Math.sin(angle)
    return workshop(b,{...site,x,z,width,depth,rx:a*rx+c*rz,rz:a*rz-c*rx},pass,max,identity)
  }
  function flank(dir){
    const face=dir?{rx:rz*dir,rz:-rx*dir,width:d,depth:w}:{rx:-rx,rz:-rz}
    // The inscription atlas is keyed by the original plot, independent of orientation.
    return workshop(b,{...site,...face},pass,max,identity)
  }
  return {b,f,at,site,w,h,d,approach,max,near,far,body,lit,box,wall,ground,level,solid,sign,wing,flank,
    art,room,stone,glow,halo,wash,beam,arch,drum,dome,window,doors,stairs,column}
}
