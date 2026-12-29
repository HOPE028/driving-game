import {wallMap} from './gotham-facades.js'
import {windowPanel} from './gotham-art.js'

const steel=0x3b485a,pearl=0xb5b5ac,iron=0x263043,limestone=0xcfb992
const patina=0x44716d,copper=0xb3794a,bronze=0x876345,gold=0xffbd56,ice=0xb7ecff
const both=[-1,1]

// Four profiles for the lantern offices. The setback is measured in
// floors. Footprint scales are fractions of the shaft, heights in metres.
const lanterns=[
  {face:11,tint:0xf9dcc0,cut:.46,setback:4,upper:.81,roof:.62,peak:.19,sill:2.1,glass:5.7,rise:7.4,mast:7.62},
  {face:3,tint:0xade4eb,cut:.68,setback:2,upper:.71,roof:.39,peak:.11,sill:3.6,glass:3.8,rise:12.3,mast:5.1},
  {face:4,tint:0xc8dbf1,cut:.26,setback:5,upper:.88,roof:.65,peak:.58,sill:1.3,glass:2.7,rise:2.5,mast:0},
  {face:12,tint:0xaeccff,cut:.59,setback:0,upper:1,roof:.73,peak:.56,sill:2,glass:4.4,rise:3.3,mast:7.62}
]

// Above the surveyed podium. The same floor boundaries and lights
// belong to the skyline and the live block. Only thin hardware drops
// away in the distance. Each floor plate is a clipped rectangle, with
// optional offset and different cuts at each end of a long facade.
export function watersideTower(b,f,lot,close){
  const {profile,width,depth,towerPlan:plan,seed,baseHeight:base,height:top}=lot
  const stories=lot.floors-profile.podium+1,pitch=profile.pitch
  const w=width*.427,d=depth*.424
  const fine=close&&b.fabric&&b.ultra
  const {metal,city,lights}=b
  const {at}=f
  const plate=(x,z,cut=.15,u=0,v=0,end=cut)=>{
    const a=Math.min(x,z)*cut,c=Math.min(x,z)*end
    return [[u-x+a,v-z],[u+x-c,v-z],[u+x,v-z+c],[u+x,v+z-c],
      [u+x-c,v+z],[u-x+a,v+z],[u-x,v+z-a],[u-x,v-z+a]]
  }
  function ring(p,y,Y,tint,layer=metal,scale=1,high=p,slope=0,strength=1){
    const point=(q,i,h,rise)=>at(q[i][0]*scale,h+rise*q[i][0],q[i][1]*scale)
    let a=point(p,7,y,high===p?slope:0),A=point(high,7,Y,slope)
    for(let i=0;i<8;i++){
      const c=point(p,i,y,high===p?slope:0),C=point(high,i,Y,slope)
      layer.quad(a,c,C,A,tint,undefined,strength*(layer===metal?.63+.39*(i%4)/3:1))
      a=c
      A=C
    }
  }
  function lid(p,y,tint,slope=0){
    const points=p.map(([x,z])=>at(x,y+slope*x,z))
    for(let i=1;i<7;i+=2)metal.quad(points[0],points[i],points[i+1],points[i+2],tint)
  }
  // All corners have their own bank of glazing. Use one continuous
  // suite key on each long elevation, with whole bays around the bends.
  function block(p,start,end,id,tint,ledge,rails=0,wing=0){
    const y=base+start*pitch,Y=base+end*pitch
    const finish=id===0||id===11?2:id===3||id===4?id:5
    const lo=p.map(([x,z])=>at(x,y,z)),hi=p.map(([x,z])=>at(x,Y,z))
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      const [x,z]=p[i],dx=p[j][0]-x,dz=p[j][1]-z
      const len=Math.hypot(dx,dz),bays=Math.max(1,Math.round(len/(id===3?2.37:3.16)))
      const address=seed+i*2351+start*341+wing*10331
      const uv=b.fabric?wallMap(id,bays,end-start,address):
        windowPanel(finish,bays/8,(end-start)/8,address)
      city.quad(lo[i],lo[j],hi[j],hi[i],tint,uv,i===0||i===2?.99:.82)
      if(!fine||!rails)continue
      const out=rails/len,u=x*1.012,v=z*1.012
      metal.quad(at(u,y,v),at(u+dx*out,y,v+dz*out),at(u+dx*out,Y,v+dz*out),at(u,Y,v),ledge)
    }
    if(close){
      lid(p,Y,steel)
      ring(p,Y-.53,Y+.08,ledge,metal,1.018)
    }
    return Y
  }
  const box=(x,y,z,dx,h,dz,tint,batch=metal)=>f.box(x,y+h/2,z,dx,h,dz,tint,batch)
  function mast(h,tall){
    box(0,h,0,.38,tall,.38,pearl)
    box(0,h+tall-.26,0,.42,.48,.42,0xff4737,lights)
    if(fine)for(let j=0;j<3;j++)box(0,h+1+j*.53,0,.9,.14,.9,iron)
  }
  if(plan==='twins'){
    // Two fluted limestone campaniles over a common apartment court.
    const m=Math.floor(stories*.44),n=stories-5
    const plinth=plate(w,d,.11)
    const terrace=block(plinth,0,m,8,0xe8cfb7,limestone,.45)
    ring(plinth,terrace-.83,terrace-.4,bronze,metal,1.025)
    for(const side of both){
      const x=side*w*.525
      const p=plate(w*.377,d*.694,.39,x),q=plate(w*.314,d*.53,.32,x)
      const r=plate(w*.227,d*.36,.61,x),spire=plate(w*.094,d*.14,.69,x)
      const step=block(p,m,n,6,0xe7dcd2,pearl,.26,side)
      block(q,n,stories,11,0xfbdfb2,bronze,.35,side)
      ring(q,top,top+3.62,patina,metal,1,r)
      ring(r,top+3.62,top+6.39,gold,lights,1,r,0,.64)
      ring(r,top+6.39,top+12.85,patina,metal,1,spire)
      lid(spire,top+12.85,copper)
      box(x,top+12.85,0,.32,4.77,.32,bronze)
      box(x,top+17.36,0,.55,.56,.55,gold,lights)
      if(close){
        for(const [u,v] of p)box(u,terrace,v,.38,step-terrace+1.66,.41,limestone)
        for(const [u,v] of r)box(u,top+3.31,v,.52,3.48,.56,bronze)
      }
      if(fine)for(let j=m+3;j<n;j+=5){
        const y=base+j*pitch
        ring(p,y-.26,y+.1,pearl,metal,1.021)
      }
    }
  }else if(plan==='beacon'){
    // Three progressively narrower setbacks support a glazed lantern.
    const levels=[0,Math.floor(stories*.48),stories-13,stories-6,stories]
    const light=seed%3?gold:ice
    let roof
    for(let i=0;i<4;i++){
      const scale=[1,.86,.656,.458][i]
      const p=plate(w*scale,d*scale,.23+i*.094)
      const bottom=base+levels[i]*pitch
      const cap=block(p,levels[i],levels[i+1],i===3?11:0,0xf1dbc0,bronze,.3)
      ring(p,cap-1.22,cap-.8,light,lights,1.019,p,0,.53)
      ring(p,cap-.74,cap+.31,limestone,metal,1.023)
      if(close)for(const [x,z] of p){
        box(x,bottom,z,.56,cap-bottom+2.45,.57,limestone)
        box(x,cap+2.45,z,.43,.67,.46,bronze)
        if(fine)box(x*1.033,cap-6.4,z*1.033,.12,5.85,.14,light,lights)
      }
      roof=p
    }
    const glass=plate(w*.269,d*.269,.62),tip=plate(1.1,1.1,.62)
    ring(roof,top,top+4.63,bronze,metal,1,glass)
    ring(glass,top+4.63,top+10.22,light,lights,1,glass,0,.75)
    for(const [x,z] of glass)box(x,top+4.41,z,.49,6.01,.51,patina)
    ring(glass,top+10.22,top+16.52,patina,metal,1,tip)
    lid(tip,top+16.52,bronze)
    mast(top+16.5,10.15)
  }else if(plan==='terraces'){
    // The green-glass garden apartments step back on alternating sides.
    const sign=seed%2?1:-1
    for(let i=0;i<5;i++){
      const low=Math.floor(i*stories/5),high=Math.floor((i+1)*stories/5)
      const p=plate(w*(1-i*.109),d*(1-i*.077),.18,sign*w*.065*i,0,.52)
      const y=block(p,low,high,5,0x99d1cc,steel,.28)
      ring(p,y-.65,y+.33,pearl,metal,1.035)
      if(i===4)ring(p,y-.99,y-.67,ice,lights,1.036)
      if(!close)continue
      ring(p,y+.33,y+1.18,patina,metal,1.03)
      for(let j=low+1;j<high;j+=fine?1:2){
        const h=base+j*pitch
        ring(p,h-.23,h,pearl,metal,1.031)
      }
      if(fine)for(const [x,z] of p)box(x,y+.35,z,.26,.98,.31,bronze)
    }
    box(w*.26*sign,top,0,w*.61,3.88,d*.86,steel)
    box(w*.26*sign,top+3.86,0,w*.65,.42,d*.9,pearl)
  }else if(plan==='exchange'||plan==='hotel'){
    // Copper mansard hotel and the narrower stepped Deco exchange.
    const hotel=plan==='hotel'
    const m=Math.round(stories*(hotel?.74:.63)),n=stories-(hotel?2:4)
    const p=plate(w,d,hotel?.31:.13),q=plate(w*.79,d*.79,.18),r=plate(w*.58,d*.58,.29)
    const mid=block(p,0,m,hotel?6:0,hotel?0xd0aea1:0xf8dfb7,limestone,.39)
    block(q,m,n,hotel?0:11,0xf1dcbe,bronze,.35)
    block(r,n,stories,11,0xf7d0ac,copper,.28)
    ring(q,mid-.08,mid+.54,bronze,metal,1.07)
    if(b.ultra)ring(p,mid-.66,mid-.46,gold,lights,1.023)
    const ridge=plate(w*(hotel?.39:.21),d*(hotel?.32:.23),.19)
    const h=top+(hotel?8.1:12.8)
    ring(r,top,h,patina,metal,1,ridge)
    lid(ridge,h,bronze)
    ring(ridge,h-.08,h+.55,copper,metal,1.03)
    if(hotel){
      for(const sign of both)box(w*sign*.28,top+6,0,1.13,4.31,2.27,limestone)
    }else{
      box(0,h,0,3.7,3.18,3.5,bronze)
      box(0,h+1.5,0,3.78,1.04,3.58,gold,lights)
      mast(h+3,10.2)
    }
    if(fine)for(let i=0;i<8;i++){
      const [u,v]=p[i],[x,z]=ridge[i]
      box(u,base,v,.62,mid-base+1.36,.65,limestone)
      box(u,mid+.72,v,.42,1.38,.45,copper)
      const [a,c]=r[i]
      metal.quad(at(a-.09,top,c*1.02),at(a+.09,top,c*1.02),at(x+.09,h+.17,z*1.02),at(x-.09,h+.17,z*1.02),copper)
    }
  }else if(plan==='wedge'){
    // Sloped roof lights conceal the mechanical floor under a zinc hood.
    const p=plate(w*.96,d,.13,0,0,.6)
    block(p,0,stories,3,0x87c9dd,pearl,.21)
    const incline=(seed%2?1:-1)*.46,h=top+w*.46+2.24
    const upper=p.map(([x,z])=>[x*.93,z*.93])
    ring(p,top,h,steel,metal,1,upper,incline)
    lid(upper,h,iron,incline)
    ring(upper,h-.89,h-.33,ice,lights,1.012,upper,incline,.67)
    if(fine){
      for(let j=3;j<stories;j+=5)ring(p,base+j*pitch-.3,base+j*pitch+.17,steel,metal,1.017)
      for(const [x,z] of p){
        box(x,base,z,.29,top-base,.32,pearl)
      }
    }
  }else if(plan==='loggias'){
    // Broad, shaded apartment loggias along the harbour.
    const p=plate(w*.95,d*.93,.48),q=plate(w*.8,d*.76,.44)
    const m=stories-3
    block(p,0,m,2,0xd6d1c9,limestone,.4)
    block(q,m,stories,4,0xc5e7fa,pearl)
    box(0,top,0,w*.91,3.21,d*.73,steel)
    box(0,top+3.19,0,w*.98,.39,d*.8,pearl)
    if(close)for(let i=0;i<m;i+=fine?1:3){
      const y=base+i*pitch
      ring(p,y,y+.23,pearl,metal,1.082)
      if(!fine)continue
      ring(p,y+.23,y+1.16,steel,metal,1.073)
      for(let j=0;j<8;j++){
        const [x,z]=p[j],[u,v]=p[(j+1)%8]
        metal.quad(at(x,y,z),at(u,y,v),at(u*1.082,y,v*1.082),at(x*1.082,y,z*1.082),iron)
      }
    }
  }else if(plan==='lantern'){
    // Keep the same crown and mullions in the distant silhouette.
    const style=(seed>>>10)%lanterns.length
    const cap=lanterns[style],warm=style===0||style===3
    const floor=scale=>plate(w*scale,d*scale,cap.cut)
    const p=floor(1),upper=floor(cap.upper)
    const m=stories-cap.setback,ledge=warm?bronze:steel
    const step=block(p,0,m,cap.face,cap.tint,ledge,.26)
    if(cap.setback){
      ring(p,step-.89,step+.19,ledge,metal,1.024)
      block(upper,m,stories,style===0?4:5,0xc0d2e3,ledge)
    }
    const roof=floor(cap.roof),q=floor(cap.peak)
    const low=top+cap.sill,high=low+cap.glass,tip=high+cap.rise
    ring(upper,top,low,ledge,metal,1,roof)
    ring(roof,low,high,iron)
    ring(roof,high,tip,style===0?patina:steel,metal,1,q)
    lid(q,tip,iron)
    if(cap.mast)mast(tip-.04,cap.mast)
    // Leave the frame visible at both edges of every pane.
    for(let i=0;i<8;i++){
      const [x,z]=roof[i],[u,v]=roof[(i+1)%8]
      const n=Math.max(1,Math.round(Math.hypot(x-u,z-v)/1.86))
      const point=(t,h)=>at((x+(u-x)*t)*1.015,h,(z+(v-z)*t)*1.015)
      for(let j=0;j<n;j++){
        const a=(j+.078)/n,c=(j+.922)/n
        const power=.25+.108*((i*11+j*7+style)%4)
        lights.quad(point(a,low+.44),point(c,low+.44),point(c,high-.63),point(a,high-.63),
          warm?0xffc374:ice,undefined,power)
      }
    }
    if(style===0||style===1){
      ring(roof,high-1.78,high-1.63,bronze,metal,1.023)
      for(let i=0;i<8;i++){
        const [x,z]=roof[i],[u,v]=q[i],[nextX,nextZ]=roof[(i+1)%8]
        const a=(nextX-x)*.041,c=(nextZ-z)*.041
        metal.quad(at(x*1.012,high,z*1.012),at(x*1.012+a,high,z*1.012+c),
          at(u*1.024+a,tip,v*1.024+c),at(u*1.024,tip,v*1.024),warm?copper:pearl)
      }
    }
    if(fine)for(let i=1;i<m;i+=6)ring(p,base+i*pitch-.22,base+i*pitch+.22,pearl,metal,1.02)
  }else{
    // A long apartment wing steps back towards its off-centre lift core.
    const sign=seed%2?1:-1,m=Math.round(stories*.57),n=stories-4
    const p=plate(w,d,.19),q=plate(w*.72,d*.83,.12,sign*w*.208)
    const r=plate(w*.49,d*.71,.13,sign*w*.36)
    block(p,0,m,8,0xffe2ca,pearl,.3)
    block(q,m,n,0,0xe2dbb4,pearl,.24)
    block(r,n,stories,4,0xb3ccea,steel)
    box(sign*w*.36,top,0,w*.64,4.56,d*.97,steel)
    box(sign*w*.36,top+4.53,0,w*.68,.37,d*1.03,pearl)
    if(fine)for(let i=0;i<m;i+=3)ring(p,base+i*pitch-.16,base+i*pitch+.2,limestone,metal,1.019)
  }
}
