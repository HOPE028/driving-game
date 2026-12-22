import {both,workshop,iron,slate,glass,coal} from './gotham-masonry.js'
import {hash} from './gotham-design.js'
import {chassis,container,containerHeight,hardware} from './gotham-freight.js'
import {axis,loadingGate,front,yardHalfWidth} from './gotham-terminal.js'
import {castPanels} from './gotham-viaduct.js'
import {poster} from './gotham-posters.js'
import {shadeEdge} from './gotham-finish.js'

const yellow=0xf6af3d,white=0xe3e5db,blue=0xb8dfff,steel=0x83909b,safety=0xdc5423
const concrete=0x999895,coral=0xf58332
const lineY=.037

// Recessed drains, seam lines, and a different aggregate on the loading
// aprons. The gaps between pads stay exactly on the surveyed joints.
function pad({f,b,near,site:{w,d,u,v}}){
  if(!near){
    const value=hash(u,v)%3
    f.strip(b.road,0,0,w,d,.018,[0xd0cbbe,0xccc9c5,0xd3cfc9][value])
    return
  }
  for(let i=0;i<5;i++)f.strip(b.relief,w*(i/5-.5),0,.049,d,.025,0x44454a)
  for(let i=0;i<4;i++)f.strip(b.relief,0,d*(i/4-.5),w,.048,.025,0x44454a)
  if(!b.ultra)return
  f.strip(b.relief,0,0,1.84,.59,.03,coal)
  for(let i=-8;i<=8;i++)f.strip(b.relief,i*.104,0,.046,.54,.033,slate)
}

function stacks({b,f,near,solid,site:{count,rows,tag}}){
  const w=count*12.41,d=rows*2.58
  if(!near){
    for(const s of both){
      f.strip(b.paint,0,s*(d/2+.62),w+1.25,.13,lineY,yellow)
      f.strip(b.paint,s*(w/2+.62),0,.13,d+1.27,lineY,yellow)
    }
    // A single strip anchors the narrow gaps at the feet of the boxes.
    f.strip(b.props,0,0,w,d,.034,0x141722)
    shadeEdge(b,f,0,d/2,w+5,-3,.051,.82)
  }
  const profile=[]
  for(let j=0;j<count;j++){
    const seed=hash(tag,j+41)
    const level=1+Math.min(3,((seed>>>13)%4)+Number(j>0&&j<count-1&&tag%3===1))
    profile.push(level)
  }
  for(let j=0;j<count;j++){
    const x=(j+.5-count/2)*12.41,h=profile[j]
    if(!near)solid(x,0,12.19,d-.12,h*containerHeight)
    for(let k=0;k<rows;k++){
      const z=2.58*(k+.5-rows/2),side=k===0?-1:k===rows-1?1:0
      for(let i=0;i<h;i++){
        const seed=hash(113*tag+k,j*19+i+1)
        const left=i>=(profile[j-1]??0),right=i>=(profile[j+1]??0)
        const y=.041+i*containerHeight
        // Keep long units on long units. The two twenty-foot positions
        // are paired from ground to roof, supporting all four corners.
        const pair=hash(71*tag+k,j)%4===1
        for(let part=0;part<=(pair?1:0);part++){
          const id=pair?8+((part?seed>>>8:seed>>>19)%10):(seed>>>16)%8
          const u=x+(pair?part?3.066:-3.066:0)
          // Check each outer face independently, including the short
          // units on either end of a paired tier.
          const a=left&&part===0,c=right&&(!pair||part===1)
          const ends=a&&c?true:a?-1:c?1:0
          if(near){
            if(i<2||b.ultra&&i===2){
              hardware(b,f,u,y,z,id,a?-1:c?1:0,side)
              if(a&&c)hardware(b,f,u,y,z,id,1,0)
            }
          }else{
            if(!side&&!ends&&i<h-1)continue
            container(b,f,u,y,z,id,i===h-1,ends,side||2)
          }
        }
      }
    }
    if(near)for(const s of both){
      f.strip(b.paint,x+6.13,s*(d/2+1.07),.106,1.08,.043,white)
      if(b.ultra)for(let i=0;i<3;i++){
        const t=x-4.4+i*.42,a=s*(d/2+1.3)
        b.paint.quad(f.at(t,lineY,a),f.at(t+.17,lineY,a),f.at(t+.47,lineY,a+s*.54),f.at(t+.3,lineY,a+s*.54),yellow)
      }
    }
  }
}

// Truck lanes are wide enough for both directions. Stop the longitudinal
// paint before each cross-aisle and protect the lines at the railway.
function lane({b,f,near,site:{s,v,exit}}){
  for(let j=-25;j<26;j+=2){
    const d=Math.abs(v)+j
    if(exit?d>=213:d>=168||d>41&&d%30>=14&&d%30<26)continue
    if(!near){
      for(const sign of both)f.strip(b.paint,sign*6.8,s*j,.134,2,lineY,white)
      if(j%4===-1||j%4===3)f.strip(b.paint,0,s*j,.18,1.98,lineY,yellow)
    }else if(b.ultra){
      for(const t of [-4.51,-2.41,2.41,4.51]){
        const creep=.27*Math.sin(.037*d+t)
        f.strip(b.road,t+creep,s*j,.33,1.99,.028,0xa5a29e)
      }
    }
  }
  if(near)return
  for(const sign of both){
    const u=3.4*sign,d=s*(Math.abs(v)===42?-8:0),p=(x,z)=>f.at(u+x,.042,d+sign*z)
    f.strip(b.paint,u,d,.29,3.54,lineY,white)
    b.paint.quad(p(-1,.84),p(1,.84),p(0,2.92),p(0,2.92),white)
  }
}

function fence({b,near,site:{w},box,solid,beam}){
  const n=Math.round(w/4.1)
  if(!near){
    solid(0,0,w,.31,2.1,0)
    box(0,.23,0,w,.44,.32,concrete)
    for(const h of [.52,2.06,2.36])box(0,h,0,w,.064,.071,steel)
    for(let i=0;i<n;i++)box(w*(i/n-.5),1.24,0,.088,2.46,.088,slate)
  }else{
    for(let i=0;i<n;i++){
      const a=w*(i/n-.5)
      for(let k=1;k<=6;k++)box(a+k*w/(7*n),1.29,0,.033,1.59,.032,iron)
      if(i%4===0)beam([a,.47,0],[a+w/n,2.03,0],.058,steel)
    }
  }
}

function gateNumber(i){
  const [a,c,A,C]=poster('gateNumbers'),x=(i-1)%4,t=1-Math.floor((i-1)/4)
  return [a+x*(A-a)/4,c+t*(C-c)/2,a+(x+1)*(A-a)/4,c+(t+1)*(C-c)/2]
}
function marker(s,u,y,v,size,i){
  s.f.wall(s.b.posters,u,y,v,size,.8*size,gateNumber(i),white,1.52)
}

function terminalPlate(s,u,y,v,w,h,line){
  const [a,c,A,C]=poster('terminal'),step=(C-c)/4
  s.f.wall(s.b.posters,u,y,v,w,h,[a,C-step*(line+.956),A,C-step*(line+.044)],white,1.4)
}

function gate(s){
  const {b,box,f,near,solid,glow,halo,lit,site:{number}}=s
  // The two weigh lanes use a low steel canopy and a raised scale
  // plate. Exit gates carry a taller, illuminated clearance frame.
  const weigh=number===2||number===5
  if(!near){
    if(weigh){
      box(0,7.42,6.87,19.3,.52,12.31,slate)
      for(const k of both){
        box(k*8.28,3.75,12.87,.43,7.5,.5,iron)
        solid(k*8.28,12.87,.46,.5,7.5)
        box(k*3.52,7.04,8.24,.33,.085,5,blue,lit)
        f.strip(b.props,k*3.49,6.73,4.32,11.4,.029,iron)
        for(const t of both)f.strip(b.props,k*3.49+t*1.52,6.73,.38,11,.036,steel)
      }
    }
    box(0,6.82,.89,20.5,1.67,3.9,iron)
    box(0,7.68,.89,20.69,.19,4.08,coral)
    terminalPlate(s,0,6.86,-1.087,9.87,1.38,0)
    const back=s.wing(0,0,20,0,Math.PI)
    marker(back,6.13,6.82,-2.894,1.85,8)
    marker(back,-6.13,6.82,-2.894,1.85,number)
    terminalPlate(back,0,6.86,-2.894,9.87,1.38,number===7?3:2)
    for(const k of both){
      solid(k*8.28,.92,1.06,3.85,6.4)
      box(k*8.28,.9,.92,1.06,1.78,3.85,concrete)
      box(k*8.28,3.77,.92,.61,4.86,2.23,weigh?slate:0x9f4928)
      marker(s,k*6.13,6.82,-1.09,1.85,number)
      box(k*3.4,5.95,.86,2.54,.086,.24,blue,lit)
      glow(k*3.4,5.86,1.3,14.8,blue,1.18)
      box(k*3.4,5.63,-1,.32,.55,.29,coal)
      box(k*3.4,5.61,-1.157,.174,.173,.014,k>0?0x6affbe:0xff4f2a,lit)
      halo(k*3.4,5.61,-1.18,.8,k>0?0x6affbe:0xff4f2a)
      f.strip(b.paint,k*3.47,-1.01,6.64,.32,.054,white)
    }
    // One inspection office outside the lane, behind the fence return.
    box(-12.02,1.66,4,5.42,3.32,6.81,0x667584)
    solid(-12.02,4,5.42,6.81,3.45)
    box(-12.02,3.36,4,5.95,.24,7.4,slate)
    box(-12.02,.19,4,5.51,.37,6.94,iron)
    for(const dir of both){
      const end=dir===1?s:back
      end.room(-11.3*dir,2.08,-3.45+4*dir,3.29,1.32,3,0xffd090,1.43)
      end.box(-13.71*dir,1.38,-3.46+4*dir,1.07,2.67,.09,iron)
      end.room(-13.71*dir,1.98,-3.53+4*dir,.85,1.22,5)
      marker(end,-13.71*dir,1.02,-3.54+4*dir,.52,number)
      end.box(-11.31*dir,3.19,-3.53+4*dir,2.11,.066,.19,0xffd68a,lit)
      end.glow(-11.2*dir,3.15,-3.73+4*dir,8.2,0xffc789,.63)
    }
    const side=s.wing(-12.02,4,7,0,Math.PI/2)
    for(let j=-1;j<=1;j++)side.room(j*1.81,2.09,-2.776,1.72,1.33,3+j,0xffde9c,1.46)
    box(-14.75,2.08,4,.08,1.38,5.36,glass)
    if(number===7){
      // Continue the marked apron all the way to the road surface.
      const {depth,half}=loadingGate
      f.strip(b.road,0,-depth/2,2*half,depth+.1,.017,0xaba9a2)
      for(const dir of both)f.strip(b.paint,dir*6.65,-depth/2,.15,depth+.1,lineY,white)
      f.strip(b.paint,0,-depth/2,.19,depth-.21,lineY,yellow)
    }else{
      const span=front-yardHalfWidth
      f.strip(b.road,0,-span/2,19.9,span+.17,.018,0xb4b2b3)
      for(const dir of both)f.strip(b.paint,dir*6.8,-span/2,.15,span,lineY,white)
    }
  }else{
    for(const k of both){
      for(const side of both)box(k*8.28+.311*side,3.85,.94,.053,4.32,2.3,slate)
      box(k*8.28,3.84,-.198,.262,4.39,.051,iron)
      if(weigh&&k>0)for(let i=0;i<6;i++)box(0,7.11,2.71+i*1.92,18.26,.178,.084,iron)
      for(let i=0;i<5;i++)box(8.28*k,.3+i*.316,.92,1.094,.182,3.87,i%2?coal:yellow)
      for(let i=0;i<5;i++)box(8.27*k,2.12+i*.81,.91,.681,.097,2.34,coral)
      for(let i=0;i<3;i++)box(-12.03+2.29*k,2.09,.51+i*3.4,.111,2.53,.132,iron)
      box(k*3.41,5.87,-.62,.056,.55,.057,slate)
    }
    for(let i=-9;i<=9;i++)box(i,5.94,-1.056,.58,.116,.11,i%2?yellow:coal)
    for(const z of [.47,7.53]){
      box(-11.31,1.39,z,3.48,.1,.26,iron)
      for(const x of [-11.91,-10.73])box(x,2.08,z,.058,1.44,.11,slate)
      box(-13.33,1.06,z,.08,.31,.16,steel)
    }
    for(const z of [1.34,3.2,5.1,6.74])box(-9.26,2.08,z,.14,1.34,.072,steel)
    box(-11.33,3.93,3,1.83,.91,1.22,0xa5aaae)
    for(let i=0;i<8;i++)box(-11.33,3.55+i*.098,2.36,1.68,.043,.07,iron)
  }
}

function crane(s){
  const {site:{shift},b,near,solid,box,lit,beam,wing,art,glow,halo}=s
  const cross=wing(0,0,24,0,Math.PI/2)
  for(const dir of both){
    const v=dir*9.8,x=dir*6.65
    if(!near){
      // The clear span includes a truck lane either side of a stack.
      for(const side of both){
        solid(side*6.65,v,1.57,1.84,18.6,0)
        box(side*6.65,9.84,v,1.11,16.82,1.17,safety)
        box(side*6.65,1.09,v,3.85,1.51,1.84,iron)
        box(side*6.65,1.91,v,3.37,.34,1.89,yellow)
        beam([side*6.65,12.2,v],[side*2.34,17.38,v],.41,coral,b.props,.53)
        box(side*6.65,20.26,v,.19,.22,.19,0xff5533,lit)
      }
      box(0,17.82,v,14.2,1.63,.89,safety)
      box(0,18.65,v,14.65,.2,1.41,iron)
      box(x,18.77,0,1.6,2.24,27.42,safety)
      box(x,19.95,0,1.84,.19,27.52,coral)
      box(x,17.73,0,1.92,.26,27.54,0xaa3919)
      cross.box(0,18.86,-x-dir*.83,8.37,1.82,.1,0x232e3d)
      const sign=dir>0?cross:wing(0,0,24,0,-Math.PI/2)
      terminalPlate(sign,0,18.88,-7.56,8.26,1.46,1)
      box(0,16.9,v,1.73,.22,.94,blue,lit)
      glow(0,16.8,v,27,blue,1.03)
      halo(0,16.7,v,3.2,blue,.75)
      // A steel spreader sits on four retractable hoist lines.
      for(const side of both)box(5.74*side,15.99,shift+dir*1.02,.064,5.39,.064,coal)
    }else{
      for(const side of both){
        for(const off of [-1.41,-.53,.53,1.41]){
          box(side*6.65+off,.49,v,.72,.92,1.72,coal)
          box(side*6.65+off,.51,v,.38,.33,1.84,steel)
        }
        for(let i=0;i<11;i++)box(side*6.65,2.43+i*1.45,v,1.25,.09,1.31,coral)
        for(let i=0;i<3;i++)box(side*6.65,2.65+i*.77,v,1.17,.32,1.25,yellow)
      }
      for(let j=-6;j<=6;j++){
        cross.box(j*2,18.8,-x,.122,2.12,1.77,coral)
        if(b.ultra)cross.box(j*2,20.52,-x,.087,1.1,.095,steel)
      }
      cross.box(0,21.05,-x,24,.091,.12,yellow)
      for(let j=-6;j<=6;j++)box(j,19.14,v,.056,1,.07,steel)
      box(0,19.63,v,13,.064,.073,yellow)
    }
  }
  if(!near){
    box(0,19.27,shift,13.6,.98,3.12,slate)
    box(0,20.23,shift,6.54,1.24,2.9,0xd3cabc)
    box(0,13.28,shift,12.4,.64,2.38,yellow)
    box(-5.05,15.98,shift,2.24,2.47,2.64,coral)
    box(-5.05,16.04,shift,2.35,1.42,2.76,glass)
    art('freight',0,17.88,-10.263,4.43,1.51,1.36)
  }else{
    for(let t=-1;t<=1;t++)box(-5.05+t*.91,16.04,shift-1.41,.093,1.53,.074,iron)
    for(let j=0;j<16;j++)box(j*.76-5.7,13.29,shift,.32,.68,2.46,coal)
    for(const dx of [-.32,.32])box(6.65+dx,9.91,-10.57,.052,15.68,.06,steel)
    for(let i=0;i<39;i++)box(6.65,2.39+i*.395,-10.57,.711,.043,.06,steel)
  }
}

function flood({box,drum,near,halo,glow,lit,solid,site:{s}}){
  if(!near){
    solid(0,0,.89,.89,21,0)
    drum(0,0,0,.6,1.26,concrete,.49)
    drum(0,1,0,.294,19.4,steel,.128)
    box(0,19.6,0,4.86,.4,1.12,iron)
    for(const v of both){
      for(let i=-1;i<=1;i++){
        box(i*1.61,19.41,.7*v,1.41,.58,.66,slate)
        box(i*1.61,19.31,.7*v,1.29,.32,.71,0xdcf0ff,lit)
        box(i*1.61,19.096,.7*v,1.33,.072,.62,blue,lit)
      }
      halo(0,19,.84*v,5.4,blue,.71)
      glow(4,19,13*v,38,v===s?0xffe4bf:blue,1.07)
    }
  }else{
    for(let i=0;i<4;i++)drum(0,.19+i*.259,0,.61-i*.023,.1,i%2?coal:yellow,.6-i*.023)
    box(0,1.72,.35,.67,.93,.47,iron)
    box(0,1.72,.59,.56,.81,.04,steel)
    for(const v of both)box(0,19.83,.53*v,4.94,.08,.084,steel)
  }
}

function crossing({box,beam,solid,near,f,b,lit,halo,glow}){
  const red=0xf32e19
  if(!near){
    f.strip(b.paint,0,-3.17,14.43,.28,.048,white)
    for(const x of [-7.44,7.44]){
      box(x,1.96,0,.141,3.92,.135,steel)
      box(x,.4,0,.576,.81,.52,concrete)
      solid(x,0,.59,.54,3.95)
      for(const sign of both){
        beam([x-1.06,3.75-sign*.57,.01*sign],[x+1.06,3.75+sign*.57,.01*sign],.229,white)
        const center=x+.346*sign
        const point=(i,r,depth)=>f.at(center+r*Math.cos(i*Math.PI/8),2.56+r*Math.sin(i*Math.PI/8),depth)
        for(let i=0;i<16;i++){
          // Black sunshield around a round lens and a recessed red rim.
          const a=point(i,.29,-.127),c=point(i+1,.29,-.127)
          b.props.quad(a,c,point(i+1,.29,.093),point(i,.29,.093),iron)
          b.props.quad(a,c,point(i+1,.182,-.155),point(i,.182,-.155),coal)
          if(i%2===0){
            lit.quad(point(i,.182,-.155),point(i+1,.182,-.155),point(i+2,.182,-.155),point(i,0,-.174),red)
            b.props.quad(point(i,.29,.093),point(i+1,.29,.093),point(i+2,.29,.093),point(i,0,.104),slate)
          }
        }
        halo(center,2.56,-.19,.84,red,.83)
      }
      box(x-Math.sign(x)*3.48,1.01,0,6.91,.179,.123,white)
      solid(x-Math.sign(x)*3.48,0,6.91,.139,1.12,0)
      glow(x,2.34,-2.43,6.94,0xf16c4d,.48)
    }
  }else for(const sign of both){
    for(let i=0;i<8;i++)box(sign*(.85+i*.844),1.01,0,.46,.188,.14,red)
    for(const k of both){
      for(let i=0;i<8;i++){
        const rim=(i,z)=>f.at(sign*7.44+k*.346+.217*Math.cos(i*Math.PI/8),2.56+.217*Math.sin(i*Math.PI/8),z)
        b.relief.quad(rim(i,-.142),rim(i+1,-.142),rim(i+1,-.363),rim(i,-.363),iron)
      }
      for(let j=0;j<4;j++)beam([sign*7.44+j*.45-.78,3.7+k*(j*.45-.78)*.537,-.158],
        [sign*7.44+j*.45-.59,3.7+k*(j*.45-.59)*.537,-.158],.154,red)
    }
  }
}

function rail({b,f,near,site:{w,u}}){
  if(!near){
    f.strip(b.road,0,0,w,3.87,.029,0x756c65)
    for(const side of both){
      f.box(0,.1,side*.835,w,.13,.129,iron)
      f.box(0,.159,side*.835,w,.042,.183,0xc5c6c5)
    }
    if(u<0||u>320){
      const side=u<0?-1:1
      f.box(side*(w/2-2.2),.85,0,.64,1.61,2.64,safety)
      f.box(side*(w/2-2.2),1.13,0,.67,.25,2.64,white)
      const [x,,z]=f.at(side*(w/2-2.2),0,0)
      b.solid(x,z,.65,2.64,1.66,Math.atan2(-axis.rz,axis.rx))
    }
  }else{
    const n=Math.round(w/.89)
    for(let i=0;i<n;i++){
      const x=(i+.5)*w/n-w/2
      f.strip(b.relief,x,0,.29,2.68,.057,i%3?0x685649:0x544b41)
      if(b.ultra)for(const side of both)f.strip(b.relief,x,side*.835,.19,.38,.061,steel)
    }
  }
}

function wagon({b,f,near,site:{id,dir},solid,box,lit,halo}){
  if(near){
    if(!id||!b.cargo||!b.ultra)return
    const outer=id===2?1.558:id===12?2.449:id===13?2.542:3.247
    // The small bogie drums are centred on the source wheels.
    for(const end of both)for(const s of both){
      box(end*(outer-.489),.71,s*.986,1.54,.154,.19,iron)
      for(const x of [outer,outer-.978]){
        box(x*end,.659,s*1.09,.292,.292,.124,slate)
        box(x*end,.659,s*1.16,.137,.137,.091,steel)
      }
    }
    return
  }
  const {w,d,h}=chassis(b,f,id,0,.176,0,dir)
  solid(0,0,w,d,h+.18)
  f.strip(b.props,0,0,w,d+.22,.035,coal)
  shadeEdge(b,f,0,d/2,w+1,-1.43,.078,.88)
  box(dir*(w/2+.12),.94,0,.49,.323,.34,iron)
  if(id===0){
    for(const side of both){
      box(0,2.3,side*d*.495,4.31,.12,.052,yellow)
      box(-dir*w*.498,1.5,side,.081,.23,.191,0xe4533a,lit)
      halo(-dir*w*.504,1.5,side,.92,0xf95b46,.52)
    }
  }
}

function warehouse({near,box,solid,site:{i},wing,lit,beam}){
  if(!near){
    box(0,6.24,0,69,12.48,42,i?0x434958:0x634942)
    solid(0,0,69,42,14.4)
    box(0,12.41,0,70,.61,43,slate)
    for(let j=0;j<5;j++)box(j*13-26,13.4,0,7.53,1.63,36,0x404d5b)
  }
  for(let j=0;j<4;j++){
    const end=j%2,n=end?5:8,v=end?34.5:21
    const {box,art,glow,stone}=wing(0,0,0,0,j*Math.PI/2)
    const pitch=end?8.32:8.54
    for(let k=0;k<n;k++){
      const x=pitch*(k+.5-n/2)
      if(!near){
        art('terminalGlass',x,9.5,-v-.06,7.72,3.72,k%3?.84:.45)
        box(x-pitch/2,6.28,-v-.21,.44,12.45,.49,concrete)
        if(end){
          stone(x,3.3,-v-.04,8.12,6.5,0x74655b)
          continue
        }
        box(x,3.16,-v-.185,5.74,6.28,.41,iron)
        art('loading',x,3.11,-v-.412,5.15,5.67)
        box(x,6.42,-v-1.32,7.62,.28,2.73,slate)
        box(x,6.22,-v-1.36,2.27,.074,.28,0xffe2af,lit)
        glow(x,6,-v-3.3,12.8,0xffd09a,.77)
      }else{
        for(const dx of both){
          box(x+dx*3.74,9.54,-v-.15,.17,3.87,.24,iron)
          if(!end){
            box(x+dx*2.68,.79,-v-.64,.25,1.62,.24,yellow)
            box(x+dx*2.68,1.14,-v-.64,.27,.29,.26,coal)
          }
        }
        box(x,7.55,-v-.3,7.84,.21,.66,steel)
      }
    }
  }
  if(!near)return
  for(let j=0;j<5;j++)for(const s of both){
    const x=j*13-26
    beam([x-3.76,14.2,s*18],[x+3.76,14.2,s*18],.17,steel)
    box(x,13.56,s*18,7.32,.71,.086,glass)
  }
}

function salvage({b,f,solid,near,box,lit,glow,art,site:{i}}){
  if(!near){
    // A repair shed, impound row and an open manoeuvring court.
    box(0,4.26,-16,48,8.52,15,0x564a46)
    solid(0,-16,48,15,8.6)
    box(0,8.63,-16,49,.38,17,slate)
    for(let j=-2;j<=2;j++){
      f.wall(b.posters,j*9,3.02,-8.46,-6.5,5.81,poster('loading'))
      box(j*9,6.74,-8.34,2.14,.062,.36,blue,lit)
      glow(j*9,6,-5,16,blue,.79)
    }
    for(let j=-2;j<=2;j++){
      const x=j*9.72,z=9+(j%2)*1.73
      const {w,d,h}=chassis(b,f,14+((j+i+2)%2),x,.042,z,j<0?-1:1)
      solid(x,z,w,d,h)
      f.strip(b.props,x,z,w,d,.028,0x171922)
    }
  }else{
    for(let j=-2;j<=2;j++){
      box(j*9+3.53,3.01,-8.37,.31,6,.36,iron)
      box(j*9-3.53,3.01,-8.37,.31,6,.36,iron)
    }
    art('freight',0,7.6,-23.56,7.43,1.48)
  }
}

// The south apron terminates in two different industrial silhouettes.
// Reuse the viaduct's salt-streaked concrete and station numbering.
// Wrap each panel around the actual shell and leave the hidden caps out.
function jacket({at,b},x,z,r,y,h,tint,n,id){
  const point=(a,k,t)=>at(x+(r+k)*Math.sin(a),t,z-(r+k)*Math.cos(a))
  function wrap(mat,start,end,offset,base,height,uv,colour){
    const [u,v,U,V]=uv,du=(U-u)/(end-start)
    for(let j=start;j<end;j++){
      const a=j*2*Math.PI/n,c=(j+1)*2*Math.PI/n,l=u+du*(j-start)
      mat.quad(point(a,offset,base),point(c,offset,base),point(c,offset,base+height),
        point(a,offset,base+height),colour,[l,v,l+du,V],.7+.27*Math.cos(a+.7))
    }
  }
  const count=n/4
  for(let k=0;k<4;k++){
    wrap(b.metal,k*count,(k+1)*count,0,y,h,castPanels[(id+k)%2],tint)
  }
  if(id){
    const m=r>6?1:2,size=4*Math.PI*r*m/n
    wrap(b.posters,-m,m,.046,y+h*(r>6?.43:.67),.8*size,gateNumber(id),0xf4e3c6)
  }
}

// Manifold pipes, a grated access gallery and safety rails follow the
// seaward row. No supports in the clearance envelope of the through lane.
function gallery({box,beam,near,glow,lit,halo},grain){
  const v=grain?-18.22:-21.51
  const y=grain?8.91:5.48
  if(!near){
    box(0,y,v,60.3,.32,1.63,iron)
    for(const x of [-25,-15,-5,5,15,25]){
      box(x,y-1.14,v,.14,1.62,.16,slate)
      box(x,y-1.96,v-.29,.83,.24,.86,iron)
      box(x,y-2.1,v-.32,.73,.07,.77,grain?blue:0xffcf76,lit)
      glow(x,y-2.09,v-.74,12.32,grain?blue:0xffb558,.76)
      halo(x,y-2.13,v-.71,1.16,grain?blue:0xffcf76,.55)
    }
    for(const dir of both){
      box(0,y+dir*.52-.16,v+.02,60.42,.24,.46,dir<0?steel:0x90462c)
    }
    return
  }
  for(let j=0;j<=30;j++){
    const x=2*j-30
    box(x,y+.56,v-.76,.067,1.35,.066,coral)
    if(!(j%2)){
      box(x,y-.34,v+.76,.12,.19,3.06,steel)
      beam([x-.96,y-1.47,v-.31],[x,y-.39,v-.31],.093,slate)
      beam([x,y-.39,v-.31],[x+.96,y-1.47,v-.31],.093,slate)
    }
  }
  for(const h of [.61,1.19])box(0,y+h,v-.76,60.17,.08,.07,yellow)
  for(const x of [-28,28]){
    for(const side of both)box(x+side*.39,y/2+.52,v-.92,.081,y+1.1,.08,iron)
    for(let j=.37;j<y+.5;j+=.38)box(x,j,v-.95,.81,.067,.09,steel)
    box(x+1.62,y/2,v+.13,.26,y,.26,0x91391b)
    for(let j=.72;j<y;j+=1.94)box(x+1.62,j,v+.13,.39,.2,.39,slate)
  }
}

// Tall silos behind the gantries double as wayfinding from the bridge.
function works(s){
  const {site:{i},near,solid,box,drum,glow,halo,lit,wing}=s
  const cross=wing(0,0,32,0,Math.PI/2)
  gallery(s,i===2)
  if(i===1){
    for(const x of [-22,0,22])for(const z of [-12,12]){
      const h=14+(22-x)/11+(z<0?2:0)
      if(!near){
        drum(x,0,z,9.63,.95,concrete)
        jacket(s,x,z,9.15,.94,h,0xbababe,32,z<0?2+x/22:0)
        drum(x,h+.94,z,9.3,1.24,slate,1.04,32)
        drum(x,h+2.18,z,1.13,.38,iron)
        solid(x,z,17.31,17.31,h+2)
        for(const y of [h-.26,h-1.53])drum(x,y,z,9.18,.4,0x81342a,9.18,32)
        if(z<0)continue
        box(x,h+2.51,z,.22,.23,.22,0xff5031,lit)
        halo(x,h+2.57,z,1.41,0xe94824,.77)
        glow(x,3,z+9.52,17.32,0xffc689,.73)
      }else{
        for(let j=0;j<8;j++)drum(x,1.61+j*1.47,z,9.192,.066,iron,9.192,32)
        for(const dir of both)box(x+dir*.4,h*.5+.52,z+9.37,.058,h+1.61,.082,iron)
        for(let j=0;j<h*2.5;j++)box(x,.68+j*.4,z+9.36,.84,.05,.078,steel)
      }
    }
  }else{
    for(let j=0;j<6;j++){
      const x=(j-2.5)*10.13
      if(!near){
        for(const z of [-13,0]){
          jacket(s,x,z,4.83,.03,24.2,0xbabcbf,24,z<0?j+1:0)
          drum(x,24.22,z,4.88,1.33,slate,1.82,24)
          drum(x,23.67,z,4.86,.41,safety,4.86,24)
        }
        if(j<5)box(x+4.92,13,-6.5,1.34,22,10.6,0x696a67)
        glow(x,4,6.6,13.68,blue,.87)
        box(x,3.37,4.76,.94,.49,.42,iron)
        box(x,3.12,4.76,.86,.12,.38,blue,lit)
      }else{
        for(let k=0;k<6;k++){
          const a=k*Math.PI/5
          box(x+4.81*Math.cos(a),12,4.81*Math.sin(a),.12,23.42,.12,0x77756a)
        }
        for(const z of [-13,0]){
          for(const y of [1.86,4.82,14.09,22.73])drum(x,y,z,4.86,.24,steel,4.86,24)
        }
        cross.beam([-12.6,25.26,-x],[.73,25.26,-x],.36,steel)
        cross.beam([-12.6,25.3,-x],[.73,26.48,-x],.23,steel)
      }
    }
    if(!near){
      solid(0,-6.5,60.1,22.41,25.4)
      box(0,26.54,-1.77,60.51,1.81,3.43,0x485564)
      box(-22.54,19,-6.5,8,16.62,14.36,iron)
      box(-22.54,32,-6.5,8.6,10.17,14.94,0x555b66)
      box(-22.54,37.14,-6.5,9.08,.34,15.28,slate)
      box(-20.71,37.51,-5,.29,.37,.24,0xf44525,lit)
      halo(-20.71,37.61,-5,2,0xf46132,.89)
      s.art('terminalGlass',-22.54,34.41,-14.033,7.91,2.38,1.48)
      s.art('freight',-22.54,30.15,-14.033,6.33,3.2,1.12)
      cross.art('terminalGlass',-6.5,34.41,18.17,13.99,2.38,1.5)
      wing(0,0,32,0,-Math.PI/2).art('terminalGlass',6.5,34.41,-26.9,13.99,2.38,1.5)
      for(const y of [32.92,35.97])box(-22.54,y,-6.5,9.03,.26,15.48,iron)
      for(const j of [-1,1])box(-22.54+3.98*j,32,-14.04,.13,9.87,.12,steel)
      const face=wing(0,0,32,0,Math.PI)
      face.art('terminalGlass',22.54,34.47,-1.02,8.26,1.56,1.17)
      face.art('freight',22.54,30.14,-1.02,6.29,3.26)
    }
  }
  for(const x of [-31.8,31.8]){
    if(!near){
      solid(x,-17,2.48,2.5,12.41)
      box(x,6.2,-17,1.68,12.4,1.72,slate)
      box(x,1.12,-17,2.48,2.19,2.5,concrete)
    }
  }
  if(!near)return
  for(const x of [-31.8,31.8])for(let k=0;k<4;k++){
    box(x,3.2+1.23*k,-17,1.88,.19,1.93,yellow)
  }
}

const parts={works,crossing,pad,stacks,lane,gate,crane,flood,fence,rail,wagon,warehouse,salvage}
export function terminalArt(b,site,near){
  const direction=site.type==='gate'?site.s:1
  const rx=site.across?axis.rz:axis.rx*direction,rz=site.across?-axis.rx:axis.rz*direction
  const s=workshop(b,{...site,rx,rz,depth:0,width:site.w??0},near?'detail':'main',b.max)
  parts[site.type](s)
}
