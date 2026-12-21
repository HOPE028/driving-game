import {clockFace} from './gotham-art.js'
import {lancet,hip,pinnacle,bed,bench} from './gotham-ornament.js'
import {both,tau,bronze,brass,iron,slate,glass,gold,ice,limestone,coal} from './gotham-masonry.js'

const granite=0x928d8b,ivory=0xf1e0bd,copper=0x316463,brick=0x9d5748
const navy=0x234267,teal=0x3b828c,amber=0xffad34,red=0xc24d32

// One chord of the ellipse at a time, including the tangent collider.
// The corners of the rectangular site remain open to the driver.
function bowl(s){
  const {b,at,near,body,lit}=s
  const n=48
  for(let i=0;i<n;i++){
    const a=tau*i/n,t=tau*(i+1)/n
    const p=(angle,x,z,y)=>at(x*Math.sin(angle),y,63-z*Math.cos(angle))
    const edge=(x,z,y,X,Z,Y,tint,mat=body,light=1)=>{
      mat.quad(p(a,x,z,y),p(t,x,z,y),p(t,X,Z,Y),p(a,X,Z,Y),tint,undefined,light)
    }
    const [x,,z]=p(a,82,55,0),[X,,Z]=p(t,82,55,0)
    const span=Math.hypot(X-x,Z-z),rx=(X-x)/span,rz=(Z-z)/span
    const pier=b.frame((x+X)/2,(z+Z)/2,rx,rz)
    const gate=i%4===1
    if(!near){
      b.solid((x+X)/2,(z+Z)/2,span+.24,1.25,26,Math.atan2(-rz,rx),18)
      edge(82,55,-.1,82,55,14,navy)
      edge(82,55,14,88,60,18,slate)
      edge(88,60,18,88,60,25,glass)
      edge(88.1,60.1,18.5,88.1,60.1,19,i%4<2?amber:ice,lit)
      edge(88,60,25,90,61,27,granite)
      edge(90,61,27,90,61,28.2,ivory)
      edge(90,61,28.2,70,49,29.7,0xc2c8d0,body,.7+.18*(i%2))
      edge(70,49,29.7,70,49,28.8,slate)
      edge(70,49,28.8,88,60,25,steelBlue)
      // A raised concourse separates the two rakes of seats.
      edge(70,47,.22,76,52,11,navy)
      edge(76,52,11,78,54,11,granite)
      edge(78,54,11,87.99,59.99,24.98,teal)
      if(gate||i===0||i===47)s.b.spill(pier.at(0,5,-6),18,i%8<4?gold:ice,.79)
      continue
    }
    for(const k of [-1,1]){
      const u=span*k*.455
      pier.box(u,7.12,-.72,.45,14.26,1.36,granite,body)
      const base=pier.at(u,1.8,-.56),crown=p(a+(k+.99)*.5*(t-a),89,60,25.1)
      const m=pier.at(u+.43,1.8,-.56),end=p(a+(k+.99)*.5*(t-a)+.006,89,60,25.1)
      body.quad(base,m,end,crown,ivory)
    }
    pier.wall(body,0,3.1,-.11,span*.8,6,undefined,coal)
    for(let j=-1;j<=1;j++){
      pier.wall(body,j*span*.24,2.18,-.21,span*.226,4.15,undefined,gate?slate:steelBlue)
      pier.wall(lit,j*span*.24,3.7,-.25,span*.205,1.1,undefined,gate?gold:ice,gate?.94:.28)
      pier.wall(body,j*span*.24,1.47,-.26,span*.215,.12,undefined,ivory)
    }
    pier.box(0,5.32,-1.87,span*.94,.36,4.21,steelBlue,body)
    pier.wall(lit,0,5.21,-4,span*.87,.093,undefined,gate?amber:ice)
    if(gate)s.b.halo(pier.at(0,5.11,-3.94),4,gold,.72)
    for(let j=0;j<4;j++){
      const h=19.8+j*1.24
      edge(88.16,60.16,h,88.16,60.16,h+.38,i%3?gold:ice,lit,.6)
    }
    // Coloured front edges and aisle breaks remain visible from overpasses.
    for(let j=0;j<8;j++){
      const u=j/8,v=u+.021
      edge(70+6*u,47+5*u,.23+10.78*u,70+6*v,47+5*v,.23+10.78*v,i%4?ice:ivory)
      edge(78+10*u,54+6*u,11.02+14*u,78+10*v,54+6*v,11.02+14*v,i%4?navy:ivory)
    }
  }
}
const steelBlue=0x415875

function pitch(s){
  const {box,ground,body,at}=s
  // The surface inside the bowl is only visible from above.
  const edge=(x,k)=>at(x,.23,63+k*47*Math.sqrt(Math.max(0,1-(x/70)**2)))
  for(let i=0;i<48;i++){
    const x=70*(i/24-1),X=70*((i+1)/24-1)
    body.quad(edge(x,-1),edge(X,-1),edge(X,1),edge(x,1),Math.floor(i/3)%2?0x518e56:0x508150)
  }
  for(const k of both){
    ground(0,63+k*31,100,.21,ivory,.252,body)
    ground(k*49.95,63,.21,62,ivory,.252,body)
    ground(k*33.5,63,.21,39,ivory,.252,body)
    for(const j of both){
      ground(k*41.7,63+j*19.5,16.51,.21,ivory,.253,body)
      box(k*50,1.52,63+j*3.67,.17,2.54,.17,ivory)
    }
    box(k*50,2.76,63,.17,.17,7.48,ivory)
  }
  ground(0,63,.19,62,ivory,.252,body)
  const c=(i,r)=>at(r*Math.cos(i*tau/28),.255,63+r*Math.sin(i*tau/28))
  for(let i=0;i<28;i++)body.quad(c(i,9),c(i,9.24),c(i+1,9.24),c(i+1,9),ivory)
}

function stadium(s){
  const {near,box,lit,solid,glow,art,wall,beam}=s
  bowl(s)
  if(!near){
    pitch(s)
    // Split gatehouses define a sheltered, ground-level ticket arcade.
    for(const k of both){
      for(const v of [19,107]){
        const x=58*k
        box(x,19,v,2.71,38,2.71,steelBlue)
        solid(x,v,2.71,2.71,38)
        box(x,41.27,v,17.5,7.78,.96,iron)
        wall(x,41.33,v-.5,16.34,6.91,ice,lit,1.28)
        box(x-8*k,45.84,v,.32,2.28,.3,iron)
        box(x-8*k,47,v,.32,.42,.31,0xff233b,lit)
      }
      const u=27*k
      box(u,10.7,5.51,9.3,21.4,14,navy)
      solid(u,5.51,9.3,14,21.4)
      wall(u,18.34,-1.53,8.6,.42,amber,lit)
      box(u,4.82,-3,11,.32,4.6,steelBlue)
      art('athletic',u,12.3,-1.62,8.8,4.4,1.29)
      box(k*18,3.91,-2.38,1.13,7.82,1.18,navy)
      solid(k*18,-2.38,1.13,1.18,7.82)
      glow(k*16,5,-6,26,ice,.74)
      for(let i=0;i<4;i++){
        const x=k*(2.42+i*4.26)
        solid(x,-2.1,.38,.48,2.56)
        box(x,1.28,-2.1,.38,2.56,.48,steelBlue)
      }
      box(14.52*k,14.61,4.61,8.84,3.95,5.81,navy)
      box(14.52*k,10.8,2.11,.51,4.89,.53,iron)
      for(const x of [9,24,37]){
        box(k*x,.37,-18,6.93,.74,3.45,granite)
        solid(k*x,-18,6.93,3.45,1.28,.74)
        if(x===37)solid(k*x,-18,.53,.53,8.76)
      }
    }
    box(0,8,1.57,55,.86,10.76,steelBlue)
    box(0,10.22,-3.38,41,3.81,.89,navy)
    s.sign(0,10.22,-3.855,40.62)
    wall(0,8.29,-3.915,41,.19,amber,lit)
    box(0,8.1,120,33,16,3,navy)
    art('scoreboard',0,17.87,118,29.5,14.75,1.23)
    return
  }
  for(const k of both){
    const u=27*k
    for(const x of [9,24,37]){
      box(k*x,.79,-18,6.51,.12,3.11,teal)
      if(x===37)s.halo(k*x,1.15,-18,3,ice,.39)
      box(k*x,.94,-19.68,6.81,.09,.53,bronze)
    }
    for(const v of [19,107]){
      const x=58*k
      for(const j of both)box(x+j*7,31.61,v,.45,11.69,.67,steelBlue)
      for(let i=0;i<4;i++){
        const y=34.6-i*2.8
        beam([x-7,y,v-.6],[x+7,y+2.61,v-.6],.3,slate)
        beam([x+7,y,v-.6],[x-7,y+2.61,v-.6],.3,slate)
      }
      for(let j=-5;j<=5;j++)wall(x+j*1.52,41.27,v-.54,.16,7.3,slate)
      for(let j=-2;j<=2;j++)wall(x,41.27+j*1.38,v-.55,16.8,.15,slate)
      s.halo(x,41.27,v-.9,16,ice)
    }
    for(const j of both){
      box(u+j*4.53,10.82,-1.67,.49,21.7,.51,red)
      s.doors(u+j*2.06,0,-1.95,3.61,steelBlue,gold)
    }
    for(let i=0;i<4;i++){
      const x=k*(2.42+i*4.26)
      box(x,2.31,-2.1,.29,.34,.57,i===1?0xfc4e48:0x31ecac,lit)
      box(x,7.52,1.4,2.48,.12,.98,ice,lit)
      wall(x,6.62,-2.99,3.11,.74,amber,lit,.62)
    }
    s.art('scoreboard',k*14.52,14.61,1.62,8.4,3.41,1.12)
    s.halo(k*16,7.28,-3.6,5.1,ice,.71)
  }
}


function lamp(s,u,v,tint=gold){
  const {near,lit,box,drum}=s
  if(!near){
    drum(u,.04,v,.41,.79,granite,.33,8)
    drum(u,.79,v,.116,3.3,iron,.072,8)
    drum(u,4.09,v,.22,.88,tint,.36,8,lit)
    drum(u,4.96,v,.47,.36,iron,.08,8)
    s.solid(u,v,.65,.65,5.26)
    s.glow(u,4.5,v,15,tint,.69)
    return
  }
  s.halo(u,4.47,v,4.82,tint)
  for(const dir of both)s.beam([u+dir*.2,4.06,v],[u+dir*.36,4.95,v],.047,iron)
  box(u,3.79,v,.46,.11,.46,bronze)
  box(u,5.41,v,.14,.15,.14,bronze)
}

// Red brick pump house with paired intake screens, a copper lantern
// and illuminated spillways. The pool edge, rather than the water, is solid.
function gatehouse(s){
  const {b,near,w,d,at,box,lit,drum,body,wall,solid,arch,beam}=s
  for(const k of both)lamp(s,13*k,-11.28)
  if(!near){
    box(0,7.43,15,w,14.87,d,brick)
    box(0,2.02,15,w+.39,4.01,d+.4,granite)
    solid(0,14.92,w+.4,30.3,38,14)
    for(const h of [4,13.92,14.81])box(0,h,15,w+.98,.38,d+.95,limestone)
    for(const k of both){
      const corner=v=>at(k*20.28,15,v),ridge=v=>at(0,22.75,v)
      body.quad(corner(-.62),corner(30.62),ridge(30.62),ridge(-.62),copper)
      body.quad(corner(-.62),at(0,15,-.6),ridge(-.62),ridge(-.62),brick)
      body.quad(corner(30.62),at(0,15,30.6),ridge(30.62),ridge(30.62),brick)
      beam([k*20.35,14.98,-.68],[0,22.85,-.68],.63,limestone)
      box(k*16.29,9.9,4.6,4.72,19.8,4.84,brick)
      box(k*16.29,20,4.6,5.14,.61,5.36,limestone)
      drum(k*16.29,20.28,4.6,3.69,6.63,copper,.21,4)
      box(k*10.9,.63,-2.7,11,1.21,5.3,granite)
      box(k*10.9,1.27,-2.71,10.26,.096,4.72,0x387177)
      box(k*10.9,1.32,-5.34,11.3,.23,.45,limestone)
      solid(k*10.9,-2.7,11.3,5.68,1.52)
      s.glow(k*10.9,2.4,-3,10,0x5ad2ff,.88)
    }
    box(0,13.87,-.9,9.67,27.75,4.26,brick)
    solid(0,-2.71,9.74,6,28)
    box(0,27.62,-.9,10.54,.59,5.02,limestone)
    drum(0,27.94,-.93,2.6,3.62,ice,2.6,10,lit)
    drum(0,31.53,-.93,3.2,5.45,copper,.12,10)
    drum(0,36.74,-.93,.19,1.3,brass,.057,8)
    box(0,8.4,-3.23,13,1.44,1.22,bronze)
    s.sign(0,8.4,-3.87,12.68)
    return
  }
  for(const k of both){
    const u=k*10.9
    s.stone(u,2.02,-.29,11.66,4)
    s.stone(k*12.13,9,-.14,14.74,9.91,0xffffff,'kiln')
    s.window(u,2.14,-.59,8.26,10.6,null,limestone,true)
    for(let j=-7;j<=7;j++)wall(u+.51*j,5.42,-.85,.193,6.19,steelBlue)
    for(const y of [2.69,5.6,8.33])box(u,y,-.89,8.76,.154,.23,bronze)
    for(const j of [-1,0,1]){
      const x=u+j*2.56
      box(x,2.88,-1.41,1.7,1.34,1.61,iron)
      box(x,2.51,-2.2,1.85,.21,.25,bronze)
      if(b.spray){
        for(let i=0;i<6;i++){
          const point=(t,dir)=>at(x+dir*(.81+t*.12),2.64-t*t*1.31,-2.31-t*1.16)
          const a=i/6,c=(i+1)/6
          b.spray.quad(point(a,-1),point(a,1),point(c,1),point(c,-1),0xa0eaff,[0,a-2+j*.125,1,c-2+j*.125])
        }
      }
    }
    box(u,1.46,-4.85,9.95,.06,.083,ice,lit)
    const face=s.flank(k)
    face.stone(0,1.89,-.27,30,3.77)
    face.stone(0,9,-.072,30,9.91,0xffffff,'kiln')
    for(let j=-2;j<=2;j++)face.window(j*5.67,4.76,-.21,3.73,7.73,j%2?null:gold,limestone,true)
    for(const a of [4.67,16.07,18.87])box(k*a,7.05,-.68,.62,14.2,1.46,limestone)
    for(const j of [-1,0,1])wall(k*2.43+.66*j,22.22,-3.15,.43,6.26,gold,lit,.73)
  }
  s.stone(0,15,-3.083,9.67,25.03,0xffffff,'kiln')
  s.art('waterworks',0,16.72,-3.27,8.69,4.35,1.21)
  for(const y of [6.07,12.65,19.33,26.43])box(0,y,-3.19,9.94,.32,.82,limestone)
  for(let i=0;i<10;i++){
    const a=tau*i/10
    box(2.61*Math.cos(a),29.72,-.93+2.61*Math.sin(a),.18,3.69,.18,copper)
  }
  s.stairs(0,-3.35,7.12,6,.171,.363)
  s.doors(0,1.03,-3.58,4.36,copper)
  arch(0,4.86,-3.49,2.42,2.42,.33,limestone)
  arch(0,4.86,-3.43,2.07,2.07,2.06,0xffc17d,lit)
  for(const k of both)s.column(2.46*k,-3.43,.94,3.99,.31)
}


// Otisburg. The clock faces both the avenue and the west approaches.
// The wings step back to leave an open court in front of the gateway.
function college(s){
  const {w,d,near,far,box,wall,lit,solid}=s
  const masonry=0xdabb9a,roof=0x3d464b
  if(!near){
    if(far)box(0,9.24,d/2,w,18.83,d,brick)
    else{
      s.ground(0,d/2,w,d,roof,18.64,s.body)
      s.stone(0,9.33,0,w,18.67,0xf9e5d4,'kiln')
      const rear=s.flank(0)
      rear.stone(0,9.33,0,w,18.67,0xf9e5d4,'kiln')
      for(const k of both){
        const side=s.flank(k)
        side.stone(0,9.33,0,d,18.67,0xf9e5d4,'kiln')
        side.stone(k*(4-d/2),19.56,w/2-7.18,15.84,39.1,0xd6c3ae,'kiln')
        for(const y of [1.47,6.23,18.46]){
          side.box(0,y,-.28,d+.82,.35,.88,masonry)
          rear.box(0,y,-.28,w+.82,.35,.88,masonry)
        }
        side.box(k*(d/2-.37),9.36,0,1.5,18.84,.94,masonry)
        box(k*30.41,9.53,-.43,1.69,19.12,1.38,masonry)
        for(const y of [23.1,37.16])side.box(k*(4-d/2),y,w/2-7.19,16.46,.53,.96,masonry)
      }
    }
    hip(s,0,18.65,24,62.5,48.5,7,39,roof)
    box(0,19.82,4,14,39.65,16,brick)
    box(0,38.94,4,15.2,1.18,17.2,masonry)
    box(0,43.06,4,11.74,7.14,12.87,granite)
    hip(s,0,46.61,4,12.32,13.5,10.16,0,copper)
    s.drum(0,56.6,4,.16,2.4,brass,.032,6)
    for(const k of both){
      for(const v of [-3.6,11.6])pinnacle(s,k*6.51,36.92,v,1.12,13,masonry,copper)
      for(const u of [k*29.31,k*20.91]){
        box(u,11.43,.1,1.33,22.94,3.91,masonry)
        pinnacle(s,u,22.72,.08,.79,6.17,granite,roof)
      }
      box(k*25.1,10.16,1.12,8.33,20.39,5.26,brick)
      hip(s,k*25.1,20.31,3.34,9.12,10.4,6.75,0,roof)
      wall(k*2.3,42.95,-2.47,2.04,5.1,gold,lit,.79)
    }
    if(far)return
    solid(0,d/2,w,d,25,18)
    solid(0,-2.48,14.67,5.23,40)
    solid(0,-6.67,12.8,3.6,1.6)
    for(const k of both){
      solid(k*25,.05,9.8,4,22)
      for(const u of [8.26,12.54,17.02]){
        box(k*u,9.34,-.27,.63,18.8,1.08,masonry)
      }
      for(const v of [-3.91,11.99])box(k*6.51,19.14,v,1.46,38.46,1.56,masonry)
      const side=s.flank(k)
      clockFace(side.f,s.b.signs,s.body,k*(4-d/2),31.42,w/2-7,8.67,1.18)
      box(k*13,3.5,-.67,6.26,3.59,.35,bronze)
      s.art('scholars',k*13,3.5,-.89,6.06,3.36,1.15)
      s.glow(k*5,6,-6,14,gold,.77)
      s.glow(k*25,3,-2.3,18,0xffc275,.58)
    }
    clockFace(s.f,s.b.signs,s.body,0,31.42,-4.14,8.67,1.23)
    for(const y of [1.5,11.26,18.56,22.97,36.71]){
      box(0,y,-4.56,15.95,.47,1.39,masonry)
      box(0,y-.38,-4.42,15.48,.21,.96,bronze)
    }
    box(0,12.29,-4.32,16.74,1.77,2.17,navy)
    s.sign(0,12.29,-5.44,16.55)
    s.stairs(0,-4.76,12.74,9,.163,.405,granite)
  }else{
    s.stone(0,18.92,-4.12,13.94,37.85,0xe4d5c0,'kiln')
    s.stone(0,19.58,-4.19,12,8,0xdec5aa)
    for(const u of [-3.25,0,3.25]){
      lancet(s,u,13.54,-4.21,2.41,8.77,u===0?gold:0xc28248)
      lancet(s,u,1.48,-4.13,2.95,8.95,amber)
      s.doors(u,1.46,-4.49,2.49,bronze)
    }
    for(let i=0;i<16;i++)wall(-5.12+i*.68,42.96,-2.63,.22,5.69,iron)
    for(const k of both){
      const side=s.flank(k)
      const rear=s.flank(0)
      for(let i=0;i<6;i++){
        const u=k*(i+.5)*4.77
        rear.window(u,1.13,-.31,3,4.5,i%3?null:gold,granite,true)
        lancet(rear,u,7.14,-.36,3.34,9.75,i%3===1?null:0xd18b66,masonry)
      }
      for(let j=0;j<10;j++){
        const u=(j-4.5)*4.56
        side.window(u,1.3,-.16,2.31,4.21,j%3?null:gold,masonry,true)
        lancet(side,u,7.14,-.21,2.92,9.89,j%4?null:0xd79548,masonry)
      }
      s.stone(k*25.1,10.17,-1.56,8.37,20.29,0xfdefd6,'kiln')
      for(const a of [10.12,15.22,18.61])lancet(s,k*a,6.45,-.5,2.46,10.28,a===18.61?null:gold)
      for(const a of [23.53,26.55]){
        s.window(k*a,1,-1.78,2.46,4.18,null,limestone,true)
        lancet(s,k*a,6.12,-1.82,2.59,12.42,0xdc8948)
      }
      box(k*14,18.66,-.42,13.41,.54,1.35,masonry)
      for(const u of [6.48,21.16,29.38]){
        const v=u<10?-4.8:-1.98,h=u<10?37.87:22.45
        for(let y=2.81;y<h;y+=4.69)box(k*u,y,v,1.73,.34,.59,limestone)
      }
      s.halo(k*3.6,4.69,-5.04,6.03,gold,.86)
    }
  }
  for(const k of both){
    lamp(s,k*7.6,-9.4)
    bed(s,k*14,-9.15,7.14,3.38,.71,granite)
    bench(s,k*12.9,-11.85,4)
  }
}

// Copper concert shell. The front lip leans over the apron while each
// rear rib gets narrower and lower, folding into the stage walls.
function bandshell(s){
  const {at,near,body,lit,max}=s
  const bands=7,n=max?44:24
  const point=(i,j,t=0,z=0)=>{
    const a=i*Math.PI/n,e=j/bands
    return at((30-e*14-t)*Math.cos(a),2.63+(20.4-e*11-t)*Math.sin(a),
      6+e*32-(1-e)*Math.sin(a)*10+z)
  }
  for(let i=0;i<n;i++){
    const rib=(j,h,y,z,c,b=body)=>b.quad(point(i,j,y,z),point(i+1,j,y,z),
      point(i+1,j,y+h,z),point(i,j,y+h,z),c)
    if(!near){
      for(let j=0;j<bands;j++){
        const skin=(t,c,gain)=>body.quad(point(i,j,t),point(i+1,j,t),
          point(i+1,j+1,t),point(i,j+1,t),c,undefined,gain)
        skin(0,i%3?copper:0x447878,.77+.21*Math.sin(i*Math.PI/n))
        skin(.58,j%2?0xbc7244:0xd59855,.95-j*.073)
      }
      rib(0,.62,0,-.04,bronze)
      for(let j=0;j<=bands;j+=2)rib(j,.21,.58,0,gold,lit)
      const focus=at(0,2.62,38)
      body.quad(point(i,bands),point(i+1,bands),focus,focus,0x552115)
    }else{
      for(let j=0;j<=bands;j++)rib(j,.15,.72,-.11,brass)
      if(max)for(let j=0;j<bands;j++)body.quad(point(i,j,.599),point(i,j+1,.599),
        point(i+.042,j+1,.599),point(i+.042,j,.599),0x7d4430)
      if(i%3===0)rib(.23,.31,.76,.01,0xfff4d9,lit)
    }
  }
}

function piano(s){
  const {at,body,box,drum}=s
  const shape=[[-1.4,0],[1.4,0],[1.4,.57],[1.22,.91],[.38,1.41],[.04,2.08],
    [-.18,2.45],[-.59,2.62],[-1.15,2.63],[-1.4,2.5]]
  for(let i=0;i<shape.length;i++){
    const p=(j,h,k=0)=>{
      const [x,z]=shape[j%shape.length]
      return at(x,h+(x+1.4)*k,z+5.97)
    }
    body.quad(p(i,3.52),p(i+1,3.52),p(i+1,3.99),p(i,3.99),coal)
    body.quad(p(i,4.03,.51),p(i+1,4.03,.51),at(-.9,4.285,6.42),at(-.9,4.285,6.42),iron)
  }
  for(const [u,v] of [[-1.21,6.04],[1.21,6.04],[-.8,8.35]])drum(u,2.64,v,.062,.96,coal,.12,7)
  box(0,3.63,5.78,2.81,.12,.44,coal)
  box(0,3.72,5.77,2.57,.08,.24,ivory)
  box(0,3.13,4.82,1.09,.17,.55,coal)
  for(const k of both)box(.41*k,2.88,4.82,.09,.54,.41,bronze)
  s.beam([.79,3.86,6.42],[1.13,5.32,6.42],.053,brass)
}

// Approach on The Mall. The programme boards stand at the near end
// of the walk, visible even when the stage is a full block away.
function pavilion(s){
  const {near,box,wall,lit,solid}=s
  bandshell(s)
  if(!near){
    box(0,1.29,23.97,62.54,2.66,47.99,granite)
    box(0,2.5,23.92,62.99,.25,48.5,0x734531)
    box(0,5.28,43,36,10.63,10.2,copper)
    box(0,2.12,-.26,42,.086,.19,amber,lit)
    solid(0,24,63.12,48.37,3.31,2.6)
    solid(0,42.88,36.12,10.29,12.3)
    s.stairs(0,-.32,22,15,.174,.48,granite)
    solid(0,-3.86,22,7.4,2.64,1)
    box(0,7.14,32.92,20,2.56,.47,navy)
    s.sign(0,7.14,32.64,19.6)
    for(let i=-15;i<=15;i++){
      const H=7.14-3.81*Math.abs(Math.sin(i*.23))
      s.drum(i,2.62,35.6,.41,H,bronze,.41,8)
      s.drum(i,2.62+H,35.6,.45,.11,gold,.45,8,lit)
    }
  }else{
    piano(s)
    for(let i=0;i<43;i++)s.ground(0,.32+i*.81,Math.min(52,60-i*.71),.78,i%2?0xad6745:0xb97b52,2.64,s.body)
    for(let j=0;j<15;j++)wall(0,(15-j)*.174-.045,-.34-(j+1)*.48,21.94,.039,gold,lit,.51)
  }
  for(const k of both){
    if(!near){
      box(k*32,5.18,24,8,10.39,43.7,copper)
      hip(s,k*32,10.33,24,8.3,44.5,3.26,0,teal)
      solid(k*32,24,8.09,43.7,10.4)
      s.glow(k*11,5,1,33,gold,.86)
      s.glow(k*10,3,-68.75,15,ice,.43)
      box(k*9.36,2.31,-68.12,6.4,4.55,.63,iron)
      s.art(k>0?'recital':'parkMusic',k*9.36,2.72,-68.48,6,3.26,1.35)
      solid(k*9.36,-68.12,6.4,.67,4.55)
    }else{
      s.stone(k*32,5.16,2.091,8,10.32)
      s.window(k*32,2.12,1.89,4.5,6.5,gold,limestone,true)
      s.art('seal',k*22.7,4.92,3.3,8.91,4.45,1)
      box(k*22.7,4.92,3.53,9.19,4.69,.42,bronze)
      box(k*9.36,4.63,-68.13,6.61,.2,.98,bronze)
      box(k*9.36,4.46,-68.53,5.85,.058,.11,gold,lit)
      s.halo(k*10,4.47,-68.67,3.42,amber,.45)
    }
    for(let j=0;j<4;j++){
      lamp(s,k*(23-j*5),-12-j*14)
      bed(s,k*(27-j*4.5),-12-j*14,4.75,4.55,.63,granite)
    }
    lamp(s,k*6.25,-75)
    for(let j=0;j<6;j++)bench(s,k*(14-j*.98),-12-j*4.21,7-j*.3)
  }
}

export const parkland={stadium,gatehouse,college,pavilion}
