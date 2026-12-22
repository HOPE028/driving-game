import {offset} from './gotham-network.js'
import {shadeEdge} from './gotham-finish.js'

const leftRight=[-1,1]
const yellow=0xf6ac38,black=0x242831,iron=0x394756,salt=0x999b9f,white=0xf1e9d3

// Flared haul roads stretch from the real curb to the exact end of a
// pier. The road mouth and the pier can have quite different bearings.
function causeway(b,f,dock){
  const {s,half,mouth,road}=dock
  const curb=(t,y)=>{
    const p=offset(road.sample(s-t),road.width-.13)
    return [p.x,y,p.z]
  }
  const edge=(t,y)=>f.at(t,y,.06)
  const strip=(batch,p,q,y,tint)=>batch.quad(curb(p,y),curb(q,y),edge(q*half/mouth,y),edge(p*half/mouth,y),tint)
  for(const dir of leftRight){
    strip(b.road,Math.min(0,dir*mouth),Math.max(0,dir*mouth),.011,0xb9b7af)
    if(!b.ultra)continue
    const a=dir*(mouth-.37)
    strip(b.paint,a-.114,a+.114,.025,yellow)
    for(let i=0;i<2;i++){
      const x=dir*(mouth*(.31+i*.34))
      strip(b.road,x-.21,x+.21,.014,0x9e9da0)
    }
    const foot=curb(dir*(mouth-.57),.027)
    const head=edge(dir*(half-.31),.027)
    for(let i=0;i<5;i++){
      const p=(t,r)=>[foot[0]+t*(head[0]-foot[0])+f.nx*r,.027,
        foot[2]+t*(head[2]-foot[2])+f.nz*r]
      const j=.19*i+.043
      b.paint.quad(p(j,0),p(j+.092,0),p(j+.114,.42*dir),p(j+.022,.42*dir),white)
    }
  }
  strip(b.paint,-.076,.076,.024,yellow)
}

function threshold(b,f,pier,number,near){
  const u=-pier.width/2+1.48
  const amber=number%3===0?0xffd399:0xc0dded
  if(!near){
    const [x,,z]=f.at(u,0,2.71)
    b.solid(x,z,.91,.91,6.44,0,0)
    f.box(u,.48,2.71,.91,.96,.91,0x5b6069,b.metal)
    f.box(u,3.55,2.71,.23,5.65,.24,iron,b.metal)
    f.box(u,6.43,2.71,3.69,.17,.62,iron,b.metal)
    f.box(u+.98,6.31,2.71,1.61,.09,.51,amber,b.lights)
    b.halo(f.at(u+1.3,6.26,2.71),4.02,amber,.62)
    b.spill(f.at(u+1.3,6.26,2.7),22,amber,1.08)
    // Both the road and the crew returning from the bow read the plate.
    f.box(u,5.19,2.71,4.55,1.56,.19,black,b.hardware)
    const back=b.frame(x,z,pier.nz,-pier.nx)
    for(const dir of leftRight){
      const face=dir===1?f:back,k=dir===1?u:0,d=dir===1?2.71:0
      face.wall(b.hardware,k,5.19,d-.125,4.42,1.43,undefined,white)
      if(b.harborName)b.harborName(face,k,5.19,d-.15,4.31,1.32,'PIER '+number,dir>0?1.45:1.1)
      else face.wall(b.hardware,k,5.19,d-.15,4.28,1.3,undefined,0x154452)
    }
    const side=pier.width/2-1.07
    const [X,,Z]=f.at(side,0,2.71)
    b.solid(X,Z,.68,.69,1.25,0,0)
    f.box(side,.58,2.71,.68,1.16,.68,black,b.metal)
    f.box(side,1.19,2.71,.56,.14,.55,amber,b.lights)
    if(!b.ultra)return
    for(const j of [-1,1])shadeEdge(b,f,j*(pier.width/2-1.27),2.9,2.48,1.57,.025,.78)
  }else{
    for(const j of [0,1,2]){
      f.box(u,.185+j*.325,2.71,.925,.15,.933,j===1?black:yellow,b.relief)
      f.box(pier.width/2-1.07,.237+j*.34,2.71,.699,.155,.693,j===1?black:yellow,b.relief)
    }
    for(const k of leftRight){
      f.box(u+k*.117,2.66,2.71,.039,3.47,.29,salt,b.relief)
      f.box(u+.42*k,6.08,2.71,.07,.6,.09,iron,b.relief)
      for(const y of [4.6,5.8])f.box(u+k*2.16,y,2.539,.049,.052,.039,black,b.relief)
    }
    f.box(u,1.86,2.52,.39,.55,.31,iron,b.relief)
    f.box(u,1.9,2.343,.33,.48,.07,salt,b.relief)
    f.box(u,1.97,2.296,.19,.117,.042,yellow,b.relief)
  }
}

export function pierAccess(b,{pier,dock,number},near){
  const {x,z,nx,nz,width:w,length:d}=pier
  const f=b.frame(x,z,-nz,nx)
  if(!near){
    causeway(b,{...f,nx:-nz,nz:nx},dock)
  }
  if(!b.ultra)return
  threshold(b,f,pier,number,near)
  if(pier.berth)return
  // The middle belongs to vehicles. Stop markings stand back from the
  // lip so that a driver can still pull alongside a ship or turn around.
  if(!near){
    for(const sign of leftRight){
      f.strip(b.paint,dock.half*sign,(d-6)/2,.16,d-6,.012,yellow)
      for(let i=7;i<d-11;i+=11)f.strip(b.paint,sign*.142,i,.102,4.1,.012,white)
    }
    f.strip(b.paint,0,d-6,dock.half*2,.29,.016,white)
    return
  }
  for(const sign of leftRight){
    const u=(w/2-.72)*sign
    for(let v=9;v<=d-4;v+=12.7){
      f.box(u,.021,v,.81,.077,1.14,iron,b.relief)
      for(const dz of [-.28,.28]){
        f.box(u,.213,v+dz,.29,.35,.28,black,b.relief)
        f.box(u,.43,v+dz,.43,.127,.42,yellow,b.relief)
      }
      for(const dv of [-.43,.43])for(const du of [-.31,.31])
        f.box(u+du,.079,v+dv,.09,.052,.09,salt,b.relief)
    }
    for(let v=13;v<d-10;v+=8.4){
      const p=(x,z)=>f.at(sign*(dock.half+.32+x),.012,v+z)
      const h=w/2-dock.half-.84
      b.paint.quad(p(0,0),p(h,-h),p(h,.24-h),p(0,.24),0xc9ad65)
    }
  }
}
