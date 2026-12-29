import {both,tau,iron,bronze,brass,gold} from './gotham-masonry.js'
import {bed,bench,cladding,fanlight,hip,lancet} from './gotham-ornament.js'

const stone=0xc5b8a0,clay=0x826552,grey=0x786e67,copper=0x365857,roof=0x343a4c,light=0xffcc85

// Square mullioned windows, grouped in twos or threes. The masonry
// returns sit proud of the glasses even at a grazing view down the lane.
function casement(s,u,y,v,w,h,scene){
  if(!s.near){
    if(scene)s.art(scene,u,y,v,w,h,scene==='parlour'?1.07:.86)
    else s.wall(u,y,v,w,h,0x222731)
    s.box(u,y-h/2,v-.18,w+.51,.21,.68,stone)
    return
  }
  if(s.b.panes)s.f.wall(s.b.panes,u,y,v-.07,w,h,undefined,0xb8cbde)
  for(const j of both)s.box(u+j*w*.5,y,v-.11,.25,h,.43,stone)
  s.box(u,y+h*.5,v-.18,w+.47,.25,.67,stone)
  s.box(u,y+h*.21,v-.13,w,.145,.38,grey)
  for(const k of [-1,1])s.box(u+k*w/6,y,v-.14,.146,h,.34,grey)
  if(s.max){
    for(let j=1;j<6;j+=2)s.wall(u+(j/6-.5)*w,y,v-.12,.053,h,iron)
    for(let j=1;j<5;j++)s.wall(u,y+(j/5-.5)*h,v-.135,w,.05,iron)
  }
}

function gallery(a,w,skip=0,alts=false){
  const n=Math.round(w/5.64),pitch=w/n
  if(!a.near){
    for(const [y,h] of [[.48,.86],[2.15,.25],[7.73,.36],[14.35,.41],[16.29,.64]]){
      a.box(0,y,0,w+.54,h,.96,y===.48?grey:stone)
    }
  }else{
    a.stone(0,8.14,-.08,w,16.28,0xe3d5bf)
    for(const k of both)for(let i=0;i<19;i++){
      const t=i%2?.56:.88
      a.box(k*(w/2-.5*t),.47+i*.846,-.12,t,.799,.38,stone)
    }
  }
  for(let j=0;j<n;j++){
    const x=(j-(n-1)*.5)*pitch
    if(Math.abs(x)<skip)continue
    const idx=j+(alts?2:0)
    casement(a,x,4.76,-.25,pitch*.67,4.2,idx%3===0?'parlour':idx%3===2?'twilight':null)
    casement(a,x,11.37,-.25,pitch*.58,3.94,idx%5===3?'hearth':idx%3===0?null:'twilight')
    if(a.near)for(const k of both)a.box(x+pitch*.3*k,13.33,-.31,.24,.67,.5,grey)
  }
}


// A stepped gable caps the cross wings. It conceals the edge of the
// pitched slate roof, with a stone coping on each step.
function gable(s,w){
  if(!s.near){
    for(let i=0;i<6;i++){
      const width=w*(1-i*.151)
      s.box(0,17.21+1.52*i,-.18,width,1.53,1.13,clay)
      s.box(0,17.86+1.52*i,-.18,width+.52,.21,1.49,stone)
    }
    s.drum(0,25.41,-.09,.35,2.71,brass,.11,8)
  }else{
    for(let i=0;i<6;i++){
      const width=w*(1-i*.151)
      s.stone(0,17.16+1.52*i,-.792,width,1.32,0xb6aea6,'kiln')
      for(const k of both)s.box(k*(width*.5-.28),17.18+1.52*i,-.87,.55,1.41,.21,stone)
    }
  }
  for(let i=-1;i<=1;i++)fanlight(s,i*3.19,17.44,-.88,1.85,i?2.72:4.39,i?'twilight':'hearth',stone)
}

function chimneys(s,u,v){
  if(!s.near){
    s.box(u,21,v,5.48,14,2.33,clay)
    for(const y of [24.83,27.76])s.box(u,y,v,5.98,.47,2.79,stone)
    for(let i=-1;i<=1;i++){
      const x=u+i*1.67
      s.drum(x,28,v,.68,2.96,clay,.59,8)
      s.drum(x,30.66,v,.75,.49,roof,.75,8)
    }
  }else for(let i=-2;i<=2;i++)s.box(u+i*1.16,24.42,v,.32,6.47,2.64,grey)
}

function turret(s,x,z,h,r){
  const {drum,near}=s,n=12
  if(!near){
    drum(x,0,z,r,h,clay,r,n)
    s.solid(x,z,r*1.58,r*1.58,h)
    for(const y of [1.28,8.07,14.42,h-.45])drum(x,y,z,r+.49,.52,stone,r+.49,n)
    drum(x,h,z,r+.87,h*.23,copper,r*.53,n)
    drum(x,h*1.23,z,r*.56,h*.33,roof,.15,n)
    drum(x,h*1.56,z,.29,2.14,brass,.058,8)
    s.glow(x,4,z-r,12,light)
  }else cladding(s,x,0,z,r+.086,r+.086,h,n,0xe1d1b5)
  // Use a tangent frame so every facet can have a recessed casement.
  for(let i=0;i<n;i++){
    const t=tau*(i+.5)/n,c=Math.cos(t),a=Math.sin(t)
    const q=r*Math.cos(Math.PI/n)+.16,p=s.at(x+a*q,0,z-c*q)
    const {rx,rz}=s.site
    const f=s.b.frame(p[0],p[2],rx*c+rz*a,rz*c-rx*a)
    const w=2*r*Math.sin(Math.PI/n)
    if(!near){
      f.box(-w*.5,h*.5,0,.43,h,.48,grey,s.body)
      if(i%3===1)continue
      for(const y of [4.88,11.32,17.54]){
        if(y+2>h)continue
        f.wall(s.body,0,y,0,w*.69,3.48,undefined,iron)
        for(const k of both)f.wall(s.lit,k*w*.15,y,-.03,w*.258,3.29,undefined,
          i%3||y>15?light:0x7d90ab,y>15?.8:.56)
      }
    }else if(i%3!==1)for(const y of [4.88,11.32,17.54]){
      if(y+2>h)continue
      for(const k of both){
        f.box(0,y+k*1.76,-.12,w*.87,.21,.53,stone,s.body)
        f.box(k*w*.342,y,-.12,.16,3.42,.43,stone,s.body)
        f.wall(s.body,0,y+k*.72,-.08,w*.71,.112,undefined,iron)
      }
      if(s.b.panes)f.wall(s.b.panes,0,y,-.064,w*.67,3.4,undefined,0x92badb)
    }
  }
}

function porch(a){
  const {near,lit,box}=a
  if(!near){
    box(0,12.6,0,20.64,25.22,21.02,grey)
    hip(a,0,25.16,0,21.1,21.8,7.41,1.23,roof)
    a.solid(0,-5.33,20.64,10.64,26)
    box(0,1,-12,18,1.97,3.39,grey)
    a.solid(0,-14.24,18.21,7.6,1.92)
    for(const y of [1.93,10.41,23.49,25.18])box(0,y,-10.93,21.55,.43,1.12,stone)
    box(0,7.27,-13,18.42,.67,5.67,copper)
    box(0,7.44,-15.81,18.67,.19,.29,brass)
    box(0,8.85,-10.72,12.12,1.29,1.15,iron)
    a.sign(0,8.85,-11.39,11.23)
    a.glow(0,4.47,-15,14.12,light,1.13)
    for(const k of both){
      a.glow(k*9,4,-12,9.33,gold)
      a.solid(k*7.76,-14.73,.92,.91,7.08)
    }
    return
  }
  a.stone(0,12.54,-10.59,20.63,25.07,0xe1d3b9)
  for(let i=-2;i<=2;i++)lancet(a,i*3.19,11.67,-10.92,2.46,10.33-Math.abs(i)*1.53,i%2?0xf8ba99:gold,grey)
  a.stairs(0,-13.67,14.3,11,.18,.39,stone)
  a.box(0,3.88,-10.96,5.44,3.87,.72,grey)
  a.art('leaded',0,5.27,-11.38,4.91,.73)
  for(const k of both){
    const x=1.25*k
    box(x,3.46,-11.4,2.43,3,.19,0x573327)
    for(const i of both)for(const y of [2.63,3.92]){
      const u=x+i*.51
      box(u,y,-11.52,.86,1.02,.14,clay)
      box(u,y,-11.6,.73,.86,.064,0x3c2221)
      box(u,y,-11.65,.62,.77,.07,0x653327)
    }
    box(.25*k,3.31,-11.72,.12,.69,.23,brass)
    a.wall(x,2.09,-11.52,2.32,.14,bronze)
  }
  a.art('heraldry',0,6.39,-11.47,2.31,1.44)
  for(const k of both){
    a.column(k*7.76,-14.73,.07,6.99,.48,stone)
    a.column(k*7.76,-11.08,1.94,5.11,.41,stone)
    for(const u of [3.27,5.68]){
      box(u*k,4.42,-11.16,.49,1.41,.64,gold,lit)
      a.halo(u*k,4.39,-11.53,2.35,gold)
      for(const h of [3.64,5.16])box(u*k,h,-11.22,.68,.18,.71,iron)
    }
    box(9.53*k,12.3,-10.64,.77,24.6,.93,grey)
    for(let i=0;i<8;i++)box(9.53*k,1.43+i*3,-10.91,1.03,.58,.82,stone)
  }
}


function* estate(s){
  const {near,box,solid,d}=s
  const core=s.wing(0,d*.5,62,51)
  if(!near){
    box(0,8.16,d*.5,62,16.32,51,clay)
    solid(0,d*.5,62,51,23,16.24)
    hip(s,0,16.32,d*.5,62.43,51.71,10.34,34,roof)
  }
  for(const a of [core,core.flank(0)]){
    gallery(a,62,13)
    porch(a)
    if(near)yield
  }
  for(const k of both){
    const a=s.wing(k*43.25,d*.5,24.5,d)
    if(!near){
      box(k*43.25,8.16,d*.5,24.5,16.32,d,clay)
      solid(k*43.25,d*.5,24.5,d,24,16.22)
      // Slate ridge runs down the length of the cross wing.
      const face=a.flank(k)
      hip(face,0,16.34,12.25,d+.38,25.2,9.76,d-.77,roof)
    }
    gallery(a.flank(k),d,0,k>0)
    if(near)yield
    for(const end of [a,a.flank(0)]){
      gallery(end,24.5)
      gable(end,24.47)
    }
    for(const z of [5,d-5]){
      if(near)yield
      const inner=a.wing(0,z,24.5,10)
      gallery(inner.flank(-k),9.92,0,true)
      const cheek=s.wing(0,z,20.64,10.77).flank(k)
      if(near){
        cheek.stone(0,12.5,-.073,10.75,25,0xe1d3b9)
        for(const y of [8,17])for(const i of both)lancet(cheek,2.34*i,y,-.28,2.45,6.74,y>15?gold:null,grey)
      }
      if(!near)for(const y of [2,10.46,23.49,25.14])cheek.box(0,y,-.21,11.2,.41,.89,stone)
    }
    // French doors lead out to a small terrace at the centre of each long gallery.
    const veranda=a.flank(k)
    if(!near){
      veranda.box(0,.47,-2.17,17.64,.92,4.36,grey)
      veranda.solid(0,-2.17,17.64,4.36,1.13)
      veranda.solid(0,-5.48,8.41,2.27,.86)
      veranda.box(0,6.92,-2.31,18.28,.51,5.67,copper)
      for(const u of [-7.86,-2.74,2.74,7.86]){
        veranda.solid(u,-3.76,.77,.77,6.93)
        veranda.glow(u,3,-4.36,8.7,light)
      }
    }else{
      veranda.stairs(0,-4.37,8.41,5,.18)
      veranda.doors(0,.93,-.99,4.47,bronze)
      for(const u of [-7.86,-2.74,2.74,7.86])veranda.column(u,-3.76,.91,5.92,.27,stone)
      for(const j of both){
        veranda.box(j*6.45,1.98,-4.07,4.35,.18,.35,stone)
        for(let i=0;i<=8;i++)veranda.box(j*(4.55+i*.48),1.45,-4.07,.18,.98,.18,grey)
      }
    }
    for(const z of [14,52])chimneys(s,k*36,z)
    if(near){
      const pitch=d/Math.round(d/5.64)
      for(const i of [2,4,9,11])veranda.box(i*pitch-d/2,8.2,-.59,.16,16.4,.23,bronze)
    }
    for(const [u,v] of [[17,-12],[29,-12],[12,-27],[11,-40]]){
      bed(s,k*u,v,4.21,4.03,.61,grey)
      s.glow(k*u,1.48,v-1.28,9,light,.96)
    }
    bench(s,k*22,-9,4.62)
    // Low lamps follow the line of the turning circle without cluttering
    // the view from the far end of the drive.
    for(const [u,v] of [[8.6,-47],[9.17,-34],[9.94,-21],[23,-15.6],[41,-8]]){
      const x=k*u
      if(!near){
        box(x,.68,v,.87,1.36,.87,grey)
        box(x,1.67,v,.53,.66,.53,gold,s.lit)
        s.glow(x,1.87,v,10.17,light,1.16)
        s.halo(x,1.85,v,3.41,light)
        s.solid(x,v,.89,.89,2.14)
      }else{
        for(const y of [.24,1.29])box(x,y,v,1.12,.21,1.12,stone)
        for(const i of both)for(const j of both)box(x+.27*i,1.7,v+.27*j,.08,.77,.08,iron)
        s.drum(x,2,v,.49,.44,copper,.13,8)
      }
    }
    if(!near){
      for(let j=0;j<13;j++){
        const v=j*3.08-48
        s.ground(k*6.11,v,.3,3.06,grey,.043)
        s.ground(k*6.5,v,.18,3.06,stone,.043)
      }
      for(let i=0;i<4;i++)s.glow(k*57,2,11+17*i,12,light)
    }
    for(const u of [18,26,39,49])s.glow(k*u,4,u>31?-2:7,17.2,light,.76)
  }
  turret(s,-31,3.76,22.09,6.13)
  turret(s,31,d-3.76,20.18,5.77)
}

export const manors={estate}
