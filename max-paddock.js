import {sides} from './max-structures.js'
import {steel,alloy} from './max-common.js'

const black=0x101620,frame=0x253446,white=0xf6f4ec
const team=[0xd31829,0x0a7475,0x217acf,0xf78e26,0x32333a,0xbdee30]
const livery={monza:0x01764c,bahrain:0xbd2730,eifel:0x234568,tsukuba:0xc91332}

export function pit(b,{panel,mark}){
  const {id,sample,point,at,box,bar,cylinder,railing,truss,randomSequence}=b.tools
  const p=sample(0),random=randomSequence(498),accent=livery[id]
  const italy=id==='monza',desert=id==='bahrain',hill=id==='eifel'
  const floor=(x,y,z,w,h,d,color,batch=b.paddock)=>box(p,x,y,z,w,h,d,color,batch)
  const trim=(x,y,z,w,h,d,color)=>floor(x,y,z,w,h,d,color,b.relief)
  const signs=['velocity','kaze','tsukuba','tire','circuit']
  const plaster=desert?0xe3d0b1:hill?0xaab6be:white
  b.road.quad([9.35,-.005,47],[37,-.005,47],[37,-.005,-158],[9.35,-.005,-158],0xe3e1df,[0,0,1,10])
  mark(b,13.25,-60,.11,187,0xebce50)
  mark(b,15.25,-60,.11,187)
  for(let i=0;i<23;i++){
    const z=35-i*7.5
    const tint=team[Math.floor(i/2)%team.length],open=i%4!==2
    // Recess each service bay six metres and detail the back wall,
    // overhead door tracks and powered strip lights separately.
    floor(26.8,1.86,z,2,3.79,7.5,black)
    floor(22.7,.016,z,6.4,.036,7.5,0x737782)
    floor(22.92,1.84,z+3.62,7.02,3.8,.26,frame)
    floor(19.38,1.92,z+3.61,.69,3.87,.41,plaster)
    floor(19.21,.53,z+3.61,.46,1.1,.44,tint)
    trim(19.01,1.43,z+3.61,.056,.52,.27,black)
    trim(18.978,1.48,z+3.61,.035,.21,.17,0xffb52b)
    floor(22.15,3.7,z,8.77,.33,7.5,accent)
    floor(20.86,4.08,z,5.72,.46,7.5,plaster)
    floor(17.91,3.58,z,.14,.13,7.5,0xfbe2b1,b.lights)
    const door=open?3.04:.012
    for(let y=door;y<3.47;y+=.22){
      trim(19.66,y+.105,z,.14,.207,6.96,open?white:0x758190)
      trim(19.58,y+.193,z,.031,.024,6.93,alloy)
    }
    if(open){
      for(const dx of [20.21,23.47,25.08])floor(dx,3.46,z,.11,.087,5.61,0xfff0ce,b.lights)
      floor(25.72,1.61,z,.22,2.66,6.92,tint)
      panel(b,'velocity',p,25.59,1.91,z,5.37,.98,Math.PI/2)
      for(const side of sides){
        trim(20.41,1.76,z+side*3.44,.074,3.55,.092,alloy)
        trim(23.08,1.46,z+side*3.28,1.23,2.92,.2,black)
      }
      const hx=19.63+random()*1.76
      trim(hx,.58,z-2.43,1.05,1.06,1.69,tint)
      trim(hx,1.16,z-2.43,1.12,.12,1.76,black)
      for(let j=0;j<5;j++)trim(hx-.537,.32+j*.16,z-2.43,.048,.021,1.38,alloy)
      for(let j=0;j<3;j++){
        cylinder(p,19.91,.06+.37*j,z+2.06,.43,.345,0x18191b,16,b.relief)
        cylinder(p,19.91,.18+.37*j,z+2.06,.435,.048,i%2?0xec3032:0xffc841,16,b.relief)
      }
      b.crowd.marshal(at(p,18.11,0,z+1.24),1,0)
      if(i%3!==1)b.crowd.marshal(at(p,20.25,0,z-.95),1,0)
    }
    mark(b,17.16,z+3.75,3.54,.12)
    for(const dz of [-1.08,1.08])mark(b,16.93,z+dz,.57,.073)
    // Cantilevered window band, shaded hospitality deck and air-handling
    // equipment. The sightlines remain open from a low cockpit camera.
    floor(26,5.56,z,12.11,2.61,7.5,frame)
    floor(19.89,5.55,z,.14,2.28,7.47,0x35647f,b.glass)
    for(let j=-2;j<=2;j++)trim(19.72,5.55,z+1.85*j,.17,2.62,.074,alloy)
    trim(19.75,5.97,z,.112,.061,7.5,steel)
    floor(24.73,6.88,z,15.12,.33,7.5,white)
    floor(17.36,7.38,z,.19,1.17,7.5,frame)
    panel(b,signs[Math.floor(i/3)%5],p,17.245,7.38,z,7.39,1.09,Math.PI/2)
    if(i%3===0){
      floor(27.13,7.78,z,2.76,1.92,3.25,steel)
      for(let k=0;k<8;k++)trim(25.71,7.12+.17*k,z,.16,.068,3.16,alloy)
    }
    const tower=!hill&&!italy&&!desert&&Math.abs(z+55)<12
    if(!tower){
      const deck=at(p,0,7.06,z)
      b.crowd.row(deck,1,18.36,0,6.28)
      railing(p,17.55,7.06,z,7.5,.99,alloy)
      if(i%2===1)b.crowd.flag(deck,19.76,italy?4.02:desert?2.89:.03,1.09)
    }
    if(i%3===2){
      const rack=at(p,10.98,0,z)
      trim(11.12,.55,z,1.04,1.09,3.81,tint)
      trim(11.12,1.13,z,1.18,.14,3.94,frame)
      for(const s of sides)trim(11.54,1.75,z+1.96*s,.094,1.87,.12,steel)
      for(let k=-1;k<=1;k++){
        trim(10.77,1.74,z+k*1.17,.16,.77,1.13,black)
        for(let j=0;j<6;j++){
          floor(10.68,1.48+j*.1,z+k*1.17-.13,.027,.032,.6*random()+.33,j%3?0x69b8f5:0x4bee96,b.lights)
        }
      }
      trim(11.13,2.72,z,2.03,.17,4.5,white)
      trim(10.07,2.72,z,.15,.22,4.5,tint)
      b.crowd.marshal(rack,1,1.01)
    }
    if(i%5===0)b.crowd.walk(point(p,15.81,0,z-2.83),point(p,15.81,0,z-10))
    if(italy){
      floor(24.71,9.55,z,8.81,3.17,7.5,frame)
      floor(20.23,9.53,z,.21,2.69,7.49,0x255475,b.glass)
      floor(22.65,11.14,z,13,.35,7.5,white)
      for(let j=0;j<3;j++)trim(16.06,11+j*.16,z,.175,.155,7.48,[0xcd2531,white,accent][j])
      bar(p,[17.72,7.94,z+3.55],[16.48,11.02,z+3.55],.093,alloy)
      for(let k=-1;k<=1;k++)trim(20.02,9.54,z+k*2.44,.29,2.95,.11,steel)
    }else if(desert){
      floor(18.51,5.02,z+3.43,.57,10,.34,plaster)
      floor(22.29,9.95,z,13.72,.27,7.5,plaster)
      for(let j=0;j<4;j++)trim(15.42+j*.19,9.94+j*.19,z,.19,.12,7.5,0xffb449)
    }else if(hill&&i%4!==3){
      floor(21.29,10.06,z,10.24,.28,7.5,0x50697c)
      for(const sign of sides)bar(p,[21.5,7,z+3.2*sign],[17.1,10.02,z+3.2*sign],.13,alloy)
    }
  }
  if(id==='tsukuba'){
    for(let k=0;k<3;k++){
      const u=7.49+2.92*k,x=18.21-k*.81
      floor(23.72,u,-55,2*(25.21-x),.47,18.7,plaster)
      floor(23.72,u+1.47,-55,2*(23.72-x),2.52,17.91,frame)
      floor(x-.046,u+1.48,-55,.14,2.16,17.86,0x325a7b,b.glass)
      floor(23.72,u+1.48,-46,.14+2*(23.72-x),2.16,.16,0x3e6480,b.glass)
      for(let j=-5;j<=5;j++)trim(x-.25,u+1.48,-55+j*1.76,.24,2.53,.1,alloy)
      for(let j=0;j<6;j++)trim(x+2.17*j,u+1.48,-45.86,.1,2.45,.22,alloy)
      railing(p,x-1.31,u+.21,-55,18.14,.98)
    }
    floor(22.21,16.2,-55,16,.39,19.11,white)
    floor(22.21,17.56,-55,15.8,2.31,18.87,frame)
    panel(b,'circuit',p,22.21,17.53,-45.54,15.63,2.22)
    panel(b,'tsukuba',p,14.29,17.52,-55,18.67,2.19,Math.PI/2)
    floor(22.21,18.85,-55,16.5,.41,19.52,accent)
    truss(p,23,21.36,-55,9,1.2,.9,steel)
    for(const x of [19.4,26.6]){
      trim(x,21.42,-55,.15,6.68,.16,steel)
      floor(x,24.82,-55,.21,.32,.22,0xff182a,b.lights)
    }
  }
  // Box-section gantry frames and an observation walkway.
  const bridge=sample(italy?54:desert?41:28)
  truss(bridge,-.8,9.61,0,22.16,.78,.96)
  if(italy)b.crowd.row(at(bridge,0,9.26,-.06,Math.PI/2),-1,0,0,18.76)
  for(const x of [-11.49,9.87]){
    for(let j=0;j<6;j++)for(const side of sides)
      bar(bridge,[x+.12,j,side*.49],[x+.12,j+1,-side*.49],.044,alloy)
    for(let j=0;j<19;j++)box(bridge,x+.23,.33*j,.04,.069,.055,.74,steel,b.relief)
  }
}
