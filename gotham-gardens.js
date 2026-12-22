import {rod} from './gotham-spans.js'
import {lakeBank} from './gotham-lakes.js'
import {terraceArch} from './gotham-arch.js'
import {parkGravel,thresholdSlabs} from './gotham-stone.js'
import {parkPoster} from './gotham-posters.js'
import {seat,lantern} from './gotham-greens.js'
import {shadeEdge} from './gotham-finish.js'

const iron=0x273339,stone=0x9d9788,cap=0xc9bca4,bronze=0xb6935f
const sides=[-1,1]
const timber=[0x864a30,0x976340,0x90573a]

function pathway(b,site,near){
  const {a,b:c,w,style}=site
  if(style==='circle'){
    const count=site.memorial?80:32
    const rings=site.memorial?[4.55,11.88,12.17,13.32]:[2.2,4.89,5.47]
    const p=(i,r,h)=>[a.x+Math.sin(Math.PI*i*2/count)*r,h,a.z+Math.cos(Math.PI*i*2/count)*r]
    if(site.memorial)terraceArch(b,site,near)
    for(let j=0;j<count;j++){
      if(!near)b.walk.quad(p(0,0,-.027),p(j,w,-.027),p(j+1,w,-.027),p(0,0,-.027),0xd5c4a5,b.ultra?parkGravel:undefined)
      else{
        for(const r of rings)b.props.quad(p(j,r,-.013),p(j+1,r,-.013),
          p(j+1,r+.175,-.013),p(j,r+.175,-.013),r===rings[1]?bronze:0x584f4c)
      }
    }
    return
  }
  const at=(p,d,h)=>[p.x+d*p.nx,h,p.z+d*p.nz]
  if(!near){
    const paved=site.bank?.pond===0
    // Seven setts across, an even number of rows between railing
    // sections. Keep the bond continuous where the walk bends.
    const uv=paved?thresholdSlabs(.773*7,.778*Math.round(site.bank.len/.778)):parkGravel
    b.walk.quad(at(a,-w,-.027),at(a,w,-.027),at(c,w,-.027),at(c,-w,-.027),paved?0xe3ddd1:0xd5c4a5,b.ultra?uv:undefined)
  }else if(style!=='gate'){
    for(const s of sides){
      const h=style==='trail'?-.019:-.014
      const point=(u,d)=>{
        const p=at(a,d,h),q=at(c,d,h)
        return [p[0]+(q[0]-p[0])*u,h,p[2]+(q[2]-p[2])*u]
      }
      for(const [l,r] of b.pathBorder(site,s)){
        b.props.quad(point(l,w*s),point(l,(w-.104)*s),point(r,(w-.104)*s),point(r,w*s),0x90877a)
      }
    }
  }
}

function edgeFrame(b,site){
  // Meet on the original sampled normal even as the road turns.
  const {a,b:c,p}=site
  const x=a.x-3.37*a.nx,z=a.z-3.37*a.nz
  const y=c.x-3.37*c.nx,v=c.z-3.37*c.nz
  const d=Math.hypot(y-x,v-z)
  const s=(v-z)*p.nx-(y-x)*p.nz>0?1:-1
  const rx=(y-x)*s/d,rz=(v-z)*s/d
  const f=b.frame((x+y)*.5,(z+v)*.5,rx,rz)
  const solid=(u,v,w,t,h)=>{
    const [x,,z]=f.at(u,0,v)
    b.solid(x,z,w,t,h,Math.atan2(-rz,rx))
  }
  return {d,f,solid}
}

function fence(b,f,solid,l,r,near){
  const u=.5*(l+r),w=r-l
  if(w<.4)return
  if(!near){
    f.box(u,.144,0,w,.37,.38,stone)
    f.box(u,.358,0,w,.094,.453,cap)
    for(const y of [.49,1.25])f.wall(b.props,u,y,0,w,.064,undefined,iron)
    solid(u,0,w,.38,1.32)
    shadeEdge(b,f,u,-.14,w+.58,.79,-.012,.76)
    shadeEdge(b,f,u,.14,w+.58,-.61,-.016,.62)
  }else{
    const n=Math.ceil(w/2.48)
    for(let j=0;j<n;j++){
      const x=l+j*w/n
      f.box(x,.84,0,.085,.964,.082,iron,b.relief)
      if(!b.ultra)continue
      // Two faces keep the pickets visible at oblique angles. A short
      // spear tip catches the warm lantern light above each top rail.
      for(let i=1;i<10;i++){
        const a=x+i*w/(10*n)
        const t=(u,y,v)=>f.at(a+u,y,v)
        b.relief.quad(t(-.017,.427,-.021),t(.017,.427,.021),t(.017,1.356,.021),t(-.017,1.356,-.021),iron)
        b.relief.quad(t(-.017,.427,.021),t(.017,.427,-.021),t(.017,1.356,-.021),t(-.017,1.356,.021),0x394449)
        if(i%2)b.relief.quad(t(-.049,1.356,0),t(0,1.333,0),t(.049,1.356,0),t(0,1.439,0),bronze)
      }
    }
  }
}

function standard(b,f,u,solid,near,large){
  const top=large?2.19:1.43,w=large?.74:.46
  if(!near){
    f.box(u,top*.5,0,w,top,w,stone)
    f.box(u,top+.048,0,w+.14,.126,w+.14,cap)
    solid(u,0,w,w,top+.12)
  }else{
    f.box(u,.19,0,w+.108,.435,w+.108,0x706b62,b.relief)
    f.box(u,.42,0,w+.14,.073,w+.14,cap,b.relief)
    for(let y=.75;y<top-.1;y+=.32)
      f.wall(b.relief,u,y,-w*.5-.01,w,.012,undefined,0x48403c)
    f.box(u,top-.124,0,w+.055,.081,w+.055,0x686358,b.relief)
    if(large){
      f.box(u,top+.161,0,.58,.104,.58,stone,b.relief)
      f.box(u,1.61,-w*.5-.019,w*.62,.526,.053,iron,b.relief)
      for(const s of sides)f.box(u+.151*s,1.61,-w*.5-.051,.024,.38,.028,bronze,b.relief)
    }
  }
}

// Keep the portal on the original pier foundations. The driver can
// read the name above the opening from either direction.
function lakePortal(b,f,site,near){
  const [x,,z]=f.at(0,0,0),[u,,v]=f.at(-1,0,0)
  const w=6.99,base=4.47
  if(!near){
    for(const s of sides){
      f.box(s*3.66,3.58,.245,.166,2.96,.163,iron)
      f.box(s*3.66,4.91,.245,.341,.105,.32,bronze)
      f.box(s*3.66,5.12,.245,.118,.329,.12,bronze)
    }
    f.box(0,base,.245,7.34,.71,.197,iron)
    for(const y of [base-.338,base+.338])f.box(0,y,.245,7.39,.043,.225,bronze)
    b.caption(f,site,base,.128,w)
    b.caption(b.frame(x,z,u-x,v-z),site,base,-.361,w)
    for(const s of sides)f.strip(b.lights,0,.245+s*.108,6.94,.058,base-.367,0xffdeac)
    return
  }
  // Two curved braces, a shallow arched crown and a copper sunburst.
  const bar=(x,y,u,v,width,col=iron)=>rod(b.relief,f.at(x,y,.245),f.at(u,v,.245),width,col)
  for(const s of sides){
    const point=a=>[s*(2.25+1.388*Math.cos(a)),2.69+1.45*Math.sin(a)]
    for(let i=0;i<16;i++){
      const a=i*Math.PI/32
      const [x,y]=point(a)
      bar(x,y,...point(a+Math.PI/32),.095)
      if(i>2&&i%3===0)bar(x,y,x,4.12,.04,bronze)
    }
    for(const y of [2.38,3.31,3.86])f.box(s*3.66,y,.245,.235,.068,.228,bronze,b.relief)
  }
  const rise=x=>4.88+1.2*(1-(x/3.66)**2)
  for(let i=0;i<40;i++){
    const x=(i-20)*.183
    bar(x,rise(x),x+.183,rise(x+.183),.088)
    if(Math.abs(x)>1.21)bar(x,4.8,x,rise(x),.038)
    else if(i%2===0)bar(0,4.852,x,rise(x),.041,bronze)
    const a=i*Math.PI/40
    const arc=t=>[Math.cos(t),4.819+Math.sin(t)]
    bar(...arc(a),...arc(a+Math.PI/40),.062)
  }
}

function gateLamp(b,f,x,h,near){
  const r=.197
  if(!near){
    f.box(x,h-.35,0,.418,.173,.418,iron)
    f.box(x,h,0,r*1.91,.543,r*1.91,0xffdc93,b.lights)
    f.box(x,h+.283,0,.561,.089,.561,iron)
    for(const s of sides)b.halo(f.at(x,h,s*.228),2.6,0xffe5a7,.69)
    b.spill(f.at(x,h,-.22),13.74,0xffd499,.96)
  }else{
    for(const u of sides)for(const v of sides)
      f.box(x+r*u,h,r*v,.039,.561,.039,iron,b.relief)
    for(let j=0;j<4;j++){
      const edge=(i,t,y)=>f.at(x+t*Math.sin(Math.PI*.5*(i+.5)),h+y,t*Math.cos(Math.PI*.5*(i+.5)))
      b.relief.quad(edge(j,.365,.314),edge(j+1,.365,.314),edge(j+1,.068,.492),edge(j,.068,.492),0x4a544a)
    }
    f.box(x,h+.513,0,.087,.098,.087,bronze,b.relief)
  }
}

// Raised herbaceous borders on the longer garden approaches. The
// clipped hazel is instanced alongside the other Monaco shrubs. Short
// stems, petals and the cap moulding only appear in the street pass.
function flowers(b,f,seed,near,solid){
  if(!near){
    f.box(0,.167,0,4.72,.422,1.74,0x817869)
    f.box(0,.411,0,4.84,.136,1.84,cap)
    f.strip(b.props,0,0,4.53,1.55,.486,0x373833)
    if(!b.liveShrubs)f.box(0,.745,0,4.24,.54,.85,0x4b643b)
    for(const v of sides)shadeEdge(b,f,0,.82*v,6,-v*1.73,-.009,.78)
    solid(0,0,4.81,1.79,.61)
    return
  }
  const colors=[[0xfda571,0xed6742,0xf6c273],[0xd260a4,0xffd2c4,0xff97bd],[0xf7efe0,0xabacfc,0xe4bbff]][seed%3]
  for(const v of sides){
    for(let j=-3;j<=3;j++)f.box(j*.66,.256,v*.869,.624,.207,.04,stone,b.relief)
    f.box(0,.094,v*.831,4.83,.178,.194,0x625d56,b.relief)
    f.strip(b.lights,0,.99*v,1.46,.035,.098,0xffe3b7)
    for(let i=-18;i<=18;i++){
      const k=i*37+v*7+seed,x=i*.118,z=v*(.677+.093*Math.sin(k))
      const h=.77+.071*Math.sin(k*.33)
      const n=.039*Math.sin(k*.75)
      const pt=(u,y,d)=>f.at(x+u,y,z+d)
      const mat=b.relief
      mat.quad(pt(-.021,.486,0),pt(.021,.486,0),pt(n+.021,h,0),pt(n-.021,h,0),0x53602f)
      mat.quad(pt(-.125,.623,.057),pt(.09,.603,.092),pt(.153,h,-.036),pt(.014,h-.06,-.038),0x789748)
      const tint=colors[(i+18)%3]
      mat.quad(pt(n-.077,h,.001),pt(n,h-.041,.07),pt(n+.077,h,0),pt(n,h+.071,-.058),tint)
      mat.quad(pt(n-.066,h+.028,.041),pt(n,h-.043,-.051),pt(n+.072,h,-.059),pt(n+.013,h+.058,.049),tint)
    }
  }
}

function canopyShade(b,canopy){
  if(!b.contact)return
  for(let i=0;i<canopy.length;i+=3){
    const x=canopy[i],z=canopy[i+1],r=canopy[i+2]
    const d=Math.max(.76,r*.156)
    const stamp=(a,c,y,strength)=>b.contact.quad(
      [x-a,y,z-c],[x+a,y,z-c],[x+a,y,z+c],[x-a,y,z+c],0xffffff,[-1,2,1,4],strength)
    stamp(r,r*.91,-.033,.43)
    stamp(d,d,-.027,.83)
  }
}

export function parkFeature(b,site,near){
  if(site.canopy){
    if(near)canopyShade(b,site.canopy)
    return
  }
  if(site.trail){
    pathway(b,site,near)
    if(site.bank)lakeBank(b,site.bank,near)
    return
  }
  if(site.rest){
    const {x,z,rx,rz,seed}=site
    const f=b.frame(x,z,rx,rz)
    const solid=(u,v,w,d,h)=>b.solid(x,z,w,d,h,Math.atan2(-rz,rx))
    if(site.bed)flowers(b,f,seed,near,solid)
    else if(site.seat)seat(b,f,0,0,1,timber[seed%3],near,solid)
    else lantern(b,f,0,0,near,solid,true)
    return
  }
  if(!site.pathEdge||site.access&&!site.entry)return
  const {d,f,solid}=edgeFrame(b,site)
  const l=-d/2,r=d/2
  if(site.entry){
    if(site.nameplate)lakePortal(b,f,site.nameplate,near)
    const gate=3.66
    for(const s of sides){
      standard(b,f,s*gate,solid,near,true)
      gateLamp(b,f,s*gate,2.76,near)
    }
    fence(b,f,solid,l,-gate,near)
    fence(b,f,solid,gate,r,near)
    const w=Math.min(r-gate-.96,4.35)
    if(!near&&w>2){
      const x=r-w*.5-.38
      f.box(x,1.09,0,w,.82,.193,iron)
      f.wall(b.posters,x,1.09,-.11,w-.032,.708,parkPoster(site.park),0xfff9ec,1.12)
    }
  }else{
    fence(b,f,solid,l,r,near)
    if(site.post){
      standard(b,f,0,solid,near,false)
      gateLamp(b,f,0,1.94,near)
    }
  }
}
