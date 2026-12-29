import {ShapeUtils,Vector2} from 'three'
import {randomSequence} from './scenery.js'
import {clockFace,panel,windowPanel,shop,blade} from './gotham-art.js'
import {gotham} from './gotham-layout.js'
import {buildingFaces} from './gotham-buildings.js'

const sides=[-1,1]
const ivory=0xe1c28c,bronze=0x86613f,slate=0x354052,iron=0x171f2c
const neon=[0xff6441,0x66e3ff,0xff9bc4,0x51fff1,0xba89ff,0xffc778,0xff8f60,0x77f6e0]

// Set back the upper floors, then cap them with a lantern and aerial.
// Use the same window density on all four faces of each tier.
function crown(b,frame,x,z,base,width,depth,h,kind){
  const p=frame(x,z,1,0)
  const tint=kind%2?0x7edbff:0xffcf80
  for(let j=0;j<3;j++){
    const w=width*(1-j*.29),d=depth*(1-j*.29),rise=h*[.56,.28,.16][j]
    for(const k of sides){
      for(const [dx,dz,size] of [[k,0,w],[0,k,d]]){
        const u=frame(x-dz*w/2,z+dx*d/2,dx,dz)
        const seed=Math.round(x*91+z*17+base*199)+dx*5+dz
        const wall=windowPanel(kind,Math.max(1,Math.round(size/3))/8,rise/26,seed)
        u.wall(b.city,0,base+rise/2,0,size,rise,wall)
        for(const end of sides){
          u.wall(b.props,end*(size/2-.4),base+rise/2,-.06,.43,rise,undefined,slate)
          u.wall(b.props,end*(size/2-.4),base+rise/2,-.09,.13,rise,undefined,tint)
        }
      }
    }
    p.box(0,base+rise,0,w+.7,.68,d+.7,slate)
    p.box(0,base+rise-.71,0,w+.2,.16,d+.2,tint)
    base+=rise
  }
  p.box(0,base+1.9,0,width*.22,3.8,depth*.22,ivory)
  p.box(0,base+5,0,2,4,2,slate)
  p.box(0,base+12,0,.47,14,.47,bronze)
  p.box(0,base+19,0,.46,.55,.46,0xff3d30)
  b.halo([x,base+19,z],2.4,0xff3724,.8)
}

// Relief is concentrated on street-facing walls. A single quad retains
// the windows of a whole office block behind this layer.
function shopFront(b,p,wall,spec,random,max){
  const {w,h,dx,dz,x,z}=wall,{type,store,theatre}=spec
  const {at,box}=p
  const lit=store===1||store===3||store===4
  const livery=[0xc0a170,0x833246,0x426660,0x87406a,0x293850,0x72667a,0x66666e,0x444755][store]
  box(0,5.29,-.19,w+.04,.54,.63,slate,b.relief)
  if(max){
    box(0,4.96,-.29,w,.09,.48,lit?ivory:0x687689,b.relief)
    const count=Math.max(1,Math.round(w/12))
    for(let j=0;j<=count;j++){
      const u=w*(j/count-.5)
      box(u,2.58,-.09,.42,4.93,.35,0x505364,b.relief)
      box(u,.44,-.12,.57,.57,.48,iron,b.relief)
    }
    if(!theatre&&w>8&&store<6){
      box(0,3.29,-.81,w-.3,.17,1.6,livery,b.relief)
      box(0,3.06,-1.45,w-.35,.32,.14,livery,b.relief)
      p.wall(b.relief,0,2.94,-1.54,w-.36,.046,undefined,ivory)
    }
    if(h>10&&type!==3&&w>6){
      const n=Math.min(9,Math.max(2,Math.round(w/6)))
      const y=Math.min(42,h)
      for(let i=0;i<=n;i++){
        const u=(w-.46)*(i/n-.5)
        box(u,(5.6+y)/2,-.11,.34,y-5.6,.3,slate,b.relief)
        if(type===6||type===2)p.wall(b.props,u,(5.6+y)/2,-.27,.09,y-5.6,undefined,bronze)
      }
    }
  }
  if(w>7&&h>14&&random()<.27&&!theatre){
    const u=w*.37
    const sign=Math.floor(random()*8)
    box(u,10.6,-1.1,.33,8.2,1.58,iron,b.relief)
    for(const k of sides){
      const face=b.frame(x+dx*u-dz*1.1,z+dz*u+dx*1.1,k*dz,-k*dx)
      face.wall(b.city,0,10.6,-.19,1.47,7.95,blade(sign),0xffffff,1.35)
    }
  }
  if(lit&&w>7)b.spill(at(0,0,-3.1),Math.min(11,w*.6),neon[store],.18)
}

// New York side streets have a finer silhouette than the office towers.
// Keep these pieces in the short-range batch, clear of the street below.
function fireEscape(b,p,w,h){
  const {at,box}=p
  const width=Math.min(7.5,w-.65)
  for(let y=6.23;y<Math.min(h,31);y+=3.41){
    box(0,y,-.82,width,.14,1.63,iron,b.relief)
    box(0,y+.98,-1.59,width,.076,.07,slate,b.relief)
    for(let j=0;j<=16;j++){
      const x=(j/16-.5)*width
      p.wall(b.relief,x,y+.5,-1.6,.043,.96,undefined,iron)
    }
    if(y>7)for(const d of [-.44,-1.18]){
      b.relief.quad(at(-1.91,y,d),at(-1.7,y,d),at(1.91,y-3.41,d),at(1.7,y-3.41,d),iron)
    }
  }
}

function waterTank(b,p,h){
  const {box,at}=p
  for(const k of sides)for(const v of sides)box(k*1.5,h+1.66,v*1.5,.23,3.32,.23,iron)
  box(0,h+3.19,0,5.1,.26,5.1,slate)
  for(let i=0;i<12;i++){
    const q=(i,y,r=2.38)=>at(Math.cos(i*Math.PI/6)*r,h+y,Math.sin(i*Math.PI/6)*r)
    const face=(y,v,color,r=2.38)=>b.props.quad(q(i,y,r),q(i+1,y,r),q(i+1,v,r),q(i,v,r),color)
    face(3.3,8.3,i%2?0x684944:0x4e3739)
    for(const y of [3.5,5.4,7.3])face(y,y+.14,iron,2.41)
    b.props.quad(q(i,8.3,2.61),q(i+1,8.3,2.61),at(0,h+9.8,0),at(0,h+9.8,0),slate)
  }
}

function board(b,p,u,y,w,h,i){
  p.box(u,y,-.52,w+.48,h+.48,1.02,iron,b.props)
  p.wall(b.signs,u,y,-1.05,w,h,panel(i),0xffffff,1.46)
  p.wall(b.props,u,y-h/2,-1.08,w,.11,undefined,neon[i%8])
  p.wall(b.props,u,y+h/2,-1.08,w,.08,undefined,neon[i%8])
  if(y<29){
    b.spill(p.at(u,0,-7),Math.min(24,w*1.22),neon[i%8],.67)
    for(const k of sides)b.halo(p.at(u+k*w*.36,y-h*.4,-1.29),w*.47,neon[i%8],.13)
  }
}
function marquee(b,p,w){
  const width=Math.min(16,w-.5)
  p.box(0,5.57,-2,width,2.93,4.4,bronze)
  for(const k of sides){
    p.box(0,5.57+k*1.51,-2.15,width+.32,.13,4.5,ivory)
    p.box(k*(width*.5-.35),5.56,-4.27,.53,2.64,.22,0xffb348)
    const [x,,z]=p.at(k*(width/2+.02),0,-2.2)
    const side=p.at(k*(width/2+.02),0,-1.2)
    // The hand-lettered programme is also readable from down the avenue.
    const sign=b.frame(x,z,(side[0]-x)*k,(side[2]-z)*k)
    sign.wall(b.signs,0,5.57,0,4.05,2.57,panel(9))
  }
  p.wall(b.signs,0,5.57,-4.23,width-1,2.68,panel(9))
  p.strip(b.signs,0,-2.15,width,4.08,4.09,0xffffff,panel(15,5,1))
  board(b,p,0,15.5,Math.min(5,w*.4),16,8)
  for(const k of sides){
    p.box(k*3,15.5,-.56,.21,16,.85,0xff8654)
    b.halo(p.at(k*(width/2-.32),5.05,-4.52),5,0xffae54,.44)
  }
  b.spill(p.at(0,0,-6),16,0xff9b50,.9)
}

function square(b,p,wall,lot){
  const {x,z,w,h}=wall
  if(w<8||h<11)return
  if(lot===68&&x> -20&&w>28){
    marquee(b,p,w)
    return
  }
  const n=Math.max(1,Math.round(w/19))
  const height=Math.min(24,w/n*1.16,h-6.7)
  const id=lot===62&&z>310?3:lot===63&&z>310?1:
    (lot*5+Math.round(3*Math.abs(x)+z))%8
  for(let i=0;i<n;i++){
    const u=w*((i+.5)/n-.5),size=w/n-.87
    board(b,p,u,6.2+height/2,size,height,(id+i)%8)
    if(h>height+28&&i%2===0)board(b,p,u,height+15,size*.97,15,(id+3+i)%8)
  }
  if(w>14&&Math.abs(x)<56){
    p.box(0,5.73,-.75,w,.84,.42,iron)
    p.wall(b.signs,0,5.73,-.97,w-.14,.79,panel(12,w/11,.242,0,.75-.25*(lot%3)+.004))
  }
  if(h>height+13&&w>17){
    p.box(0,height+7.45,-1.24,w,1.74,.74,iron)
    p.wall(b.signs,0,height+7.44,-1.63,w-.21,1.6,panel(12,n, .24,0,.004),0xffffff,1.27)
  }
}

// The courthouse occupies the broad setback opposite the eastern entrance.
// Four illuminated clock faces anchor the view from both cross streets.
function civic(b,p,h){
  const {box,wall,at}=p
  for(const k of sides){
    box(k*45,12,-1,26,24,2,slate)
    wall(b.city,k*45,13,-2.02,25,17,panel(15,1,1))
  }
  box(0,2.95,-.15,65,5.95,.28,iron)
  for(let j=-5;j<5;j++){
    const u=(j+.5)*5.2
    box(u,2.75,-.38,4.4,5.3,.34,bronze)
    for(const dir of sides){
      box(u+dir*1.02,2.75,-.62,1.96,4.9,.14,iron)
      box(u+dir*1.02,3.57,-.73,1.61,2.71,.08,0xc29357)
      box(u+dir*.26,1.81,-.78,.061,.89,.08,ivory)
    }
    if(j%2)wall(b.city,u,11.8,-.18,5.1,12.5,panel(15,.25))
  }
  for(let j=-5;j<=5;j++){
    const u=j*5.2
    box(u,10.3,-1.8,1.5,19.8,1.5,0x827565)
    box(u,1.2,-1.8,2.58,2.2,2.63,slate)
    box(u,19.4,-1.8,2.25,1.75,2.25,ivory)
    wall(b.props,u,10.3,-2.58,.34,15.9,undefined,0xc1a875)
    wall(b.props,u,2.6,-2.6,.45,.38,undefined,0xffc371,2)
    b.halo(at(u,2.6,-2.7),3,0xffb85e,.4)
    if(j%2===0)b.spill(at(u,0,-2),11,0xffc56d,.63)
  }
  for(let i=0;i<6;i++)box(0,20.6+i*.98,-1,56-i*8,1,4.35,slate)
  wall(b.props,0,20.13,-3.19,56,.16,undefined,ivory)
  const [x,,z]=at(0,0,21)
  const tower=b.frame(x,z,1,0)
  tower.box(0,h+13,0,22,28,22,slate)
  for(let i=0;i<4;i++){
    const dx=[1,0,-1,0][i],dz=[0,1,0,-1][i]
    const face=b.frame(x-11.1*dz,z+11.1*dx,dx,dz)
    clockFace(face,b.signs,b.props,0,h+16,0,15)
    face.wall(b.city,0,h+3,0,19,6,panel(15))
    for(const k of sides){
      face.box(k*9.6,h+14,-.1,1,31,1.5,bronze)
      face.wall(b.props,k*9.6,h+14,-.9,.21,29,undefined,ivory)
    }
    b.halo(face.at(0,h+16,-.7),19,0xffc77b,.19)
  }
  tower.box(0,h+27,0,24,1.5,24,ivory)
  crown(b,b.frame,x,z,h+28,17,17,31,6)
}

// Identify the two public entrances by the street face. The long wall of
// the bank faces 52nd. The precinct faces Seventh, north of the theatres.
function civicEntrance(b,p,wall,police){
  const {at,box}=p
  const w=wall.w-.26,span=police?20:26
  const trim=police?0xb9dcfa:0xfac583,light=police?0x54bcff:0xffb85c
  const stone=police?0x333f52:0x958168
  const sign=row=>panel(11,.993,.237,.003,.755-.25*row)
  const [cx,,cz]=at(0,0,-.41)
  b.solids.addBox(cx,cz,w,.82,10,Math.atan2(-wall.dz,wall.dx))
  box(0,5.1,-.12,w,10.2,.34,stone)
  box(0,.73,-.27,w,1.34,.57,slate)
  box(0,10.2,-.37,w+.32,.48,1.02,iron)
  p.wall(b.lights,0,9.91,-.52,w,.08,undefined,trim)
  for(const k of sides){
    const n=police?4:6,step=(w-span)/2/n
    for(let j=0;j<n;j++){
      const u=k*(span/2+step*(j+.5))
      p.wall(b.city,u,5.57,-.31,step-.58,7.67,panel(15,.25,1),police?0x9db7f1:ivory)
      box(u+k*(step/2-.28),5.6,-.44,.48,8.92,.47,slate)
      box(u,1.58,-.37,step-.13,.17,.7,bronze)
    }
    for(let n=0;n<3;n++){
      const u=k*(span/2-1.2-n*.97)
      box(u,5.6,-.57,.84,11.24-n*.66,1.23,stone)
      p.wall(b.lights,u,6.45,-1.2,.08,7.62-n*.63,undefined,trim)
    }
    const u=k*(span/2-1.1)
    box(u,3.7,-1.32,.54,2.94,.39,iron)
    p.wall(b.lights,u,3.7,-1.53,.32,2.58,undefined,light,1.6)
    b.halo(at(u,3.7,-1.6),4,light,.76)
    b.spill(at(u,0,-3),14,light,.84)
  }
  const glass=span-9
  box(0,3.18,-.48,glass+1,6.35,.62,iron)
  for(let i=-2;i<=2;i++){
    const step=glass/5
    box(i*step,2.84,-.83,step-.15,5.26,.14,bronze)
    p.wall(b.city,i*step,3.12,-.92,step-.38,4.5,panel(15,.23,.72),trim)
    box(i*step,2.84,-.95,.08,5.27,.13,iron)
    box(i*step,1.82,-.97,step-.13,.18,.11,bronze)
  }
  box(0,5.97,-1.28,span-6,.36,2.65,iron)
  p.wall(b.lights,0,5.96,-2.62,span-6,.12,undefined,light)
  box(0,7.93,-.6,span-6,3.47,.7,bronze)
  p.wall(b.signs,0,7.93,-.96,span-6.2,3.28,sign(police?0:1))
  // A blade facing each approach can be read from the driving lane.
  const u=span/2+1.2
  box(u,7.6,-1.91,.32,1.46,3.44,iron)
  for(const k of sides){
    const [x,,z]=at(u,0,-1.91)
    const face=b.frame(x,z,k*wall.dz,-k*wall.dx)
    face.wall(b.signs,0,7.6,-.18,3.34,1.27,
      panel(11,.487,.234,police?.006:.506,.257),0xffffff,1.28)
  }
  b.spill(at(u,0,-5),13,light,.5)
}

export function architecture(b,buildings,max){
  const random=randomSequence(20329)
  for(const building of buildings){
    const {ring,lot,height}=building
    const enclosing=lot<0
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1])
    const l=Math.min(...xs),r=Math.max(...xs),a=Math.min(...zs),d=Math.max(...zs)
    // Keep the survey's lot indices intact. The viaduct replaces the
    // parcels between 56th and 57th, and River Drive ends at open water.
    if(enclosing?r>gotham.bounds.maxX||l< -550&&a< -298&&d> -406:gotham.blocks[lot].j===2)continue
    if(enclosing&&gotham.bay.entrances.some(({mouth,dx})=>dx?
      a<mouth.z+22&&d>mouth.z-22&&(dx>0?r>mouth.x:l<mouth.x):
      d>mouth.z&&l<mouth.x+21&&r>mouth.x-21))continue
    const x=(l+r)/2,z=(a+d)/2
    const times=!enclosing&&x> -99&&x<105&&z>143
    const courthouse=lot===46&&r-l>120
    const bank=lot===39&&l<20&&r-l>80
    const precinct=lot===51&&l<16&&r-l<70
    // Many source roofs have the exporter's nominal 20 m extrusion.
    // A reproducible setback and storey count gives these parcels depth.
    const heightHint=height===20?13+random()**2*(times?80:51):height
    const h=courthouse?31:bank?34:Math.max(times?25:6,5.5+3.41*Math.round((heightHint-5.5)/3.41))
    const type=courthouse?6:h>70?[0,3,4,5,6][Math.floor(random()*5)]:
      [0,1,1,2,3,4,5,6,7][Math.floor(random()*9)]
    const store=Math.floor(random()*8)
    const tint=[0xfbddc6,0xcedaff,0xbec9e0,0xc8c4b7,0xeae5e7][Math.floor(random()*5)]
    const faces=buildingFaces(building,h,b.solids)
    for(const wall of faces){
      const {dx,dz,w,front}=wall
      const p=b.frame(wall.x,wall.z,dx,dz)
      const bright=.68+.21*dz-.08*dx
      const windows=windowPanel(type,Math.max(1,Math.round(w/(type===6?5.2:2.8)))/(type===6?4:8),
        Math.max(1,Math.round((h-5.5)/3.41))/8,Math.floor(random()*65536))
      const entrance=front&&(precinct&&dz>.99&&w>50||bank&&dx>.99&&w>70)
      const retail=front&&w>3.5&&!courthouse&&!entrance
      const base=entrance?10.2:retail?5.36:0
      p.wall(b.city,0,(h+base)/2,0,w,h-base,windows,tint,enclosing?bright*.48:bright)
      if(enclosing||!front)continue
      if(entrance)civicEntrance(b,p,wall,precinct)
      if(retail){
        const count=Math.max(1,Math.round(w/12))
        for(let j=0;j<count;j++){
          const u=w*((j+.5)/count-.5)
          p.wall(b.city,u,2.68,0,w/count,5.36,shop((store+j*3)%8))
        }
        shopFront(b,p,wall,{type,store,theatre:times},random,max)
        if(max&&!times&&(type===7||type===1)&&w>8&&h>14)fireEscape(b,p,w,h)
      }
      if(w>5){
        p.box(0,h,-.04,w+.1,.55,.65,slate)
        if(h>38)p.wall(b.props,0,h-.48,-.2,w,.16,undefined,type%2?0x69849b:ivory)
        if(times&&Math.abs(wall.x)<93)square(b,p,wall,lot)
        if(courthouse&&w>120&&wall.z<20)civic(b,p,h)
      }
    }
    const roof=ring.map(([x,z])=>[x,h,z])
    const triangles=ShapeUtils.triangulateShape(ring.map(([x,z])=>new Vector2(x,z)),[])
    for(const [i,j,k] of triangles)b.props.quad(roof[i],roof[j],roof[k],roof[k],0x272f3b)
    if(enclosing)continue
    if(!courthouse&&h>59&&r-l>15&&d-a>15&&ring.length<18){
      crown(b,b.frame,x,z,h,(r-l)*.63,(d-a)*.63,Math.min(h*.52,50),type)
    }else if(max&&r-l>11&&d-a>12&&random()<.52){
      const tower=b.frame(x,z,1,0)
      if((type===1||type===7)&&h<46){
        waterTank(b,tower,h)
        continue
      }
      tower.box(0,h+1,0,5.8,2,4.9,slate)
      tower.box(0,h+2.1,0,6.2,.23,5.1,iron)
      if(h<44)for(const k of sides)tower.box(k*1.6,h+3.1,0,.45,2,.45,bronze)
    }
  }
}
