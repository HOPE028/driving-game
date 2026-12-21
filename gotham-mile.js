import {Batch} from './scenery.js'
import {landmarks} from './gotham-geography.js'
import {both as sides,tau,bronze,iron,slate,brass,coal,ice} from './gotham-masonry.js'
import {poster} from './gotham-posters.js'
import {panel} from './gotham-art.js'
import {fanlight,bench} from './gotham-ornament.js'

const gold=0xffcc78,frost=0x9beaff,pink=0xff437b,cherry=0xb31d43,cream=0xffdfbf
const midnight=0x1c2750,indigo=0x434584,turquoise=0x44ecd5
const hub=37,radius=32

// The rim and all 42 cars use one draw. Cabins carry their axle in
// UV space, so only the suspension point moves and the floor stays level.
export function observationWheel(clock){
  const {x,z,rx,rz}=landmarks.find(site=>site.kind==='wheel')
  const batch=new Batch('Gotham · Amusement Mile',null,{
    onBeforeCompile(shader){
      shader.uniforms.fairTime=clock
      shader.uniforms.fairAxis={value:[rx,rz]}
      shader.uniforms.fairHub={value:[x,hub,z]}
      shader.vertexShader=`
        uniform float fairTime;
        uniform vec2 fairAxis;
        uniform vec3 fairHub;
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 spoke=position-fairHub;
        vec2 pivot=dot(uv,uv)>1. ? uv : vec2(dot(spoke.xz,fairAxis),spoke.y);
        float a=fairTime*.100531;
        float c=cos(a), s=sin(a);
        vec2 delta=mat2(c,s,-s,c)*pivot-pivot;
        transformed.xz+=fairAxis*delta.x;
        transformed.y+=delta.y;
      `)
    }
  })
  batch.mat.userData.vertexMotion=true
  return batch
}

// Four rim tracks and 42 suspension pins follow the measured Brisbane
// wheel. Scale them to the pier and leave the fixed head and stays still.
function wheel(b,f,far){
  const ring=(a,r,d)=>f.at(r*Math.cos(a),hub+r*Math.sin(a),d)
  const rim=far?b.lights:b.wheel,free=[0,0,0,0]
  const seats=42,segments=seats*(far?1:3),width=2.62
  for(const side of sides){
    const d=side*width
    for(const x of [-13,13]){
      const foot=x<0?-1:1
      const ends=[[-.65,-.65],[.65,-.65],[.65,.65],[-.65,.65]]
      const bottom=ends.map(([u,v])=>f.at(x+u,0,side*7+v))
      const top=ends.map(([u,v])=>f.at(u,hub,side*3.18+v*.79))
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        b.metal.quad(bottom[i],bottom[j],top[j],top[i],0xc9d9ea,undefined,.56+.13*i)
      }
      b.lights.quad(f.at(x,0,side*7.7),f.at(x+.16*foot,0,side*7.7),
        f.at(.16*foot,hub,side*3.77),f.at(0,hub,side*3.77),frost)
    }
    for(let i=0;i<segments;i++){
      const a=tau*i/segments,c=tau*(i+1)/segments
      for(const [r,t,color] of [[radius,.32,i%segments<segments/2?pink:frost],[24.21,.18,cream],[16.44,.18,frost],[8.54,.22,gold]]){
        if(far&&r<20)continue
        rim.quad(ring(a,r,d),ring(c,r,d),ring(c,r-t,d),ring(a,r-t,d),color,free,1.18)
      }
    }
    for(let i=0;i<seats;i++){
      const a=tau*i/seats
      if(i%2===0){
        const p=(x,r)=>ring(a+x,r,d*.92+side*r*.008)
        rim.quad(p(-.044,2.2),p(.044,2.2),p(.003,radius),p(-.003,radius),0xa8d4e4,free,.89)
      }
      if(far)continue
      if(side===1)rim.quad(ring(a,radius,d),ring(a+.007,radius,d),ring(a+.007,radius,-d),ring(a,radius,-d),cream,free)
      rim.quad(ring(a-.009,32.17,d),ring(a+.009,32.17,d),ring(a+.009,31.69,d),ring(a-.009,31.69,d),cream,free,1.75)
    }
  }
  if(far)return
  for(let i=0;i<seats;i++){
    const angle=tau*i/seats,u=Math.cos(angle)*radius,v=Math.sin(angle)*radius
    // Rounded gondola ends, splayed sill, twin sliding doors and a
    // ventilated crown. Only the pivot orbits. All glazing stays vertical.
    const p=(x,y,d)=>f.at(u+x,hub+v+y,d)
    const axle=[u,v,u,v]
    const paint=i%3===2?0x256884:midnight,lit=i%7===3?0x39627e:i%3?0xffd195:frost
    const shell=[[.32,0],[.59,-.44],[.95,-.66],[1.04,-1.99],[.81,-2.49],[.69,-2.6]]
    for(const side of sides){
      const d=side*1.87
      for(let j=1;j<shell.length;j++){
        const [a,A]=shell[j-1],[c,C]=shell[j]
        rim.quad(p(-a,A,d),p(a,A,d),p(c,C,d),p(-c,C,d),j===3?lit:j===4?paint:cream,axle,j===3?.81:.88)
        rim.quad(p(a*side,A,d),p(a*side,A,-d),p(c*side,C,-d),p(c*side,C,d),j===3?lit:j===4?paint:cream,axle,.56)
      }
      for(const k of [-1,0,1]){
        const x=.89*k,z=side*1.9
        rim.quad(p(x-.05,-.65,z),p(x+.05,-.65,z),p(x+.05,-2.03,z),p(x-.05,-2.03,z),iron,axle)
        rim.quad(p(.97*side,-.65,k*1.4-.074),p(.97*side,-.65,k*1.4+.074),
          p(1.06*side,-2.02,k*1.4+.074),p(1.06*side,-2.02,k*1.4-.074),iron,axle)
      }
      rim.quad(p(-.96,-1.94,d*1.022),p(.96,-1.94,d*1.022),p(.96,-2.06,d*1.022),p(-.96,-2.06,d*1.022),iron,axle)
    }
    rim.quad(p(-.69,-2.6,-1.87),p(.69,-2.6,-1.87),p(.69,-2.6,1.87),p(-.69,-2.6,1.87),slate,axle)
    rim.quad(p(-.32,0,-1.87),p(.32,0,-1.87),p(.32,0,1.87),p(-.32,0,1.87),iron,axle)
  }
  f.box(0,hub,0,3.3,3.3,6.6,slate,b.metal)
  for(const side of sides)b.halo(f.at(0,hub,side*3.48),9,0xff5897,1.12)
}

function midway(s){
  const {b,near,far,box,lit}=s
  if(!near){
    wheel(b,b.frame(s.site.x,s.site.z,s.site.rx,s.site.rz),far)
    if(far)return
    box(0,1,8.5,32,2.12,17,midnight)
    s.solid(0,8.5,32,17,2.14)
    for(const a of [s,s.flank(0)]){
      a.box(0,37,5.11,4,.14,.67,slate)
      a.arch(0,37,4.77,2.76,2.76,.63,pink,lit,36,0,tau)
      a.arch(0,37,4.72,1.76,1.76,1.76,gold,lit,32,0,tau)
      a.box(0,1.12,-.14,21,2.06,.41,indigo)
      a.sign(0,1.17,-.38,17.42)
      for(const y of [.21,2.02])a.wall(0,y,-.405,21,.11,pink,lit)
      for(const y of [2.2,2.91,3.46])a.box(0,y,.16,18.4,.12,.13,slate)
      for(let i=-6;i<=6;i++)a.box(i*1.51,2.79,.16,.075,1.44,.09,cream)
      a.glow(0,3,-4,18,pink)
    }
  }
  for(const k of sides){
    const x=k*24.19
    if(!near){
      // Separate ticket houses. Their roofs clear a suspended cabin
      // at the lowest point of its travel over either end of the pier.
      box(x,2.45,7,11.4,4.9,12.4,cherry)
      box(x,4.68,7,12.1,.52,13.4,cream)
      s.drum(x,4.89,7,8.76,3.92,cherry,1.53,8)
      s.drum(x,8.79,7,1.82,.46,gold,1.81,8,lit)
      s.drum(x,9.25,7,.51,3.54,bronze,.071,8)
      for(let j=0;j<8;j++){
        const a=j*tau/8
        const p=(t,r,y)=>s.at(x+Math.sin(t)*r,y,7-Math.cos(t)*r)
        s.body.quad(p(a,8.91,4.93),p(a+.21,8.91,4.93),p(a+.21,1.67,8.79),p(a,1.67,8.79),cream)
      }
      s.solid(x,7,11.4,12.4,5)
      for(const a of [s,s.flank(0)]){
        a.solid(k*13,-1.97,5.51,4.22,2.11)
        a.glow(x,4,a===s?0:2,14,lanternTint(k))
        a.halo(x,4.48,a===s?.18:3.19,4,gold)
      }
    }else{
      for(const a of [s,s.flank(0)]){
        a.stairs(k*13,0,5.51,12,.17,.36,slate)
        for(const j of sides){
          a.beam([k*13+j*2.54,3.18,0],[k*13+j*2.54,1.12,-4.31],.124,brass)
          for(let i=0;i<=5;i++)a.box(k*13+j*2.54,2.48-i*.42,-i*.85,.092,1.19,.096,bronze)
        }
        const v=a===s?.8:3.8
        for(let j=-1;j<=1;j++){
          a.art('hearth',x+j*3.41,2.56,v-.13,2.76,2.81)
          a.window(x+j*3.41,1.09,v-.04,3.09,2.86,null,cream)
          a.box(x+j*3.41,1.19,v-.31,3.53,.23,.97,bronze)
        }
        a.box(x,4.69,v-.49,11.84,.69,.45,cherry)
        for(let j=-9;j<=9;j++)a.box(x+j*.61,4.67,v-.77,.23,.23,.22,gold,lit)
        a.box(x,5.96,v-2.85,5.79,2.93,.25,bronze)
        a.art('tickets',x,5.96,v-3.02,5.56,2.68)
        for(const j of sides)a.box(x+j*2.28,5.29,v-1.6,.12,.13,2.52,bronze)
      }
      for(const j of sides){
        const a=s.flank(j),v=s.w/2-j*x-5.7
        for(const p of [-3.7,3.7])fanlight(a,p-j*1.5,1.22,v-.14,2.73,2.78,'hearth',cream)
        a.doors(-1.5*j,0,v-.21,2.44,bronze)
      }
    }
    bench(s,k*14.8,-10,4.2)
  }
}
const lanternTint=k=>k<0?0xff5881:0x89e2ef


// Each cabinet stands clear of the rear of the shop, with the control
// deck between the glass in the window and the lit game screen.
function machine(s,u,v,i){
  const {box,wall,lit}=s
  const k=i%2,tint=k?turquoise:pink
  const [a,b,c,d]=poster('games')
  box(u,1.39,v,1.43,2.78,.81,k?midnight:cherry)
  wall(u,1.89,v-.43,1.31,1.32,coal)
  s.f.wall(s.b.posters,u,1.9,v-.46,1.16,1.13,[a+(c-a)*k/2,b,a+(c-a)*(k+1)/2,d],0xffffff,1.28)
  box(u,1.18,v-.43,1.55,.19,.89,iron)
  wall(u,1.17,v-.89,1.48,.054,tint,lit)
  box(u,2.62,v-.45,1.36,.17,.12,tint,lit)
  box(u-.36,1.41,v-.71,.059,.29,.06,slate)
  box(u-.36,1.57,v-.71,.14,.13,.14,cherry)
  for(let i=0;i<3;i++)box(u+.13*i+.09,1.28,v-.67,.091,.057,.11,i?cream:tint,lit)
  wall(u,.69,v-.44,.3,.32,iron)
  wall(u,.76,v-.46,.13,.052,gold,lit)
}

function arcade(s){
  const {near,box,b,lit,wall,drum}=s
  const [left,low,right,high]=poster('prizes')
  if(!near){
    box(0,10.72,21,62,10.21,42,midnight)
    box(0,2.87,23.49,62,5.74,37.02,indigo)
    box(0,16.01,21,62.59,.79,42.53,indigo)
    box(0,16.68,21,61.37,.53,41.33,cherry)
    box(0,17.39,21,60,.88,40,iron)
    box(0,18.54,8,25.5,10.39,16,midnight)
    s.solid(0,21,62,42,17.1,15.71)
    for(const k of sides){
      const x=k*26.54,tint=k>0?pink:turquoise
      drum(x,16.83,5,3.11,4.62,indigo,3.11)
      drum(x,21,5,3.62,.38,tint,3.62,16,lit)
      s.dome(x,21.19,5,3.26,4.27,cherry)
      drum(x,25,5,.33,4.31,brass,.12,8)
      drum(x,29.32,5,.42,.61,cream,.41,8,lit)
      for(let i=0;i<8;i++){
        const u=x+Math.sin(i*tau/8)*3.04,v=5+Math.cos(i*tau/8)*3.04
        box(u,18.86,v,.12,3.98,.19,cream,lit)
      }
      for(const u of [10.26,20.5,30.7]){
        box(k*u,3,2,.79,6,6.12,indigo)
        box(k*u,3,-1.07,.36,5.98,.23,tint,lit)
      }
      box(k*21.01,10.27,-.24,15.84,10.21,.76,coal)
      s.f.wall(b.signs,k*21.01,10.84,-.69,9.03,8.42,panel(k>0?1:4),0xffffff,1.32)
      for(const j of sides)for(let i=0;i<3;i++)
        box(k*21.01+j*(5.03+i*.79),10.61,-.59,.29,8.03-i*1.45,.21,i%2?tint:cream,lit)
      for(let i=0;i<2;i++){
        const u=k*(15.41+i*10.29)
        s.art('twilight',u,2.88,4.82,10.17,5.67)
        s.glow(u,3,-2,14,tint,1.16)
      }
      box(k*21.12,5.47,-1.8,20.91,.71,4.94,cherry)
      box(k*21.12,5.55,-4.31,20.99,.15,.15,tint,lit)
    }
    // A stepped marquee is carried on the centre block.
    box(0,16.72,-.41,25.3,12.67,.86,coal)
    s.art('midway',0,16.72,-.89,24.7,12.22,1.16)
    for(const k of sides)wall(k*12.54,16.72,-.91,.18,12.67,pink,lit)
    for(let j=0;j<4;j++){
      box(0,23.18+j*.98,1.96,25.13-j*4.93,.89,4.97,cherry)
      box(0,23.29+j*.98,-.59,25.12-j*4.93,.22,.28,j%2?pink:cream,lit)
    }
    for(const y of [6.31,9.25])box(0,y,-2.11,24.27,.44,5.13,indigo)
    box(0,7.88,-2.13,23.81,2.63,4.99,coal)
    s.f.wall(b.posters,0,7.86,-4.74,22.63,2.11,[left,(low+high)*.5,right,high],0xffffff,1.16)
    s.glow(0,5,-6.75,17.72,pink,.99)
    box(0,3,0,20,6.01,1.19,indigo)
  }else{
    for(let j=-2;j<=2;j++)s.doors(j*3.7,.15,-.82,3.19,bronze,j%2?turquoise:cream)
    s.f.wall(b.posters,0,5.53,-.84,6.79,.87,[left,low,right,(low+high)*.5],0xffffff,1.14)
    for(let j=-1;j<=1;j++){
      box(j*6,4.56,-1.03,4.67,.31,.79,pink,lit)
      s.halo(j*6,4.39,-1.1,4.76,pink,.65)
    }
    for(const y of [6.47,9.15])for(let i=-20;i<=20;i++)
      box(i*.58,y,-4.72,.19,.19,.17,i%2?pink:gold,lit)
    for(const k of sides){
      for(let j=0;j<2;j++){
        const u=k*(15.38+10.26*j)
        for(let m=-2;m<=2;m++)machine(s,u+m*1.68,1.67,Math.abs(m+j))
        box(u,4.09,.22,9.49,.23,.27,brass)
        box(u,.23,.21,9.55,.47,.57,midnight)
        for(let m=-2;m<=2;m++)box(u+m*1.83,4.92,.16,.84,.09,.86,ice,lit)
        for(const sign of sides)box(u+2*sign,2.48,.21,.14,4.89,.27,iron)
        if(b.panes)s.f.wall(b.panes,u,2.27,.23,9.42,4.34,undefined,0xb3eefd)
      }
      for(let i=0;i<24;i++)wall(k*(11.22+i*.83),5.29,-4.32,.24,.14,gold,lit)
    }
  }

  for(const k of [-1,0,1]){
    const a=s.flank(k),n=k?5:7,pitch=a.w/n
    const tint=k<0?turquoise:pink
    for(let j=0;j<n;j++){
      const u=(j-(n-1)/2)*pitch,marquee=j===(n-1)/2
      if(!near){
        a.box(u,7.74,-.16,pitch-.54,15.45,.41,indigo)
        if(marquee)a.art('midway',u,10.84,-.44,pitch-.62,5.36)
        else a.f.wall(b.signs,u,10.76,-.44,pitch-1.24,7.01,panel((j+2+k)%8),0xffffff,1.17)
        if(!marquee)a.art('twilight',u,3.12,-.51,pitch-2.12,3.95)
        if(j%2===1)a.glow(u,3,-2,13,tint,.77)
      }else{
        if(marquee)a.doors(u,.03,-.68,5.11,brass)
        else{
          a.box(u,1.14,-.59,pitch-1.66,.16,.39,bronze)
          for(let i=-1;i<=1;i++)a.box(u+i*1.59,3.1,-.56,.11,3.98,.16,iron)
          if(b.panes)a.f.wall(b.panes,u,3.12,-.56,pitch-2.12,3.95,undefined,0xb6daed)
        }
        for(const i of sides)a.wall(u+i*(pitch/2-.43),8.32,-.54,.13,12.85,j%2?cream:tint,lit)
      }
    }
    if(!near){
      for(const y of [5.84,15.43])a.box(0,y,-.47,a.w+.61,.18,.36,tint,lit)
      a.box(0,5.63,-.87,a.w+.58,.47,2.71,midnight)
      a.box(0,5.62,-2.26,a.w+.66,.095,.14,cream,lit)
    }
  }
}

export const mile={wheel:midway,arcade}
