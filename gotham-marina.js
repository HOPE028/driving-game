import {both,iron,slate,glass,bronze,brass,gold,limestone,ice,tau,workshop} from './gotham-masonry.js'
import {tide} from './gotham-geography.js'
import {poster} from './gotham-posters.js'
import {hip,bench,roundel} from './gotham-ornament.js'

const navy=0x192e4b,oak=0x976144,canvas=0xfff5d6,oxblood=0xb43c37
const spruce=0x275764,sage=0x91bbb6,coral=0xff6244

// Consecutive cross sections from a square transom to the flared bow.
// The water shader intersects the hull below its boot stripe.
function hull(s,length,beam,height,paint){
  const profile=[[-.5,.77],[-.42,.93],[-.28,1],[.03,1],[.22,.93],[.33,.78],[.42,.5],[.48,.22],[.5,0]]
  const {body,at}=s
  for(const k of both){
    const pt=(i,r,h,side=k)=>at(profile[i][0]*length*(.92+.08*r),tide+h*height,(side*profile[i][1]*r+1)*beam*.5)
    for(let i=0;i<profile.length-1;i++){
      for(const [a,y,b,Y,tint] of [[.64,-.93,.84,.16,navy],[.84,.16,.88,.25,oxblood],
        [.88,.25,1,.79,paint],[1,.79,1.01,.91,navy],[1.01,.91,1,1,canvas]]){
        body.quad(pt(i,a,y),pt(i+1,a,y),pt(i+1,b,Y),pt(i,b,Y),tint,undefined,.76+.021*i)
        if(i===0&&k===1)body.quad(pt(i,a,y),pt(i,b,Y),pt(i,b,Y,-1),pt(i,a,y,-1),tint)
      }
      body.quad(pt(i,1,1),pt(i+1,1,1),at(profile[i+1][0]*length,tide+height,beam/2),
        at(profile[i][0]*length,tide+height,beam/2),oak)
    }
  }
}

function yacht(s,size,paint){
  const {box,beam,lit}=s
  const z=s.d/2,y=tide+1.2
  hull(s,15*size,4.1,1.2,paint)
  box(.28,y+.27,z,6.8,.59,2.91,canvas)
  box(.32,y+.69,z,5.7,.46,2.72,navy)
  box(.29,y+.99,z,6.05,.25,2.89,limestone)
  const mast=17.3*size
  box(.95,y+.5*mast,z,.16,mast,.17,slate)
  box(-1.43,y+2.13,z,5.01,.32,.32,paint)
  for(const k of both){
    box(k*2,y+.68,z,.12,.51,2.81,canvas)
    beam([k*6.56*size,y,z],[.95,y+mast-.23,z],.048,limestone)
    for(let j=-2;j<=2;j++){
      s.wall(j*1.04+.32,y+.69,z+k*1.375,.78,.32,(j+k)%3===0?gold:0x365973,
        (j+k)%3===0?lit:s.body,.61)
    }
    box(-3.48,y+.66,z+k*1.54,.1,1.39,.12,slate)
    box(-3.48,y+1.39,z+k*1.54,.23,.2,.19,k<0?coral:0x5cffb4,lit)
    box(.95,y+8,z+k*.89,.08,.097,1.78,canvas)
    s.box(-4.14*size,y+.63,z+k*.77,.22,.36,.27,iron)
    s.box(-4.14*size,y+.78,z+k*.77,.33,.082,.39,limestone)
    for(let i=-3;i<=2;i++)box(i*1.48,y+.36,z+k*1.74,.062,.71,.062,limestone)
    box(-.74,y+.72,z+k*1.74,7.43,.061,.065,limestone)
  }
  box(.95,y+mast+.04,z,.19,.25,.19,ice,lit)
  const flag=y+mast-.33
  s.body.quad(s.at(.97,flag,z),s.at(3.48,flag-.57,z+.27),s.at(3.48,flag-.57,z+.27),s.at(.97,flag-1,z),paint)
}

export function ferry(s){
  const {box,lit}=s
  hull(s,43,10.6,2.76,canvas)
  box(0,2.53,5.3,30.72,2.34,8.58,limestone)
  box(0,3.8,5.3,32.05,.36,9.1,oxblood)
  box(-2,4.83,5.3,21.12,2.11,8.01,canvas)
  box(-2,6.02,5.3,21.91,.36,8.48,navy)
  for(const k of both){
    const port=k<0?s:s.flank(0)
    const stern=s.flank(k)
    for(let i=-2;i<=2;i++){
      stern.wall(i*1.47,4.95,10.89+2*k,1.25,1.48,glass)
      if(i!==0)stern.art('hearth',i*1.53,2.52,6.08,1.31,1.41)
      stern.box(i*1.69,4.14,9.08,.092,.37,.086,slate)
    }
    stern.box(0,4.38,9.08,6.86,.109,.15,iron)
    stern.box(0,2.43,6.02,1.49,2.09,.22,oxblood)
    stern.wall(0,2.69,5.87,.92,.72,gold,lit,.81)
    for(let i=-7;i<=7;i++){
      port.art(i%5?'hearth':'twilight',i*1.93,2.62,.98,1.62,1.42)
      port.box(i*1.93,1.92,.57,.065,.98,.059,slate)
      if(i%4===0){
        port.arch(i*1.93,2.36,.51,.49,.49,.12,coral,s.body,16,0,tau)
        for(let j=0;j<4;j++)port.arch(i*1.93,2.36,.483,.49,.49,.12,canvas,s.body,3,j*tau/4,j*tau/4+.26)
      }
    }
    for(let i=-5;i<=5;i++)port.art(i%5?'twilight':'hearth',i*1.85+k*2,4.94,1.25,1.48,1.27)
    port.box(0,2.41,.57,28.22,.071,.076,limestone)
    port.box(0,1.82,.57,28.22,.062,.071,iron)
    for(let i=-3;i<=3;i++){
      const a=i*3.62
      port.arch(a,.57,-.16,.59,.59,.23,iron,s.body,16,0,tau)
      port.arch(a,.57,-.18,.52,.52,.042,slate,s.body,16,0,tau)
      port.box(a,1.21,.15,.094,.63,.69,slate)
    }
    for(const t of [-8,4]){
      box(t,6.99,5.3+k*1.78,2.28,1.71,1.43,oxblood)
      box(t,7.92,5.3+k*1.78,2.38,.39,1.58,iron)
    }
    box(8,6.32,5.3+k*4,.28,.31,.31,k<0?coral:0x39f997,lit)
    box(-.12,1.45,5.3+k*4.84,31.22,.19,.23,navy)
  }
  box(6,8.86,5.3,.18,5.64,.2,iron)
  box(6,9.6,5.3,.23,.18,6.67,limestone)
  box(6,11.77,5.3,.32,.42,.28,ice,lit)
}

// Keep all the small craft in the same detail batch as their local pier.
// No berth, hull or mooring line occupies the drivable deck.
export function mooring(b,p,max){
  const {x,z,nx,nz,width,length,berth}=p
  const sail=berth==='sail'
  const side=sail?both:[-1]
  for(const k of side)for(const i of sail?[0,1]:[0]){
    const u=k*(width/2+(sail?2.94:6.33)),v=sail?15.56+22.4*i:36
    const site={x:x-nz*u+nx*v,z:z+nx*u+nz*v,rx:nx,rz:nz,width:sail?16:43,depth:sail?4.1:10.6}
    const s=workshop(b,site,'detail',max)
    if(sail){
      const size=i?.85:1.07
      yacht(s,size,k*(1-2*i)>0?0xecc7aa:spruce)
      for(const end of both){
        const a=-4.14*size,pt=(e,y,z)=>s.at(a+e,y,2.05+k*z)
        s.body.quad(pt(0,.58,.77),pt(.08,.58,.77),pt(end*.69+.08,.19,3.22),pt(end*.69,.19,3.22),oak)
        s.box(a+end*.69,.13,2.05+k*3.22,.18,.34,.22,slate)
      }
    }else ferry(s)
  }
}

function balustrade(s,u,y,v,w,count){
  s.box(u,y+1.15,v,w,.13,.17,oak)
  s.box(u,y+.33,v,w,.084,.096,limestone)
  if(!s.max)return
  for(let j=0;j<count;j++)s.box(u-w/2+(j+.5)*w/count,y+.72,v,.075,.82,.075,canvas)
}

function veranda(s,side,end){
  const {w,box,near,lit}=s
  const bays=side?6:3,pitch=w/bays
  for(let i=0;i<bays;i++){
    const u=pitch*(i-(bays-1)/2),post=u-pitch/2
    const door=!end&&!side&&i===1||side&&i===3
    if(!near){
      for(const x of i===bays-1?[post,w/2]:[post]){
        box(x,4.16,-2.93,.41,8.11,.41,canvas)
        box(x,9.37,-2.93,.29,6.29,.29,canvas)
        box(x,.84,-2.93,.61,1.42,.61,spruce)
      }
      if(i%2===1)s.glow(u,4.6,-3.32,10.92,gold,.61)
      s.art(i%3===2?'twilight':i===1?'parlour':'hearth',u,9.17,-.072,pitch-.93,4.43,.92)
      if(!door&&(!end||side))s.art(i%3?'parlour':'hearth',u,3.19,-.071,pitch-1.09,4.07,.72)
    }else{
      for(const k of both){
        box(u+k*(pitch/2-.47),9.16,-.13,.25,4.89,.33,canvas)
        if(!end||side)box(u+k*(pitch/2-.5),3.18,-.18,.26,4.41,.39,canvas)
        s.beam([u+k*pitch*.5,10.77,-2.93],[u+k*(pitch*.5-1.75),12.11,-2.93],.14,limestone)
        s.beam([u+k*pitch*.5,4.26,-2.93],[u+k*(pitch*.5-1.77),5.61,-2.93],.18,limestone)
      }
      for(const y of [1.07,5.17,6.84,11.36])box(u,y,-.11,pitch-.81,.2,.31,canvas)
      if(door){
        s.doors(u,.46,-.53,4.29,oak)
        box(u,.23,-1.66,5.31,.46,3.13,limestone)
        box(u,.14,-3.18,5.72,.24,.56,limestone)
      }else if(end&&!side){
        box(u,2.61,-.18,pitch-1.23,4.85,.31,spruce)
        for(let j=0;j<9;j++)s.wall(u,.61+j*.49,-.36,pitch-1.32,.07,navy)
        for(let j=-1;j<=1;j++)s.wall(u+j*1.52,3.88,-.37,1.19,.59,ice,lit,.62)
      }
      for(let j=-1;j<=1;j++){
        box(u+j*1.49,9.16,-.16,.12,4.48,.14,canvas)
        if(!door&&(!end||side))box(u+j*1.49,3.18,-.17,.12,4.02,.18,canvas)
      }
      balustrade(s,u,6.27,-3.01,pitch,11)
      if(!side){
        box(post,4.16,-3.26,.31,.83,.31,gold,lit)
        box(post,4.63,-3.26,.39,.14,.39,iron)
        s.halo(post,4.17,-3.5,4.8,gold,.81)
        box(post,3.68,-3.26,.35,.15,.35,iron)
      }
    }
  }
}

function clubhouse(s){
  const {near,box,lit,drum}=s
  for(const k of both){
    const x=k*20.5,a=s.wing(x,37,21,50)
    if(!near){
      box(x,6.21,37,21,12.42,50,navy)
      s.solid(x,37,21,50,12.8)
      for(const y of [.25,6.01,12.39]){
        box(x,y,37,27.84,.52,56.86,y<1?slate:canvas)
        if(y>1)box(x,y+.29,37,27.91,.13,56.94,spruce)
      }
      // Keep the two porticoes solid, the covered central lane open.
      for(const dir of both){
        s.solid(x+dir*12,37,3.16,56.82,11.72,0)
        s.solid(x,37+dir*26.5,21,3.07,7.29,0)
      }
      hip(a.flank(1),0,12.66,10.5,57.25,28.39,6.44,37.23,spruce)
      for(const p of [13,61]){
        drum(x,13.18,p,4.49,6.67,navy,4.49,12)
        drum(x,19.5,p,4.86,1.16,canvas,4.86,12)
        drum(x,20.62,p,4.97,5.04,oxblood,.12,12)
        drum(x,25.59,p,.12,6.25,bronze,.072,6)
        s.wall(x+1.23,30.66,p,2.48,1.38,k>0?coral:ice,lit)
        for(let j=0;j<12;j++){
          const a=tau*j/12,c=a+.43
          const pt=(t,h)=>s.at(x+4.57*Math.sin(t),h,p-4.57*Math.cos(t))
          s.b.posters.quad(pt(a,16.53),pt(c,16.53),pt(c,19.06),pt(a,19.06),0xffffff,
            poster(j%4?'hearth':'twilight'),1.15)
          lit.quad(pt(a,19.16),pt(c,19.16),pt(c,19.29),pt(a,19.29),j%4?gold:ice)
        }
      }
    }
    for(const dir of both)veranda(a.flank(dir),true,false)
    veranda(a,false,false)
    veranda(a.flank(0),false,true)
    bench(s,k*27.5,3.4,5.12)
  }
  // A bridge clubhouse spans the drive. Sightline through to the
  // marina stays open at steering height on both sides of the arch.
  if(!near){
    box(0,10.86,23,20.11,7.45,19,canvas)
    hip(s,0,14.58,23,21,20.42,6.03,2.9,spruce)
    drum(0,19.72,23,1.46,4.76,canvas,1.34,8)
    drum(0,24.36,23,1.64,2.75,spruce,.12,8)
    for(const v of [16,31]){
      box(0,7.03,v,3.23,.26,1.06,gold,lit)
      s.glow(0,5.06,v,16,gold)
    }
  }
  for(const a of [s,s.flank(0)]){
    const v=a===s?13.5:41.5
    if(!near){
      a.box(0,11.11,v-.13,18.44,3.72,.41,navy)
      a.sign(0,11.12,v-.38,17.02)
      for(const y of [9.22,12.93])a.box(0,y,v-.31,18.44,.14,.18,brass)
      a.arch(0,4.86,v-.29,6.39,4.31,.49,limestone)
      a.arch(0,4.86,v-.38,6.19,4.11,.13,bronze)
      for(const y of [7.67,8.58,13.36])for(const k of both){
        a.box(k*7.56,y,v-.16,4.73,.13,.22,spruce)
      }
      for(const k of both){
        a.box(k*6.21,2.47,v-.19,.59,5.02,.59,limestone)
        a.solid(k*6.21,v-.19,.65,.65,5.23,0)
      }
    }else{
      roundel(a,'regatta',0,15.47,v-.89,2.98)
      a.arch(0,15.47,v-.94,3.14,3.14,.24,brass,a.body,28,0,tau)
      a.box(0,15.36,v-.01,4.31,4.32,1.73,navy)
      for(let j=-4;j<=4;j++){
        const u=1.31*j
        a.box(u,6.97,v+.03,.46,.078,.38,gold,lit)
      }
    }
  }
}

// A recessed passenger hall with two waiting rooms. Both streets see
// the nautical ribbon windows and a departures board below the canopy.
function ferryHall(s){
  const {near,box,lit,drum}=s
  if(!near){
    box(0,7.39,21,49,14.78,35,limestone)
    box(0,15.1,21,49.64,.68,36.1,sage)
    box(0,16.3,21,44,2.11,31,spruce)
    box(0,17.55,21,42.4,.39,30.34,navy)
    s.solid(0,21,49,35,16.9)
    for(const k of both){
      const u=k*23.91
      // The ends are round even when viewed from across the water.
      box(u,6.69,21,17.43,13.46,18.84,sage)
      s.solid(u,21,17.49,18.84,13.54)
      for(const j of both){
        const v=21+j*9.42
        drum(u,.01,v,8.72,13.32,sage,8.72,24)
        s.solid(u,v,13.72,13.71,13.36)
        for(const [y,h,r,tint] of [[.26,.64,8.81,navy],[2.23,2.67,8.82,glass],
          [5.55,.5,9.12,canvas],[6.04,.17,9.07,coral],[8.06,2.54,8.76,navy],
          [12.68,.79,9.03,canvas],[13.48,.17,9.01,oxblood]]){
          drum(u,y,v,r,h,tint,r,24,tint===coral?lit:s.body)
          if(j===1)box(u,y+h*.5,21,2*r,h,18.85,tint,tint===coral?lit:s.body)
        }
        for(let l=0;l<6;l++){
          const a=tau*l/24,c=a+.216
          const pt=(q,r,y)=>s.at(u+k*r*Math.sin(q),y,v+j*r*Math.cos(q))
          for(const y of [2.36,8.25]){
            const on=(l*7+k+(y>5?2:1)+3)%6>2
            const p=(r,h)=>pt(a,r,y+h),q=(r,h)=>pt(c,r,y+h)
            const [left,bottom,right,top]=poster(on?'hearth':'twilight')
            const u=left+(l%2)*(right-left)*.5
            s.b.posters.quad(p(8.93,0),q(8.93,0),q(8.93,2.23),p(8.93,2.23),
              0xffffff,[u,bottom,u+(right-left)*.5,top],on?.89:.77)
            if(s.b.panes)s.b.panes.quad(p(8.969,0),q(8.969,0),q(8.969,2.23),p(8.969,2.23),0x99c9ed)
            for(const h of [.025,1.69,2.19]){
              s.body.quad(p(9,h),q(9,h),q(9,h+.061),p(9,h+.061),h<1?brass:iron)
            }
          }
        }
      }
      s.glow(k*31.42,5,21,18,ice,.83)
    }
    for(const j of [-1,0,1]){
      const x=j*2.14,y=30.99-3.11*Math.abs(j)
      box(x,y*.5+8.66,21,1.68,y-16.12,4.23,canvas)
      for(const k of both)box(x,y*.5+8.88,21+k*2.16,.63,y-16.93,.26,ice,lit)
    }
    drum(0,31,21,.16,4.66,bronze,.09,8)
    drum(0,35.56,21,.33,.29,coral,.33,8,lit)
  }
  for(const a of [s,s.flank(0)]){
    if(!near){
      a.box(0,11.75,3.37,31.15,4.96,.69,navy)
      a.sign(0,11.84,2.94,26.88)
      for(const y of [9.26,14.16])a.box(0,y,2.97,31.27,.21,.25,brass)
      a.box(0,5.99,1.72,40.6,.65,10.31,oxblood)
      a.box(0,6.27,1.7,40.62,.12,10.61,canvas)
      a.box(0,5.88,-3.49,40.68,.13,.16,gold,lit)
      for(const k of both){
        a.box(k*14.19,2.91,-2.51,.52,5.78,.57,iron)
        a.solid(k*14.19,-2.51,.61,.61,5.73,0)
        a.glow(k*10.11,4.1,-2.35,19.5,gold)
        a.art('sailings',k*9.86,3.11,3.31,7.53,3.81)
      }
    }else{
      a.stone(0,8.1,3.43,31,2.62,0xd6efff)
      a.stone(0,2.85,3.43,37.36,5.56,0xb6c4cb)
      for(const k of both){
        a.box(k*15.84,2.83,3.26,2.81,5.55,.45,spruce)
        for(let j=-1;j<=1;j++)a.box(k*15.84+j*.71,2.84,2.94,.23,5.51,.28,brass)
      }
      for(let i=-5;i<=5;i++){
        const x=i*2.56
        a.arch(x,7.76,3.03,.94,.94,.21,brass,a.body,20,0,tau)
        a.arch(x,7.76,3.22,.88,.88,.88,i%3?glass:gold,i%3?a.body:a.lit,20,0,tau)
        a.box(x,5.63,.15,1.97,.16,.28,gold,lit)
      }
      for(let j=-1;j<=1;j++)a.doors(j*3.56,.08,3.15,3.17,spruce)
      for(const k of both){
        a.beam([k*14.19,3.96,-2.51],[k*12.28,5.82,-2.51],.21,iron)
        for(const y of [1.13,5.12])a.box(k*9.86,y,3.14,8.31,.18,.31,bronze)
        a.halo(k*10.11,5.55,-2.81,3.66,gold,.72)
      }
    }
  }
  for(const k of both){
    const a=s.flank(k)
    if(!near){
      a.box(0,13.72,1.1,18.82,.52,.38,navy)
      a.box(0,12.62,1.08,18.82,.11,.31,ice,lit)
    }else{
      for(const u of [-6.91,-2.32,2.32,6.91]){
        a.art('twilight',u,9.26,.68,4.41,2.28,.92)
        a.art('hearth',u,3.51,.64,4.41,2.38,.79)
        for(const y of [2.32,4.7,8.11,10.41])a.box(u,y,.57,4.6,.11,.21,bronze)
        for(const y of [3.55,9.32])a.box(u,y,.55,.089,2.31,.15,bronze)
      }
    }
    bench(s,k*23.23,-4.46,4.91)
  }
}

export const marina={yacht:clubhouse,ferryHall}
