import {fanlight} from './gotham-ornament.js'
import {clockFace} from './gotham-art.js'
import {iron,slate,coal,brass,bronze,limestone,ice,gold,both,tau} from './gotham-masonry.js'

const granite=0x83828b,copper=0x477875,carved=0xf3dbbc
const warm=0xffcf83

function pediment(s,u,y,v,w,h){
  const {body,at,box,beam}=s
  const top=at(u,y+h,v)
  body.quad(at(u-w/2,y,v),at(u+w/2,y,v),top,top,0x9f886d)
  box(u,y,v,w+.74,.48,.87,limestone)
  for(const sign of both){
    const a=u+sign*w/2
    beam([a,y,v-.08],[u,y+h,v-.08],.53,limestone,body,.86)
    beam([a-sign*1.94,y+.48,v-.02],[u,y+h-.58,v-.02],.153,brass,body,.21)
    for(let j=0;j<w/1.8;j++)box(u+sign*(.49+j*.88),y-.39,v,.42,.44,.41,carved)
  }
}

// Centreline of each column carries a shadowed, narrower flute. Keep the
// mouldings in the close pass so the dome remains lightweight at a distance.
function colonnade(s,n,span,y,v,h,r=.7,tint=limestone){
  for(let i=0;i<n;i++){
    const u=span*(i/(n-1)-.5)
    s.column(u,v,y,h,r,tint)
    if(s.max)for(let j=-2;j<=2;j++){
      const a=j*.43,loc=(R,Y)=>[u+Math.sin(a)*R,Y+y,v-Math.cos(a)*R]
      s.beam(loc(r+.02,.68),loc(r*.867,h-.81),r*.078,0x907f72,s.body,0)
    }
  }
}

function balustrade(s,from,to,v,y){
  const {box}=s
  box((from+to)/2,y+1.07,v,to-from,.2,.41,limestone)
  box((from+to)/2,y+.12,v,to-from,.25,.54,granite)
  const count=Math.ceil((to-from)/.72)
  for(let i=0;i<=count;i++){
    const w=i%6?.14:.46
    box(from+(to-from)*i/count,y+.54,v,w,.98,w,limestone)
  }
}

// Low, warm lamps cast small pools on the court instead of adding
// individual point lights. The plinth stays solid if the detail unloads.
function stairLight(s,u,v,y=0){
  if(!s.near){
    s.solid(u,v,1.76,1.76,y+2.21)
    s.box(u,.87+y*.5,v,1.76,1.74+y,1.76,granite)
    s.box(u,1.85+y,v,2.02,.26,2.02,limestone)
    s.glow(u,4,v,12,warm,.78)
    return
  }
  s.drum(u,1.97+y,v,.46,1.21,bronze,.18)
  s.drum(u,3.11+y,v,.25,1.03,gold,.49,12,s.lit)
  s.drum(u,4.1+y,v,.61,.35,bronze,.05)
  for(const a of both)s.box(u+a*.33,y+3.61,v,.07,1.1,.07,bronze)
  s.halo(u,y+3.82,v,5.71,gold,.96)
}

// Turn the portico around the wings. Match the bands to the front
// elevation and continue the same bays along the rear of each block.
function civicWings(s,H,extension){
  const {w,d,near,far,box,site}=s
  const hall=site.kind==='hall',library=site.kind==='library'
  const floor=hall?6.31:library?4.56:3.6,top=hall?21.92:library?18.18:15.61
  const tint=hall?carved:library?limestone:0xb65f4b
  if(far){
    box(0,H/2,d/2,w,H,d,tint)
    return
  }
  if(!near){
    s.ground(0,d/2,w,d,slate,H,s.body)
    s.wall(0,H*.5,0,w,H,tint)
  }
  for(const k of [-1,0,1]){
    const face=s.flank(k)
    const length=face.w+(k?extension:0),mid=-k*extension*.5
    const n=2*Math.floor(length/(library?16:11.8))+1,step=(length-2)/n
    const moulding=hall?[1,floor,top,25.37,H+.27]:library?[1.34,floor,top,H]:[floor,top,19.86,H]
    if(!near){
      face.stone(mid,H*.5,-.126,length,H,0xfff8f3,hall||library?'ashlar':'kiln')
      for(const y of moulding){
        if(!k&&y<3.94){
          for(const dir of both)face.box(dir*(length*.25+1),y,-.3,length*.5-1.75,.43,1.11,limestone)
        }else face.box(mid,y,-.3,length+.98,.43,1.11,limestone)
        if(y>4)face.box(mid,y-.36,-.27,length+.72,.21,.81,granite)
      }
      if(k)for(const end of both){
        const u=mid+end*(length/2-.12)
        face.box(u,H*.5,-.17,.91,H,.69,limestone)
        for(const y of moulding)face.box(u,y,-.45,1.29,.51,1.09,carved)
      }
      for(const a of both)face.glow(mid+a*length*.32,4,-2,18,hall?warm:0xffcd92,.73)
      if(!k){
        face.box(0,4,-.67,step*2.85,.69,1.82,bronze)
        face.box(0,3.71,-1,step*2.59,.21,.89,gold,s.lit)
        const width=Math.min(15,step*2.43)
        face.box(0,5.09,-.79,width+.45,1.51,1.78,bronze)
        face.sign(0,5.09,-1.79,width)
      }
    }
    const pane=step*(library?.79:.61)
    for(let i=0;i<n;i++){
      const x=mid+(i-(n-1)/2)*step
      const main=i===(n-1)/2,lamp=(i*17+k*4+17)%7
      const lit=lamp===0?null:lamp>2?'hearth':'twilight'
      if(k||!main){
        const bottom=hall?1.5:library?1.87:.48
        fanlight(face,x,bottom,-.34,library?3:pane*.88,floor-bottom-.48,
          lamp%3===0?'twilight':null,granite,.82)
      }else if(near)face.doors(x,.04,-.62,3.33,bronze)
      fanlight(face,x,floor+.84,-.36,pane,top-floor-1.62,lit,limestone,lit==='hearth'?1.18:1)
      if(!near){
        if(hall){
          face.box(x,16,-.75,pane+.45,.4,1.2,granite)
          face.box(x,23.66,-.21,pane,.67,.33,limestone)
        }else if(!library){
          for(let j=-1;j<=1;j++)face.wall(x+j,17.59,-.34,.63,2.48,0x402b2b)
        }
        continue
      }
      if(library)for(let j=-1;j<=1;j++)face.box(x+j*pane*.3,9.81,-.52,.103,8.84,.23,bronze)
      if(hall&&s.max){
        for(let a=-2;a<=2;a++)face.box(x+a*.9,24.91,-.45,.43,.32,.6,carved)
      }
      if(i===0)continue
      const u=x-step*.5
      if((i%3===0||i===1||i===n-1)&&!library){
        face.box(u,H*.5,-.36,.98,H,.68,limestone)
        for(const h of moulding)face.box(u,h,-.74,1.35,.52,.67,carved)
        for(const j of [-1,0,1])face.wall(u+j*.21,(floor+top)*.5,-.72,.052,top-floor-1.5,granite)
      }
    }
    if(near&&hall)balustrade(face,mid-length/2,mid+length/2,-.6,H+.49)
  }
}

function hall(s){
  const {w,d,near,far,level,box,art,drum,dome,beam,lit,solid,glow}=s
  const centre=24
  civicWings(s,26,3.42)
  if(!near){
    level(26,69,7,42,2)
    drum(0,32,centre,19,2.5,limestone,19,20)
    drum(0,34,centre,16.5,11,slate,16.5,20)
    drum(0,45,centre,17.8,2,limestone,17.8,20)
    dome(0,47,centre,17.14,18,copper)
    drum(0,63.4,centre,3.9,5.6,brass)
    dome(0,69,centre,4.15,4.01,copper,4)
    drum(0,73,centre,.71,5,gold,.064,6,lit)
    for(const side of both){
      box(side*38,13.8,-1.42,20,27.6,4,limestone)
      box(side*38,28,-1.53,20.9,.91,5.63,granite)
    }
    if(far)return
    solid(0,d*.5,w,d,26)
    solid(0,-6,56,12,3.8)
    solid(0,-13,52,2,1)
    for(const side of both)solid(side*38,-1.7,20,3.42,27.6)
    for(let j=0;j<20;j++){
      const a=j*tau/20
      box(17*Math.sin(a),39.41,centre-17*Math.cos(a),.88,11.14,.88,limestone)
      box(16.73*Math.sin(a+.157),39.5,centre-16.73*Math.cos(a+.157),.95,7.14,.95,gold,lit)
      for(let i=0;i<6;i++){
        function rib(j){
          const t=j*Math.PI/12,r=17.32*Math.cos(t)
          return [r*Math.sin(a),47+18.08*Math.sin(t),centre-r*Math.cos(a)]
        }
        beam(rib(i),rib(i+1),.18,bronze)
      }
    }
    box(0,12,-.28,57,24,.69,0x66584d)
    box(0,22.96,-3.76,57,3.35,7.68,limestone)
    box(0,22.89,-7.63,28,2.49,.26,iron)
    s.sign(0,22.89,-7.78,27.82)
    pediment(s,0,24.74,-7.61,57.1,7.35)
    art('seal',0,27.55,-7.96,7.12,3.65,1.18)
    for(const side of both){
      glow(side*13,8,-12,29,0xffcb85,.88)
      glow(side*34,4,-11,22,0xffe792,.72)
    }
    s.ground(0,-18,w,36,0x968980)
    for(const side of both)for(const u of [25,37]){
      const a=u*side
      box(a,.46,-24,9.7,.76,11.87,granite)
      box(a,.92,-24,10,.16,12.22,limestone)
      box(a,1,-24,9.34,.07,11.56,0x3f3529)
      solid(a,-24,9.73,11.98,1.12)
      solid(a,-24,.55,.55,8)
    }
  }else{
    // A flight split by a broad landing under the portico.
    s.stairs(0,-5.97,55.6,22,.17,.375)
    box(0,1.88,-3,55.8,3.76,6.05,limestone)
    colonnade(s,10,49.95,3.72,-5.27,17.71,.944)
    for(let j=-4;j<=4;j++){
      const u=j*5.55
      s.doors(u,3.75,-.94,3.3,bronze)
      s.window(u,8.19,-.94,3.61,10.84,0,limestone,true)
      art('hearth',u,12.61,-1,3.23,8.59,1.37)
    }
    for(const sign of both){
      const u=sign*38
      s.stone(u,13.72,-3.61,19.97,27.3)
      for(const y of [1,6.31,21.92,25.37])box(u,y,-3.69,20.53,.45,1.12,carved)
      for(let i=-1;i<=1;i++){
        const a=u+5.45*i
        s.window(a,1.52,-3.73,3.48,4.31,0,granite,true)
        s.window(a,7.25,-3.88,3.67,13.61,0,limestone,true)
        art(i?'hearth':'twilight',a,12.95,-3.94,3.34,11.19,1.18)
        box(a,16,-4.38,3.97,.46,1.22,granite)
      }
      balustrade(s,u-9.47,u+9.47,-4.38,28.37)
      for(const x of [5.55,16.65,26.84]){
        const a=x*sign
        beam([a,4.68,-6.14],[a,1,-14.19],.116,brass)
        for(let j=0;j<6;j++)box(a,4.16-j*.726,-6.2-j*1.58,.079,1.01,.08,bronze)
      }
    }
  }
  for(const side of both)for(const [x,v] of [[26,-14],[14.6,-30]])stairLight(s,side*x,v)
}


function courthouse(s){
  const {w,d,near,far,box,art,lit,solid,glow,wall,drum,sign,ground}=s
  const brick=0x875140
  civicWings(s,21,.75)
  if(!near){
    box(0,16.1,4.1,23.1,32.22,16.22,brick)
    box(0,39.66,4.1,17.42,16.34,14.83,0x655557)
    for(const [y,W,h,color] of [[23,24,.67,bronze],[31,23,1.5,limestone],[47.8,19.4,1.31,limestone]]){
      box(0,y,4.12,W,h,17,color)
    }
    drum(0,48,4,10,13.3,copper,1.34,8)
    drum(0,60,4,1.32,7.8,brass,.19,8)
    drum(0,67.81,4,.51,.46,gold,.48,6,lit)
    if(far)return
    s.stone(0,15.67,-4.089,23.08,31.32,0xfff7e9,'kiln')
    for(const j of both){
      s.flank(j).stone(j*(4.1-d/2),16.08,(w-23.1)/2-.18,16.21,32.2,0xfff3de,'kiln')
    }
    solid(0,d/2,w,d,21)
    solid(0,-2.2,23.09,4.42,32)
    solid(0,-7.6,22.1,6.5,2)
    for(const j of both){
      s.stone(23.96*j,10,-.75,25,20,0xfff8f3,'kiln')
      box(23.96*j,21,-.67,25,1.6,2.14,limestone)
      for(const y of [3.6,15.61,19.86])box(23.96*j,y,-.94,24.83,.42,1.08,limestone)
      const frame=s.b.frame(s.site.x,s.site.z,j*s.site.rz,-j*s.site.rx)
      clockFace(frame,s.b.signs,s.body,j*(4.1-d/2),39.6,-8.71,12.86,1.15)
      glow(16*j,3,-9,26,0xffb98c,.76)
      glow(4*j,5,-12,17,warm,.83)
    }
    clockFace(s.f,s.b.signs,s.body,0,39.6,-3.315,12.86,1.26)
    box(0,13,-4.63,22.98,2.23,1.32,coal)
    sign(0,13,-5.32,22.74)
    ground(0,-12,w,24,0xaf9491)
  }else{
    s.stairs(0,-4.11,22,12,.177,.56)
    for(const j of both){
      for(let k=0;k<5;k++){
        const a=j*(14.6+k*4.77)
        s.window(a,4.2,-1.06,3.27,10.66,0,limestone,true)
        art(k%3?'twilight':'hearth',a,8.66,-1.12,3,8.64,1.23)
        s.window(a,.4,-1.06,2.83,2.64,0,granite)
        art('twilight',a,1.65,-1.12,2.62,2.12,.74)
        for(let i=0;i<3;i++)wall(a-1+i,17.6,-1.08,.67,2.45,0x432f29)
      }
      for(const x of [8.11,10.74]){
        box(x*j,16.4,-4.32,1,30,1,limestone)
        box(x*j,31.82,-4.32,1.65,1.18,1.65,granite)
      }
      for(let i=0;i<6;i++)box(6.75*j+i*.77*j,1.94,-4.44,.19,3.87,.34,granite)
      s.beam([9*j,3.18,-4.46],[9*j,1.07,-10.81],.13,brass)
      for(let i=0;i<6;i++)box(9*j,2.62-i*.412,-4.62-i*1.21,.087,1.08,.1,bronze)
    }
    for(let i=-1;i<=1;i++){
      const u=i*4.81
      s.window(u,2.2,-4.11,4.23,9.35,0,limestone,true)
      art('hearth',u,6.03,-4.18,3.93,6.41,1.18)
      s.doors(u,2.13,-4.41,3.72)
      s.window(u,14.92,-4.12,3.92,7.55,0,limestone)
      art('hearth',u,18.6,-4.18,3.62,6.99,.86)
    }
    for(let i=-2;i<=2;i++){
      s.window(i*2.62,24,-4.16,1.94,5.72,0,limestone,true)
      wall(i*2.62,26.41,-4.27,1.66,4.45,gold,lit)
    }
  }
  for(const a of both)stairLight(s,11*a,-11.21)
}

function library(s){
  const {w,d,near,far,level,box,wall,lit,art,solid,glow,ground}=s
  const marble=0xf1e1ce
  civicWings(s,19,2.3)
  if(!near){
    level(19,48,10,d-9,1)
    box(0,29.44,d/2,50,1.1,d-7,limestone)
    // North-light reading room
    for(let j=-2;j<=2;j++){
      const u=j*8.95
      box(u,31,d/2,7.86,2.88,d-12,slate)
      s.beam([u-4.47,32,28],[u+2.74,36.34,28],.36,copper,s.body,42)
      box(u+2.74,34.02,28,.34,4.21,41,ice,lit)
    }
    if(far)return
    solid(0,d/2,w,d,19)
    solid(0,-5,30,10,2.9)
    box(0,8.85,-.37,w,17.67,.87,granite)
    box(0,18.28,-.61,w+.9,.71,2.42,limestone)
    box(0,19.46,-2.88,34,2.68,6.77,limestone)
    box(0,19.47,-6.31,26.3,2.28,.17,iron)
    s.sign(0,19.47,-6.43,26.18)
    for(const a of both){
      box(a*26.44,10,-1,18.12,20,2.6,limestone)
      solid(a*26.44,-1,18.12,2.6,20)
      glow(a*19,4,-10,21,0xffdb98,.71)
    }
    glow(0,6,-7,24,gold,.94)
    ground(0,-11,w,22,0xb09b81)
    return
  }
  s.stone(0,9.51,-.84,37,18.67)
  colonnade(s,6,28.9,2.29,-4.61,15.98,.86,marble)
  s.stairs(0,-4.88,30,14,.165,.37)
  box(0,1.14,-2.44,30,2.3,4.93,limestone)
  for(let i=-2;i<=2;i++){
    const u=i*5.78
    s.window(u,3.14,-1.14,4.61,13.68,0,carved,true)
    art('hearth',u,8.62,-1.21,4.3,10.77,1.22)
    if(Math.abs(i)<2)s.doors(u,2.31,-1.43,3.6,bronze)
  }
  for(const dir of both){
    const u=dir*26.44
    s.stone(u,9.87,-2.45,18,19.64)
    s.window(u,4.74,-2.54,11.93,13.11,0,limestone,true)
    art('hearth',u,8.27,-2.62,11.56,6.73,1.19)
    for(let j=-2;j<=2;j++)box(u+j*2.05,8.24,-2.79,.19,7.16,.36,bronze)
    for(const y of [1.34,4.56,18.18,19.98])box(u,y,-2.54,18.6,.51,1.1,marble)
    balustrade(s,u-8.73,u+8.73,-2.7,20.17)
    art('seal',u,2.99,-2.42,5,2.48)
    wall(dir*16.26,11.48,-1.33,1.73,10.91,gold,lit,.93)
  }
}

export const municipal={hall,courthouse,library}
