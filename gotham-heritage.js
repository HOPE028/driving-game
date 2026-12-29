import {balustrade} from './gotham-portals.js'
import {both,tau,iron,slate,glass,limestone,bronze,brass,gold,ice} from './gotham-masonry.js'
import {lunette,roundel,lancet,pinnacle,bed,bench,fanlight} from './gotham-ornament.js'

const stone=0xa9a397,ivory=0xede0c1,copper=0x38796f,roof=0x284554
const blue=0x9acbff,scarlet=0xffa5b9,granite=0x655d60

function rose(s,u,y,v,r){
  if(!s.near){
    roundel(s,'rose',u,y,v,r,1.18)
    for(let j=0;j<48;j++){
      const p=(i,d)=>s.at(u+r*Math.cos(i*tau/48),y+r*Math.sin(i*tau/48),v+d)
      s.body.quad(p(j,-.18),p(j+1,-.18),p(j+1,.86),p(j,.86),granite)
    }
    s.arch(u,y,v-.18,r*1.04,r*1.04,.148*r,limestone,s.body,48,0,tau)
    return
  }
  for(const [a,c] of [[.87,bronze],[.934,ivory],[.99,granite]]){
    s.arch(u,y,v-.55,r*a,r*a,r*.019,c,s.body,48,0,tau)
  }
  for(let i=0;i<16;i++){
    const point=(j,q,z)=>[u+q*r*Math.sin(tau*j/16),y+q*r*Math.cos(tau*j/16),v-z]
    for(const k of both)s.beam(point(i,.69,.26),point(i+k*.5,.87,.36),r*.015,granite)
    s.beam(point(i+.5,.21,.22),point(i+.5,.56,.22),r*.014,iron)
  }
  s.wash(u,y,v-.76,1.98*r,blue,.21)
}

// The two tall belfries frame the rose. The stone gallery and
// spire ribs are part of the shell so they read from the overpass.
function belfry(s,k){
  const x=k*21.72,z=8.65
  const {box,wall,drum,near,far,w,d,beam}=s
  if(!near){
    box(x,32.3,z,17.9,64.66,19.14,stone)
    drum(x,64.56,z,9.18,11,granite,8.27,8)
    drum(x,75.38,z,8.79,38.41,roof,.23,8)
    drum(x,113.78,z,.21,3.11,brass,.039,6)
    for(const a of both)for(const b of both){
      const u=x+a*8.66,v=z+b*9.34
      box(u,32.43,v,1.46,64.84,1.57,limestone)
      pinnacle(s,u,63.37,v,1.15,15.36,stone,copper)
    }
    if(far)return
    for(const y of [2,18,39,49,64.55]){
      box(x,y,z,19.51,.61,20.39,limestone)
      box(x,y-.52,z,19.17,.46,20.2,granite)
    }
    for(let i=0;i<8;i++){
      const a=i*tau/8,X=Math.cos(a),Z=Math.sin(a)
      beam([x+8.9*X,75.61,z+8.9*Z],[x+.24*X,113.55,z+.24*Z],.19,bronze)
      drum(x+X*8.45,67.14,z+Z*8.45,.86,5.71,i%2?brass:gold,.52,6,s.lit)
    }
    s.solid(x,z,18.81,20.04,116,64)
    s.glow(x,5,-2,24,0xffb568,.97)
    for(const a of [x-4.73,x,x+4.73])wall(a,56.72,-1.19,2.53,9.63,gold,s.lit,.96)
    return
  }
  const face=s.flank(k),v=w/2-30.67
  for(const [side,u,Q,W] of [[s,x,-1.36,17.24],[face,k*(z-d/2),v-.27,18.74]]){
    side.stone(u,32.19,Q,W,64.38,0xc0b8a7)
    for(let i=-1;i<=1;i++){
      const p=u+i*4.55
      lancet(side,p,20.47,Q-.18,3.2,15.39,i===0?gold:null)
      lancet(side,p,51.1,Q-.18,2.87,11,i===0?0xd39f69:gold)
      for(let j=0;j<10;j++)side.wall(p,51.64+j*.78,Q-.39,2.68,.27,iron)
      side.box(p,41.33,Q-.18,1.08,3,.87,limestone)
    }
    for(const i of both)lancet(side,u+3.41*i,2.51,Q-.23,4.73,13.34,i*k>0?blue:scarlet)
    roundel(side,'rose',u,44.01,Q-.73,3.45,1.14)
  }
}

// Carry the three reveals over the springing of each portal. Consecutive
// mouldings meet at the point, in line with the stone shafts below.
function portals(s,u){
  const {body,box,wall,beam,arch,at}=s
  for(let j=0;j<3;j++){
    const radius=3.16+j*.32,z=-1.21-j*.26
    for(const side of both){
      const p=(i,d,v)=>{
        const a=i*Math.PI/42
        return at(u+side*(2*Math.cos(a)-1)*(radius+d),9.3+2*(radius+d)*Math.sin(a),z-v)
      }
      for(let i=0;i<14;i++){
        body.quad(p(i,-.127,.164),p(i+1,-.127,.164),p(i+1,.165,.164),p(i,.165,.164),i%3?limestone:stone)
        body.quad(p(i,-.127,-.153),p(i+1,-.127,-.153),p(i+1,-.127,.164),p(i,-.127,.164),granite)
        body.quad(p(i,.165,-.163),p(i+1,.165,-.163),p(i+1,.165,.164),p(i,.165,.164),stone)
        body.quad(p(i,-.041,.181),p(i+1,-.041,.181),p(i+1,.02,.181),p(i,.02,.181),ivory)
      }
    }
  }
  // Smaller tracery in front of the lancet, lit by the glass behind it.
  const circle=(x,y,r,tone)=>arch(x,y,-1.184,r,r,.105,tone,body,28,0,tau)
  circle(u,11.755,1.204,limestone)
  circle(u,11.755,1.022,granite)
  for(const dir of both){
    circle(u+dir*.421,11.755,.507,granite)
    circle(u,11.755+dir*.421,.507,granite)
    const x=u+dir*1.427
    arch(x,9.23,-1.143,1.451,1.679,.127,limestone,body,20)
    for(const a of [-1,0,1])box(x+a*1.376,8.11,-1.135,.105,2.332,.167,stone)
    for(const a of both)beam([x+a*1.271,9.359,-1.171],[x,10.45,-1.171],.067,brass,body,0)
  }
  // Carved oak leaves, iron straps, hinges and ring pulls.
  s.art('carvedDoors',u,4.503,-1.365,5.499,4.315,.88)
  box(u,4.503,-1.422,.104,4.308,.151,iron)
  for(const dir of both){
    box(u+dir*2.819,4.515,-1.382,.157,4.528,.207,bronze)
    for(const y of [2.641,4.307,6.32]){
      const p=u+dir*1.992
      box(p,y,-1.431,1.592,.111,.067,iron)
      box(u+dir*2.634,y,-1.473,.107,.36,.121,brass)
      for(const k of both)beam([p-dir*.348,y,-1.486],[p-dir*.795,y+k*.213,-1.486],.065,iron)
      for(const j of [-1,0,1])wall(p+j*.406,y,-1.51,.048,.051,brass)
    }
    const x=u+dir*.39
    box(x,4.149,-1.462,.389,.632,.12,iron)
    box(x,4.298,-1.57,.116,.16,.144,brass)
    arch(x,4.081,-1.673,.216,.263,.061,brass,body,20,0,tau)
  }
  for(const [h,w,H,z,tint] of [[6.765,5.93,.179,-1.294,bronze],[6.955,6.22,.215,-1.361,limestone],
    [7.161,6.26,.218,-1.484,granite]]){
    box(u,h,z,w,H,.514,tint)
  }
  for(let j=-8;j<=8;j++)box(u+.338*j,7.164,-1.695,.16,.184,.219,ivory)
}

function cathedralSteps(s){
  const {box,wall,lit,ground}=s
  for(const dir of both)for(const t of [4.256,12.942]){
    const x=t*dir
    balustrade(s,x,-4.787,2.262,7.082,iron)
    for(const z of [-2.71,-4.884]){
      box(x,2.791,z,.679,1.064,.679,granite)
      box(x,3.304,z,.782,.164,.789,limestone)
      s.drum(x,3.364,z,.201,1.84,bronze,.131,10)
      s.drum(x,5.17,z,.28,.209,iron,.477,8)
      s.drum(x,5.371,z,.446,1.049,gold,.393,8,lit)
      for(let j=0;j<8;j++){
        const a=j*tau/8
        box(x+.437*Math.sin(a),5.883,z+.437*Math.cos(a),.048,1.112,.049,iron)
      }
      s.drum(x,6.409,z,.514,.474,iron,.077,8)
      s.drum(x,6.877,z,.081,.233,brass,.013,8)
      s.halo(x,5.879,z-.498,3.991,gold,.51)
    }
    for(const j of [1,4,7,10]){
      const y=(13-j)*.174,z=-4.65-(j+1)*.56
      for(const k of both)wall(x+k*.241,y-.093,z-.046,.247,.074,gold,lit,.79)
    }
    for(const k of both)ground(x+k*.257,-14.143,.116,4.082,granite,.074,s.body)
  }
  for(const x of [-8.52,0,8.52]){
    const y=.08,z=-14.244
    for(let i=0;i<24;i++){
      const p=(a,r)=>s.at(x+r*Math.sin(a*tau/24),y,z+r*Math.cos(a*tau/24))
      s.body.quad(p(i,1.874),p(i+1,1.874),p(i+1,1.712),p(i,1.712),granite)
      s.body.quad(p(i,.696),p(i+.5,1.608),p(i+1,.696),p(i+.5,.039),i%2?brass:stone)
    }
  }
}

function* cathedral(s){
  const {near,far,body,box,beam,solid,w,d,at}=s
  for(const k of both){
    belfry(s,k)
    if(near)yield
  }
  if(!near){
    box(0,19.43,d/2,26.6,38.9,d,granite)
    box(0,10.15,60,49,20.4,85,stone)
    box(0,10.44,55,62,20.85,20,limestone)
    // Ridge of the nave and the two transepts.
    const wing=s.flank(1)
    for(const k of both){
      beam([k*14.24,38,51.49],[0,52.88,51.49],1.12,roof,body,104)
      wing.beam([3.5+k*10.54,20.68,31.5],[3.5,31.62,31.5],.71,copper,body,63.4)
      const g=(x,y)=>at(k*x,y,-.1)
      body.quad(g(0,38),g(14,38),g(0,52.73),g(0,52.73),stone)
      for(const v of [5,36,68,99])pinnacle(s,k*13.03,38,v,1,10,stone,copper)
    }
    pinnacle(s,0,49.75,55,3.86,31,limestone,roof)
    if(far)return
    solid(0,60,49,85,53,20)
    solid(0,55,62,20,32,20)
    solid(0,7,27,20,39)
    solid(0,-7.54,26.83,9.32,2.33,1.8)
    box(0,1.11,-2.39,27,2.31,4.84,granite)
    s.stairs(0,-4.65,26.62,13,.174,.56,stone)
    box(0,17,-.89,28.13,2.51,2.12,s.b.ultra?limestone:granite)
    if(s.b.ultra){
      for(const dir of both){
        box(dir*13.422,17,-2.008,1.06,2.323,.269,stone)
        s.arch(dir*13.422,17,-2.175,.43,.43,.089,brass,body,18,0,tau)
        box(0,17+dir*1.193,-1.984,28.621,.192,.542,limestone)
      }
    }
    s.sign(0,17,-2.03,25.74)
    s.glow(0,6,-6,24,0xffcf83,1)
    s.stone(0,19.35,-.24,26.31,38.7,0xbeb7aa)
    for(const k of both){
      beam([13.99*k,38,-.69],[0,52.96,-.69],.55,limestone)
      for(let j=0;j<8;j++){
        const u=(j+.5)*1.5
        box(u*k,39.22+(11-u)*.47,-.36,.44,1.36+(11-u)*.94,.35,granite)
      }
    }
  }
  rose(s,0,27.47,-.88,8.61)
  for(const k of both){
    if(near)yield
    const wing=s.flank(k),v=w/2-24.5
    if(!near){
      wing.stone(k*8.5,10.07,v-.21,84.65,20.14)
      wing.stone(k*8.5,29,w/2-13.5,84.94,18.27,0xdbd6cb)
      wing.stone(k*3.5,10.38,.39,20,20.8)
      const l=wing.at(3.5*k-10,20.71,.21),r=wing.at(3.5*k+10,20.71,.21)
      const top=wing.at(3.5*k,31.46,.21)
      body.quad(l,r,top,top,granite)
      wing.glow(3.5*k,4,-2,19,blue,.9)
    }
    rose(wing,3.5*k,14.66,-.25,7.06)
    if(near)wing.doors(3.5*k,.15,-.22,4.87)
    for(const z of [20,28,36,44,66,74,82,90,98]){
      const u=(z-d/2)*k
      if(!near){
        box(k*26.31,12,z,1.78,24.05,2.07,stone)
        solid(k*25.57,z,3.2,2.07,24,21)
        beam([k*26.4,21,z],[k*13.28,34,z],1.17,limestone,body,1.59)
        pinnacle(s,k*26.31,23.94,z,1.07,8.29,stone,copper)
        wing.box(u,11.12,v-.65,1.52,22.24,1.27,granite)
        wing.wall(u,28.76,w/2-13.72,3.1,9.47,z%3?gold:ice,s.lit,.55)
      }else{
        lancet(wing,u,23.44,w/2-13.94,3.6,12.41,z%3?gold:blue)
        for(const y of [3.14,17.92])box(26.31*k,y,z,2.41,.4,2.49,limestone)
        if(z!==44&&z!==98)lancet(wing,u+4*k,2.33,v-.41,4.88,15.5,z%3?blue:scarlet)
      }
    }
    bed(s,k*16.15,-10.1,4.1,4.29,.92,granite)
    bench(s,k*16.15,-13.52,4.2)
  }
  const rear=s.flank(0)
  if(!near){
    rear.stone(0,19.41,-.18,26.57,38.8)
    for(const k of both)rear.stone(k*18.86,10.11,.21,11.14,20.22)
    const apex=rear.at(0,52.52,0),a=rear.at(-13.8,38.69,0),b=rear.at(13.8,38.69,0)
    body.quad(a,b,apex,apex,stone)
  }else{
    if(s.b.ultra)cathedralSteps(s)
    for(let i=-2;i<=2;i++)lancet(rear,i*4.96,2,-.45,3.9,14.17,i%2?gold:scarlet)
    for(const k of both)for(let i=0;i<2;i++)lancet(rear,k*(16.24+4.67*i),2,-.11,2.67,14.31,blue)
    for(let i=-1;i<=1;i++){
      const u=i*8.52
      lancet(s,u,2.26,-.82,6.32,12.47,i?blue:scarlet,stone)
      for(let j=0;j<3;j++)for(const k of both)s.column(u+k*(3.16+j*.32),-1.21-j*.26,2.26,7.04,.186,stone)
      s.box(u,4.49,-1.02,5.81,4.49,.59,0x39221d)
      if(s.b.ultra){
        portals(s,u)
        continue
      }
      for(const k of both){
        const X=u+k*1.39
        for(let j=0;j<4;j++){
          const y=2.91+j*1.04
          s.wall(X,y,-1.34,2.48,.92,0x86512c)
          s.wall(X,y,-1.38,2.32,.79,0x51291c)
          for(const a of both)s.box(X+a*1.12,y,-1.41,.056,.83,.051,bronze)
        }
        for(const y of [2.54,4.97,6.52]){
          s.box(X+k*.74,y,-1.42,1.34,.137,.1,iron)
          s.box(X+k*1.16,y,-1.47,.093,.29,.119,brass)
        }
        s.arch(u+k*.39,4.44,-1.53,.19,.24,.069,brass,body,16,0,tau)
      }
      for(const k of both){
        s.box(u+2.43*k,7.12,-1.17,.091,1,.19,gold,s.lit)
        s.halo(u+2.43*k,7.12,-1.28,3.46,gold,.47)
      }
    }
  }
  rose(rear,0,27.45,-.6,8.62)
}

// Suspended baleen whale skeleton. The vertebrae sit on a continuous
// spine. Paired ribs shorten into the tail, behind the atrium glazing.
function skeleton(s){
  const bone=0xffdfad
  const {lit,body}=s
  const beam=(p,q,width,tint)=>s.beam(p,q,width,tint,lit)
  const box=(x,y,z,w,h,d,c)=>s.box(x,y,z,w,h,d,c,c===bone?lit:body)
  const z=4.63
  const spine=t=>[-6.92+t*19.41,17.53+1.47*Math.sin(t*5.2),z-1.4*t*t]
  for(let j=0;j<34;j++){
    const p=spine(j/34),r=.33-j*.0054
    beam(p,spine((j+1)/34),r,bone)
    box(p[0],p[1],p[2],r*.94,r*1.84,r*2.3,bone)
    if(j%7===0)box(p[0],(p[1]+23)*.5,p[2],.033,23-p[1],.033,iron)
    if(j>=16)continue
    const h=3.7*(1.09-j*.042),width=2.41-.076*j
    for(const k of both){
      const rib=i=>{
        const t=i/6
        return [p[0]+t*(.34+j*.078),p[1]-h*(.48-.48*Math.cos(t*3.14)),
          p[2]+k*width*Math.sin(t*2.44)]
      }
      for(let i=0;i<6;i++)beam(rib(i),rib(i+1),.096,bone)
    }
  }
  for(const k of both){
    const tip=[-13.74,15.15,z],a=[-7.26,17.16,z+k*1.19]
    const jaw=[-8.08,14.78,z+k*1.83],snout=[-12.16,16,z+k*.69]
    beam(spine(0),a,.96,bone)
    beam(a,snout,.66,bone)
    beam(snout,tip,.37,bone)
    beam(a,jaw,.27,bone)
    beam(jaw,tip,.21,bone)
    const fin=[-2.52,14.48,z+k*3.18]
    beam([-5.38,16.19,z+k*1.93],fin,.44,bone)
    for(let j=0;j<4;j++)beam(fin,[.57-j*.33,12.66+j*.58,z+k*3.44],.13,bone)
    beam(spine(1),[14.06,16.7,z+k*2.13],.17,bone)
  }
}

function museum(s){
  const {b,body,lit,near,far,box,w,d,solid,beam,wall,drum}=s
  const patina=0x426961,marble=0xe1d4ba
  if(!near){
    // An actual ten-metre recess separates the exhibit from the street.
    box(0,12,29,w-.44,24,37.6,granite)
    for(const k of both)box(k*26.33,14,5,16.8,28,11.7,marble)
    box(0,25.36,24,44,4.69,48.66,stone)
    box(0,28.17,24,41.11,1.36,43.21,bronze)
    drum(0,28.71,25,15.28,6.33,patina,15.28,24)
    drum(0,34.51,25,16.01,1.02,marble,16.01,24)
    s.dome(0,35.51,25,15.93,11.74,roof)
    drum(0,46.79,25,4.17,1.73,brass)
    if(far)return
    solid(0,24,w,d,49,23)
    solid(0,-4,37,8,2.56)
    solid(0,-12,34.1,8.61,2.48)
    for(let i=0;i<24;i++){
      const a=tau*i/24
      const pt=j=>[16.07*Math.sin(a)*Math.cos(j),35.54+11.86*Math.sin(j),25+16.07*Math.cos(a)*Math.cos(j)]
      for(let j=0;j<5;j++)beam(pt(j*.313),pt((j+1)*.313),.18,patina)
      drum(15.18*Math.sin(a),29.29,25+15.18*Math.cos(a),.73,4.66,ice,.73,6,lit)
    }
    s.art('twilight',0,13.12,10,36,19.8,.53)
    for(const side of both){
      box(side*17.73,14.86,5.16,.57,16.44,10.11,patina)
      box(side*17.73,21.31,5.16,.69,.26,9.94,brass)
      box(side*17.73,9.5,5.16,.69,.26,9.94,brass)
    }
    s.box(0,4.47,2,37,8.92,8.62,patina)
    s.box(0,7.92,-3.82,38.08,1.81,8.89,bronze)
    s.box(0,7.21,-3.94,37,.22,8.95,iron)
    s.box(0,23.88,-2.57,39.62,2.98,5.61,patina)
    s.sign(0,23.92,-5.48,29.02)
    s.box(0,1.21,-3.94,37,2.52,7.96,marble)
    s.stairs(0,-7.89,34.16,14,.177,.595,stone)
    for(const k of both){
      s.box(k*17.71,15.3,-1.69,1.48,26.94,5,limestone)
      s.solid(k*17.71,-2,1.52,4.51,26.94)
      s.glow(k*14.2,6,-7,25,ice,.83)
      s.glow(k*25.9,4,-4,18,gold,.74)
      s.stone(k*26.43,14.03,-1.04,17.33,28.12)
      for(const y of [1.14,7.12,22.31,27.75])box(k*26.43,y,-1.14,17.6,.67,1.44,marble)
      s.art('depths',k*26.42,10.59,-1.31,14,6.79,1.13)
    }
    for(const y of [1,6.32,18.74,23.99])box(0,y,29,w+.72,.47,38.51,marble)
    for(let i=-4;i<=4;i++)box(i*3.74,15.43,.1,.17,14.86,.31,copper)
    for(const y of [10.85,17.54,21.91])box(0,y,.12,35,.15,.17,brass)
  }else{
    skeleton(s)
    for(let j=-3;j<=3;j++){
      box(j*4.84,22.31,-2.59,.27,.21,4.94,bronze)
      box(j*4.84,22.3,-2.79,.12,.27,2.66,ice,lit)
    }
    if(b.panes)s.f.wall(b.panes,0,15.58,.35,35,14.22,undefined,0x8ecaea)
    for(let i=-3;i<=3;i++){
      const x=i*4.58
      s.art('concourse',x,4.74,-2.46,4.54,4.54,1.28)
      if(i%2===0)s.doors(x,2.49,-2.61,3.4,bronze)
      box(x,6.99,-5.14,3.86,.08,.33,ice,lit)
      s.halo(x,6.92,-5.14,4.6,ice,.42)
      box(x,21.98,4,.43,.44,2.11,ice,lit)
    }
    for(const k of both){
      for(let j=0;j<4;j++)s.column(k*(14.05+j*1.25),-6.75,2.47,4.81,.32,stone)
      for(let j=0;j<3;j++){
        const x=k*(26.43+(j-1)*4.68)
        s.window(x,15.02,-1.35,3.12,6.54,0,bronze,true)
        s.art('hearth',x,17.57,-1.46,2.79,4.67)
        s.window(x,2.08,-1.36,3.6,3.71,0,granite)
        s.art(j===1?'concourse':'twilight',x,3.91,-1.52,3.4,3.14,.85)
        wall(x,3.91,-1.61,.12,3.14,bronze)
      }
      beam([k*14,3.47,-7.93],[k*14,1.16,-16.08],.16,brass)
      for(let j=0;j<7;j++)box(k*14,2.86-j*.35,-8.41-j*1.17,.097,1.14,.097,bronze)
      for(let j=0;j<8;j++)box(k*(19.6+j*1.92),24.76,-1.28,.78,2.86,.57,bronze)
    }
  }
  for(const k of [-1,0,1]){
    const face=s.flank(k)
    if(!near){
      face.stone(0,11.94,.013,face.w,23.96)
      face.glow(0,4,-2,19,gold,.76)
      if(k){
        face.box(k*-19.18,13.98,-.12,10.19,28.15,.42,marble)
        face.stone(k*-19.57,14.02,-.45,10.57,27.81)
        face.art('seal',k*-19,15.09,-.69,8,4)
        for(const y of [1.12,7.12,22.31,27.75])face.box(k*-19.2,y,-.62,11.31,.63,1.26,marble)
        for(const a of both)face.box(k*(-19.38+a*4.63),14.02,-.58,.77,27.77,.91,marble)
        for(let i=-2;i<=2;i++)face.box(k*(-19.25+i*1.68),24.76,-.75,.66,2.86,.76,bronze)
      }else{
        face.art('depths',0,12.38,-.29,16.2,8.22)
        face.box(0,5.33,-.48,17,.65,1.69,patina)
        face.sign(0,6.76,-.31,17)
      }
    }
    if(k)for(const x of [-21.22,-17.5]){
      fanlight(face,k*x,1.72,-.72,2.58,4.66,'twilight',bronze)
      fanlight(face,k*x,8.57,-.72,2.58,3.75,'hearth',bronze)
    }
    const n=k?6:11
    for(let j=0;j<n;j++){
      const x=(j-(n-1)*.5)*6.03+(k?5.22*k:0)
      if(!k&&Math.abs(x)<9){
        if(near)face.doors(x*.76,.06,-.49,3.37,patina)
        continue
      }
      if(near){
        face.window(x,1.7,-.23,4.72,3.69,0,slate)
        face.art('twilight',x,3.59,-.3,4.38,3.29,.79)
        for(let i=-1;i<=1;i++)face.wall(x+i*1.23,3.55,-.38,.091,3.62,bronze)
      }
      fanlight(face,x,7.16,-.26,4.61,10.79,j%3?'hearth':'twilight',marble)
      if(!near)face.box(x,21.46,-.12,3.18,1.77,.61,stone)
    }
  }
  for(const k of both){
    bed(s,20*k,-12.71,4.55,4.61,.8,granite)
    bench(s,26*k,-8.3,4.13)
  }
}

const verdigris=0x508f84,green=0x1a4946,mint=0x9dffcd

// The central gallery is taller and projects eight metres past both orchid
// halls. Real foliage sits between the outer shell and the lit inner screen.
function palmHouse(s,x,r,y,rise,setback){
  const {at,b,box,body,lit,near,d}=s
  const end=d-setback,L=end-setback,mid=d*.5
  const steps=s.max?24:16
  const p=(i,v,k=0)=>at(x+(r+k)*Math.cos(i*Math.PI/steps),y+(rise+k)*Math.sin(i*Math.PI/steps),v)
  if(!near){
    s.solid(x,mid,2*r,L,y+rise,y*.57)
    box(x,.51,mid,r*2,1.02,L,stone)
    box(x,y*.5,mid,r*2-18,y,Math.max(2,L-26),green)
    for(let i=0;i<steps;i++){
      body.quad(p(i,setback),p(i+1,setback),p(i+1,end),p(i,end),i%2?0x406475:0x36596c)
      if(i%2===0)body.quad(p(i,setback,.18),p(i+.125,setback,.18),p(i+.125,end,.18),p(i,end,.18),verdigris)
    }
    box(x,y+rise+.29,mid,1.66,.72,L+.95,green)
    box(x,y+rise+.74,mid,.85,.18,L+.34,bronze)
    for(let j=0;j<=10;j++){
      const v=setback+L*j/10
      s.drum(x,y+rise+.77,v,.24,j%5?.87:2.78,brass,.04,7)
      if(!j||j===10)continue
      for(let i=0;i<steps;i++)body.quad(p(i,v-.17,.28),p(i+1,v-.17,.28),p(i+1,v+.17,.28),p(i,v+.17,.28),green)
    }
  }
  for(const back of [false,true]){
    const a=back?s.flank(0):s,X=back?-x:x,V=setback
    if(!near){
      lunette(a,'palmGlass',X,y,V+.14,r,rise,steps)
      a.arch(X,y,V-.21,r+.3,rise+.3,.6,green)
      a.arch(X,y,V-.39,r*.63,rise*.63,.31,verdigris)
      for(let j=0;j<=12;j++){
        const t=j*Math.PI/12
        a.beam([X,y,V-.24],[X+r*Math.cos(t),y+rise*Math.sin(t),V-.24],.25,green)
      }
      a.arch(X,y,V-.54,r*.17,rise*.17,.71,bronze)
      a.box(X,y,V-.13,2*r+.67,.68,1.32,green)
      for(let j=-4;j<=4;j++){
        const u=X+j*r/4
        a.box(u,y*.5,V,.32,y,.52,verdigris)
        a.box(u,1.78,V-.09,.75,2,.8,green)
      }
      for(let j=1;j<4;j++)a.box(X,1+(y-1)*j/4,V-.11,r*2,.2,.26,green)
      for(const k of both){
        const u=X+k*r*.5
        a.art('canopy',u,(y+1)/2,V+12.75,r+.38,y-1)
        a.glow(u,3,V+4,14,mint,1.11)
      }
    }else{
      for(let j=0;j<8;j++){
        const u=X+(j-3.5)*r/4
        if(b.panes)a.f.wall(b.panes,u,(1+y)/2,V+.12,r/4,y-1,undefined,0x86d7cb)
        for(const k of both)a.wall(u+k*r/24,(1+y)/2,V,r*.0042,y-1,green)
        a.arch(u,y-2.78,V-.32,r/8,2.18,.15,green)
        a.box(u,y-.56,V-.23,.25,.25,.19,brass)
      }
      a.arch(X,y,V-.61,r*.9,rise*.9,.14,brass)
      for(let j=-4;j<=4;j++){
        const u=X+j*r/4
        a.box(u,y-.68,V-.26,.73,.33,.78,brass)
        a.box(u,2.76,V-.26,.93,.24,.82,bronze)
      }
      a.wall(X,y,V-.83,r*2,.087,gold,lit)
    }
  }
}

function conservatory(s){
  const {b,near,box,lit,d}=s
  if(s.far)return
  palmHouse(s,0,20,18,14.1,0)
  for(const k of both){
    palmHouse(s,k*38.75,18.75,11.8,8.65,8)
    const a=s.flank(k)
    if(!near){
      box(20*k,9,d/2,.24,18,d,0x255555)
      box(k*38.75,7,d/2,1,14,d-21,green)
      box(k*20,13,d/2,.55,.44,d,verdigris)
      for(const x of [18,34])s.glow(x*k,1,-11,10,mint,.9)
      for(const x of [28,49]){
        s.halo(x*k,4.67,5,2.47,gold)
        s.glow(x*k,4.61,5,12,gold)
      }
      for(const i of [-1,0,1]){
        a.art('canopy',i*19.63,6.37,8.91,19.73,10.8)
        a.glow(i*19.63,4.81,3.87,14,mint)
      }
      for(const j of [1,4,7,10])a.box(0,j+.06,0,d-16.26,.19,.26,verdigris)
      for(let i=-5;i<=5;i++)a.box(i*5.86,5.83,0,.41,11.81,.42,green)
      a.box(0,11.7,0,d-15,.39,.87,green)
      a.box(0,11.5,-.17,d-15,.085,.63,bronze)
    }else{
      for(let i=-5;i<5;i++){
        const u=(i+.5)*5.86
        a.arch(u,8.73,-.23,2.93,2.73,.22,verdigris)
        if(b.panes)a.f.wall(b.panes,u,6.34,.08,5.84,10.55,undefined,0x78c1cf)
        for(const j of [-1,0,1])a.wall(u+j*1.35,6.42,-.11,.073,10.63,green)
        a.box(u,9.85,-.14,1.35,.28,.31,brass)
      }
      for(let j=-4;j<=4;j++)a.box(j*6.39,2.14,-.22,1.32,2.3,.69,green)
      for(const a of [s,s.flank(0)]){
        a.doors(k*38.75,.08,6.98,4.69,green)
        a.box(k*38.75,4.33,6.18,12.91,.39,4,green)
        a.box(k*38.75,4.13,4.37,12.92,.13,.18,brass)
        a.art('orchid',k*38.75,7.26,7.45,10.74,4.99)
        for(const j of both)a.column(k*38.75+j*5.8,4.82,0,4.1,.19,verdigris)
      }
    }
    for(const x of [18,34])bed(s,k*x,-11,10.21,4.58,.77,green)
    bench(s,k*24,-9.6,4.87)
    for(let i=0;i<3;i++){
      const x=k*(17.3-3.04*i),v=-18-11*i
      if(near){
        s.drum(x,0,v,.62,1.07,green,.47)
        s.drum(x,1.67,v,.57,.53,bronze,.09)
      }else{
        box(x,.87,v,.72,1.64,.72,green)
        box(x,1.41,v,.79,.58,.79,gold,lit)
        s.glow(x,1.5,v,10.9,gold)
        s.halo(x,1.46,v,3.47,gold)
        s.solid(x,v,.9,.9,2)
      }
    }
  }
  if(!near){
    box(0,6.25,-1.04,22,1.86,2.57,green)
    s.sign(0,6.25,-2.42,19.2)
    box(0,5.01,-2.65,23,.75,6.19,green)
    box(0,4.81,-5.8,22.76,.14,.18,brass)
    box(0,2.41,-.91,21,4.83,2,stone)
    s.solid(0,-.97,21,1.94,4.8)
    for(const x of [-10,-4,4,10]){
      s.glow(x,4.35,-5,9,gold,.88)
      s.halo(x,4.22,-5,2,gold)
      s.solid(x,-5.02,.51,.51,4.82)
    }
    return
  }
  for(let i=-1;i<=1;i++)s.doors(i*6.9,.08,-2.04,5.71,green)
  for(const x of [-10,-4,4,10]){
    s.column(x,-5.02,0,4.7,.21,green)
    box(x,4.38,-4.56,1,.08,.67,gold,lit)
  }
  for(const v of [0,1])for(const k of both){
    const a=v?s.flank(0):s
    if(v)a.doors(k*3.5,.08,-.39,5.46,green)
    a.column(k*15,-.58,.1,17.9,.38,green)
    for(const y of [4.24,8.15,15.29]){
      a.box(k*15,y,-.56,1.25,.19,1.28,bronze)
      a.box(k*15,y+.23,-.56,1.22,.25,1.24,gold,lit)
    }
  }
}

export const heritage={cathedral,museum,glass:conservatory}
