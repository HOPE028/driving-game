import {worksFront} from './gotham-loading.js'
import {roofWorks} from './gotham-roofworks.js'
import {floorHeight} from './gotham-facades.js'
import {joinery} from './gotham-joinery.js'
import {shadeEdge} from './gotham-finish.js'
import {fitShop,balconies} from './gotham-bays.js'
import {bays,tenant,interior,signTint} from './gotham-retail.js'

const gold=0xd8b471,iron=0x1c2330,steel=0x606879,paint=0xc6bba9,red=0x7c3936
const sides=[-1,1]

// Street-scale geometry only. The back of each display is part of the
// ordinary block so it never disappears between detail levels.
function door(b,lot){
  const {width:w,depth:d,rx,rz,seed,variant,brand,use}=lot
  const f=b.frame(lot.x,lot.z,rx,rz),edge=-d/2
  if(b.ultra&&b.fabric)roofWorks(b,f,lot,'street')
  shadeEdge(b,f,0,edge,w+1.27,Math.min(2.87,d/4),.114)
  const box=(x,y,z,w,h,d,c)=>f.box(x,y,edge+z,w,h,d,c,b.relief)
  const line=(x,y,z,w,h,c,light=false)=>f.wall(light?b.lights:b.relief,x,y,edge+z,w,h,undefined,c)
  if(brand!=null||use==='lobby'){
    const n=bays(lot),bay=w/n
    for(let i=0;i<n;i++){
      const u=(i+.5)*bay-w/2,id=tenant(lot,i,n)
      const tint=id==null?0xffda98:signTint(id)
      if(b.panes)f.wall(b.panes,u,1.86,edge-.024,bay-.343,3.12,undefined,0xb1def7)
      line(u,3.41,.14,bay-.48,.07,tint,true)
      for(const sign of sides){
        const centre=u+sign*bay*.329
        // Model the shop interior in the gap between glass and back wall.
        box(centre,.48,.46,bay*.26,.14,.54,iron)
        if(b.ultra){
          line(centre,.34,-.012,bay*.277,.33,iron)
        }else if(interior(lot,id)==='diner'){
          box(centre,1,.46,bay*.18,.1,.47,0x925137)
          for(const dir of sides)box(centre+dir*.32,1.19,.38,.14,.29,.14,paint)
          box(centre,2.86,.44,.025,1,.025,iron)
          box(centre,2.35,.44,.54,.17,.42,tint)
          line(centre,2.25,.24,.4,.07,0xffeac8,true)
        }else if(id!=null){
          for(let j=0;j<3;j++){
            const v=.82+j*.64
            box(centre,v,.46,bay*.25,.055,.49,steel)
            for(let k=-2;k<=2;k++){
              const h=.18+.059*((seed+k+j+2)%5)
              line(centre+k*bay*.044,v+h/2,.23,bay*.034,h,[gold,paint,red,tint][(seed+k+2+j)%4])
            }
          }
        }else{
          box(centre,1.78,.32,.33,3.36,.32,steel)
          line(centre,1.78,.15,.09,2.54,gold,true)
        }
        line(u+sign*.075,1.8,-.031,.058,3.37,iron)
        box(u+sign*.17,1.39,-.105,.045,.69,.12,gold)
        line(u+sign*bay*.088,2.84,.12,bay*.165,.05,steel)
      }
    }
  }else if(b.ultra&&(use==='yard'||use==='freight')){
    worksFront(b,f,lot,'street')
  }else if(use==='yard'||use==='freight'){
    const n=bays(lot)
    for(let i=0;i<n;i++){
      const u=(i+.5)*w/n-w*.5
      for(const side of sides)box(u+side*(w/n*.5-.45),.55,-.36,.14,1.08,.15,0xefae38)
      for(let j=1;j<13;j++)line(u,j*.26,.53,w/n-.59,.048,steel)
      line(u,2.3,.47,w/n-.72,.36,iron)
      for(let k=-1;k<=1;k++)line(u+k*w/n*.24,2.3,.46,w/n*.18,.23,0x895231)
    }
  }else{
    const u=w*[0,-.21,.23,0][variant],span=Math.min(w*.48,use==='arcade'?5:2.24)
    for(const sign of sides){
      box(u+sign*span*.225,1.89,-.31,span*.395,2.09,.11,0x503530)
      line(u+sign*span*.225,2.18,-.37,span*.28,1,0x172a36)
      if(b.panes)f.wall(b.panes,u+sign*span*.225,2.18,edge-.39,span*.28,1,undefined,0xaed5f3)
      line(u+sign*span*.225,1.11,-.37,span*.28,.38,0x281f22)
      box(u+sign*.13,1.63,-.43,.048,.37,.08,gold)
      const a=u+sign*(span*.5+.42)
      box(a,2.64,-.35,.28,.54,.23,iron)
      line(a,2.64,-.48,.16,.35,0xffca80,true)
      if(use==='stoop'){
        for(let j=0;j<5;j++)box(u+sign*span*.51,1.07-j*.15,-.34-.38*j,.043,.9,.043,iron)
        const x=u+sign*span*.51
        const p=(y,d)=>f.at(x,y,edge+d)
        b.relief.quad(p(1.49,-.27),p(.83,-2),p(.91,-2),p(1.57,-.27),steel)
      }
    }
    line(u,3.28,-.29,.04,.46,iron)
    box(u+span*.5+.45,1.44,-.15,.32,.49,.35,iron)
    for(let j=0;j<4;j++)line(u+span*.5+.45,1.29+j*.082,-.34,.16,.035,gold)
  }
  if(b.ultra&&!lot.billboard)balconies(b,lot,f)
  if(b.ultra&&b.fabric)joinery(b,lot,'street')
}

function fittings(b,lot){
  const {width:w,depth:d,rx,rz,seed,kind,style,brand,use}=lot
  const f=b.frame(lot.x,lot.z,rx,rz),edge=-d/2
  if(b.ultra&&(brand!=null||use==='lobby')){
    const n=bays(lot),bay=w/n
    for(let i=0;i<n;i++)fitShop(b,lot,f,(i+.5)*bay-w/2,bay,edge,i,tenant(lot,i,n))
  }
  if(b.ultra&&(use==='freight'||use==='yard'))worksFront(b,f,lot,'fine')
  if(b.ultra&&b.fabric)return joinery(b,lot,'fine')
  if(lot.billboard)return
  const box=(x,y,z,w,h,d,c)=>f.box(x,y,edge+z,w,h,d,c,b.relief)
  const line=(x,y,z,w,h,c)=>f.wall(b.relief,x,y,edge+z,w,h,undefined,c)
  const stone=style==='stone'||style==='deco'
  const metal=style==='glass'||style==='works'
  const step=w/lot.columns,span=step*(kind===6?.51:metal?.91:.68)
  const pitch=floorHeight(lot)
  const levels=Math.min(4,Math.round((lot.baseHeight-4.85)/pitch))
  for(let j=0;j<levels;j++){
    const h=4.85+j*pitch
    if(stone||style==='row')box(0,h+.27,-.13,w,.21,.32,paint)
    for(let i=0;i<lot.columns;i++){
      const u=-w/2+(i+.5)*step
      const y=h+(metal?.27:.71)
      if(metal){
        line(u-step*.5,h+pitch*.5,-.084,.094,pitch,steel)
        continue
      }
      box(u,y,-.17,span+.22,.126,.34,stone?paint:steel)
      line(u,y+2.26,-.055,span+.2,.16,stone?paint:iron)
      if((seed+7*i+11*j)%13===2&&!stone){
        const a=u-span*.24
        box(a,y+.19,-.36,.65,.39,.57,0xa39789)
        for(let n=0;n<5;n++)line(a,y+.06+.059*n,-.65,.54,.037,iron)
      }
    }
  }
  if(w>6&&style!=='glass'){
    const u=-w/2+.48
    box(u,4.73,-.26,.113,9.18,.116,steel)
    for(let i=0;i<5;i++)box(u,.35+2.07*i,-.27,.165,.073,.165,iron)
  }
}

export function doorstep(b,lot,pass='all'){
  if(lot.inner){
    if(b.ultra&&b.fabric)joinery(b,lot,pass)
    return
  }
  if(pass!=='fine')door(b,lot)
  if(pass!=='street')fittings(b,lot)
}
