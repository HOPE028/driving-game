import {workshop} from './gotham-masonry.js'
import {theatre} from './gotham-theatre.js'
import {municipal} from './gotham-civic.js'
import {financial} from './gotham-financial.js'
import {bowery} from './gotham-bowery.js'
import {Batch} from './scenery.js'
import {landmarks} from './gotham-geography.js'
import {tier} from './gotham-skyline.js'

const gold=0xffcc78,frost=0xa0e8ff,slate=0x36455b,brass=0x997448,stone=0xb5aca1
const sides=[-1,1],tau=2*Math.PI
const hub=37,radius=32

// The rim and all twenty cars use one draw. Cabins carry their axle in
// UV space, so only the suspension point moves and the floor stays level.
export function observationWheel(clock){
  const {x,z,rx,rz}=landmarks.find(site=>site.kind==='wheel')
  const batch=new Batch('Gotham · Amusement Mile',null,{
    onBeforeCompile(shader){
      shader.uniforms.fairTime=clock
      shader.uniforms.fairAxis={value:[rx,rz]}
      shader.uniforms.fairHub={value:[x,hub,z]}
      shader.vertexShader=`
        uniform float fairTime;
        uniform vec2 fairAxis;
        uniform vec3 fairHub;
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 spoke=position-fairHub;
        vec2 pivot=dot(uv,uv)>1. ? uv : vec2(dot(spoke.xz,fairAxis),spoke.y);
        float a=fairTime*.083;
        float c=cos(a), s=sin(a);
        vec2 delta=mat2(c,s,-s,c)*pivot-pivot;
        transformed.xz+=fairAxis*delta.x;
        transformed.y+=delta.y;
      `)
    }
  })
  batch.mat.userData.vertexMotion=true
  return batch
}

function wheel(b,f){
  const ring=(a,r,d)=>f.at(r*Math.cos(a),hub+r*Math.sin(a),d)
  const rim=b.wheel,free=[0,0,0,0]
  for(const side of sides){
    const d=side*2.35
    for(const x of [-13,13]){
      const foot=x<0?-1:1
      const ends=[[-.65,-.65],[.65,-.65],[.65,.65],[-.65,.65]]
      const bottom=ends.map(([u,v])=>f.at(x+u,0,side*7+v))
      const top=ends.map(([u,v])=>f.at(u,hub,d+v))
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        b.metal.quad(bottom[i],bottom[j],top[j],top[i],0xaac3cc,undefined,.56+.13*i)
      }
      b.lights.quad(f.at(x,0,side*7+side*.66),f.at(x+.18*foot,0,side*7+side*.66),
        f.at(.18*foot,hub,d+side*.66),f.at(0,hub,d+side*.66),frost)
    }
    for(let i=0;i<80;i++){
      const a=tau*i/80,c=tau*(i+1)/80
      for(const [r,t,color] of [[radius,.44,i%8<4?0xff487f:gold],[radius-2,.25,frost]]){
        rim.quad(ring(a,r,d),ring(c,r,d),ring(c,r-t,d),ring(a,r-t,d),color,free,1.54)
      }
      rim.quad(ring(a,radius,d),ring(a+.006,radius,d),ring(c+.006,radius-2,d),ring(c,radius-2,d),0x94aec6,free)
      if(i%4===0)for(const step of [-.04,.04]){
        rim.quad(ring(a+step,3,d),ring(a+step+.08,3,d),
          ring(a+.004,radius-2,d),ring(a,radius-2,d),i%8?0xffad61:0x599cd5,free)
      }
    }
  }
  for(let i=0;i<20;i++){
    const angle=tau*i/20,u=Math.cos(angle)*radius,v=Math.sin(angle)*radius
    const cabin={quad(a,c,d,e,color,uv,gain){rim.quad(a,c,d,e,color,[u,v,u,v],gain)}}
    f.box(u,hub+v,0,.36,.36,5.1,0x8191b4,cabin)
    f.box(u,hub+v-1.12,0,2.4,1.8,2.83,0x203a5b,cabin)
    f.box(u,hub+v-.95,0,2.45,.91,2.87,i%2?0xffda88:0x87eeff,cabin)
    f.box(u,hub+v-2.02,0,2.58,.49,3.06,0xdc325a,cabin)
  }
  f.box(0,hub,0,3.3,3.3,6.6,slate,b.metal)
  for(const side of sides)b.halo(f.at(0,hub,side*3.48),9,0xff5897,1.12)
}

// Stepped commercial crowns stay visible across the harbour. Near the
// car, the same tiers acquire bronze fins, cornices and a proper lobby.
function tower(b,f,site,far){
  const {width:w,depth:d,height:h}=site
  const warm=h===285||h===230,ink=warm?gold:frost,kind=warm?6:4
  const tiers=warm?[[1,.16],[.84,.52],[.62,.68],[.48,.76],[.33,.82],[.21,.87]]:
    [[1,.18],[.77,.61],[.65,.72],[.56,.76],[.45,.8],[.35,.84],[.24,.88]]
  let y=-.08
  for(const [scale,t] of tiers){
    const x=w*scale,z=d*scale,top=t*h
    tier(b,f,y,x,z,top-y,kind,h+Math.round(top),!far)
    if(!far){
      f.box(0,top-.64,0,x+.45,1.22,z+.45,0x716f73,b.metal)
      if(t>.5)for(const sign of sides){
        for(const j of [-.42,-.26,.26,.42]){
          f.wall(b.lights,x*j,(top+y)/2,sign*(z*.5+.1),.39,top-y-1.67,undefined,ink)
        }
      }
    }
    f.box(0,top-.28,0,x+.6,.32,z+.6,ink,b.lights)
    y=top
  }
  f.box(0,y+(h-y)*.26,0,3.2,(h-y)*.52,3.2,ink,b.lights)
  f.box(0,(y+h)*.5,0,.94,h-y,.94,0x91aabe,b.metal)
  f.box(0,h,0,1.4,1.4,1.4,0xff3827,b.lights)
  if(!far)b.halo(f.at(0,h,0),6,0xff5034,.95)
}

function spire(b,f,u,y,d,width,h,ink){
  for(const s of sides){
    const r=width/2
    const apex=f.at(u,y+h,d)
    b.metal.quad(f.at(u-r,y,d+s*r),f.at(u+r,y,d+s*r),apex,apex,ink,undefined,s>0?.7:1)
    b.metal.quad(f.at(u+s*r,y,d-r),f.at(u+s*r,y,d+r),apex,apex,ink,undefined,s>0?.54:.84)
  }
  f.box(u,y+h+.48,d,.25,2.28,.25,brass,b.metal)
}

// Four nested masonry wings, slate roofs and a pair of lantern towers.
// A lower guard parapet and a row of watch posts identify the island jail.
function manor(b,f,site){
  const {kind,width:w,depth:d,height:h,rx,rz}=site
  const prison=kind==='prison',stonework=kind==='estate'?0:1
  for(const s of sides){
    const [x,,z]=f.at(s*w*.38,0,0)
    const wing=b.frame(x,z,rx,rz)
    tier(b,wing,-.08,w*.24,d,h*.5,stonework,193,true)
    wing.box(0,h*.49,0,w*.24+.5,.8,d+.51,stone,b.props)
    for(const end of sides){
      const u=s*w*.38,v=end*d*.392,size=Math.min(w*.19,d*.216)
      const [a,,c]=f.at(u,0,v)
      const post=b.frame(a,c,rx,rz)
      tier(b,post,h*.5,size,size,h*.245,7,30,true)
      post.box(0,h*.745,0,size+.68,1.5,size+.68,stone,b.metal)
      if(prison){
        post.box(0,h*.8,0,size*.71,2.3,size*.71,0x354456,b.props)
        post.box(0,h*.83,0,size*.78,.64,size*.78,0xff6745,b.lights)
        post.box(0,h*.88,0,size*.85,1.25,size*.85,slate,b.metal)
      }else spire(b,post,0,h*.75,0,size+.6,h*.25,slate)
    }
  }
  tier(b,f,-.08,w*.52,d,h*.39,stonework,514,true)
  tier(b,f,h*.39,w*.22,d*.58,h*.29,7,22,true)
  if(prison)for(let i=-10;i<=10;i++){
    f.box(i*w*.024,h*.405,-d*.492,1.8,2.4,1.8,stone,b.metal)
  }
  else spire(b,f,0,h*.68,0,w*.22,h*.29,0x425165)
  for(const u of [-.24,-.12,0,.12,.24]){
    f.wall(b.lights,w*u,h*.27,-d*.5-.085,.31,h*.18,undefined,prison?0xff6950:gold)
  }
}

// Copper domes and a backlit winter garden. The glazing is opaque at
// night, with bright ribs picking out the curve from the road.
function dome(b,f,y,r,h,glass){
  const n=r<15?12:20,rows=r<15?4:6
  const at=(i,j,dr=0)=>{
    const t=i*tau/n,a=j*Math.PI*.5/rows,rad=(r+dr)*Math.cos(a)
    return f.at(Math.cos(t)*rad,y+h*Math.sin(a),Math.sin(t)*rad)
  }
  for(let i=0;i<n;i++)for(let j=0;j<rows;j++){
    const ink=glass?(i%2?0x307c85:0x386679):0x42666c
    const gain=.53+.34*Math.cos(tau*i/n)+.24*j/rows
    b.metal.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),ink,undefined,gain)
    const light=glass?0x9afcdf:gold
    b.lights.quad(at(i,j,.1),at(i+.033,j,.1),at(i+.033,j+1,.1),at(i,j+1,.1),light)
    if(j%2===0)b.metal.quad(at(i,j,.12),at(i+1,j,.12),at(i+1,j+.068,.12),at(i,j+.068,.12),brass)
  }
  f.box(0,y+h-.1,0,r*.26,1.73,r*.26,brass,b.props)
  f.box(0,y+h+1,0,r*.18,1,r*.18,gold,b.lights)
}

function civic(b,f,site){
  const {kind,width:w,height:h,depth:d}=site
  const glass=kind==='glass',clock=kind==='college'
  const cornice=h*(glass?.41:.48)
  tier(b,f,-.08,w,d,cornice+.08,glass?5:6,32,true)
  f.box(0,cornice-.54,0,w+.91,1.06,d+.94,stone)
  f.box(0,cornice+.04,0,w+.97,.16,d+1,glass?frost:gold,b.lights)
  if(clock){
    tier(b,f,cornice,w*.32,d*.41,h*.27,7,3,true)
    const edge=-d*.205-.14
    // Stone clock face, with a minute track that reads above traffic.
    for(let i=0;i<36;i++){
      const a=i*tau/36,t=(i+1)*tau/36
      const end=(s,r,offset)=>f.at(Math.cos(s)*r,h*.622+Math.sin(s)*r,edge-offset)
      const centre=end(a,0,0)
      b.lights.quad(centre,end(a,5.8,0),end(t,5.8,0),centre,0xffdfa5)
      if(i%3===0)b.metal.quad(end(a,4.3,.05),end(a+.06,4.3,.05),
        end(a+.06,5.64,.05),end(a,5.64,.05),slate)
    }
    for(const [a,length] of [[.5,4.78],[2.34,3.7]]){
      const hand=(v,dx)=>f.at(v*Math.cos(a)+dx,h*.622+Math.sin(a)*v,edge-.12)
      b.metal.quad(hand(-.6,-.28),hand(length,-.19),hand(length,.19),hand(-.6,.28),0x0d1c27)
    }
    spire(b,f,0,h*.75,0,w*.36,h*.25,slate)
  }else{
    const r=Math.min(w*.26,d*.44)
    dome(b,f,cornice,r,h-cornice-1,glass)
    if(glass)for(const sign of sides){
      const [x,,z]=f.at(sign*w*.377,0,0)
      dome(b,b.frame(x,z,site.rx,site.rz),cornice,w*.114,h*.27,true)
    }
  }
}

function terminal(b,f,site){
  const {kind,width:w,depth:d,height:h}=site
  if(kind==='control'){
    tier(b,f,-.08,w*.44,d*.44,h*.83,7,24,true)
    for(const [y,v,size,color] of [[.83,3,.76,stone],[.88,4.6,1,slate],[.94,1.8,1,stone]]){
      f.box(0,y*h,0,w*size,v,d*size,color)
    }
    f.box(0,h*.88,0,w+.15,2.2,d+.15,frost,b.lights)
    for(const sign of sides)for(let i=-4;i<=4;i++){
      f.box(i*w/9,h*.88,sign*(d/2+.18),.19,3,.22,slate,b.metal)
    }
    f.box(0,h*.98,0,.27,5.2,.27,stone)
    f.box(0,h+1.7,0,.71,.73,.71,0xff4841,b.lights)
    return
  }
  if(kind==='works'){
    tier(b,f,-.08,w,d,h*.23,1,119,true)
    // Red and white tapered chimneys on the river side of the plant.
    for(const x of [-w*.32,0,w*.32]){
      const point=(i,j)=>{
        const a=tau*i/14,r=6-j*.39
        return f.at(x+Math.cos(a)*r,h*(.22+j*.0975),d*.24+Math.sin(a)*r)
      }
      for(let i=0;i<14;i++)for(let j=0;j<8;j++){
        b.metal.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),
          j%2?0x9d5246:stone,undefined,.72+.28*Math.sin(tau*i/14))
      }
      for(const s of sides)f.box(x+2.75*s,h,d*.24,.74,.63,.74,0xff3827,b.lights)
    }
    return
  }
  tier(b,f,-.08,w,d,h*.75,kind==='airport'?4:7,142,true)
  // Folded canopy and overhead roof lights on the arrivals side.
  const count=kind==='airport'?10:5
  for(let i=0;i<count;i++){
    const x=w*(i/count-.5),dx=w/count
    for(const j of [0,1]){
      const u=x+dx*.5*j,v=u+dx*.5,y=h*(.75+j*.22),top=h*(.97-j*.22)
      b.metal.quad(f.at(u,y,-d*.55),f.at(v,top,-d*.55),f.at(v,top,d*.5),f.at(u,y,d*.5),j?0xbeb6a2:0x697d93)
      b.lights.quad(f.at(u,y,-d*.55),f.at(v,top,-d*.55),f.at(v,top-.27,-d*.55),f.at(u,y-.27,-d*.55),frost)
      f.wall(b.metal,(u+v)/2,h*.66,-d*.5-.04,v-u,h*.18,undefined,slate)
    }
    const a=f.at(x,h*.75,-d*.5),peak=f.at(x+dx/2,h*.97,-d*.5)
    b.lights.quad(a,f.at(x+dx,h*.75,-d*.5),peak,peak,0x77afca)
  }
}

function monument(b,f){
  f.box(0,.083,0,41,.32,41,0x645d57,b.props)
  const surface=(i,h,r)=>f.at(Math.cos(tau*i/24)*r,h,Math.sin(tau*i/24)*r)
  for(const [height,top,r,R,color] of [[0,.85,19,19,stone],[.85,1.24,19,12,gold],[1.24,1.8,12,12,slate],
    [1.8,3,12,5,stone],[3,28,5,1.9,0x7d959f],[28,29,1.9,2.2,gold],[29,37,2.2,.1,brass]]){
    for(let i=0;i<24;i++){
      const a=surface(i,height,r),c=surface(i+1,height,r)
      const d=surface(i+1,top,R),e=surface(i,top,R)
      const batch=color===gold?b.lights:b.metal
      batch.quad(a,c,d,e,color,undefined,.8+.32*Math.cos(tau*i/24))
    }
  }
}

const venues={...financial,...municipal,...theatre,...bowery}

export function landmark(b,site){
  const build=venues[site.kind]
  if(build){
    const model=workshop(b,site,'shell',b.max)
    const {w,d,approach}=model
    model.ground(0,(d-approach)/2,w+6,d+approach+3,stone,.018)
    build(model)
    return
  }
  const {x,z,rx,rz,width:w,depth:d,height:h,kind,approach}=site
  const f=b.frame(x,z,rx,rz),angle=Math.atan2(-rz,rx)
  const base=kind==='wheel'?32:kind==='control'?w*.44:w
  const depth=kind==='control'?d*.44:d
  // Only the continuous lower storeys can fully hide passing traffic.
  // Leave views past spires, stepped towers and the wheel's cabins open.
  const solidHeight=kind==='circus'?0:kind==='wheel'?2:kind==='needle'?h*.16:
    kind==='works'?h*.22:h*.38
  b.solid(x,z,base,depth,kind==='wheel'?3:h,angle,solidHeight)
  if(kind==='wheel'){
    f.box(0,1,0,32,2.12,d,slate)
    wheel(b,f)
  }else if(kind==='needle')tower(b,f,site,false)
  else if(kind==='circus')monument(b,f)
  else if(kind==='asylum'||kind==='prison'||kind==='estate')manor(b,f,site)
  else if(kind==='glass'||kind==='museum'||kind==='college')civic(b,f,site)
  else terminal(b,f,site)
  const color=kind==='wheel'?0xff6482:kind==='glass'?0xabf8cb:gold
  // A continuous, open forecourt sets the approach apart from the road.
  f.strip(b.walk,0,0,w+7,d+7,-.024,stone)
  if(approach)f.strip(b.walk,0,-(d+approach)/2,18,approach,-.023,0x9aa7b7)
  for(const s of sides)b.spill(f.at(s*base*.29,3,-depth/2-4),21,color,.95)
  for(let v=13;v<approach-4;v+=21)for(const sign of sides){
    const u=sign*9.7,t=-d/2-v
    f.box(u,2.43,t,.16,4.97,.16,slate,b.metal)
    f.box(u,5.08,t,.39,.77,.39,color,b.lights)
    f.box(u,5.53,t,.65,.15,.65,slate,b.metal)
    const p=f.at(u,5.08,t)
    b.halo(p,6,color,.92)
    b.spill(p,16,color,.83)
  }
}

export function distantLandmark(b,site){
  const build=venues[site.kind]
  if(build){
    if(site.height>48)build(workshop(b,site,'far',false))
    return
  }
  // Only the taller, stepped towers show through the fog from a far bank.
  if(site.kind==='needle')tower(b,b.frame(site.x,site.z,site.rx,site.rz),site,true)
}

// The inner tile pass adds architectural relief without adding any
// collision bodies. Its geometry can disappear behind the next block.
export function entrance(b,site,max){
  const build=venues[site.kind]
  if(build){
    build(workshop(b,site,'detail',max))
    return
  }
  const {x,z,rx,rz,width:w,depth:d,height:h,kind}=site
  const f=b.frame(x,z,rx,rz),edge=-d/2
  if(kind==='control'||kind==='circus')return
  if(kind==='wheel'){
    b.caption(f,site,1.16,edge-.05,17)
    for(const sign of sides)for(let j=0;j<7;j++){
      f.box(sign*11,.14+j*.28,edge-2.6+j*.39,4.85,.29,.44,stone,b.relief)
    }
    return
  }
  const tower=kind==='needle',glass=kind==='glass'||kind==='airport'
  const gothic=kind==='asylum'||kind==='estate'
  const stonework=kind==='college'||kind==='museum'
  const tint=glass?frost:gold,metal=glass?slate:brass
  const width=Math.min(22,w*.46)
  const ceiling=Math.min(h*.31,11.8)
  const front=kind==='prison'?0x455368:stone
  const n=Math.max(6,Math.floor(w/(stonework?4.4:6.8)))
  // Banded structural bays, glazed doors and recessed lighting.
  for(let i=0;i<=n;i++){
    const u=w*(i/n-.5)
    if(Math.abs(u)<width*.46)continue
    const rise=tower?h*.156:ceiling
    f.box(u,rise*.5,edge-.24,glass?.26:.71,rise,.7,front,b.relief)
    if(!max)continue
    f.box(u,.42,edge-.38,.98,.89,.91,slate,b.relief)
    f.box(u,rise-.37,edge-.36,.92,.72,.86,metal,b.relief)
    f.wall(b.lights,u,2.58,edge-.62,.08,3.58,undefined,tint)
    if(gothic&&i<n){
      const x=u+w/n*.5
      for(const s of sides){
        const peak=f.at(x,rise+.47,edge-.46)
        b.relief.quad(f.at(u+w/n*(s>0?1:0),rise-1.82,edge-.46),peak,
          f.at(x,rise+.05,edge-.46),f.at(x+s*(w/n*.5-.41),rise-2.04,edge-.46),front)
      }
    }
  }
  f.box(0,3,edge-.21,width,6,.42,0x192c3c,b.relief)
  for(let j=-3;j<=3;j++){
    const u=width*j/7
    f.wall(b.lights,u,2.24,edge-.432,width/7-.15,4.24,undefined,glass?0x4e8995:0x665044)
    f.box(u,2.22,edge-.53,.081,4.45,.17,metal,b.relief)
  }
  f.box(0,4.79,edge-1.81,width+.88,.39,3.91,metal,b.relief)
  f.box(0,4.62,edge-3.79,width+.92,.091,.096,tint,b.lights)
  b.caption(f,site,5.08+width/24,edge-.46,width)
  if(!max)return
  for(const s of sides){
    f.box(s*(width*.5-.14),2.32,edge-3.38,.25,4.78,.31,metal,b.relief)
    if(tower||stonework){
      for(let i=0;i<3;i++){
        const u=s*(width*.5+i*.87)
        f.box(u,4.2,edge-.7,.55,8.52,.98,front,b.relief)
        f.wall(b.lights,u,4.23,edge-1.21,.093,8.03,undefined,tint)
      }
    }
  }
}
