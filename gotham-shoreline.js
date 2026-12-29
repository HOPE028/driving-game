import {both,tau,brass,bronze,gold,coal,iron,ice,slate,glass,limestone} from './gotham-masonry.js'
import {hip,cladding,fanlight,roundel,bed,bench} from './gotham-ornament.js'

const soot=0x333744,granite=0x8e94a3,paint=0xffc354,red=0xff3a23,sodium=0xff9c51
const brick=0x964738,copper=0x41746f

// A line of steel-wire stanchions, continuous across each coping and
// turned into the enclosure so passing traffic sees the wire in profile.
function wire(s,y,v,w,n){
  for(let i=0;i<=n;i++){
    const u=w*(i/n-.5)
    s.beam([u,y,v],[u,y+1.48,v+.51],.093,iron)
  }
  for(const a of [.4,.8,1.2,1.48])s.wall(0,y+a,v+a*.35,w,.045,coal)
}

function flood(s,u,y,v,light=ice){
  s.box(u,y+.22,v+.08,1.07,.53,.63,iron)
  s.wall(u,y+.21,v-.247,.9,.32,light,s.lit,1.3)
  s.halo(u,y+.21,v-.27,4.5,light,.82)
}

// Tapered octagonal guard towers. The lamps, roof overhang and the
// cantilevered gallery remain readable from the far end of the bridge.
function watch(s,u,v,H){
  const {near,lit,drum,solid}=s
  if(!near){
    drum(u,0,v,6.17,H,soot,4.45,8)
    solid(u,v,10.86,10.86,H+8,H)
    drum(u,H-.73,v,4.67,2.16,slate,6.54,8)
    drum(u,H+1.4,v,6.91,.81,granite,6.91,8)
    drum(u,H+2.16,v,5.32,3.89,0x526370,5.76,8)
    drum(u,H+2.8,v,5.44,2.52,0xffc281,5.73,8,lit)
    drum(u,H+5.94,v,6.85,.52,iron,6.85,8)
    drum(u,H+6.45,v,6.86,2.28,slate,1.07,8)
    drum(u,H+8.68,v,.21,2.44,iron,.12,6)
    drum(u,H+11,v,.31,.46,red,.28,6,lit)
    s.halo(u,H+11.27,v,3,red)
    s.glow(u,H-2,v,23,ice,.46)
    return
  }
  cladding(s,u,0,v,6.24,4.52,H-.16,8,0x999fac)
  for(let i=0;i<8;i++){
    const a=tau*(i+.5)/8
    const f=s.wing(u+6.39*Math.sin(a),v-6.39*Math.cos(a),5.33,.28,a)
    f.box(0,H+2.7,.18,5.24,.072,.102,iron)
    f.box(0,H+3.33,.18,5.24,.086,.105,iron)
    for(const t of [-2.51,0]){
      f.box(t,H+2.81,.18,.082,1.31,.091,iron)
      f.beam([t*.81,H+2.36,1.56],[t*.88,H+5.97,1.02],.24,iron)
    }
    f.box(0,H+4.8,1.08,4.59,.125,.12,iron)
    for(let j=0;j<3;j++){
      const y=H-3.83-j*4.67
      const face=6.53-(6.24-1.72*y/(H-.16))*Math.cos(Math.PI/8)
      f.box(0,y,face-.037,.89,1.77,.29,coal)
      f.wall(0,y,face-.209,.49,1.39,(i+j)%3?glass:sodium,(i+j)%3?f.body:lit)
      f.wall(0,y,face-.231,.056,1.43,iron)
      f.box(0,y-.91,face-.18,1.24,.16,.44,granite)
    }
    if(i%2===0)flood(f,0,H+1.56,-.18)
  }
}

function perimeter(t,w){
  const {near,box}=t
  if(!near){
    box(0,6.08,1.7,w,12.16,3.4,soot)
    t.solid(0,1.7,w,3.4,12.16)
    box(0,12.14,1.7,w+.2,.67,4.3,granite)
    return
  }
  const n=Math.round(w/7)
  t.stone(0,6.25,-.04,w,11.31,0x797e8e)
  box(0,.91,1.64,w,1.82,4.17,iron)
  box(0,10.46,1.63,w,.53,4.09,granite)
  for(let i=1;i<n;i++){
    const u=w*(i/n-.5)
    box(u,5.97,1.72,1.19,11.93,5.65,slate)
    box(u,1.47,1.72,1.66,2.94,6.32,slate)
    if(i%3===0)flood(t,u,11.04,-1.41)
  }
  wire(t,12.4,-.11,w,n*2)
}

function* prison(s){
  const {box,near,solid,lit,body}=s
  for(const k of both){
    checkpoint(s,k)
    perimeter(s.wing(k*49,7.7,64,3.4),64)
    perimeter(s.flank(k).wing(0,6.7,86,3.4),86)
    if(near)yield
    watch(s,79*k,7,27)
    watch(s,79*k,91,23)
    watch(s,k*13.41,3,33)
  }
  perimeter(s.flank(0).wing(0,6.7,158,3.4),158)
  // Two cell wings, two fenced yards and the inner processing building.
  for(const k of both){
    const t=s.wing(k*55,49,32,66)
    if(!near){
      t.level(0,32,24,66,7,0x999fa8)
      t.solid(0,33,32,66,24)
      hip(t,0,24,33,33,67,4.28,17,iron)
      t.box(0,27.56,33,20,2,7,slate)
    }
    for(const face of [t,t.flank(0),t.flank(1),t.flank(-1)]){
      if(near)yield
      if(!near){
        face.box(0,23.74,0,face.w+.42,.78,1,granite)
        continue
      }
      const n=Math.round(face.w/4)
      face.stone(0,12,-.038,face.w,23.92,0x91888b,'kiln')
      for(let i=0;i<n;i++){
        const u=face.w*((i+.5)/n-.5)
        if(i)face.box(u-.5*face.w/n,12,-.27,.67,24,.73,slate)
        for(let j=0;j<5;j++){
          const y=3.2+4.39*j
          face.wall(u,y,-.135,2.11,2.52,coal)
          const on=(7*j+i*i+2*i)%9<4
          face.wall(u,y,-.182,1.79,2.12,on?sodium:glass,on?lit:body,.69)
          for(let a=-1;a<=1;a++)face.wall(u+.45*a,y,-.239,.091,2.21,iron)
          face.wall(u,y+.39,-.241,1.9,.1,iron)
          face.box(u,y-1.22,-.21,2.37,.22,.51,granite)
        }
      }
    }
  }
  if(!near){
    s.level(0,78,21,37,7,0xa8adb7,0,68.5)
    solid(0,68.5,78,37,21)
    box(0,21,68.5,79,1.34,38,granite)
    s.level(21.6,26,10.2,19,7,0x8b8294,0,68)
    hip(s,0,31.8,68,27,20,4.17,11,slate)
    box(0,13.08,6.5,23,11.84,13,slate)
    box(0,19.38,6.5,24,.84,14.4,granite)
    for(const k of both){
      box(k*8.73,4.67,6.5,3.46,9.34,13,granite)
      solid(k*8.73,6.5,3.46,13,19.8)
      for(const v of [-5.84,-24,-43,-62,-81,-100]){
        const u=k*9.78
        box(u,3.55,v,.24,7.1,.24,iron)
        box(u,7.1,v,1.17,.23,.76,sodium,lit)
        solid(u,v,.29,.29,7.23)
        s.glow(u,4.34,v,16,sodium,.73)
      }
      for(const v of [-7,8,23,39])s.glow(k*5,4.8,v,14,ice,.98)
    }
    s.ground(0,-32,14,162,0x42404a,.1)
    box(0,9.37,50,22,18.74,.8,granite)
    box(0,4.52,49.41,13.1,9.04,.53,iron)
    box(0,14.73,-.21,18.04,4.22,.84,coal)
    s.sign(0,14.74,-.69,17.4)
    return
  }
  s.stone(0,13.36,-.061,21.03,11.4,0x898e9a)
  s.stone(0,13.36,13.06,21.03,11.4,0x898e9a)
  for(const k of both){
    const u=k*7
    for(let j=0;j<13;j++)box(u,3.59,j+.5,.21,7.18,.11,iron)
    for(let j=0;j<8;j++)box(u,7.51,-.21+j*.53,.24,.28,.85,granite)
    s.wall(k*6.24,8.84,-.163,.41,.49,0x38f5a6,lit)
    s.wall(k*5.51,8.84,-.18,.41,.49,coal)
    flood(s,k*5.47,11.37,-.93)
    s.wall(k*3.2,7.73,-.172,5,.6,coal)
    for(let j=0;j<6;j++)s.beam([k*(.71+.78*j),7.46,-.246],[k*(1.1+.78*j),8,-.246],.27,paint,body,0)
    s.ground(k*6.81,-32,.13,161,paint,.122,body)
    s.art('restricted',k*7.92,3.5,-.271,1.48,.74)
    const tunnel=s.wing(k*8.73,6.5,3.46,13).flank(-k)
    for(const h of [1.24,1.56,5.05,5.28])tunnel.box(0,h,-.173,13,.096,.081,h<2?paint:slate)
    for(let i=-2;i<=2;i++){
      tunnel.box(2.5*i,3.49,-.18,1.45,2.21,.25,iron)
      tunnel.art('twilight',2.5*i,3.49,-.348,1.16,1.93,1.25)
      for(let j=-1;j<=1;j++)tunnel.wall(2.5*i+.28*j,3.49,-.41,.058,2.21,bronze)
    }
    for(let i=0;i<4;i++)box(k*(.69+1.58*i),4.51,49.03,.14,8.95,.24,soot)
    s.halo(k*4.31,9.4,48.9,5,red)
    s.wall(k*4.31,9.4,48.9,.59,.3,red,lit)
  }
  for(let i=0;i<12;i++)s.ground(0,-105+i*13,.14,6,limestone,.12,body)
  for(const v of [1,6.5,12]){
    box(0,7.09,v,14.07,.28,.35,iron)
    box(0,6.88,v,8.03,.14,.21,ice,lit)
  }
  s.stone(0,9.36,49.561,22,18.6,0x98a1ac)
  for(const k of both){
    const u=k*8.75
    s.box(u,9.35,49.03,1.63,18.7,1.68,soot)
    for(const y of [2,6,10,14,18])s.box(u,y,49.02,1.79,.41,1.89,granite)
    for(let i=0;i<4;i++)s.box(u,.66+i*.31,48.05,1.39,.127,.082,paint)
    s.box(u,5.33,47.96,.5,3.12,.16,coal)
    s.wall(u,5.34,47.82,.26,2.82,ice,lit)
    s.halo(u,5.34,47.76,2.84,ice)
    flood(s,u,17.46,47.87)
    s.stone(k*25.02,10.54,49.935,28.07,20.91,0xa2b0b2,'kiln')
    for(let i=0;i<6;i++){
      const a=k*(13.44+4.61*i)
      for(let j=0;j<4;j++){
        const y=2.6+j*4.64
        s.art((i+j)%3?'twilight':'hearth',a,y,49.86,2.72,2.75)
        s.box(a,y-1.42,49.67,3.32,.26,.79,granite)
        for(let n=-2;n<=2;n++)s.wall(a+n*.46,y,49.73,.12,2.77,iron)
        s.wall(a,y+.51,49.72,2.8,.13,iron)
      }
    }
    for(const y of [.96,9.89,19.17])s.box(k*25,y,49.64,28,.54,.86,slate)
  }
  s.ground(0,42.05,13.41,.43,paint,.126,body)
  s.box(0,16.33,49.23,13,.43,1.84,slate)
  s.box(0,16.05,48.65,12.41,.14,.17,ice,lit)
  s.art('restricted',0,12.73,49.43,12.4,6.2)
  for(let i=0;i<11;i++)box(0,.51+i*.758,49.08,12.82,.14,.18,slate)
  for(let i=-3;i<=3;i++)s.window(i*2.61,9.29,-.175,1.75,1.73,i%3?ice:null,iron)
  wire(s,19.76,.31,18.6,6)
}


// Staffed inspection windows flank the clear approach. The outer lanes
// retain enough space to pull a car aside without hitting a lamp base.
function checkpoint(s,k){
  const {near,box,solid,lit,body}=s
  const booth=s.wing(k*10.21,-33,5,6)
  if(!near){
    booth.box(0,1.77,3,5,3.54,6,slate)
    booth.box(0,3.54,3,6.43,.37,7.38,iron)
    booth.solid(0,3,5,6,3.73)
    booth.glow(0,2.8,0,11,ice)
    for(let j=0;j<4;j++){
      const u=k*(16.45+2.52*j),v=-6-j*12.81
      box(u,.5,v,.84,1,11,granite)
      solid(u,v,.84,11,1)
    }
  }else{
    box(k*6.99,3.71,-33,2.53,.18,.24,iron)
    box(k*6.14,3.52,-33,.42,.43,.83,granite)
    s.wall(k*6.14,3.54,-33.44,.32,.23,coal)
    s.wall(k*6.14,3.53,-33.45,.1,.1,red,lit)
    s.ground(k*3.39,-37.66,6.64,.29,limestone,.134,body)
    for(let j=0;j<4;j++){
      const u=k*(16.45+2.52*j),v=-6-j*12.81
      box(u,.81,v,.54,.93,10.95,granite)
      for(let i=-4;i<=4;i++)box(u,1.31,v+i,.56,.084,.94,i%2?paint:iron)
    }
  }
  for(const f of [booth,booth.flank(0),booth.flank(k),booth.flank(-k)]){
    if(!near){
      f.wall(0,2.24,-.057,f.w-.31,1.89,glass)
    }else{
      f.art('twilight',0,2.17,-.094,f.w-.5,1.64,1.37)
      f.box(0,1.29,-.14,f.w,.14,.42,iron)
      for(const u of [-1,1])f.box(u*f.w*.202,2.21,-.137,.12,1.94,.12,iron)
      f.box(0,3.31,-.48,f.w*.57,.063,.23,ice,lit)
      f.stone(0,.65,-.03,f.w,1.16,0xa4b0c6)
    }
  }
}

// Red and white bands are painted onto the brick, with separate iron
// collars, ladders, catwalks and beacon housings at the top.
function stack(s,u,v,H){
  const {drum,near,far,lit}=s
  const r=5.27,R=2.87,n=far?9:20
  const radius=y=>r+(R-r)*y/H
  if(!near){
    drum(u,0,v,r,H,brick,R,n)
    for(let i=0;i<3;i++){
      const y=H-27+i*10
      drum(u,y,v,radius(y)+.073,5,limestone,radius(y+5)+.073,n)
    }
    drum(u,H-.14,v,3.46,1.03,iron,3.46,n)
    drum(u,H+.92,v,3.19,.2,coal,3.19,n)
    drum(u,H+1.08,v-.43,.43,1.06,red,.43,7,lit)
    if(far)return
    s.halo(u,H+1.59,v-.43,6.8,red,.94)
    s.solid(u,v,9.4,9.4,H)
    return
  }
  cladding(s,u,0,v,r+.042,R+.042,H,n,0xe1cabc,'kiln')
  for(let i=1;i<13;i++){
    const y=H*i/13,w=radius(y)+.12
    drum(u,y,v,w,.32,iron,w,n)
    if(i%4===0){
      drum(u,y,v,w+1,.49,slate,w+1,n)
      drum(u,y+1.54,v,w+.96,.085,bronze,w+.96,n)
      for(let j=0;j<14;j++){
        const a=j*tau/14
        s.box(u+(w+.92)*Math.cos(a),y+1,v+(w+.92)*Math.sin(a),.11,1.24,.11,bronze)
      }
    }
  }
  for(const k of both)s.beam([u+k*.39,26,v-radius(26)-.34],[u+k*.39,H,v-R-.33],.11,steel)
  for(let y=27;y<H;y+=.56)s.box(u,y,v-radius(y)-.34,.92,.065,.081,steel)
}

const steel=0x8696a5
function* turbineHall(s){
  const {near,far,box,lit}=s
  const w=104,H=29,d=53
  const t=s.wing(0,d/2,w,d)
  for(let i=-1;i<=1;i++)stack(s,i*39,67,i?98:113)
  if(!near){
    box(0,H/2,d/2,w,H,d,brick)
    box(0,H,d/2,w+1,.93,d+1,iron)
    box(0,H+2.72,d/2,w-7,5.44,15,slate)
    hip(t,0,H+5.44,d/2,w-6,16,3.52,w-14,iron)
    for(const k of both)box(0,H+2.67,d/2+k*7.54,w-10,2.37,.13,sodium,lit)
    if(far)return
    t.solid(0,d/2,w,d,H)
    t.glow(0,15,0,34,sodium,.9)
    for(let j=-1;j<=1;j++){
      const u=j*39
      box(u,14.34,57.5,5.42,6.5,11,slate)
      box(u,15.42,57.5,6.37,.73,10.16,steel)
      box(u,13,73.44,4.7,26,4.29,brick)
      s.solid(u,73.44,4.7,4.29,26)
      s.glow(u,13,61,28,sodium,.78)
    }
  }
  if(near)for(let j=-1;j<=1;j++){
    yield
    const u=j*39
    const base=s.wing(u,73.44,4.7,4.29)
    for(const a of [base.flank(0),base.flank(1),base.flank(-1)]){
      a.stone(0,13,-.038,a.w,25.97,0xf6d2c0,'kiln')
      for(const y of [1,14,25.82])a.box(0,y,-.15,a.w+.5,.53,.62,slate)
      a.box(0,4.35,-.19,a.w*.58,5.84,.43,iron)
      for(let i=0;i<18;i++)a.wall(0,1.85+i*.28,-.44,a.w*.51,.085,steel)
      flood(a,0,7.56,-.62,sodium)
    }
    for(let i=-2;i<=2;i++){
      box(u,14.34,57.26+i*2.05,5.99,6.96,.22,steel)
      box(u,18.46,57.26+i*2.05,5.99,.14,.14,steel)
      for(const k of both)box(u+k*2.91,18,57.26+i*2.05,.12,1,.12,steel)
    }
    for(const k of both)box(u+k*2.92,18.43,57.43,.13,.13,9.89,steel)
  }
  for(const f of [t,t.flank(0),t.flank(-1),t.flank(1)]){
    if(near)yield
    const front=f===t,west=f.w===d
    const n=west?6:11,pitch=f.w/n
    if(near){
      f.stone(0,15,-.044,f.w,27.26,0xffded0,'kiln')
      f.box(0,1,-.24,f.w,2,.71,soot)
      for(const y of [2,23.9,27.84])f.box(0,y,-.28,f.w+.18,.35,.74,steel)
    }
    for(let i=0;i<n;i++){
      const u=pitch*(i+.5-n/2)
      const door=front&&i===5
      const sideDoor=west&&i===2
      const y=door?11.32:sideDoor?8.55:front&&Math.abs(i-5)===1?5.03:3,H=23.25-y
      fanlight(f,u,y,-.121,pitch*.71,H,i%3?'furnace':'twilight',steel,i%3?1.43:1.14)
      if(!near){
        f.box(u-pitch/2,14,-.2,.96,28,1.72,brick)
        if(i%3===1||door)f.glow(u,7,-2.48,19,i%3?sodium:ice,.89)
        if(sideDoor||door){
          f.box(u,y/2,-.21,pitch*.79,y,.63,iron)
          f.box(u,y-.48,-1.36,pitch*.86,.33,3,slate)
          f.box(u,y-.69,-2.59,pitch*.74,.12,.12,ice,lit)
        }
        continue
      }
      const a=u-pitch/2
      f.stone(a,14,-1.11,.94,28,0xe0c6c6,'kiln')
      for(const h of [1,20.76,25.26,27.21])f.box(a,h,-.37,1.44,h===1?2:.44,1.93,granite)
      for(const k of both){
        f.box(u+k*pitch*.185,y+(H-3.23)*.5,-.28,.14,H-3.21,.21,iron)
        f.box(u+k*pitch*.383,y-.24,-.31,.44,.47,.68,granite)
        if(!door){
          f.box(u+k*1.13,25.68,-.119,1.74,1.78,.27,iron)
          for(let j=0;j<6;j++)f.wall(u+k*1.13,25.19+j*.21,-.28,1.56,.069,steel)
        }
      }
      if(door||sideDoor){
        for(let j=0;j<14;j++)f.wall(u,y*(j+.5)/16,-.583,pitch*.73,.11,steel)
        if(door){
          f.art('utility',u,5.12,-.62,6.9,3.45)
          for(const k of both)f.doors(u+k*7.14,0,-.45,2.69,iron,ice)
        }
      }
      if(!west&&i%2===1)flood(f,a,19.92,-1.59,sodium)
    }
  }
  if(!near){
    box(0,26,-1.55,28.1,3.89,.64,iron)
    s.sign(0,26,-1.92,26.9)
    for(const k of both){
      box(k*22,6.7,-13,25.48,1.56,1.18,slate)
      box(k*22,6.71,-13.68,25.24,.38,.28,sodium,lit)
      for(let j=0;j<4;j++){
        const u=k*(10+j*8)
        box(u,3.04,-13,.56,6.08,1,steel)
        s.solid(u,-13,.56,1,6.08)
        s.glow(u,4.39,-13.63,13,sodium,.8)
      }
    }
  }else{
    for(const k of both){
      for(let i=0;i<3;i++){
        const u=k*(14+8*i)
        s.beam([u-4,6.26,-13.86],[u-2,7.34,-13.86],.16,steel)
        s.beam([u-2,7.34,-13.86],[u,6.26,-13.86],.16,steel)
        s.beam([u,6.26,-13.86],[u+2,7.34,-13.86],.16,steel)
        s.beam([u+2,7.34,-13.86],[u+4,6.26,-13.86],.16,steel)
        for(let j=0;j<4;j++){
          const a=u+k*(j-1.5)*2
          box(a,7.62,-13,.24,.72,.25,iron)
          for(let j=0;j<4;j++)s.drum(a,7.89+.23*j,-13,.35,.15,copper,.24,8)
        }
        for(const e of both){
          const a=u+4*e
          s.beam([a,4.2,-13],[a-1.44*e,5.94,-13],.26,steel)
          if(i&&k*e<0)continue
          box(a,1.24,-13,1.03,2.48,1.28,soot)
          for(let j=0;j<3;j++)box(a,1.34+j*.43,-13,1.06,.2,1.31,paint)
        }
      }
      for(const a of [1.39,1.87]){
        box(0,26+k*a,-1.96,27.59,.079,.11,brass)
        box(k*22,4.75+a,-13,25.89,.113,1.36,steel)
      }
    }
  }
}

// The river customs house has a lower bonded store on either side of
// a copper-roofed exchange. Arched doors lead to the inspection quay.
function bonded(s){
  const {near,w,d,box,solid,lit}=s
  if(!near){
    box(0,9.85,d/2,w,19.7,d,0x916558)
    solid(0,d/2,w,d,19.7)
    hip(s,0,19.7,d/2,w+1.3,d+1.3,5.12,8,copper)
    box(0,19.64,d/2,w+1.54,.69,d+1.52,limestone)
    for(const k of both){
      box(k*6.81,23.22,d*.65,2.11,5.87,2.82,brick)
      box(k*6.81,26.1,d*.65,2.42,.51,3.08,granite)
      s.glow(k*6,3.68,-1.36,15,sodium,.83)
    }
  }
  for(const f of [s,s.flank(0),s.flank(-1),s.flank(1)]){
    const front=f.w===w,n=front?3:6
    if(near){
      f.stone(0,11.44,-.038,f.w,16.02,0xf0c9b8,'kiln')
      f.stone(0,1.78,-.039,f.w,3.49,0xbab6b6)
      for(const y of [.62,3.61,10.84,18.72])f.box(0,y,-.18,f.w+.44,.39,.67,limestone)
    }
    for(let i=0;i<n;i++){
      const u=f.w*((i+.5)/n-.5)
      fanlight(f,u,11.85,-.107,3.49,5.93,(i+1)%3?'hearth':'twilight',limestone,.98)
      if(front&&i===1){
        if(!near){
          f.box(0,4.68,-.11,6.06,9.36,.41,iron)
          f.box(0,9.34,-.91,6.84,.54,2.29,copper)
        }else{
          for(let a=0;a<19;a++)f.wall(0,.44+a*.44,-.342,5.85,.051,granite)
          for(const k of both){
            f.box(k*3.1,4.58,-.29,.51,9.16,.8,limestone)
            f.beam([k*3.07,7.61,-.28],[k*3.07,9.14,-1.84],.14,iron)
          }
          f.art('customs',0,5.8,-.39,5.71,2.86)
          flood(f,0,8.74,-1.59,gold)
        }
      }else{
        fanlight(f,u,1.71,-.102,3.55,8.28,i%2?'twilight':'hearth',limestone,1.48)
      }
      if(!near)continue
      const a=u-f.w/(2*n)
      f.box(a,9.8,-.17,.91,19.6,.92,0xc2af98)
      for(let j=0;j<6;j++)f.box(a,.34+j*.59,-.33,1.22,.55,1.03,limestone)
      for(const j of [10.64,17.89,18.48,18.92])f.box(a,j,-.3,1.32,.34,1.15,limestone)
    }
    if(near)for(let i=0;i<4*n;i++)f.box(f.w*((i+.5)/(4*n)-.5),19.08,-.67,.4,.43,.61,limestone)
  }
}

function* customs(s){
  const {near,lit,box,drum,solid}=s
  for(const k of both){
    bonded(s.wing(k*29.66,29.5,23.68,48))
    if(near)yield
    bed(s,k*24,-7.25,15.81,5.04,.78,iron)
    bench(s,k*24,-10.48,5.37)
  }
  if(!near){
    box(0,12.62,29.5,35.64,25.24,59,0xaf9f86)
    solid(0,29.5,35.64,59,25.24)
    box(0,25.1,29.5,36.84,.76,60.5,limestone)
    hip(s,0,25.43,29.5,36.71,60.27,6.42,14,copper)
    drum(0,30.81,29.5,7.47,6.74,limestone,7.05,16)
    drum(0,32.09,29.5,7.48,4.26,0xffce89,7.39,16,lit)
    s.dome(0,37.54,29.5,7.97,5.75,copper,8)
    drum(0,42.81,29.5,.67,1.92,brass,.18,8)
  }else{
    for(let i=0;i<16;i++){
      const a=tau*i/16
      drum(7.52*Math.sin(a),31.98,29.5+7.52*Math.cos(a),.31,5.61,bronze,.27,8)
    }
    for(const y of [31.93,36.74,37.18])drum(0,y,29.5,7.81,.33,bronze,7.81,16)
    for(const k of both)for(let i=-3;i<=3;i++)s.beam([i*2.26,31.89,29.5],[i*4.95,25.56,29.5+k*30.04],.18,bronze)
  }
  for(const f of [s,s.flank(0)]){
    if(near)yield
    if(!near){
      f.box(0,1.02,-2.88,32.4,2.04,5.82,granite)
      f.solid(0,-5,32.4,9.92,2)
      f.box(0,18.2,-2.57,34.8,2.58,6.77,limestone)
      f.box(0,18.2,-5.97,28.89,2.47,.21,iron)
      f.sign(0,18.2,-6.12,27.42)
      for(const k of both){
        const e=f.at(k*17.4,19.48,-5.93),a=f.at(0,24.5,-5.93)
        const c=f.at(0,19.48,-5.93)
        f.body.quad(c,e,a,a,copper)
        f.beam([k*17.48,19.48,-5.93],[0,24.69,-5.93],.69,limestone,f.body,.94)
        f.glow(k*9.02,5.01,-7,21,gold,1.14)
        f.glow(k*13,8.76,-2,19,gold,.93)
      }
      for(let i=0;i<6;i++)f.column(-14.5+5.8*i,-4.49,2,14.98,.7)
    }else{
      f.stone(0,12.51,-.039,35.62,24.95,0xe2e0de)
      f.stairs(0,-5.79,32,12,.17,.391)
      f.box(0,16.91,-2.79,34.89,.42,6.91,granite)
      f.box(0,19.46,-3.01,35.01,.33,6.56,limestone)
      roundel(f,'portSeal',0,21.61,-6.031,1.89,1.24)
      for(const k of both){
        for(const u of [5.8,15.46]){
          f.beam([k*u,3.07,-5.73],[k*u,1.07,-10.41],.096,bronze)
          for(let i=0;i<5;i++)f.box(k*u,2.44-i*.391,-6.01-i*.95,.078,1.09,.078,bronze)
        }
        f.box(k*16.55,3.38,-5.81,.92,6.87,.92,limestone)
        f.box(k*16.55,7.24,-5.81,.96,1.01,.96,gold,lit)
        f.halo(k*16.55,7.38,-5.81,6.68,gold)
      }
      for(let i=0;i<6;i++){
        const u=-14.5+5.8*i
        for(const j of [2.31,2.85,15.92,16.37])f.drum(u,j,-4.49,j<3?.94:.86,.12,bronze,j<3?.94:.86,16)
        for(let a=0;a<14;a++){
          const theta=a*tau/14,x=Math.sin(theta),v=Math.cos(theta)
          f.beam([u+x*.68,2.96,-4.49+v*.68],[u+x*.574,15.87,-4.49+v*.574],.063,0xb4a38c)
        }
      }
      for(let i=-4;i<=4;i++)f.box(i*3.74,16.58,-3.04,.074,.18,4.8,bronze)
    }
    for(let i=-2;i<=2;i++){
      const u=i*5.8
      fanlight(f,u,7.01,-.119,4.12,8.99,i%2?'twilight':'hearth',bronze,1.41)
      if(near){
        f.doors(u,2.04,-.32,3.61,bronze)
        f.box(u,6.28,-.61,3.89,.41,.93,limestone)
        f.box(u,16.52,-4.64,1.04,.17,.36,gold,lit)
      }
    }
  }
  for(const k of both){
    const f=s.wing(0,29.5,35.64,59).flank(k)
    if(near)f.stone(0,12.48,-.039,59,24.92,0xd3cbc5)
    for(const dir of both)fanlight(f,26.68*dir,4,-.128,3.24,14,dir>0?'hearth':'twilight',limestone)
    for(let i=-4;i<=4;i++)fanlight(f,i*6.26,20.44,-.106,3.48,3.3,'hearth',bronze)
  }
}

export const river={prison,works:turbineHall,customs}
