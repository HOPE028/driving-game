import {panel} from './gotham-art.js'
import {balustrade,carpetStair,doorBank,lantern,hallSign,runner,soffit} from './gotham-portals.js'
import {tau,iron,slate,coal,brass,bronze,limestone,ice,gold,both} from './gotham-masonry.js'

const pink=0xff438b,cyan=0x3de5ff

// A curved media wall uses one interval of the shared theatre atlas.
// Keep fractional UVs continuous across each segment of the arc.
function ribbon(s,u,y,v,r,h,arc,id,row=0){
  const n=s.max?26:14
  for(let j=0;j<n;j++){
    const p=(i,t)=>{
      const a=arc*(i/n-.5)
      return s.at(u+Math.sin(a)*r,y+h*t,v-r*Math.cos(a))
    }
    const ticker=id===12,count=ticker?2:1
    const uv=panel(id,count/n,ticker?.229:1,j*count/n,ticker?.01+row*.25:0)
    s.b.signs.quad(p(j,0),p(j+1,0),p(j+1,1),p(j,1),0xffffff,uv,ticker?1.76:1.31)
  }
}

const seatRow=i=>-5.2-i*3.94

// These details sit on the existing kiosk, stepped seating and the two
// door banks. Never put a new solid in the sight line down Third Avenue.
function marquee(s){
  const {b,lit,box,wall,at,body,f}=s
  // The curved cabinets have an actual soffit under the news ribbon.
  for(let j=0;j<40;j++){
    const a=(j/40-.5)*2.35,t=((j+1)/40-.5)*2.35
    const point=(a,r,h)=>at(r*Math.sin(a),h,6-r*Math.cos(a))
    body.quad(point(a,12.31,4.93),point(t,12.31,4.93),point(t,12.31,5.01),point(a,12.31,5.01),slate)
    body.quad(point(a,12.31,4.93),point(a,7.31,4.93),point(t,7.31,4.93),point(t,12.31,4.93),coal)
    for(const r of [11.68,10.38,9.1]){
      if(r*Math.cos(a)<6.22)continue
      const p=(x,y)=>point(.5*(a+t)+x,r+y,4.894)
      lit.quad(p(-.009,-.09),p(.009,-.09),p(.009,.09),p(-.009,.09),0xffda97,undefined,2.12)
    }
  }
  // Backlit red glass risers, joint covers and stainless steel nosings.
  for(let i=0;i<15;i++){
    const y=2.82-i*.18,v=-.87-i*.5
    box(0,y+.006,v-.21,16.56,.023,.059,slate)
    for(let j=-4;j<=4;j++){
      wall(j*1.91,y-.111,v-.29,.023,.146,coal)
    }
  }
  for(const side of both){
    const x=20.65*side,color=side<0?pink:cyan
    box(x,4.31,-1.82,17.8,.68,3.31,iron)
    box(x,4.64,-1.82,17.94,.089,3.43,slate)
    wall(x,4.54,-3.5,17.68,.102,color,lit,1.48)
    for(let j=0;j<47;j++){
      const u=x+(j-23)*.367
      wall(u,4.18,-3.51,.134,.13,0xffd694,lit,2.24)
      if(j%6===2)box(u,3.96,-2.36,.20,.065,1.68,ice,lit)
    }
    for(const k of [-1,1]){
      const u=x+k*8.52
      for(let j=0;j<5;j++){
        const y=7.52+j*6.54
        box(u,y,-.92,.22,6.47,.49,bronze)
        wall(u,y,-1.19,.11,6.22,color,lit,1.67)
      }
    }
    // Narrow blades in the gaps beside the ticket hall.
    const u=side*10.08
    box(u,2.43,-.49,3.37,4.8,.99,iron)
    f.wall(b.signs,u,2.46,-1.07,2.96,4.29,panel(side>0?6:5),0xffffff,1.06)
    for(let j=0;j<4;j++)for(const dir of both){
      const u=side*(13.89+j*4.25)+1.81*dir
      wall(u,2,-1.326,.069,3.65,color,lit,.75)
    }
    box(x,22.2,-1,17,.38,.34,iron)
    wall(x,22.2,-1.23,16.86,.047,color,lit,1.37)
  }
}

function square(s){
  const {w,d,far,near,body,lit,at,level,box,wall,ground,drum,glow,f,b}=s
  if(!near){
    level(0,w,39,d,5)
    level(39,42,65,34,3,0xc3edff)
    level(104,33,28,27,4,0xb7c2ff)
    box(0,133,d*.5,35,2.33,28,iron)
    for(const u of [-15,-12,12,15]){
      box(u,87,10,.38,93,.32,cyan,lit)
    }
    box(0,148,d*.5,1.26,32,1.26,slate)
    drum(0,157,d*.5,3.7,3.57,pink,2.7,12,lit)
    if(far)return
    s.solid(0,d*.5,w,d,39)
    s.solid(0,-4.14,16.56,8.29,2.82)
    for(const side of both){
      for(let i=0;i<4;i++)s.solid(side*26,seatRow(i),1.44,3.5,.68)
      for(let i=0;i<6;i++)s.solid(side*(11.96+i*2.86),-20,.28,.28,1.1)
    }
    // Curved ticker and wraparound screens continue around both corners.
    drum(0,5,6,12,46,iron,12,28)
    for(const [y,h,id,row] of [[5.21,2.8,12,0],[8.44,15.72,4],[24.59,2.32,12,3],[27.31,23,1]]){
      ribbon(s,0,y,6,12.16,h,2.35,id,row)
      drum(0,y-.2,6,12.19,.1,id===12?cyan:pink,12.19,28,lit)
    }
    for(const side of both){
      const u=side*20.75,color=side<0?pink:cyan
      box(u,20.6,-.36,17.92,35.44,.89,coal)
      for(const [y,h,id] of [[12.7,18.61,side<0?3:2],[30.15,15.08,side<0?0:7]]){
        f.wall(b.signs,u,y,-.85,17.31,h,panel(id),0xffffff,1.34)
      }
      const sign=b.frame(...sideFrame(s,side))
      sign.wall(b.signs,0,18,-w/2-.22,36,26,panel(b.ultra?(side>0?5:6):(side>0?0:1)),0xffffff,1.4)
      sign.wall(b.signs,0,3.91,-w/2-.24,37,2.02,panel(12,1.8,.235,0,.507),0xffffff,1.4)
      for(let i=-1;i<=1;i++)s.wash(u+i*5,4,-1.2,6,color,.41)
      glow(u,4,-7,32,color,.87)
      glow(u,8,-19,24,side>0?0xff8584:0x6cbaff,.71)
      if(!b.ultra)for(const n of [12.32,29.42])wall(side*n,20.4,-.99,.23,35,color,lit,1.6)
    }
    if(b.ultra){
      for(const side of both)glow(side*19,3,-4,18,0xffbc72,.69)
      for(const x of [-4,4])glow(x,2,-8.9,13,0xff2948,.72)
    }
    glow(0,5,-13,28,0xaf74ff,.91)
    ground(0,-11,60,22,0x8a888b)
    return
  }
  for(let i=0;i<15;i++){
    const y=2.82-i*.18,v=-.87-i*.5
    box(0,y/2,v,16.56,y,.52,0x812341)
    wall(0,y-.11,v-.27,16.55,.088,0xff395c,lit,1.22)
  }
  if(b.ultra)marquee(s)
  s.sign(0,4.02,-.42,16.31)
  for(const u of [-8.22,0,8.22]){
    s.beam([u,3.92,-.8],[u,1.22,-8.21],.096,brass)
    for(let i=0;i<8;i++)box(u,3.36-i*.36,-1-i,.065,1.06,.065,iron)
  }
  for(const side of both){
    for(let i=0;i<4;i++)s.doors(side*(13.89+i*4.25),.07,-1,3.61,slate,ice)
    for(let i=0;i<4;i++){
      const v=seatRow(i)
      box(side*26,.31,v,1.42,.54,3.47,slate)
      box(side*26,.62,v,1.47,.13,3.5,bronze)
      wall(side*26,.36,v-1.74,.79,.041,ice,lit)
    }
    for(let i=0;i<6;i++){
      const a=side*(11.96+i*2.86)
      s.drum(a,.06,-20,.14,1.04,iron)
      s.drum(a,.89,-20,.153,.084,ice,.153,8,lit)
    }
    for(let j=0;j<6;j++){
      const u=side*(10.67+j*1.16)
      body.quad(at(u,.09,-9),at(u+.62,.09,-9),at(u+.62,.09,-19),at(u,.09,-19),0x9b928b)
    }
  }
}

function sideFrame(s,side){
  const {x,z,rx,rz}=s.site
  return [x,z,side*rz,-side*rx]
}

// A brass box office under the existing marquee. The cashier window
// is flat across the front facet and follows the counter around the sides.
function boxOffice(s){
  const {box,drum,lit,wall,at,b}=s
  const claret=0x621524,z=-4.84,n=16
  drum(0,.068,z,1.54,1.21,claret)
  drum(0,1.272,z,1.49,1.66,0x191525)
  drum(0,2.908,z,1.66,.779,claret)
  for(const [h,r,t,color] of [[.08,1.578,.149,bronze],[.283,1.566,.047,brass],
    [1.13,1.572,.046,brass],[1.254,1.677,.104,bronze],[2.769,1.559,.09,brass],
    [2.929,1.694,.107,bronze],[3.614,1.724,.131,bronze],[3.744,1.797,.076,brass]]){
    drum(0,h,z,r,t,color)
  }
  for(const h of [2.897,3.538])drum(0,h,z,1.681,.062,gold,1.681,n,lit)
  for(let i=0;i<n;i++){
    const a=(i+.5)*tau/n,t=a-tau/n
    const p=(j,r,h)=>at(Math.sin(j)*r,h,z-Math.cos(j)*r)
    const u=1.554*Math.sin(a),v=z-1.554*Math.cos(a)
    box(u,.679,v,.067,.91,.068,brass)
    box(u,2.029,v,.079,1.467,.081,brass)
    box(u+.13*Math.sin(a),3.27,v-.13*Math.cos(a),.111,.194,.098,gold,lit)
    const pane=(r,y,Y,color,mat,power)=>mat.quad(p(t,r,y),p(a,r,y),p(a,r,Y),p(t,r,Y),color,undefined,power)
    pane(1.546,1.33,2.72,i%4?0x784644:0xbd8c52,lit,.84)
    if(b.panes)pane(1.581,1.32,2.77,0xabc2df,b.panes,1)
    pane(1.584,2.574,2.619,gold,lit,.85)
  }
  hallSign(s,'BOX OFFICE',0,3.291,-6.526,2.4,.493)
  s.arch(0,1.622,-6.414,.256,.294,.064,brass)
  wall(0,1.349,-6.557,1.093,.078,slate)
  for(let i=0;i<3;i++)box(0,1.451+i*.083,-6.457,.46,.044,.053,bronze)
  for(const side of both){
    wall(side*.818,2.066,-6.216,.431,.565,iron)
    for(let i=0;i<4;i++)wall(side*.818,1.938+i*.092,-6.247,.31,.023,gold,lit)
  }
}

function openingNight(s){
  const {box,wall,lit}=s
  boxOffice(s)
  soffit(s,24.83,4.673,-8.38,-.52,coal,gold,20)
  for(const side of both){
    const u=side*6.84
    // The ticket booth obscures the centre of a single wide lobby.
    doorBank(s,u,.072,-.46,3,3.329,'foyer',side<0?6:285,221)
    runner(s,u,-.502,-12.18,7.86,0x941224,brass,.103)
    for(const x of [1.223,12.179]){
      const p=side*x
      box(p,2.21,-.531,.993,4.61,.48,bronze)
      box(p,2.24,-.79,.804,4.19,.148,coal)
      lantern(s,p,2.41,-1.098,.974)
    }
    for(let j=-3;j<=3;j++){
      const x=side*15.34+j*.54,H=3.88-Math.abs(j)*.45
      wall(x,H*.5+.178,-2.766,.069,H,gold,lit,.84)
    }
    box(side*15.34,.29,-2.571,4.54,.37,.513,bronze)
    for(const dir of both){
      box(side*19.95+dir*1.804,2.66,-.397,.105,4.761,.326,brass)
      box(side*19.95,2.66+dir*2.333,-.392,3.67,.12,.308,brass)
    }
    for(const x of [1.527,11.365]){
      box(side*x,4.564,-4.37,.267,.13,6.09,bronze)
      for(let i=0;i<13;i++)s.ground(side*x,-1.591-i*.46,.151,.154,0xffcb87,4.479,lit)
    }
    // Ribbed caps break the outline of the pair of vertical signs.
    for(let j=-2;j<=2;j++){
      const p=side*15.34+j*.653,H=4.1-Math.abs(j)*1.143
      box(p,21.587+H/2,-2.535,.389,H,.52,bronze)
      wall(p,21.587+H/2,-2.826,.104,H-.193,gold,lit,.94)
    }
    for(const j of both){
      const p=side*15.34+j*2.182
      box(p,13.173,-2.619,.137,16.51,.254,brass)
      wall(p,13.173,-2.799,.061,16.263,0xff5063,lit,1.26)
    }
  }
  for(let i=-3;i<=3;i++){
    const x=i*4
    box(x,16.84,-.616,.411,10.645,.572,bronze)
    box(x,16.912,-.947,.191,10.122,.131,brass)
    wall(x,17.124,-1.046,.071,9.631,0xf19d62,lit,.64)
  }
}

function orpheum(s){
  const {b,w,d,far,near,level,box,wall,lit,f,glow,doors,ground}=s
  const red=0xf13752
  if(!near){
    level(0,w,24,d,0,0xffc999)
    level(24,31,9,28,1)
    box(0,35,25,19,4,18,slate)
    if(far)return
    s.solid(0,d*.5,w,d,24)
    s.solid(0,-4.84,2.98,2.98,3.65)
    box(0,6.44,-4.14,25,3.15,8.6,iron)
    f.wall(b.signs,0,6.5,-8.48,11.68,2.86,panel(9,1,.288,0,.343),0xffffff,1.18)
    for(const j of both){
      f.wall(b.signs,j*9.03,6.5,-8.48,6,2.86,panel(9),0xffffff,1.07)
      box(j*5.98,6.43,-8.54,.15,2.97,.16,brass)
    }
    box(0,2.41,-.07,24,4.82,.37,0x301f28)
    for(const side of both){
      const u=side*15.34
      box(u,11.9,-1.2,4.61,23.81,2.73,0x755639)
      for(let j=0;j<4;j++)box(u,23+j,-.78,5.17-j*.91,1.01,3.54,brass)
      f.wall(b.signs,u,13.17,-2.61,4.15,16.28,panel(8),0xffffff,1.62)
      const frame=b.frame(...sideFrame(s,side))
      frame.wall(b.signs,-side*(d*.5+4.14),6.5,-12.54,8.42,2.87,panel(9),0xffffff,1.34)
      s.wash(u,12.3,-2.85,6.7,red,.33)
      glow(u,4,-6,18,red,.89)
      s.solid(u,-1.2,4.62,2.72,22)
      for(const dir of both)wall(u+dir*2.21,13,-2.62,.08,18,gold,lit)
    }
    for(const y of [4.78,8.09])box(0,y,-4.16,25.56,.16,8.97,red,lit)
    box(0,10.14,-1.6,23,3.03,.45,coal)
    s.sign(0,10.11,-1.86,22.26)
    glow(0,4,-8,22,gold,.93)
    ground(0,-6.96,w+1,14,0xafa092)
    return
  }
  for(let i=-24;i<=24;i++){
    for(const y of [4.95,7.98])wall(i*.51,y,-8.58,.123,.123,0xfff4b1,lit,1.7)
    if(!b.ultra&&i%2===0)for(let j=0;j<5;j++)box(i*.48,4.81,-1.2-j*1.64,.19,.12,.19,gold,lit)
  }
  for(const side of both){
    if(!b.ultra)for(let i=0;i<3;i++)doors(side*(3.3+i*3.64),.07,-.4,3.08,bronze,gold)
    for(let i=0;i<3;i++){
      const u=side*(2+i*4)
      s.window(u,12,-.52,3.1,10,0,limestone,true)
      s.art(i===1?'furnace':'twilight',u,16.21,-.58,2.92,8.25,1.33)
    }
    for(let j=-3;j<=3;j++)box(side*15.34+j*.54,1.97,-2.61,.18,3.86,.23,brass)
    f.wall(b.signs,side*19.95,2.65,-.41,3.46,4.52,panel(side>0?6:2),0xffffff,1.34)
  }
  if(b.ultra)return openingNight(s)
  s.drum(0,0,-4.84,1.58,1.3,bronze)
  s.drum(0,1.3,-4.84,1.56,1.96,0x344661)
  s.drum(0,3.25,-4.84,1.73,.41,brass)
  for(let i=-5;i<=5;i++){
    const a=i*Math.PI/6
    box(1.58*Math.sin(a),2.28,-4.84-1.58*Math.cos(a),.072,1.94,.071,brass)
  }
  wall(0,2.19,-6.42,.82,.41,coal)
  wall(0,1.92,-6.46,1.12,.079,gold,lit)
}

// A red carpet at the opera follows the actual risers. Leave the full
// width of the forecourt open and fix the rail posts to the steps.
function loggia(s){
  const {box,wall,lit}=s
  carpetStair(s,0,42,13,.164,.49,8.331,0x871124,-14.81,.081)
  for(const x of [-20,-11.92,-4.508,4.508,11.92,20]){
    balustrade(s,x,-.679,1.971,5.553)
  }
  for(const side of both){
    const x=side*13.78
    doorBank(s,x,2.132,-.551,4,3.043,'concourse')
    hallSign(s,side<0?'DRESS CIRCLE':'BALCONY',x,6.528,-1.046,4.83,.71)
    for(const u of [6.602,20.626]){
      const p=side*u
      box(p,4.497,-.554,1.231,4.749,1.078,limestone)
      box(p,2.491,-.66,1.526,.72,1.23,bronze)
      box(p,6.608,-.664,1.47,.496,1.277,limestone)
      lantern(s,p,4.484,-1.423,1.39)
    }
  }
  doorBank(s,0,2.132,-.664,3,3.574,'foyer')
  hallSign(s,'ORCHESTRA',0,6.517,-1.139,5.214,.71)
  soffit(s,41.974,6.901,-2.523,-.906,bronze,gold,18)
  // Above the steps, a balcony and hanging glass lamps sit behind
  // the free-standing pairs of columns.
  box(0,9.548,-1.036,41.55,.269,1.162,bronze)
  box(0,9.394,-1.085,41.68,.094,1.26,limestone)
  box(0,10.597,-1.484,41.52,.09,.146,brass)
  for(let i=-3;i<=3;i++){
    const u=5.96*i
    for(let j=-7;j<=7;j++){
      wall(u+j*.367,10.114,-1.502,.065,.928,bronze)
      if(j%2===0)wall(u+j*.367,10.119,-1.523,.13,.143,brass)
    }
    const y=14.924+Math.abs(i)*.382
    box(u,(19.367+y)/2,-1.04,.064,19.367-y,.092,brass)
    for(const [h,w] of [[.046,2.349],[-.341,1.703],[-.648,.773]]){
      box(u,y+h,-1.144,w,.11,.296,bronze)
      for(let j=-3;j<=3;j++){
        const x=u+j*w*.138
        wall(x,y+h-.137,-1.314,w*.086,.214,0xffcf7b,lit,j%2?1.43:.81)
      }
    }
    s.wash(u,y-.195,-1.436,3.443,gold,.39)
  }
  for(const side of both){
    const x=side*28
    // Glazed playbills in deep carved frames. A line of ticket
    // windows under each one faces the approach from the street.
    for(const dir of both){
      const u=x+dir*4.719
      box(u,13.42,-2.645,.198,10.898,.298,brass)
      box(x,13.42+dir*5.307,-2.615,9.671,.187,.392,bronze)
      box(x,23.129+dir*1.472,-2.531,12.182,.183,.429,limestone)
      for(let j=0;j<5;j++)box(x+dir*(1.6+j*.968),23.134,-2.445,.197,2.727,.614,limestone)
    }
    s.arch(x,23.136,-2.802,1.328,1.328,.155,brass,s.body,36,0,tau)
    for(let j=0;j<8;j++){
      const p=(r,y)=>[x+Math.sin(tau*j/8)*r,23.138+Math.cos(tau*j/8)*y,-2.753]
      s.beam(p(.18,.23),p(.96,1.106),.086,bronze)
    }
    for(let j=-1;j<=1;j++){
      const u=x+j*3.5
      box(u,1.237,-2.874,2.512,.184,1.424,bronze)
      wall(u,1.082,-3.12,2.333,.057,gold,lit,.73)
      s.arch(u,1.367,-2.447,.292,.369,.064,brass)
    }
    hallSign(s,'TICKETS',x,6.429,-2.697,3.866,.748)
  }
}

function opera(s){
  const {w,d,near,far,box,level,dome,drum,lit,glow,wall,window,doors,stairs}=s
  if(!near){
    level(0,w,23,d,6,0xffdfac)
    level(23,w*.63,12,d*.82,2,0xffd9ac)
    drum(0,35,d*.5,17,3,bronze)
    dome(0,38,d*.5,17,12,0x426269)
    drum(0,49.22,d*.5,1.22,2.81,gold,.04,12,lit)
    if(far)return
    s.solid(0,d*.5,w,d,23)
    s.solid(0,-3.2,42,6.45,2.25)
    for(const side of both){
      s.solid(side*28,-1,14,2.1,28)
      box(side*28,14,-.7,14,28,2.8,limestone)
      dome(side*28,28,4,7,5.71,0x426269)
      glow(side*21,5,-5,22,gold,.88)
    }
    box(0,3.56,-.077,42,7.12,.32,0x44352e)
    for(const y of [7.2,20.63,22.66])box(0,y,-1.04,w+1,.53,3.07,limestone)
    box(0,21.72,-1.91,42,1.76,1.48,iron)
    s.sign(0,21.73,-2.68,19)
    glow(0,5,-14,27,0xff955e,.68)
    return
  }
  if(s.b.ultra)loggia(s)
  else stairs(0,0,42,13,.164,.49)
  if(!s.b.ultra)for(const u of [-20,-15,-9,9,15,20]){
    s.beam([u,3.06,-.53],[u,1.06,-6.34],.083,brass)
    for(let j=0;j<4;j++)box(u,2.52-j*.656,-.53-j*1.93,.067,1.1,.067,bronze)
  }
  for(let i=-3;i<=3;i++){
    const u=i*5.96
    window(u,7.62,-.64,4.6,12.6,0xf0b268,limestone,true)
    s.art(s.b.ultra&&i%2?'twilight':'furnace',u,12.91,-.7,4.04,9.61,.95)
    if(!s.b.ultra)doors(u,2.13,-.42,4.03)
    for(const t of both)s.column(u+t*2.55,-1.98,7.5,12.97,.28,limestone)
  }
  for(const side of both){
    const u=side*28
    for(let j=-1;j<=1;j++)s.window(u+j*3.5,1.21,-2.24,2.14,4.75,0x815432,limestone,true)
    for(const y of [.58,7.1,20.66,25.7,27.6])box(u,y,-2.28,14.21,.35,1,limestone)
    s.f.wall(s.b.signs,u,13.42,-2.67,9.22,10.42,panel(side>0?2:6),0xffffff,1.22)
    for(const j of both){
      const a=u+j*5.35
      for(const y of [1,7.4,20.6])box(a,y,-2.9,1.01,.38,1,bronze)
      wall(a,13.62,-3,.27,12.12,gold,lit)
    }
  }
}

export const theatre={square,orpheum,opera}
