import {workshop,iron,limestone,bronze,brass,gold,both} from './gotham-masonry.js'
import {parkPoster} from './gotham-posters.js'
import {parks} from './gotham-geography.js'

const shadow=0x796855,granite=0x605952,marble=0xf5e0ba,patina=0x437065
const radius=5.5,spring=4.8,pieces=30

// The vault is open through the full depth. Cut the stone back to the
// curve on both faces so the tops of the trees show through the arch.
function archway(s){
  const {at,body,box,lit,solid}=s
  const point=(i,z,flat=false)=>{
    const a=i*Math.PI/pieces
    return at(Math.cos(a)*radius,flat?11.42:spring+Math.sin(a)*radius,z)
  }
  for(let i=0;i<pieces;i++){
    for(const v of [0,4]){
      body.quad(point(i,v),point(i+1,v),point(i+1,v,true),point(i,v,true),limestone)
    }
    body.quad(point(i,0),point(i,4),point(i+1,4),point(i+1,0),shadow)
  }
  for(const k of both){
    const u=k*7.91
    box(u,5.67,2,4.82,11.49,4,limestone)
    box(u,.48,2,5.16,1.14,5.45,granite)
    box(u,1.09,2,5.24,.19,5.56,marble)
    box(u,spring,2,5.15,.33,4.53,marble)
    solid(u,2,5.23,5.57,14.4)
    // Lanterns at the ends of the cornice are visible from both streets.
    box(u,14.31,2,2.78,.55,2.78,limestone)
    s.drum(u,14.58,2,1.12,.47,patina,.78,12)
    s.drum(u,15.04,2,.75,1.22,gold,.75,12,lit)
    s.drum(u,16.26,2,1,.78,patina,.22,12)
    s.drum(u,16.97,2,.23,.56,brass,.055,8)
    s.halo(u,15.57,.92,5,0xffdd83,.58)
    s.glow(u,2,-1.47,17,0xffdfa6,.86)
    s.glow(u,2,5.47,16,0xffe1b2,.69)
    box(u,11.36,2,5.41,.4,4.95,marble)
  }
  box(0,11.45,2,21.03,.43,4.98,marble)
  box(0,12.53,2,20.48,1.91,4.21,limestone)
  box(0,13.59,2,21.64,.52,5.02,marble)
  box(0,13.99,2,21.88,.29,5.27,granite)
  box(0,14.25,2,13.28,.38,4.05,limestone)
  for(const v of [1.4,2.6])box(0,10.21,v,2.75,.085,.077,0xffe5b0,lit)
  s.glow(0,6,2,14,0xffe3ae,.83)
}

function facade(s){
  const {box,wall,lit,body,f,at,near}=s
  if(!near){
    box(0,12.48,-.21,10.46,1.73,.23,bronze)
    f.wall(s.b.posters,0,12.48,-.344,10.16,1.59,parkPoster(parks[0]))
    s.arch(0,spring,-.055,6.21,6.21,.68,granite,body,pieces)
    for(const k of both){
      const x=k*7.91
      wall(x,5.98,-.118,2.05,8.22,shadow)
      box(x,5.85,-.21,1.82,7.67,.41,0x353f41)
      for(const u of [x-1.47,x+1.47])s.column(u,-.22,1.21,9.86,.433)
      box(x,5.36,-.57,.48,2.28,.39,gold,lit)
      s.wash(x,5.42,-.785,2.23,0xffcc76,.49)
      s.halo(x,5.36,-.97,2.1,0xffd685,.53)
    }
    return
  }
  // Projecting voussoirs, brass reveals and a tapered keystone.
  const arc=(i,r,v)=>at(Math.cos(i*Math.PI/pieces)*r,spring+Math.sin(i*Math.PI/pieces)*r,v)
  for(let i=0;i<pieces;i++){
    const a=i+.032,c=i+.968
    body.quad(arc(a,5.56,-.126),arc(a,6.19,-.126),arc(c,6.19,-.126),arc(c,5.56,-.126),i%2?limestone:marble)
  }
  s.arch(0,spring,-.154,5.58,5.58,.086,brass,body,pieces)
  s.arch(0,spring,-.126,6.37,6.37,.168,marble,body,pieces)
  body.quad(at(-.39,10.02,-.3),at(.39,10.02,-.3),at(.62,11.25,-.3),at(-.62,11.25,-.3),marble)
  box(0,10.72,-.34,.31,.61,.12,brass)
  for(let i=-23;i<=23;i++)box(i*.437,13.256,-.319,.219,.271,.4,marble)
  for(const k of both){
    const x=k*7.91
    for(let j=0;j<5;j++)wall(x,1.7+j*.64,-.045,4.82,.032,shadow)
    for(let j=0;j<9;j++)wall(x,5.43+j*.645,-.046,4.82,.032,shadow)
    for(const u of [x-1.47,x+1.47]){
      for(let n=-3;n<=3;n++){
        const a=n*.356
        s.beam([u+.438*Math.sin(a),1.86,-.22-.438*Math.cos(a)],
          [u+.38*Math.sin(a),10.32,-.22-.38*Math.cos(a)],.041,shadow,body,.035)
      }
      for(const y of [2.03,10.28])s.drum(u,y,-.22,.51,.067,bronze,.51,16)
    }
    for(const dir of both){
      box(x+dir*.53,5.85,-.439,.056,7.66,.093,bronze)
      box(x+dir*.241,5.37,-.794,.056,2.37,.051,bronze)
    }
    for(const y of [4.13,6.59]){
      box(x,y,-.633,.71,.217,.68,brass)
      box(x,y,-.606,.94,.074,.82,patina)
    }
    box(x,3.42,-.58,.18,1.28,.24,bronze)
    s.arch(x,8.44,-.443,.727,.727,.131,brass,body,24,0,Math.PI*2)
    for(let i=0;i<12;i++){
      const spoke=r=>[x+Math.cos(i*Math.PI/6)*r,8.44+Math.sin(i*Math.PI/6)*r,-.452]
      s.beam(spoke(.11),spoke(.46),.054,brass)
    }
    for(let i=0;i<6;i++){
      const a=i*Math.PI/6
      box(x+.766*Math.cos(a),15.67,2-.766*Math.sin(a),.083,1.39,.079,bronze)
    }
    s.stone(x,12.44,-.152,4.42,1.48)
  }
}

// Fan the sett apron out to both inclined sidewalks, below their
// finished grade. Keep the way through the arch clear of lamp bases.
function forecourt(s){
  const {b,at,near,f,box,solid,body}=s
  if(!near){
    const point=(u,d)=>at(u,-.017,d)
    const apron=(u,v,d,t,h,z)=>{
      b.walk.quad(point(u,d),point(v,d),point(h,z),point(t,z),0xe3d9bd)
      if(b.ultra){
        const uv=b.walk.uv
        uv.splice(-8,8,1024+u,1024+d,1024+v,1024+d,1024+h,1024+z,1024+t,1024+z)
      }
    }
    apron(-5.8,-2.74,-29.7,-9.12,1.39,-26.4)
    apron(-9.12,1.39,-26.4,-17,13.52,-16.44)
  }
  for(const k of both){
    const x=k*7.65
    if(!near){
      box(x,.199,-17.91,1.26,.506,1.26,granite)
      solid(x,-17.91,1.24,1.24,4.61)
      s.drum(x,.41,-17.91,.51,.38,bronze,.31,12)
      s.drum(x,.78,-17.91,.236,2.71,iron,.142,12)
      s.drum(x,3.47,-17.91,.157,.38,patina,.61,12)
      s.drum(x,3.84,-17.91,.42,.72,0xffdb96,.56,8,s.lit)
      s.drum(x,4.56,-17.91,.675,.405,patina,.097,8)
      s.glow(x,3.77,-17.91,16,0xffdba3,.98)
      s.halo(x,4.16,-18.48,4.3,0xffda93,.72)
      s.halo(x,4.16,-17.27,4.3,0xffdeb2,.48)
      continue
    }
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      const pt=(r,y)=>[x+Math.cos(a)*r,y,-17.91+Math.sin(a)*r]
      s.beam(pt(.419,3.84),pt(.58,4.56),.051,bronze)
    }
    box(x,4.999,-17.91,.16,.207,.163,brass)
    // Alternating stone courses continue through the opening.
    for(let j=0;j<9;j++){
      const y=.53*j+.26
      box(k*5.488,y,2,.031,.021,4,shadow)
      if(j>=3)box(k*5.488,y-.265,1+(j%2)*1.5,.033,.523,.026,shadow)
    }
    f.strip(body,k*4.54,2,.12,8.11,-.007,bronze)
  }
}

export function terraceArch(b,site,near){
  const s=workshop(b,{...site,rx:0,rz:1,width:21,depth:4,height:17.53},near?'detail':'base',b.max)
  forecourt(s)
  if(!near)archway(s)
  else{
    // Fitted ribs follow the curved soffit in the shadow of the arch.
    for(const v of [.06,1.14,2.86,3.94]){
      const p=(i,d=v)=>s.at((radius-.071)*Math.cos(i*Math.PI/pieces),spring+(radius-.071)*Math.sin(i*Math.PI/pieces),d)
      const q=i=>p(i,v+.08)
      for(let i=0;i<pieces;i++)s.body.quad(p(i),p(i+1),q(i+1),q(i),bronze)
    }
  }
  facade(s)
  facade(s.flank(0))
}
