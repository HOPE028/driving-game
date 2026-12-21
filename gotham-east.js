import {Batch} from './scenery.js'
import {landmarks} from './gotham-geography.js'
import {both,tau,bronze,brass,gold,slate,iron,coal,ice,limestone} from './gotham-masonry.js'
import {bench,hip,lunette,fanlight,cladding} from './gotham-ornament.js'
import {poster} from './gotham-posters.js'

const chalk=0xeee2cb,brick=0xb94835,scarlet=0xff6743,copper=0x438681
const dusk=0x212b46,mint=0x8bffcb,lead=0x48546a,teal=0x285654,oak=0x985d32

// The beacon is a single camera-facing sheet in the streamed lighthouse
// cell. Its untransformed corners bound the entire sweep, including when
// the source is outside the frustum. No shadow maps or per-frame uploads.
const lensY=46.43,lensV=23.06,reach=144
export function lighthouseBeam(time,preference=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')){
  if(preference?.matches)return null
  const {x,z,depth,rx,rz}=landmarks.find(s=>s.kind==='beacon')
  const shift=lensV-depth/2
  const batch=new Batch('Gotham · Cape Carmine fog beam',null,{
    transparent:true,depthWrite:false,
    onBeforeCompile(shader){
      shader.uniforms.towerTime=time
      shader.uniforms.lensOrigin={value:[x+shift*rz,lensY,z-shift*rx]}
      shader.vertexShader=`
        uniform float towerTime;
        uniform vec3 lensOrigin;
        varying vec2 haze;
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float spin=towerTime*.397;
        vec3 axis=normalize(vec3(sin(spin),.013,cos(spin)));
        vec3 eye=cameraPosition-lensOrigin;
        vec3 side=cross(axis,eye);
        side*=inversesqrt(max(dot(side,side),.001));
        haze=uv;
        transformed=lensOrigin+axis*(2.1+uv.x*${reach}.)
          +side*(uv.y*2.-1.)*(1.42+uv.x*8.);
      `)
      shader.fragmentShader='varying vec2 haze;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float edge=abs(haze.y*2.-1.);
        diffuseColor.a=(1.-smoothstep(0.,1.,edge))*.28*pow(1.-clamp(haze.x,0.,1.),1.65);
        #include <opaque_fragment>
      `)
    }
  })
  batch.mat.userData.vertexMotion=true
  return batch
}

function beacon(s){
  const {near,far,b,box,lit,body,drum,at}=s
  const v=lensV
  if(!near){
    drum(0,0,v,7.7,2.4,slate,7.42,24)
    for(let j=0;j<5;j++){
      const r=6.82-j*.57
      drum(0,2.36+j*7.74,v,r,7.78,j%2?brick:chalk,r-.57,24)
    }
    drum(0,40.78,v,4.05,2.12,iron,6.01,24)
    drum(0,42.87,v,6.31,.54,limestone,6.31,24)
    drum(0,43.36,v,3.84,1.27,iron,3.84,16)
    drum(0,44.58,v,1.78,3.82,0xffe7ab,1.78,16,lit)
    drum(0,48.33,v,4.11,.52,iron,4.11,24)
    drum(0,48.77,v,4.41,5.42,brick,.18,24)
    drum(0,54.08,v,.13,4.42,bronze,.071,8)
    drum(0,58.45,v,.23,.35,scarlet,.23,8,lit)
    if(far)return
    s.solid(0,v,10.06,10.06,40,29)
    s.solid(0,v,13,8.1,8.25)
    s.solid(0,v,8.1,13,8.25)
    for(let i=0;i<12;i++){
      const a=tau*i/12
      box(Math.sin(a)*3.52,46.47,v+Math.cos(a)*3.52,.23,4.45,.24,iron)
    }
    s.halo(0,lensY,v,18.9,gold,1.03)
    if(b.beacon){
      const [x,y,z]=at(0,lensY,v),d=reach+4
      b.beacon.quad([x-d,y-11,z-d],[x-d,y-11,z+d],[x+d,y+11,z+d],[x+d,y+11,z-d],0xffecc5)
    }
    for(const k of both)s.glow(k*8,3,v,22,0xffbf86,.85)
    box(0,4.03,9,22.6,8.15,16.5,brick)
    box(0,8.17,9,23.59,.44,17.39,chalk)
    hip(s,0,8.24,9,23.84,17.56,5.31,15.97,lead)
    s.solid(0,9,22.6,16.52,8.6)
    for(const k of both){
      box(k*7.36,12.84,9,1.24,5.79,1.3,brick)
      box(k*7.36,15.66,9,1.63,.39,1.69,slate)
      box(k*7.36,15.99,9,.89,.47,.95,iron)
    }
    box(0,6.15,.52,14.77,2.02,.59,dusk)
    s.sign(0,6.16,.16,14.04)
    s.glow(0,4,-2,17,gold,.97)
  }else{
    for(let j=0;j<5;j++){
      const r=6.91-j*.57
      cladding(s,0,2.45+j*7.74,v,r,r-.57,7.62,24,j%2?0xcc7458:0xe4e2df)
      for(const a of [s,s.flank(0),s.flank(1),s.flank(-1)]){
        const dir=a.site.rx*s.site.rx+a.site.rz*s.site.rz
        const u=(s.site.rz*a.site.rx-s.site.rx*a.site.rz)*(v-s.d/2)
        const edge=a.d/2+(v-s.d/2)*dir-r+.065
        a.window(u,4.52+j*7.74,edge,1.28,3.01,j%3?gold:null,iron,true)
      }
    }
    for(let j=0;j<32;j++){
      const x=Math.sin(j*tau/32)*6.13,z=v+Math.cos(j*tau/32)*6.13
      box(x,44.04,z,.07,1.34,.07,iron)
      if(j%2===0)box(.76*x,42,v+(z-v)*.76,.21,1.69,.21,bronze)
    }
    for(const y of [43.93,44.68])drum(0,y,v,6.21,.089,iron,6.205,32)
    for(let j=0;j<7;j++)drum(0,44.72+j*.57,v,1.96,.18,0xfff6db,1.965,16,lit)
    s.doors(0,.08,.39,3.43,iron)
    for(const k of both){
      s.box(k*2.69,3.54,.37,.33,.61,.41,gold,lit)
      s.halo(k*2.69,3.56,.12,4,gold)
    }
  }
  const keeper=s.wing(0,9,22.6,16.5)
  for(const dir of [1,-1,0,2]){
    const a=dir===2?keeper:keeper.flank(dir)
    if(!near)a.stone(0,4,-.048,a.w,8,0xf3dac5,'kiln')
    for(const u of dir===0?[-9,9]:dir===2?[-9,-5.6,5.6,9]:[-5,0,5])
      fanlight(a,u,.88,-.128,2.18,dir===2?3.8:5.62,u>0?'hearth':'twilight',chalk)
    if(near)a.box(0,.38,-.18,a.w+.34,.64,.42,slate)
  }
  for(const k of both)bench(s,k*10.39,-5,4.65)
}


// Split the observatory roof into spherical gores. Leave a real slit along
// its meridian and carry the telescope through it, clear of the shell.
function meridian(s){
  const {body,at}=s
  const point=(a,b,r)=>at(r*Math.sin(a),22+r*Math.cos(a)*Math.sin(b),28-r*Math.cos(a)*Math.cos(b))
  for(const k of both){
    const shell=(j,b,r)=>point(j*k*tau/64,b,r)
    for(let j=0;j<16;j++)for(let i=0;i<24;i++){
      if(j<2&&i>=3&&i<=12)continue
      const a=i*tau/48,b=(i+1)*tau/48
      body.quad(shell(j,a,16.9),shell(j+1,a,16.9),shell(j+1,b,16.9),shell(j,b,16.9),
        j%2?copper:0x538a84,undefined,.77+.19*Math.sin(a))
      if(j>=2&&j%2===0)body.quad(shell(j,a,17),shell(j+.088,a,17),
        shell(j+.088,b,17),shell(j,b,17),j===2?brass:0x204644)
      if(j===2&&i>=3&&i<=12){
        body.quad(shell(j,a,17.16),shell(j,b,17.16),shell(j,b,16.1),shell(j,a,16.1),lead)
        body.quad(shell(j,a,17.16),shell(j,b,17.16),shell(j+.31,b,17.16),shell(j+.31,a,17.16),brass)
      }
    }
  }
  // Coaxial steel tube, brass couplings, blackened baffling and objective.
  const angle=.632,C=Math.cos(angle),S=Math.sin(angle)
  const ray=(i,r,d)=>{
    const a=i*tau/24,t=r*Math.cos(a)
    return at(r*Math.sin(a),23.7+S*d+C*t,27-C*d+S*t)
  }
  const rim=(r,d,R,D,color)=>{
    for(let i=0;i<24;i++)body.quad(ray(i,r,d),ray(i+1,r,d),ray(i+1,R,D),ray(i,R,D),color,
      undefined,.78+.2*Math.cos(i*tau/24))
  }
  rim(1.97,-7,2.14,23.6,limestone)
  for(const d of [10,16.3,18.5,21.3])rim(2.25,d,2.25,d+.36,bronze)
  rim(2.37,22,2.37,24.4,iron)
  rim(2.43,24.09,2.43,24.5,brass)
  rim(2.43,24.5,2.01,24.5,brass)
  rim(2.01,24.5,2.01,23.61,coal)
  rim(2.01,23.61,.69,23.81,0x184166)
  rim(.69,23.81,0,23.92,0x3a9aff)
  s.drum(0,20.8,28,16.19,1.52,coal,16.19,32)
}

function observatory(s){
  const {near,box,drum,solid,lit}=s
  if(!near){
    drum(0,.04,28,17.58,20.81,limestone,17.58,32)
    for(const [y,r,h,t] of [[.0,18.32,1.53,lead],[12.64,17.86,.64,brass],[17.93,18.21,.44,lead],
      [19.32,18.57,.83,limestone],[20.11,18.03,.76,dusk],[20.94,17.96,1.11,teal]]){
      drum(0,y,28,r,h,t,r,32)
    }
    meridian(s)
    solid(0,28,29,26,24)
    solid(0,28,18.21,34,22)
    box(0,6.29,11,23.47,12.58,19.74,limestone)
    box(0,12.64,11,24.49,.81,20.1,copper)
    solid(0,11,23.47,19.73,13)
    box(0,10.6,.52,23.86,2.84,1.29,dusk)
    s.sign(0,10.67,-.19,22.57)
    solid(0,-.95,20,4.19,1.66)
    s.glow(0,4,-1,19.4,ice)
  }else{
    cladding(s,0,1.56,28,17.68,17.68,11.17,32,0xafd7ed)
    for(let j=0;j<32;j++){
      const a=j*tau/32,c=(j+1)*tau/32
      const pt=(t,y,r=17.78)=>s.at(Math.sin(t)*r,y,28-Math.cos(t)*r)
      if([3,4,11,12,13,18,19,20,27,28].includes(j)){
        for(const y of [3,7.35]){
          const t=a+.04,r=c-.04
          s.b.posters.quad(pt(t,y),pt(r,y),pt(r,y+3.41),pt(t,y+3.41),0xffffff,poster(j%2?'twilight':'hearth'))
          s.body.quad(pt(t-.024,y,18.11),pt(r+.024,y,18.11),pt(r+.024,y-.18,18.11),pt(t-.024,y-.18,18.11),bronze)
        }
      }
      s.b.posters.quad(pt(a+.024,14),pt(c-.024,14),pt(c-.024,17.27),pt(a+.024,17.27),
        0xffffff,poster(j%4?'twilight':'hearth'),.91)
      s.body.quad(pt(a,13.09,18.17),pt(a+.015,13.09,18.17),pt(a+.015,18,18.17),pt(a,18,18.17),lead)
      s.lit.quad(pt(a,18.46),pt(c,18.46),pt(c,18.59),pt(a,18.59),ice)
      if(j%2===0)box(Math.sin(a)*17.75,20.47,28-Math.cos(a)*17.75,.19,1.71,.19,brass)
    }
    s.stone(0,5.14,1.05,23.34,8.75,0xc7ddea)
    s.stairs(0,1.12,20,10,.16,.42)
    for(let j=-1;j<=1;j++)s.doors(j*4.04,1.61,.84,3.33,teal)
    s.art('meridian',0,7.34,.74,7.81,3.5)
    for(const k of both){
      for(const x of [6.57,10.34])s.column(x*k,.34,1.64,7.66,.61,limestone)
      s.box(k*8.46,5.57,.79,.43,5.51,.36,ice,lit)
      s.halo(k*8.46,6,.48,6,ice)
      s.beam([k*9.31,2.63,1],[k*9.31,1.16,-3.18],.14,brass)
      for(let j=0;j<=5;j++)box(k*9.31,2.11-j*.31,.98-.83*j,.083,1.05,.087,bronze)
    }
  }
  for(const k of both){
    const x=k*24.34
    const wing=s.wing(x,28,18.34,24.12)
    const porch=s.wing(0,11,23.47,19.74).flank(k)
    if(!near){
      porch.stone(-1.92*k,6.22,-.07,15.87,12.22,0xc7ddea)
      for(const y of [.59,10.71,12.03])porch.box(-1.91*k,y,-.19,15.94,.38,.4,lead)
      porch.glow(-2*k,4,-.72,10,ice,.5)
    }
    for(const u of [-7.16,-2.16,2.84])
      fanlight(porch,u*k,1.56,-.18,3.04,8.21,u<0?'twilight':'hearth',teal)
    if(near){
      for(let j=0;j<12;j++){
        const a=j*tau/12
        const arc=(i,b)=>{
          const r=Math.cos(i*tau/32)*8.29
          return s.at(x+r*Math.sin(b),12.89+6.43*Math.sin(i*tau/32),28-r*Math.cos(b))
        }
        for(let i=0;i<8;i++)s.body.quad(arc(i,a),arc(i,a+.023),arc(i+1,a+.023),arc(i+1,a),bronze)
      }
    }else{
      box(x,5.64,28,18.34,11.25,24.12,limestone)
      box(x,11.22,28,19.12,.72,24.96,lead)
      drum(x,11.54,28,8.42,1.45,dusk,8.42,24)
      s.dome(x,12.89,28,8.21,6.37,copper,8)
      drum(x,19.16,28,.4,2.46,brass,.09,8)
      solid(x,28,18.33,24.11,12.51)
    }
    for(const a of [wing,wing.flank(k),wing.flank(0)]){
      const bays=a.w>20?4:3
      if(!near){
        a.stone(0,5.91,-.06,a.w,10.31,0xcce4fc)
        a.box(0,.62,-.14,a.w+.29,1.1,.44,lead)
        a.glow(0,4.31,-3.86,17,ice,.76)
      }
      const [left,low,right,high]=poster('zodiac'),step=(right-left)/4
      for(let i=0;i<bays;i++){
        const u=(i-(bays-1)/2)*5.62
        const chart=(i+bays+(k+1)/2)%4
        fanlight(a,u,1.66,-.17,3.26,7.81,i%2?null:'twilight',lead)
        if(!near&&i%2)a.f.wall(s.b.posters,u,4.75,-.213,3.2,6.15,
          [left+step*chart,low,left+step*(chart+1),high],0xffffff,1.42)
      }
    }
    bench(s,k*20.53,-5,4.6)
  }
  const rear=s.flank(0)
  if(!near){
    rear.glow(0,4,5,18,ice)
    rear.box(0,6.11,9.62,12.46,11.05,3.46,lead)
    rear.solid(0,9.74,12.51,3.26,11.3)
    rear.art('meridian',0,8.36,7.83,10.72,5.21)
  }else{
    rear.doors(0,.16,7.58,4.51,bronze)
    for(const k of both)rear.box(k*4.63,2.46,7.62,.32,4.48,.42,ice,lit)
  }
}


// A vaulted wholesale market. The counters face East Market and the
// open loading shutters and ice crates face the trucks on Sheldon Drive.
function barrel(s,u,r,rise,y){
  const {near,at,d,body}=s
  const p=(i,v,t=0)=>at(u+(r+t)*Math.cos(i*tau/48),y+(rise+t)*Math.sin(i*tau/48),v)
  if(!near){
    for(let i=0;i<24;i++)body.quad(p(i,-.24),p(i+1,-.24),p(i+1,d+.24),p(i,d+.24),
      i%4<3?teal:lead,undefined,.68+.31*Math.sin((i+3)*tau/48))
    for(const a of [s,s.flank(0)]){
      lunette(a,r>12?'catchOfTheDay':'twilight',u,y,-.39,r,rise)
      a.arch(u,y,-.54,r+.22,rise+.24,.54,chalk,a.body,24)
      a.box(u,y,-.41,2*r+.73,.39,.47,limestone)
    }
  }else{
    for(let j=0;j<=8;j++){
      const v=j*d/8
      for(let i=0;i<24;i++)body.quad(p(i,v-.13,.15),p(i+1,v-.13,.15),
        p(i+1,v+.13,.15),p(i,v+.13,.15),j%4===0?bronze:iron)
    }
    if(r<12)for(const a of [s,s.flank(0)])for(let j=1;j<8;j++)
      a.beam([u,y,-.51],[u+(r-.13)*Math.cos(j*tau/16),y+(rise-.13)*Math.sin(j*tau/16),-.51],.12,bronze)
  }
}

function iceTable(s,u,type){
  const {box,near,lit}=s
  const [left,low,right,high]=poster('catches')
  const mid=(low+high)/2
  if(!near){
    box(u,1.12,-.25,10.46,2.18,.62,teal)
    box(u,1.07,-2.46,9.6,.46,3.12,lead)
    box(u,.48,-2.46,8.94,1.02,2.51,oak)
    box(u,5.21,-2.25,11.48,.42,5.44,teal)
    box(u,4.99,-4.51,10.06,.15,.31,ice,lit)
    s.art(type?'furnace':'hearth',u,3.42,-.34,10.51,3.16)
    s.f.wall(s.b.posters,u,6.66,-.39,10.72,2.44,[left,type?low:mid,right,type?mid:high],0xffffff,1.21)
    s.solid(u,-2.46,9.56,3.08,1.48,0)
    s.glow(u,4,-3,14,ice)
    return
  }
  for(const k of both){
    box(u+k*4.62,2.86,-3.84,.13,4.58,.14,bronze)
    s.beam([u+k*4.62,3.78,-3.84],[u+k*3.34,5.12,-3.84],.17,bronze)
    box(u+k*2.42,4.11,-2.38,.072,2.1,.072,iron)
    s.drum(u+k*2.42,3.41,-2.38,.44,.48,brick,.097,10)
    box(u+k*2.42,3.36,-2.38,.47,.21,.44,gold,lit)
    s.halo(u+k*2.42,3.34,-2.38,2.93,gold)
  }
  for(let j=-2;j<=2;j++){
    const x=u+j*1.85
    box(x,1.39,-2.46,1.74,.22,2.87,teal)
    box(x,1.51,-2.45,1.61,.11,2.66,0xceebf5)
    for(let i=-1;i<=1;i++){
      const tint=type?(i?0xdd705a:0xd99869):(i?0x60778c:0x92a4ac)
      s.drum(x+i*.43,1.56,-2.46,.227,.28,tint,.091,6,s.body,type?1.93:4.78)
      box(x+i*.43,1.62,-3.48,.29,.072,.28,tint)
    }
    box(x,1.26,-4.06,.61,.34,.08,dusk)
    s.wall(x,1.22,-4.12,.42,.059,mint,lit)
  }
}

function eastMarket(s){
  const {near,box,solid,lit}=s
  barrel(s,0,14.43,11.41,17.23)
  if(!near){
    box(0,6.13,24,69,12.26,48,brick)
    box(0,14.67,24,28.87,5.13,48,teal)
    solid(0,24,69,48,17.35)
    for(const k of both){
      const x=k*13.48
      box(x,10.31,1.26,2.64,20.63,4.55,limestone)
      s.drum(x,20.59,1.26,1.67,8.41,iron,1.67,12)
      s.drum(x,28.87,1.26,1.87,.48,brass,1.87,12)
      s.drum(x,29.28,1.26,2.11,5.57,copper,.14,12)
      s.drum(x,34.72,1.26,.22,.54,scarlet,.22,8,lit)
      box(x,24.91,-.46,.54,6.81,.16,mint,lit)
      box(x,12.37,-1.08,.49,13.66,.24,gold,lit)
    }
    s.glow(0,4.31,-4,24,0xffb56e)
  }
  for(const k of both){
    const x=k*24.6
    barrel(s,x,9.85,6.69,12.23)
    for(const a of [s,s.flank(0)]){
      if(!near){
        a.stone(x,6.1,-.056,19.73,12.14,0xe7dbb6,'kiln')
        a.box(x,8.32,-.24,20.37,.41,.61,limestone)
        for(const j of both)a.box(x+j*9.36,6.03,-.2,1.24,12.34,.64,teal)
      }
      for(let j=-1;j<=1;j++)fanlight(a,x+j*5.85,8.91,-.17,4.33,2.71,'hearth',limestone)
    }
    iceTable(s,x,k>0)
    iceTable(s,k*6.52,k<0)
    const a=s.flank(k)
    for(let j=-2.5;j<=2.5;j++){
      const u=j*8
      if(!near){
        a.stone(u,6.07,-.05,8,12.14,0xc4c4ad,'kiln')
        a.box(u-3.68,6.16,-.28,.61,12.31,.64,limestone)
        a.box(u,4.49,-1.31,8.12,.26,3.47,teal)
        if(j%2===.5)a.glow(u,4.09,-2.26,13,0xffc885,.9)
        if(Math.abs(j)>1)a.art(j<0?'hearth':'twilight',u,2.2,-.16,6.97,3.9)
      }else{
        if(Math.abs(j)<1)a.doors(u,.08,-.29,5.1,bronze)
        else for(let i=-1;i<=1;i++)a.box(u+1.88*i,2.18,-.26,.13,4.21,.17,iron)
        a.box(u,4.28,-2.94,6.27,.13,.15,gold,lit)
      }
      fanlight(a,u,5.47,-.11,5.57,5.44,'twilight',chalk,1.11)
    }
    if(!near){
      a.box(0,12.32,-.16,48.44,.6,.72,limestone)
      for(let i=-3;i<=3;i++){
        const u=i*6.79
        a.art(i%2?'hearth':'twilight',u,15.54,19.94,6.17,2.9)
      }
    }
  }
  for(const a of [s,s.flank(0)]){
    if(!near){
      a.box(0,14.98,-.49,23.52,3.22,.74,dusk)
      a.sign(0,15.11,-.92,22.21)
      a.box(0,13.53,-.91,23.56,.28,.16,mint,lit)
      a.stone(0,6.55,-.08,28.92,13.11,0xc7ebda)
    }
    for(let i=-1;i<=1;i++)fanlight(a,i*7.63,8.29,-.18,6.3,4.45,'hearth',lead)
  }
  if(near){
    s.doors(0,.06,-.42,2.21,teal)
    s.box(0,4.16,-.73,2.81,.23,1.43,teal)
    s.box(0,4.01,-1.01,1.33,.13,.14,gold,lit)
  }
  const rear=s.flank(0)
  for(const k of both){
    if(!near)rear.solid(k*32.43,-1.96,2.63,3.78,1.36,0)
    else rear.stairs(k*32.43,-.03,2.63,8,.16,.47,lead)
  }
  for(let i=-2;i<=2;i++){
    const u=i*12.42
    if(!near){
      rear.box(u,6.65,-2.21,12.5,.49,5.44,teal)
      rear.box(u,.61,-1.56,12.39,1.33,3.51,lead)
      rear.solid(u,-1.59,12.38,3.51,1.34)
      rear.wall(u,3.85,-.18,8.21,5.28,iron)
      rear.box(u,1.22,-3.36,12.4,.14,.16,brass)
      for(const k of both){
        rear.box(u+k*3.74,.69,-3.44,.57,1.11,.37,coal)
        rear.box(u+k*4.77,3.82,-3.18,.14,5.21,.15,teal)
        rear.beam([u+k*4.77,4.87,-3.22],[u+k*3.16,6.62,-3.22],.14,teal)
      }
      rear.box(u,6.39,-4.69,5.93,.12,.22,ice,lit)
      rear.glow(u,5,-4.78,13,i%2?gold:ice,.74)
    }else{
      if(i%2){
        for(let j=0;j<12;j++)rear.box(u,1.48+j*.44,-.31,8,.39,.18,slate)
      }else{
        rear.art('furnace',u,3.77,-.24,7.65,5.07)
        for(const k of both)for(let j=0;j<3;j++){
          const x=u+k*(1.72+j%2*1.35),y=1.74+(j===2?.94:0)
          rear.box(x,y,-1.55,1.26,.89,1.45,j?teal:oak)
          rear.box(x,y+.36,-1.55,1.32,.14,1.54,bronze)
        }
      }
      for(const k of both){
        rear.box(u+4.55*k,3.88,-.34,.51,5.18,.71,brass)
        for(let j=0;j<3;j++)rear.box(u+4.77*k,1.54+.36*j,-3.18,.18,.16,.19,brass)
      }
      for(let j=-6;j<=6;j++)rear.wall(u+j*.94,1.03,-3.35,.43,.11,chalk)
    }
  }
}

export const east={beacon,observatory,marketEast:eastMarket}
