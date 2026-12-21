import {both,bronze,brass,gold,slate,iron,coal,ice,limestone,glass} from './gotham-masonry.js'
import {bed,bench,hip,fanlight,cladding} from './gotham-ornament.js'
import {poster} from './gotham-posters.js'

const copper=0x469388,brick=0x9f5442,lead=0x485167,rust=0xe95a28,paint=0xdac8a3
const warning=0xff4426,sodium=0xffab51,teal=0x1b4e53

function plate(s,i,u,y,v,w){
  const [x,a,X,A]=poster('stalls')
  const U=(X-x)/4,V=(A-a)/2,col=i%4,row=i<4?1:0
  s.f.wall(s.b.posters,u,y,v,w,w,[x+U*col,a+V*row,x+U*(col+1),a+V*(row+1)],0xffffff,1.37)
}

// A fan of radial sheds. Each threshold, track and roof ridge runs on
// a ray from the same turntable spindle. The rear arc has wider bays.
function roundhouse(s){
  const {near,box,lit,drum,solid,body}=s
  const radius=30,distant=67,start=9,half=.135
  const w=2*radius*Math.sin(half),W=2*distant*Math.sin(half)
  const length=(distant-radius)*Math.cos(half)
  if(!near){
    s.ground(0,13,88,45,0x76685c,.096)
    drum(0,.075,start,14,.074,iron,14,64)
    drum(0,.16,start,13.35,.046,coal,13.35,64)
    box(0,.177,start,4.27,.15,26,bronze)
    for(const side of both){
      const u=side*11.4
      drum(u,0,61,2.15,34.9,brick,1.31,18)
      drum(u,34.72,61,1.62,1.11,iron,1.61,18)
      drum(u,35.8,61,.28,.47,warning,.28,8,lit)
      solid(u,61,4.17,4.17,35.8)
      s.glow(u,23,61,9,gold)
    }
  }else{
    for(const side of both){
      cladding(s,side*11.4,0,61,2.18,1.34,34.87,18,0xede3db,'kiln')
      for(let j=0;j<5;j++){
        const r=1.81-.087*j
        drum(side*11.4,19+j*3.4,61,r,.38,lead,r,18)
      }
      for(const u of [.84,1.87])box(side*u,.32,start,.13,.16,25.72,paint)
    }
    for(let j=-12;j<=12;j++)box(0,.29,start+j,3.26,.064,.4,iron)
    for(let j=0;j<42;j++){
      const a=j*Math.PI/21
      box(13.69*Math.cos(a),.19,start+13.69*Math.sin(a),.23,.1,.23,j%3?brass:gold,j%3?body:lit)
    }
  }
  for(let i=-3;i<=3;i++){
    const a=i*2*half,r=(radius+distant)*.5*Math.cos(half)
    const t=s.wing(Math.sin(a)*r,start+Math.cos(a)*r,w,length,-a)
    const rear=t.wing(0,length/2,W,length).flank(0)
    if(!near){
      t.box(0,7.5,.38,w,15,.76,brick)
      rear.box(0,7.5,.42,W,15,.84,brick)
      // A pair of staggered collider rectangles fills the tapered shell.
      t.solid(0,length*.25,w,length*.5,15)
      t.solid(0,length*.75,(w+W)/2,length*.5,15)
      for(const k of both){
        const A=t.at(k*w/2,15,0),B=t.at(k*W/2,15,length)
        body.quad(A,B,t.at(0,18.8,length),t.at(0,18.8,0),k>0?lead:slate)
        body.quad(A,t.at(0,18.8,0),t.at(0,15,0),A,brick)
        body.quad(B,t.at(0,18.8,length),t.at(0,15,length),B,brick)
        t.box(k*(w*.5-.33),7.7,-.26,.83,15.4,1.31,brick)
        t.beam([0,18.87,-.42],[k*w*.53,15,-.42],.4,bronze)
        t.box(k*1.18,18.7,length*.5,.29,1.58,length-3,bronze)
        rear.beam([0,18.87,-.43],[k*W*.51,15,-.43],.4,bronze)
        t.box(k*.86,.179,-8.22,.148,.146,16.44,limestone)
      }
      t.box(0,18.92,length*.5,2.52,1.13,length-3,iron)
      t.box(0,19.56,length*.5,2.88,.24,length-2.7,slate)
      t.wall(0,4.3,-.046,6.36,8.58,i%3?teal:iron)
      t.wall(0,6.5,-.093,5.72,2.27,i%3?gold:ice,lit,.72)
      t.glow(0,5,-3.3,12,i%3?gold:ice,.81)
    }else{
      t.stone(0,10.63,-.02,w,8.67,0xffdbce,'kiln')
      rear.stone(0,7.6,-.02,W,14.92,0xdac6c4,'kiln')
      for(const k of both){
        for(const j of [.42,1.39,2.38])t.box(k*j,6.48,-.164,.095,2.42,.12,iron)
        t.box(k*1.51,6.65,-.16,2.93,.095,.105,iron)
        t.box(k*3.14,4.34,-.22,.28,8.6,.35,paint)
        t.box(k*1.55,2.55,-.107,2.98,4.73,.12,i%3?copper:lead)
        t.beam([0,5,-.208],[k*3.04,.28,-.208],.17,teal)
        t.box(k*.19,2.24,-.298,.066,.86,.18,brass)
        t.box(k*(w*.5-.33),.94,-.9,.96,1.9,.38,lead)
        rear.box(k*8.39,7.3,-.14,.8,14.6,1.1,brick)
      }
      for(let j=0;j<15;j++)t.box(0,.127,-.7-j*1.037,3.36,.05,.39,0x644534)
      for(let j=-1;j<=1;j++)rear.window(j*5.25,3.45,-.09,4.09,8.25,i%2?null:sodium,paint,true)
      t.box(0,8.83,-.43,6.61,.45,1.38,paint)
      t.box(0,8.62,-.91,2.83,.13,.14,gold,lit)
      plate(t,i+3,0,15.74,-.19,1.79)
      rear.box(0,12.67,-.2,W,.32,.73,bronze)
    }
    fanlight(t,0,9.63,-.065,5.27,4.84,i%2?'furnace':'twilight',paint)
    if(Math.abs(i)===3){
      const side=Math.sign(i)
      const face=s.wing(Math.sin(a+half*side)*48.5,start+Math.cos(a+half*side)*48.5,1.2,37,-a-half*side).flank(side)
      if(!near){
        face.box(0,7.5,.6,37,15,1.2,brick)
        face.solid(0,.6,37,1.2,15)
      }else{
        face.stone(0,7.56,-.024,37,14.88,0xf1d1c2,'kiln')
        for(let j=-3;j<=3;j++)face.window(j*5,2.5,-.075,3.45,9.87,j%3?null:gold,paint,true)
        for(let j=-3;j<=3;j++)face.box(j*5,1,-.12,4.84,2,.63,slate)
      }
    }
    if(i===0){
      if(!near){
        for(const k of both)t.beam([k*5.58,18.49,.2],[k*3.59,16.36,.2],.37,iron)
        t.box(0,21.62,.16,13.27,6.67,.81,iron)
        for(const k of both)t.box(k*3.4,17.4,.2,.4,5.54,.42,iron)
      }else t.art('railWorks',0,21.62,-.29,12.86,6.4,1.36)
    }
  }
}

// Riveted box truss with a continuous rail for the crane trolley.
function lattice(s,y,v,width,n,rise,colour){
  const {box,beam}=s
  for(const u of [0,rise])box(0,y+u,v,width+.42,.48,1.07,colour)
  for(let i=0;i<n;i++){
    const x=width*(i/n-.5),X=x+width/n
    const a=y+(i%2?0:rise),b=2*y+rise-a
    beam([x,a,v],[X,b,v],.34,colour,s.body,.58)
    if(s.far)continue
    box(x,y+rise/2,v,.22,rise,.8,bronze)
    box(x,a,v-.56,.71,.68,.12,lead)
    for(const k of both)s.wall(x+k*.19,a,v-.641,.083,.37,paint)
  }
}

function machineRoom(s,number){
  const {near,box,wall}=s
  if(!near){
    box(0,9,11.5,40,18,23,brick)
    s.solid(0,11.5,40,23,18)
    hip(s,0,18,11.5,40.5,23.7,4.45,31)
    box(0,22.5,11.5,26,2.21,4.14,lead)
    box(0,23.76,11.5,27,.38,5.21,iron)
    for(const k of both){
      wall(0,22.62,11.5+k*2.105,25,1.32,ice,s.lit,.62)
      wall(k*9,6,-.08,14.3,12,iron)
      s.glow(k*9,7,-2,15,number===0?ice:gold,.89)
    }
  }else{
    s.stone(0,9,-.03,40,17.94,0xf9cdb4,'kiln')
    for(const u of [-18.64,0,18.64]){
      box(u,9.03,-.26,1.21,18.17,1.3,lead)
      box(u,1.36,-.54,1.38,2.73,1.64,sodium)
      for(let i=0;i<4;i++)s.beam([u-.56,.22+.62*i,-1.39],[u+.58,.66+.62*i,-1.39],.27,coal,s.body,0)
    }
    for(const k of both){
      const u=k*9
      box(u,6,-.12,13.86,11.8,.18,k===1?0x365464:0x594237)
      for(let j=1;j<27;j++)wall(u,j*.45,-.256,13.56,.049,coal)
      for(let j=-3;j<=3;j++){
        box(u+j*1.83,8.51,-.27,1.59,1.36,.14,iron)
        wall(u+j*1.83,8.51,-.36,1.41,1.17,number?gold:ice,s.lit,.57)
      }
      box(u,12.25,-1.09,15.23,.64,2.3,lead)
      box(u,11.92,-1.32,5.74,.1,.39,gold,s.lit)
      plate(s,2*number+(k>0?1:0),u,14.94,-.18,3.51)
      for(let j=0;j<6;j++)box(u+(j-2.5)*2.5,22.57,9.32,.14,1.71,.2,iron)
    }
    for(const dir of [0,number?1:-1]){
      const a=s.flank(dir)
      a.stone(0,9,-.027,a.w,17.91,0xe5c0bc,'kiln')
      const n=dir?4:7
      for(let j=0;j<n;j++){
        const u=a.w*((j+.5)/n-.5)
        a.art((j+number)%4?'twilight':'furnace',u,10.3,-.09,4.45,8.81,.81)
        a.box(u,5.87,-.16,4.81,.36,.69,paint)
        a.box(u,14.85,-.16,4.81,.28,.66,paint)
        a.box(u-a.w/(2*n),8.99,-.25,.42,17.98,.83,brick)
      }
      a.box(0,1.73,-.11,a.w,3.46,.52,slate)
    }
  }
}

function craneHall(s){
  const {near,far,box,beam,solid,lit,wall}=s
  if(!far)for(const k of both)machineRoom(s.wing(k*20.05,54,40,23),k>0?1:0)
  if(!near){
    for(const u of [-25,25]){
      for(const z of [7,34]){
        box(u,1.53,z,5.33,3.06,5.42,lead)
        box(u,3.27,z,4.15,.57,4.31,sodium)
        beam([u,3.48,z],[u*.77,32,z],2.88,rust,s.body,2.77)
        if(far)continue
        solid(u,z,5.33,5.42,27)
        s.glow(u,4.5,z-3,21,ice,.98)
      }
      box(u*.77,34,20.5,3.4,4.23,34.84,rust)
    }
    for(const v of [7,34]){
      lattice(s,31.37,v,72,16,5.2,rust)
      for(const k of both)box(k*36,33.97,v,.45,5.54,.84,rust)
      box(0,37.19,v,73,.59,2.43,paint)
      for(const k of both)box(k*35.49,37.86,v,.33,.64,.28,warning,lit)
    }
    box(-7,38.93,20.5,8.27,3.2,31.78,rust)
    box(-7,43.47,9.1,6.45,6.19,8.55,lead)
    box(-7,46.8,9.1,7.71,.62,9.41,paint)
    box(-7,49.29,9.1,.21,5.5,.23,iron)
    box(-7,52.16,9.1,.33,.65,.36,warning,lit)
    if(far)return
    s.ground(0,20.4,84,44,0x717887,.101)
    wall(-7,44.15,4.78,5.94,3.87,ice,lit,.85)
    box(6.77,33.96,6.12,14.94,7.39,.79,iron)
    box(-7,15.42,20.48,6.7,6.42,15.5,teal)
    box(-7,19.07,20.48,7.2,.89,16.08,sodium)
    for(const k of both){
      s.glow(k*9,14,20.5,19,sodium)
      s.halo(k*19.24,30.45,6.76,7,ice)
    }
    return
  }
  for(let j=-1;j<=1;j++){
    box(-7+j*2.19,19.82,20.44,.61,.57,15.84,iron)
    box(-7+j*2,14.32,12.19,.14,3.56,.23,paint)
  }
  for(const k of both)for(let j=-4;j<=4;j++){
    box(-7+k*4.18,39.01,20.5+j*3.5,.186,2.76,.266,bronze)
    box(-7+k*4.21,39.64,20.5+j*3.5,.14,.66,2.9,gold,lit)
  }
  s.art('crane',6.77,33.96,5.678,14.54,7.13,1.54)
  box(-7,44.25,4.61,6.06,.13,.24,iron)
  for(let j=-1;j<=1;j++)box(-7+j*1.53,44.28,4.64,.12,4,.22,iron)
  for(let j=0;j<8;j++)wall(-7,41.28+j*.14,4.76,3.4,.054,iron)
  for(const k of both){
    for(const v of [13.54,27.43]){
      beam([-7+3.19*k,19.48,v],[-7+k,37.85,v],.13,slate)
      beam([-7+2.78*k,19.48,v],[-7+2.11*k,37.85,v],.094,paint)
    }
    const face=s.wing(-7,20.48,6.7,15.5).flank(k)
    for(let j=-11;j<=11;j++)face.box(j*.643,15.39,-.042,.25,6.11,.15,copper)
    for(const u of [-7.5,7.5])face.box(u,15.46,-.11,.28,6.32,.28,brass)
    const track=25*k
    for(const x of [-1.56,1.56])s.ground(track+x,20.76,.22,40.5,paint,.12,s.body)
    const z=20.5
    const side=s.wing(track,z,6,32).flank(k)
    for(const j of both){
      side.beam([j*13.4,3.5,3],[0,21,6.61],1.14,rust)
      side.beam([j*13.4,30,8.4],[0,21,6.61],.89,rust)
      side.beam([j*13.4,20.7,6.48],[0,21,6.61],1.06,rust)
    }
    for(const v of [7,34]){
      for(const a of [-1,1]){
        beam([track+1.08*a,3.5,v-1.43],[19.25*k+1.08*a,31.26,v-1.43],.25,0xf89043,s.body,.26)
      }
    }
    for(const v of [7,34]){
      const u=track*.77
      box(u,30.55,v,2.35,1.39,3.42,iron)
      wall(u,30.58,v-1.75,1.67,.91,ice,lit)
      for(let j=-2;j<=2;j++)beam([track+j-.37,.41,v-2.77],[track+j+.37,2.81,v-2.77],.45,sodium,s.body,0)
    }
    for(let j=-5;j<=5;j++)box(-7+j*.53,15.47,20.48+k*7.8,.24,5.94,.21,copper)
    for(let j=-15;j<=15;j++)box(j*2.31,37.95,20.5+k*14.57,.092,1.13,.107,brass)
    box(0,38.57,20.5+k*14.57,72,.1,.12,brass)
  }
}

// Port Adams retains the coast line's low, glazed booking wings. The
// green copper lantern and the entrance canopy line up down East Broadway.
function portAdams(s){
  const {near,box,solid,wall,lit}=s
  const sides=[s,s.flank(0)]
  if(!near){
    box(0,7.3,20,58,14.6,32,brick)
    solid(0,20,58,32,14.6)
    hip(s,0,14.51,20,59.4,33.7,4.51,46,teal)
    box(0,10.38,20,19,20.76,40,brick)
    solid(0,20,19,40,20.76)
    hip(s,0,20.7,20,20.44,41,3.06,12.4,copper)
    s.drum(0,22.1,20,4.39,3.04,bronze,4.39,12)
    s.drum(0,24.04,20,4.45,1.18,gold,4.45,12,lit)
    s.drum(0,25.16,20,4.91,2.66,copper,.81,12)
    s.drum(0,27.63,20,.27,1.53,bronze,.088,7)
    for(const k of both){
      s.glow(14*k,4,-.18,16,gold)
      box(14*k,5.03,-5.14,29,.5,11.16,teal)
      box(14*k,5.34,-5.13,29.12,.18,11.36,bronze)
      for(const u of [7.4,17,26.61]){
        box(k*u,2.52,-9.64,.66,5,.66,teal)
        solid(k*u,-9.64,.8,.8,5)
      }
      box(k*17,4.72,-9.65,18,.14,.18,gold,lit)
    }
    s.glow(0,6,-7,22,ice,1.1)
    box(0,5.4,-8,23,.37,6.33,teal)
    box(0,6.22,-11,21.42,2.3,.56,iron)
    s.sign(0,6.22,-11.34,20.7)
    s.ground(0,-51.1,11.5,82,lead,.066)
  }else{
    for(const k of both){
      for(const u of [7.4,17,26.61]){
        for(const a of both)s.beam([k*u,3.42,-9.65],[k*u+a*1.77,4.87,-9.65],.23,teal)
        box(k*u,.46,-9.65,.84,.92,.84,bronze)
        box(k*u,3.46,-9.65,.77,.32,.77,brass)
      }
      for(let i=0;i<13;i++)box(k*(1.54+2.14*i),4.61,-5.05,.15,.38,10.67,teal)
      for(let i=0;i<13;i++)s.ground(k*4.54,-17-i*5.92,.151,3.16,paint,.087,s.body)
    }
    for(const y of [5.21,7.23])wall(0,y,-11.35,21.44,.079,brass)
    s.halo(0,4.51,-10.97,6,gold)
  }
  for(const a of sides){
    if(!near){
      a.box(0,18.3,-.36,10.11,4.59,1.02,teal)
      a.box(0,15.79,-.39,10.88,.46,1.44,bronze)
      for(const k of both)a.box(k*19.16,12.36,3.62,19.38,.73,.99,paint)
    }else{
      a.stone(0,10.4,-.035,19,20.67,0xffe7d8,'kiln')
      a.box(0,2.36,-.12,19.2,4.72,.37,bronze)
      a.art('port',0,18.3,-.902,9.84,4.43,1.32)
      for(let j=-2;j<=2;j++)a.doors(j*3.18,.13,-.35,2.51,teal)
      for(const k of both){
        const u=k*19.23
        a.stone(u,7.36,3.96,19.46,14.53,0xdbc9bb,'kiln')
        a.box(u,.72,3.92,19.54,1.44,.55,slate)
        a.box(k*8.96,9.7,-.27,.73,19.4,1.14,paint)
        a.box(k*8.96,19.48,-.28,1.01,.44,1.36,bronze)
        for(let j=-3;j<=2;j++)a.wall(u+.5+j*2.96,13.37,3.92,1.88,.72,glass)
      }
    }
    for(const k of both)for(let j=0;j<4;j++){
      fanlight(a,k*(12.07+j*4.68),1.83,3.89,3.61,9.36,j%3?'hearth':'twilight',paint)
    }
    for(let j=-1;j<=1;j++)fanlight(a,j*5.02,6.22,-.089,4.17,8.74,j?'hearth':'twilight',limestone)
  }
  for(const k of both){
    const side=s.flank(k)
    if(near){
      side.stone(0,7.24,.46,32,14.33,0xe7cbbe,'kiln')
      side.box(0,1.02,.27,32.23,2.05,.64,slate)
      side.box(0,12.38,.23,32.35,.71,.87,paint)
      side.box(0,14.4,.18,32.62,.44,1.21,teal)
    }
    for(let j=-3;j<=3;j++)fanlight(side,j*4.41,2.32,.42,3.33,8.88,j%3?'twilight':'hearth',paint)
    for(let j=0;j<4;j++){
      const u=k*(17-2*j),v=-25-18*j
      bed(s,u,v,4.92,9,.63,teal)
      bench(s,u,v-5.98,3.82)
      if(!near){
        const x=u-3.32*k
        s.drum(x,.02,v,.22,.71,teal,.16,8)
        s.drum(x,.65,v,.13,3.61,teal,.074,8)
        s.drum(x,4.11,v,.14,.22,bronze,.26,8)
        s.drum(x,4.32,v,.23,.72,gold,.37,8,lit)
        s.drum(x,5.04,v,.47,.31,teal,.071,8)
        s.drum(x,5.33,v,.078,.17,brass,.024,6)
        for(const a of both){
          s.beam([x+a*.18,4.31,v-.152],[x+a*.28,5.04,v-.25],.039,teal)
          s.beam([x+a*.18,4.31,v+.152],[x+a*.28,5.04,v+.25],.039,teal)
        }
        solid(x,v,.39,.39,5)
        s.glow(x,4.58,v,13,gold)
        s.halo(x,4.81,v,4,gold)
      }
    }
  }
}

export const yards={yard:roundhouse,dockWorks:craneHall,station:portAdams}
