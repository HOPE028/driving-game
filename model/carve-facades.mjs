// Finish the high-resolution street sheet offline. At 1024 texels per bay
// the narrowest painted joint is 3 mm across. The masks are measured from
// the original elevations and stay independent of lighting in the photos.
import {openings} from '../gotham-facades.js'
import {readFileSync} from 'node:fs'
import {rgba} from './building-source.mjs'

const clamp=x=>Math.max(0,Math.min(x,1))
const byte=x=>Math.round(Math.max(0,Math.min(x,255)))
const fract=x=>x-Math.floor(x)
function hash(u,v,id){
  let n=Math.imul(u,0x9e3779b1)^Math.imul(v,0x5f356495)^Math.imul(id,0x44328551)
  n=Math.imul(n^n>>>17,0x7feb352d)
  return ((n^n>>>15)>>>0)/4294967296
}

// Negative distance is a sash bar. Preserve the fanlight, centre posts
// and the complete grille of the factory windows, even in deep shadow.
function pane(i,x,y){
  const u=Math.abs(x-.5),v=Math.abs(y-.5)
  switch(i){
    case 0:case 8:return Math.min(u-.033,Math.abs(fract(y*4)-.5)>.427?-.006:.1)
    case 1:case 9:return Math.abs(y-(i===1?.475:.55))-.029
    case 2:return Math.min(u-.032,Math.abs(y-.217)-.032)
    case 3:return Math.min(Math.abs(y-.286)-.012,u-.007)
    case 4:return Math.min(u-.018,Math.abs(y-.26)-.01)
    case 5:return Math.min(u-.021,Math.abs(u-.25)-.006)
    case 6:{
      const b=(y-.727)/.26
      return Math.min(u-.037,Math.abs(y-.727)-.026,b>0?1-4*u*u-b*b:1)
    }
    case 7:return Math.min(Math.abs(y-.662)-.022,Math.abs(y-.193)-.014)
    case 10:return -.01
    case 11:return Math.min(Math.abs(u-.167)-.014,v-.023,Math.abs(v-.25)-.011)
    case 12:case 13:return Math.min(Math.abs(u-.167)-.009,v-.009,Math.abs(v-.25)-.009)
    case 14:return Math.min(Math.abs(y-.567)-.026,y-.18)
    case 15:return Math.min(u-.189,Math.abs(y-.53)-.017)
  }
}

function joint(x,scale){
  const d=(fract(x+.5)-.5)*scale
  if(Math.abs(d)>=3.2)return 1
  return d<-1.6?.81:d<1.4?.56:1.17
}

function surface(path){
  const data=rgba(readFileSync('textures/monaco/'+path+'_diff_1k.jpg'),1024)
  const grain=new Float32Array(1024**2)
  for(let i=0;i<grain.length;i++){
    const x=i%1024,y=i>>>10
    let avg=0
    for(const [a,b] of [[-9,-9],[-9,9],[9,-9],[9,9]]){
      avg+=data[4*(((y+b)&1023)*1024+((x+a)&1023))+1]
    }
    grain[i]=Math.min(1.3,Math.max(.72,(data[i*4+1]+37)/(avg*.25+37)))
  }
  return grain
}

export function carve(wall,tile){
  const lime=surface('plastered_wall_03'),concrete=surface('concrete_wall_007')
  const pitch=4*tile
  for(const [id,[l,a,r,t]] of openings.entries()){
    const ox=(id%4)*tile,oy=(id>>2)*tile
    const metal=[3,4,5,12,13].includes(id),brick=[1,2,7,9,14,15].includes(id)
    const moulded=[0,6,8,11].includes(id)
    const skin=brick?concrete:lime
    for(let j=0;j<tile;j++)for(let k=0;k<tile;k++){
      const u=(k+.5)/tile,v=1-(j+.5)/tile
      const x=(u-l)/(r-l),y=(v-a)/(t-a)
      const p=((oy+j)*pitch+ox+k)*4
      const d=Math.min(u-l,v-a,r-u,t-v)
      const noise=skin[((j+id*281)&1023)*1024+((k+id*47)&1023)]-1
      const cast=hash(k,j,id)-.5
      if(d>0&&id!==10){
        const e=pane(id,x,y)
        if(e>0){
          // No salt-and-pepper holes from soot or reflections in the scan.
          const gate=id===6&&y<.26?wall[p+3]:255
          wall[p+3]=96+Math.round((gate-96)*clamp(Math.min(d*880,e*320)))
          continue
        }
        wall[p+3]=96
        const frame=(id===15&&Math.abs(x-.5)<.177)||id===6&&y>.727||id===14&&y<.18
        if(!frame){
          const m=(metal?42:64)*(1+noise)+cast*4+(e>-.003?31:0)
          wall[p]=byte(m)
          wall[p+1]=byte(m*(metal?1.06:.82))
          wall[p+2]=byte(m*(metal?1.09:.69))
        }
        continue
      }
      if(id===10)continue
      let power=1+noise*(metal?.36:1.12)
      if(metal){
        if(d<-.042){
          power*=joint(u,670)*joint(v,670)
          if(id===4||id>=12)power*=joint(2*v+.2,370)
        }
      }else if(moulded&&d<-.08){
        const row=Math.floor(v*7)
        power*=joint(v*7,146)*joint(u*2+row*.5,512)
        power*=.958+.084*hash(Math.floor(u*2+row*.5),row,id)
      }else if(brick&&d<-.063){
        power*=1+.069*(hash(Math.floor(u*5+Math.floor(v*21)*.5),Math.floor(v*21),id)-.5)
      }
      // Stepped stone arrises and thin metal flange around the opening.
      // Retain the real carven arches above the spring line.
      if(d<0&&d>-.058&&!(id===6&&y>.7)){
        if(d>-.005)power*=.47
        else if(d>-.008)power*=1.32
        else if(d>-.013)power*=.69
        else if(d>-.024)power*=1.1
        else if(Math.abs(d+.028)<.002)power*=.57
        else if(moulded&&Math.abs(d+.044)<.005)power*=d<-.044?.58:1.26
      }
      if(v<a&&u>l-.047&&u<r+.047)power*=.54+.46*clamp((a-v)/.061)
      for(let n=0;n<3;n++)wall[p+n]=byte(power*wall[p+n]+cast*6)
    }
  }
}
