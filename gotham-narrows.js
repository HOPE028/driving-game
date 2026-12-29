import {both,iron,glass,slate,bronze,brass,ice,coal,gold} from './gotham-masonry.js'
import {bed,cladding,lunette,fanlight,hip,lancet,pinnacle,roundel} from './gotham-ornament.js'

const granite=0x757582,sand=0xb5ad96,tin=0x4f5659,roof=0x253044
const lantern=0xffb566,phosphor=0xa7d9bd,rust=0x9e563a,soot=0x5c3833

// The gate leaves are swung back against the posts. Leave the full
// 16-metre lane open to the steps, even with near trim switched off.
function gate(s){
  const {near,box,lit,solid}=s
  const v=-35
  if(!near){
    s.arch(0,6.3,v,9.5,4.48,.48,iron)
    s.arch(0,6.3,v,9.5,2.65,.22,bronze)
    for(let j=-16;j<=16;j++){
      const r=Math.sqrt(1-(j/17)**2)
      box(j*.552,6.3+3.47*r,v,.064,1.92*r,.13,iron)
    }
    box(0,7.57,v-.32,15,.53,.51,bronze)
    box(0,7.62,v-.46,14,1.54,.34,iron)
    s.sign(0,7.62,v-.7,13.47)
    for(const k of both){
      const u=k*9.33
      box(u,3.62,v,2.23,7.24,2.3,granite)
      box(u,7.24,v,2.85,.49,2.89,sand)
      box(u,7.98,v,.87,1.26,.87,lantern,lit)
      s.halo(u,8.11,v,5.3,lantern)
      s.glow(u,5.68,v,13,lantern,1.02)
      s.drum(u,8.57,v,.96,1.57,roof,.13,6)
      solid(u,v,2.28,2.32,9.86,7.24)
      box(k*22.6,.67,v,24.5,1.39,.81,granite)
      solid(k*22.6,v,24.5,.87,4.2,1.29)
      for(const y of [1.42,2,3.9,4.29])box(k*22.6,y,v,24.54,.12,.95,y<1.5?sand:iron)
      for(let i=1;i<=4;i++){
        const x=k*(9.33+i*6.23)
        box(x,2.36,v,1.04,4.72,1.01,granite)
        box(x,4.8,v,1.3,.41,1.25,sand)
        s.drum(x,4.94,v,.67,1.24,roof,.057,5)
      }
      box(k*8.35,2.07,v+4.76,.17,.23,8.34,iron)
      solid(k*8.35,v+4.76,.19,8.34,4.43,.25)
    }
    return
  }
  for(const k of both){
    const x=k*9.33
    s.stone(x,3.38,v-1.17,2.23,6.69,granite)
    for(const y of [.67,4.73,6.57])box(x,y,v,2.46,.32,2.6,sand)
    for(const j of both)for(const i of both)box(x+j*.43,7.98,v+i*.43,.11,1.18,.11,bronze)
    for(let i=0;i<62;i++){
      const u=k*(10.52+i*.38)
      box(u,2.91,v,.072,3.25,.078,iron)
      if(s.max)s.beam([u-.011,4.23,v],[u+.018,4.73,v],.14,bronze,s.body,0)
    }
    for(let i=0;i<21;i++){
      const y=4.51+1.26*(1-i/20)**2
      box(k*8.35,y*.5+.3,v+1+i*.391,.091,y-.46,.093,iron)
    }
    for(const y of [.39,1.27,3.97,4.3])box(k*8.35,y,v+4.76,.17,.115,8.34,iron)
    s.wall(x,3.12,v-1.27,1.56,2.24,bronze)
    s.art('admittance',x,3.12,v-1.32,1.47,1.89)
  }
}

function ward(a,x,v,n,pitch){
  const length=n*pitch
  if(a.near){
    a.stone(x,2.5,v-.05,length,5,granite)
    a.stone(x,14.72,v-.058,length,19.35,0xbea7a0,'kiln')
    a.stone(x,25.18,v-.059,length,2.08,granite)
  }else{
    for(const y of [.45,5,11.38,17.79,24.1,26.24])a.box(x,y,v-.17,length,.34,.82,y===5?sand:tin)
    for(let i=0;i<=n;i++){
      const u=x+(i-n*.5)*pitch
      a.box(u,12.2,v-.23,.69,24.4,.97,granite)
      a.box(u,2.41,v-.49,1.11,4.83,1.31,granite)
      a.box(u,24.12,v-.27,1.13,.52,1.16,sand)
    }
  }
  for(let i=0;i<n;i++){
    const u=x+(i-n*.5+.5)*pitch
    for(let j=0;j<3;j++){
      const bright=(i*31+j*7+Math.round(x)+143)%11
      const pic=bright<2?'hearth':bright===3?'twilight':null
      const y=5.89+j*6.32
      fanlight(a,u,y,v-.13,pitch*.57,4.63,pic,granite,.76)
      if(a.near){
        for(const k of both)a.wall(u+k*.59,y+1.54,v-.27,.09,2.97,coal)
        if(!j)a.window(u,1.41,v-.2,1.81,1.97,null,tin)
      }
    }
    if(a.near)a.wall(u,25.19,v-.11,1.58,.54,iron)
  }
}

function* asylum(s){
  const {box,far,near,lit,solid,drum}=s
  if(!near){
    // The wings project by 8 m at each end. Keep masonry bands, roof
    // silhouette and the light in the belfry from across the Narrows.
    box(0,16,46,21.09,32,92,0x564e50)
    box(0,15.7,46,29,31.4,74,0x564e50)
    hip(s,0,32,46,29.5,92,13,0,roof)
    for(const k of both){
      box(k*46,13,46,63,26,76,0x5d4747)
      hip(s,k*46,26,46,64,78,9.6,41,roof)
      for(const z of [12,80]){
        const x=k*67
        box(x,15.56,z,21,31.12,24,0x614c49)
        hip(s,x,31.1,z,22,25,11.4,5,roof)
        for(const j of both)pinnacle(s,x+j*9.82,26,z===12?1.2:90.8,1.09,12,granite,roof)
      }
      for(const z of [5.3,86.7]){
        const x=k*14.53
        drum(x,.03,z,5.27,38.1,granite,4.92,12)
        drum(x,37.12,z,5.44,1.02,sand,5.44,12)
        drum(x,38.15,z,4.88,3.6,iron,4.88,12)
        drum(x,41.77,z,5.58,14.67,roof,.39,12)
        drum(x,56.44,z,.31,2,brass,.13,8)
      }
    }
    box(0,39,16,17,18,17,granite)
    box(0,47.49,16,18.8,1.19,18.8,sand)
    box(0,50,16,14.94,4,14.94,phosphor,lit)
    hip(s,0,52,16,18.9,19,12.78,0,roof)
    if(far)return
    solid(0,46,39,92,44,29)
    for(const k of both){
      solid(k*38,46,37,76,31,25)
      solid(k*67,46,21,92,39,25)
      for(const z of [5.3,86.7]){
        const x=k*14.53
        for(let i=0;i<12;i++){
          const t=i*Math.PI/6
          box(x+4.93*Math.cos(t),40,z+4.93*Math.sin(t),.29,3.24,.26,i%4?phosphor:bronze,lit)
        }
        for(const y of [1.39,6.32,17.23,26.22,32.65])drum(x,y,z,5.41,.54,tin,5.41,12)
      }
      for(let i=-3;i<=3;i++){
        box(k*7.33,50,16+i*2.32,.72,4.13,.64,iron)
        box(i*2.32,50,16+k*7.33,.64,4.13,.72,iron)
      }
    }
  }

  for(const k of [-1,0,1,2]){
    const a=k===2?s:k?s.flank(k):s.flank(0)
    const u=k===2||!k?0:-30*k,v=k===2?7.5:k?69:67.5
    if(near){
      a.stone(u,40.11,v-.098,16.94,13.55,granite)
      for(const j of both){
        a.box(u+j*7.59,40.62,v-.35,1.03,12.5,1.01,tin)
        lancet(a,u+j*5.08,36.23,v-.32,1.31,7.83,null,sand)
      }
      a.arch(u,40.43,v-.43,3.52,3.52,.34,sand,a.body,32,0,2*Math.PI)
      roundel(a,'asylumSeal',u,40.43,v-.29,3.28,.85)
    }else a.box(u,34.71,v,17.53,.41,1.24,tin)
  }
  // The two stepped courtyards have short returns that are visible
  // obliquely between the turrets. Do the same work on the canal side.
  for(const k of both){
    const side=s.flank(k)
    if(near)for(const z of [5.3,86.7]){
      cladding(s,k*14.53,.03,z,5.39,5.03,37,12,granite)
    }
    if(near)yield
    ward(side,0,0,8,5.5)
    for(const j of both){
      if(near)yield
      ward(side,j*34,0,4,6)
      ward(side,j*41.9,134,1,7.8)
      if(near){
        side.stone(j*34,28.61,-.09,23.92,5,sand)
        for(let i=-1;i<=1;i++)side.window(j*34+i*5.61,27.41,-.22,2.53,2.47,i?0:lantern,tin,true)
      }
    }
    for(const x of [18,29]){
      bed(s,k*x,-16,7.69,6,.67,granite)
      s.glow(x*k,3,-18,11,phosphor,.6)
    }
    for(let j=0;j<3;j++){
      const x=k*(7.73+j*2.1),v=-50+j*6
      if(near){
        drum(x,.07,v,.53,.97,tin,.4,7)
        drum(x,1.21,v,.54,.45,bronze,.14,7)
      }else{
        box(x,.68,v,.61,1.26,.61,tin)
        box(x,1.09,v,.73,.31,.73,phosphor,lit)
        s.glow(x,1.47,v,8,phosphor,.86)
        s.solid(x,v,.78,.78,1.72)
      }
    }
  }
  for(const a of [s,s.flank(0)]){
    for(const k of both){
      if(near)yield
      ward(a,k*38,8,7,5.29)
      if(near)yield
      ward(a,k*67,0,4,5.11)
      if(near){
        a.stone(k*67,28.58,-.17,20.78,4.72,granite)
        for(let j=-2;j<=2;j++)a.window(k*67+j*3.15,27.38,-.28,1.91,2.47,null,tin,true)
        for(const y of [10.36,21.1,31.05]){
          a.window(k*14.51,y,-.085,1.28,4.44,y>30?phosphor:0,tin,true)
          for(const j of both)a.wall(k*14.51+j*.38,y+1.84,-.23,.081,3.62,iron)
        }
        for(const j of [3.5,7.1])lancet(a,j*k,23.7,-.33,2.15,7.16,null,sand)
      }else{
        a.glow(k*67,5,-3,18,lantern,.74)
        a.glow(k*18,7,-2,13,phosphor)
        a.box(k*67,31.23,0,21.78,.49,1.01,granite)
      }
    }
    if(near){
      a.stone(0,16,-.07,18.74,32,granite)
      for(const x of [-1,0,1])lancet(a,x*4.86,12.33,-.29,3.55,9.41,x?lantern:phosphor)
      lancet(a,0,23.66,-.33,2.16,7.25,phosphor,sand)
      a.box(0,3.81,-.32,12.48,5.93,.44,iron)
      lunette(a,'leaded',0,5.96,-.36,5.99,4.53)
      for(let i=1;i<12;i++){
        const t=i*Math.PI/12
        a.beam([0,5.92,-.69],[6*Math.cos(t),5.96+4.56*Math.sin(t),-.69],.14,iron)
      }
      for(const j of [.31,.77])a.arch(0,5.96,-.79,6*j,4.5*j,.18,tin)
      a.arch(0,5.96,-.46,7.14,5.33,.86,sand)
      a.arch(0,5.96,-.55,6.21,4.67,.29,tin)
      for(const k of both){
        a.column(k*6.63,-.64,.1,6.16,.54,granite)
        a.box(k*7.91,4.57,-.81,.48,2.04,.53,lantern,lit)
        a.halo(k*7.91,4.57,-1.13,3.21,lantern)
        a.doors(2.4*k,.88,-.79,4.51,tin,phosphor)
      }
      a.box(0,5.52,-.84,10.67,.95,.49,tin)
      a.box(0,5.51,-1.11,10.22,.125,.22,brass)
      a.stairs(0,-1.87,15,5)
    }else{
      a.box(0,.47,-.83,14.98,.92,2.21,granite)
      a.solid(0,-2.02,15,4.1,.92)
      for(const y of [11.82,22.39,31.3])a.box(0,y,-.21,20,.51,.89,sand)
      a.glow(0,5,-5.33,21,lantern)
    }
  }
  gate(s)
}


// The sawtooth faces north across the canal. The furnace is set well
// back from the loading apron so the gantry moves across it in parallax.
function foundry(s){
  const {at,box,lit,body,near,far,d,beam,drum}=s
  const ember=0xff6724
  if(!near){
    box(0,13.7,d*.5,78,13.8,d,soot)
    for(let i=-1;i<=1;i++){
      const x=26*i
      for(const v of [0,d]){
        const p=at(x+8,28.16,v)
        body.quad(at(x-13,20.56,v),at(x+13,20.56,v),p,p,soot)
      }
      for(const j of both){
        const y=j===1?21.16:20.66
        body.quad(at(x+8,28,0),at(x+13*j,y,0),at(x+13*j,y,d),at(x+8,28,d),j===1?tin:roof)
        beam([x+8,28.34,d/2],[x+j*13,y,d/2],.39,slate,body,d+.76)
      }
      for(const v of [-.32,d+.32])box(x-2.1,21,v,13.62,.48,.61,slate)
    }
    box(0,3.41,d-15,26,6.83,30,soot)
    for(const k of both)box(k*26,3.45,d*.5,26,6.9,d,soot)
  }
  for(const [x,H] of [[-26,62],[-13,48]]){
    const v=38
    if(!near){
      drum(x,21,v,4.8,H-21,rust,2.71,16)
      drum(x,H-.83,v,3.3,.86,iron,3.3,16)
      drum(x,H-.18,v,2.43,.21,coal,2.43,16)
      for(let i=0;i<3;i++)box(x+2.9*Math.cos(i*2.09),H+.11,v+2.9*Math.sin(i*2.09),.34,.24,.29,0xff473c,lit)
    }else{
      cladding(s,x,21,v,4.93,2.85,H-21,16,0xafa497,'kiln')
      for(let i=0;i<7;i++){
        const r=3.14+1.93*i/7
        drum(x,H-2-i*(H-22)/7,v,r,.29,iron,r,16)
      }
    }
  }
  if(far)return
  for(const face of [s,s.flank(0)]){
    for(let i=-1;i<=1;i++){
      const x=i*26
      const sign=face===s?1:-1
      if(near){
        for(const k of both)face.beam([x+sign*8,28,-.43],[x+13*k,20.83,-.43],.34,tin)
        for(let j=-3;j<4;j++){
          const h=5.91-(3-j)*.81
          face.wall(x+sign*j*2.27,21.26+h*.5,-.18,1.98,h,j<=0?glass:coal)
          for(let k=1;k<Math.floor(h);k++)face.wall(x+sign*j*2.27,21.26+k,-.24,2,.12,slate)
        }
      }
      for(let j=-1;j<=1;j++){
        const u=x+j*8.53
        fanlight(face,u,8.72,-.33,6.37,10.62,(j-i)%2?'furnace':'hearth',soot,.84)
        if(near){
          face.stone(u,14,-.1,8.57,13.33,0xd6bda1,'kiln')
          for(const k of both){
            const pier=u+3.99*k,open=face===s&&Math.abs(pier)<12.85
            face.box(pier,open?13.87:10.38,-.26,.62,open?13.71:20.76,.81,rust)
          }
          if(i||face!==s){
            face.stone(u,3.61,-.14,8.63,7.2,0x908780,'kiln')
            if(!j)face.doors(u,.04,-.78,4.12,iron)
            else{
              face.art('twilight',u,4.38,-.38,5.71,3.56,.59)
              for(let a=-3;a<=3;a++)face.wall(u+a*.79,4.38,-.47,.1,3.59,iron)
            }
          }
        }
      }
    }
    if(!near){
      face.box(0,20.43,-.24,78.82,.68,1.03,tin)
      face.box(0,7.38,-.34,78.72,.76,1.32,iron)
      for(const u of [-34,-22,22,34]){
        face.box(u,6.48,-.84,1.96,.14,.42,gold,lit)
        face.glow(u,5,-2,15,lantern)
      }
    }
  }

  for(const k of both){
    const a=s.flank(k)
    for(let i=-3;i<=3;i++){
      const u=i*7.5
      fanlight(a,u,8.17,-.32,5.11,11.25,i%3?'furnace':'twilight',soot)
      if(near){
        a.stone(u,10.35,-.15,7.5,20.7,0xd3bb9a,'kiln')
        a.box(u+3.7,10.26,-.31,.87,20.63,.66,rust)
        if(i===1)a.doors(u,.05,-.45,4.33,iron)
        else{
          a.art('furnace',u,4.1,-.35,4.98,3.42,.61)
          for(const j of [-1,0,1])a.wall(u+j*1.31,4.1,-.42,.11,3.48,iron)
        }
      }
    }
    if(!near){
      a.box(0,7.41,-.34,d,.76,1.51,tin)
      a.box(0,20.5,-.31,d+.3,.48,.73,tin)
      for(let i=-1;i<=1;i++)a.glow(i*18,4.2,-2,12,ember)
      s.solid(k*26,d/2,26,d,23,20.41)
      s.solid(k*10.82,10.93,1.26,18.64,5.8)
      for(const z of [2.24,10.93,19.62]){
        box(k*10.82,3.37,z,1.26,6.74,1.27,iron)
        box(k*10.82,1.1,z,1.35,2.24,1.37,0xd98a37)
      }
    }
  }
  if(!near){
    // Cast-iron lintel, suspended crane and the glow of an open hearth.
    s.solid(0,38,26,30,20.53)
    s.solid(0,18.53,16,8.91,4.51,3.88)
    box(0,8.83,-1,30,3.13,1.1,iron)
    s.sign(0,8.83,-1.64,27)
    for(const y of [7.34,10.32])box(0,y,-1.12,30.51,.145,1.46,rust)
    box(0,6.13,5.33,22,.68,1.05,0xcc792d)
    for(let i=-4;i<=4;i++)box(i*2.24,5.62,5.33,1.39,.11,.17,ember,lit)
    for(let i=-1;i<=1;i++){
      s.art('furnace',i*8.6,3.32,22.41,8.69,6.66,1.54)
      box(i*8.6,5.78,21.88,6.04,.51,.39,ember,lit)
    }
    box(0,.55,18.51,16,1.1,8.95,iron)
    s.glow(0,4.21,14.13,26,ember,1.43)
    s.glow(0,5.36,.04,17,lantern)
    for(const k of both){
      s.halo(k*3.64,4.97,16.79,10.61,ember)
      s.glow(k*5,2.61,5,16,ember)
    }
    return
  }
  for(let j=-3;j<=3;j++){
    const x=j*2.17
    box(x,.06,5.11,.121,.08,18.56,tin)
    box(x,2.73,20.31,.49,5.42,.48,iron)
  }
  for(const k of both){
    const x=3.64*k
    drum(x,1.1,17.91,2.81,3.53,soot,3.45,24)
    drum(x,4.35,17.91,3.83,.49,iron,3.83,24)
    drum(x,4.83,17.91,3.32,.13,ember,3.33,24,lit)
    for(const y of [1.61,3.12])drum(x,y,17.91,y*.19+2.72,.16,tin,y*.19+2.72,24)
    for(const u of both){
      beam([x+u*3.4,4.1,17.91],[x+u*1.61,6.87,17.91],.25,bronze)
      box(10.82*k,1.74,2.24+u*.71,1.35,.31,.05,iron)
    }
    box(k*10.82,5.76,12.35,.37,.56,22,rust)
    for(const dir of both){
      const u=k*29.6+dir*2.73
      box(u,4.45,-1.71,.19,8.82,.21,bronze)
      box(u,7.81,-1.71,.33,.38,.34,ice,lit)
    }
  }
  for(let j=-6;j<=6;j++)beam([2.07*j-.33,7.64,-1.39],[2.07*j+.45,6.63,-1.39],.32,brass)
  box(0,6.42,-1.39,28.78,.22,.62,iron)
}

export const narrows={asylum,foundry}
