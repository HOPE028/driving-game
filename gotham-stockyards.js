import {truckLane} from './gotham-courts.js'
import {workshop} from './gotham-masonry.js'
import {hash} from './gotham-design.js'
import {shadeEdge} from './gotham-finish.js'
import {chassis,container,containerHeight,hardware} from './gotham-freight.js'
import {companyMark,placard,doorPlate,steelRoll} from './gotham-yard-signs.js'
import {poster} from './gotham-posters.js'

const both=[-1,1],iron=0x293442,slate=0x56616a,tyre=0x171922
const zinc=0x999d9b,white=0xeee5d4,safety=0xebac41,red=0xbb3623,tar=0x1b222b
const coating=[0x974132,0x215063,0xaf6b2b,0x305955,0x5e504d,0x463f47]
const tau=2*Math.PI

// Bays along either side of an unbroken drive aisle. End joints, drain
// channels and tyre wear stay in the same alignment across whole plots.
function apron(b,f,site,near){
  const {block,width:w,depth:d,seed,hardstand}=site
  if(!block)return
  const shade=hardstand?0x514f52:0x66594b
  if(!near){
    for(const sign of both){
      const z=sign*truckLane
      f.strip(b.paint,0,z,23.8,.126,.036,safety)
      for(const x of [-11.85,-3.95,3.95,11.85])f.strip(b.paint,x,z+sign*.62,.12,1.21,.039,white)
    }
    if(b.ultra)for(const side of both)for(const axle of both){
      const v=side*1.89+axle*1.01
      f.strip(b.road,0,v,w,.42,.023,0xb7b3a9)
    }
    for(let i=-1;i<=1;i++)f.strip(b.paint,i*10.68,0,3.6,.11,.036,white)
    return
  }
  for(let i=-2;i<2;i++)f.strip(b.relief,i*8,0,.036,hardstand?d:truckLane*2,.027,0x514f52)
  if(hardstand){
    for(let i=-2;i<2;i++){
      f.strip(b.relief,0,i*8-4,w,.042,.027,shade)
    }
    for(const sign of both){
      const u=sign*12.45,v=sign*4.96
      f.strip(b.relief,u,v,1.6,.48,.028,tar)
      for(let i=-6;i<=6;i++)f.strip(b.relief,u+i*.12,v,.057,.46,.032,slate)
    }
  }
  if(!b.ultra)return
  for(let i=0;i<4;i++){
    const u=hash(i,seed)%240/10-12
    f.strip(b.relief,u,4.32,1.2,.089,.028,shade)
    f.strip(b.relief,u,-4.32,.98,.074,.028,shade)
  }
}

// Stacked boxes are supported corner to corner on level pads. Only
// exposed doors and long faces need real bars and bottom twist locks.
function stack(b,f,solid,near,x,z,n,rows,id){
  const w=id<8?12.18:6.04,d=rows*2.61
  if(!near){
    solid(x,z,w,d-.085,n*containerHeight)
    for(const k of both){
      shadeEdge(b,f,x,z+k*d/2,w+1.6,-k*1.47,.056,.8)
      f.strip(b.paint,x,z+k*(d/2+.29),w+.5,.096,.036,safety)
    }
    f.strip(b.props,x,z,w,d,.027,tar)
  }
  for(let j=0;j<rows;j++)for(let k=0;k<n;k++){
    const v=z+(j+.5-rows/2)*2.61,y=.036+k*containerHeight
    const t=id<8?(id+j*3+k*5)%8:8+(id+3*j+5*k)%10
    const side=rows===1?0:j===0?-1:j===rows-1?1:2
    if(!near)container(b,f,x,y,v,t,k===n-1,true,side)
    else if(k<2){
      hardware(b,f,x,y,v,t,1,side===2?0:side||-1)
      hardware(b,f,x,y,v,t,-1,rows===1?1:0)
    }
  }
}

// Horizontal sleeves run along local X. A darker bore and the bright
// thickness of the cut steel remain visible from both ends of the row.
function pipe(f,mat,x,y,z,w,r,n,col){
  const end=(i,u,t=1)=>f.at(x+u,y+Math.cos(i*tau/n)*r*t,z+Math.sin(i*tau/n)*r*t)
  const a=w/2
  for(let i=0;i<n;i++){
    mat.quad(end(i,-a),end(i,a),end(i+1,a),end(i+1,-a),col,undefined,.69+Math.cos((i+.5)*tau/n)*.37)
    for(const side of both){
      const u=a*side
      const inner=u-side*r*.91,C=end(i+1,u,.92),D=end(i,u,.92)
      const E=end(i,inner,.92),F=end(i+1,inner,.92)
      mat.quad(end(i,u),end(i+1,u),C,D,zinc,undefined,.76)
      mat.quad(C,D,E,F,col,undefined,.21-.13*Math.cos((i+.5)*tau/n))
      const center=end(0,inner,0)
      mat.quad(E,F,center,center,0x0e1118)
    }
  }
}

function steelStock(b,f,solid,near,x,z,w,seed){
  const top=.38+1.24*(2+1.74)/(seed%2===0?2:3)
  const color=seed%3===1?0x93503a:seed%3===2?0x636c70:0x514e4a
  if(!near){
    solid(x,z,w,3.1,Math.max(2.01,top+.04))
    shadeEdge(b,f,x,z+1.27,w+1.56,3.6,.053,.87)
    for(const t of both)f.box(x+t*w*.34,.199,z,.35,.37,3.1,0x725744)
    const n=seed%2===0?2:3
    const r=1.24/n
    for(let j=0;j<2;j++)for(let i=0;i<n-j;i++){
      pipe(f,b.props,x,.38+r*(1+j*1.74),z+(2*i+1+j-n)*r,w,r,b.ultra?14:9,color)
    }
    return
  }
  for(const side of both){
    const u=x+side*w*.34
    for(const t of both){
      f.box(u,1.06,z+1.33*t,.17,1.78,.153,iron,b.relief)
      f.box(u,1.9,z+1.33*t,.18,.19,.164,safety,b.relief)
    }
    f.box(u,top,z,.15,.073,1.59,iron,b.relief)
  }
}

// An intermodal chassis can be loaded, empty or coupled to a day cab.
// Axles and landing legs belong to the shell. The close layer adds the
// stamped hubs, reflective tape, door gear and mirrors in the same frame.
function trailer(b,f,solid,near,w,z,seed){
  const cab=w>21&&seed%4!==1,load=(seed>>>4)%5!==1
  const id=(seed>>>11)%8,x=cab?-2.67:0,c=x+8.32
  const body=coating[seed%coating.length]
  const mat=near?b.relief:b.props
  const box=(...args)=>f.box(...args,mat)
  if(!near){
    solid(x,z,12.33,2.5,load?3.94:1.29)
    shadeEdge(b,f,x,z+1.61,14.2,4.28,.058,.97)
    box(x,1.13,z,12.4,.28,2.5,iron)
    if(load)container(b,f,x,1.286,z,id)
    for(const s of both){
      box(x+3.48,.612,z+s*.91,.18,1.19,.19,iron)
      box(x+3.48,.11,z+s*.91,.57,.2,.43,slate)
      box(x-3.91,.7,z+s*.69,3.67,.44,.38,tar)
    }
    box(x-6.03,.61,z,.24,.22,2.36,iron)
    if(cab){
      solid(c-.18,z,4.42,2.54,3.69)
      shadeEdge(b,f,c,z+1.42,5.81,3.6,.061,.91)
      box(c,1.08,z,4.32,.77,2.47,iron)
      box(c-.58,1.79,z,2.97,.95,2.53,body)
      box(c+.13,2.71,z,1.53,1.03,2.47,0x273441)
      box(c-1.33,2.71,z,1.52,1.06,2.5,body)
      box(c-.51,3.35,z,3.15,.28,2.61,body)
      box(c+1.51,1.73,z,1.23,.79,2.38,body)
      box(c+2.1,1.31,z,.14,1.39,1.43,tar)
      box(c+2.12,.73,z,.21,.34,2.58,zinc)
    }
  }else{
    if(load)hardware(b,f,x,1.286,z,id,-1,-1)
    for(const s of both){
      for(let i=0;i<12;i++)f.wall(mat,x+i-5.5,1.15,z+1.257*s,.93,.097,undefined,i%2?white:red)
      box(x-5.63,.63,z+s*.96,.12,.87,.49,tyre)
      box(x-6.23,1.06,z+s*.87,.08,.21,.51,red)
      if(cab){
        box(c+1.06,2.75,z+s*1.36,.13,.73,.22,tar)
        box(c+.74,2.41,z+s*1.32,.64,.087,.12,zinc)
        box(c+.88,2.79,z+s*1.22,.152,1,.113,body)
        box(c-1.86,2.62,z+s*1.28,.17,2.86,.17,slate)
        box(c+2.15,1.61,z+s*.94,.095,.352,.45,white)
      }
    }
    if(cab){
      for(let j=0;j<6;j++)box(c+2.18,1.12+j*.153,z,.065,.048,1.36,zinc)
      for(let j=-2;j<=2;j++)box(c+1.03,3.49,z+j*.46,.135,.075,.143,safety)
      box(c+.936,2.7,z,.072,1.19,.094,tar)
    }
  }
  for(const u of cab?[x-4.91,x-3.66,c-1.38,c+1.28]:[x-4.91,x-3.66]){
    const edge=(i,d,r)=>f.at(u+Math.cos(i*tau/10)*r,.589+Math.sin(i*tau/10)*r,z+d)
    if(!near)box(u,.54,z,.36,.27,1.96,slate)
    for(const s of both)for(let i=0;i<10;i++){
      const face=(q,r)=>edge(q,1.27*s,r)
      if(!near){
        mat.quad(face(i,.56),face(i+1,.56),edge(i+1,.84*s,.56),edge(i,.84*s,.56),tyre)
        const mid=face(i,0)
        mat.quad(face(i,.56),face(i+1,.56),mid,mid,tyre)
      }else{
        const outer=q=>edge(q,s*1.282,.34),inner=q=>edge(q,s*1.289,.227)
        mat.quad(outer(i),outer(i+1),inner(i+1),inner(i),zinc)
        const mid=edge(i,s*1.315,0)
        mat.quad(inner(i),inner(i+1),mid,mid,slate)
      }
    }
  }
}

// A settling works occupies the back half of a full plot. The paired
// tanks share a bund, a pipe rack and an elevated inspection walkway.
function silos(b,f,solid,near,site){
  const {seed}=site,h=10+seed%8,v=9.78
  const {drum,box,beam}=workshop(b,{...site,depth:0},near?'detail':'shell',b.max)
  const paint=coating[(site.zone>>>16)%coating.length],lamp=0xffc37a
  const n=b.max?20:12
  if(!near){
    box(0,.48,v,22.2,.96,10.46,0x605c5a)
    solid(0,v,22.2,10.46,.96)
    shadeEdge(b,f,0,v-5.24,24,2.05,.076,.83)
    box(0,h-.61,v-2.72,13,.24,1.17,iron)
    box(0,h+.34,v-3.33,12.84,.11,.09,safety)
    box(0,2.78,v-4.43,16.8,.48,.39,paint)
    box(0,4.02,v-4.07,2.07,.85,.41,iron)
    box(0,4.51,v-4.31,.67,.087,.24,lamp,b.lights)
    b.spill(f.at(0,4.43,v-4.99),13,lamp,.63)
  }else{
    for(let i=-6;i<=6;i++)box(i,.02+h,v-3.33,.071,1.06,.071,safety)
    for(const j of [1,.68])box(0,h-.64+j,v-2.17,3.58,.071,.063,safety)
    for(let h1=1.15;h1<h;h1+=.54)box(.03,h1,v-3.81,.89,.07,.073,zinc)
    for(const s of both)box(.03+s*.44,h*.5+.61,v-3.81,.08,h-.26,.115,zinc)
  }
  for(const s of both){
    const u=s*5.3
    if(!near){
      // Segmented coatings follow the curved shell without coplanar
      // overlays. The serial plaque faces the service lane.
      solid(u,v,7.65,7.65,h+1.25)
      drum(u,.95,v,4.12,.45,iron,4.12,n)
      drum(u,1.4,v,4,h-4.6,zinc,4,n)
      drum(u,h-3.2,v,4,1.41,paint,4,n)
      drum(u,h-1.79,v,4,1.82,0xb9b5ab,4,n)
      drum(u,h+.03,v,4.09,.92,slate,.34,n)
      drum(u,h+.95,v,.43,.83,iron,.43,10)
      drum(u,2.54,v-4.44,.19,1.9,zinc,.19,8)
      drum(u,h+1.78,v,.152,.2,red,.152,8,b.lights)
      if(b.fascia&&b.ultra)f.wall(b.fascia,u,h-2.52,v-4.031,1.55,1.15,doorPlate((seed%28)+(s+1)),white,1.33)
    }else{
      for(let y=2.8;y<h-3.3;y+=2.3)drum(u,y,v,4.085,.084,iron,4.041,n)
      for(let i=0;i<8;i++){
        const a=tau*i/8
        beam([u+Math.sin(a)*4.1,h+.13,v+Math.cos(a)*4.1],
          [u+Math.sin(a)*.41,h+1.04,v+Math.cos(a)*.41],.063,iron)
      }
      for(let j=-2;j<=2;j++)box(u+j*.67,2.74,v-4.45,.13,.61,.53,iron)
      for(const c of both)box(u+c*2.46,1.65,v-4.47,.32,1.52,.42,zinc)
    }
  }
}

// The clerestory is the high vertical face of a sawtooth roof. The
// loading aisle, back windows and both gable ends face public routes.
function depot(b,f,solid,near,site){
  const {seed,zone}=site
  const paint=coating[(zone>>>13)%coating.length]
  const glass=(k,side)=>{
    const [left,v,right,t]=poster('terminalGlass')
    const r=hash(seed+k,side)
    const w=right-left,u=left+(r%6)*w/12,x=u+w*(6-(r>>>6)%2)/12
    return r%3?[u,v,x,t]:[x,v,u,t]
  }
  const office=seed%2?1:-1,n=seed%3===1?3:4
  const w=n*6.18,v=9.72,d=10.31,a=v-d/2,h=6.81+seed%2
  const tint=(seed>>>10)%2===1?0xffe2ab:0xbadfff
  const mat=near?b.relief:b.props
  const box=(...args)=>f.box(...args,mat)
  const ink=b.fascia&&b.ultra
  if(!near){
    solid(0,v,w,d,h+1)
    shadeEdge(b,f,0,a,w+1.77,2.73,.07,.88)
    box(0,h/2,v,w,h,d,(seed>>>3)%2===1?0x8d8075:0x77848a)
    box(0,.49,v,w+.21,.97,d+.18,slate)
    box(0,5.36,a-.34,w+.64,.3,1.58,paint)
    box(0,5.48,a-1.13,w+.64,.089,.077,zinc)
    box(0,h-.1,v+d*.5,w+.24,.52,.36,paint)
    if(ink)f.wall(b.fascia,0,h-1.49,v+d*.5+.061,-7.73,1.31,companyMark((zone>>>6)%32),white,1.19)
    for(const s of both){
      for(const k of [-3,0,3]){
        const x=s*(w/2+.036)
        b.posters.quad(f.at(x,3.1,v+k-1.24),f.at(x,3.1,v+k+1.24),
          f.at(x,4.93,v+k+1.24),f.at(x,4.93,v+k-1.24),tint,glass(k,s),(hash(seed+k,s)>>>7)%4?.74:.21)
      }
    }
    for(let j=0;j<2;j++){
      const z=a+j*d/2,c=z+d/2
      mat.quad(f.at(-w/2,h,z),f.at(w/2,h,z),f.at(w/2,h+1.69,c),f.at(-w/2,h+1.69,c),iron)
      for(const s of both){
        const x=s*w/2
        mat.quad(f.at(x,h,z),f.at(x,h,c),f.at(x,h+1.69,c),f.at(x,h,z),slate)
      }
      for(let k=0;k<n;k++)f.wall(b.posters,(k+.5)*6.18-w/2,h+.831,c,-6.18,1.689,
        glass(k,j+2),tint,(k+j+seed)%4?.77:.39)
      box(0,h+1.67,c,w+.14,.17,.21,paint)
    }
    if(ink)f.wall(b.fascia,0,h-.822,a-.06,8.51,1.17,companyMark((zone>>>6)%32),white,1.33)
  }
  if(near){
    for(const s of both){
      const u=s*w/2
      for(const k of [-3,0,3]){
        const z=v+k
        box(u,2.13,z,.33,.17,2.74,zinc)
        box(u,4.993,z,.27,.19,2.75,iron)
        box(u,4.03,z,.16,.081,2.48,iron)
        for(const t of both){
          box(u,3.57,z+t*1.26,.21,2.84,.099,paint)
          box(u,3.57,z+t*.429,.13,2.84,.066,slate)
        }
      }
      for(const z of [a+.11,a+d/2,a+d-.19])box(u,3.51,z,.33,7.02,.21,iron)
      for(const z of [a+d/2,a+d]){
        box(u,h+.88,z,.25,1.77,.22,iron)
      }
      box(u,h-.027,v,.28,.23,d,paint)
    }
  }
  for(let i=0;i<n;i++){
    const x=(i+.5-n/2)*6.18,counter=i===(office===1?0:n-1)
    if(!near){
      box(x,2.74,a-.11,5.14,5.18,.19,iron)
      if(counter)f.wall(b.posters,x,2.94,a-.221,4.8,3.69,poster('terminalGlass'),tint,1.21)
      else if(ink)f.wall(b.fascia,x,2.55,a-.227,4.76,4.84,steelRoll((seed+i)%8),zinc)
      else f.wall(b.posters,x,2.55,a-.227,4.76,4.84,poster('loading'),zinc)
      f.box(x,5.16,a-.71,1.68,.082,.21,tint,b.lights)
      if(i%2===0)b.spill(f.at(x,5,a-1.57),11,tint,.76)
      for(const s of both){
        const u=x+s*2.62
        box(u,.61,a-.47,.19,1.22,.18,safety)
        solid(u,a-.47,.19,.18,1.22)
      }
      continue
    }
    if(ink){
      if(counter)f.wall(b.fascia,x,4.44,a-.25,3.63,.56,placard(5),white,1.3)
      else f.wall(b.fascia,x+2.83,3.23,a-.103,.74,.61,doorPlate((seed+i)%32),white,1.16)
    }
    if(counter){
      for(const s of both)box(x+s*.91,2.49,a-.249,.114,4.59,.109,paint)
      box(x,1.07,a-.241,1.84,2.12,.081,paint)
    }
    for(const s of both){
      box(x+s*2.62,1.06,a-.47,.207,.204,.19,tar)
      box(x+s*2.46,2.69,a-.22,.173,5.22,.14,slate)
      if(!counter)box(x+s*1.97,.39,a-.27,.18,.11,.063,iron)
    }
    for(let j=1;j<6;j++){
      const X=x-3.09+j*1.03
      box(X,.91,v+d/2+.092,.065,1.75,.05,iron)
    }
  }
}

// The repair bays have a bridge hoist, a low parts office and a clear
// apron in front. The two chassis keep the dimensions of the source cars.
function salvage(b,f,solid,near,site){
  const {seed}=site,k=seed%2?1:-1
  const mat=near?b.relief:b.props
  const box=(...args)=>f.box(...args,mat)
  const x=8.66*k,tint=0xffd3a1,coat=coating[seed%coating.length],ink=b.ultra&&b.fascia
  if(!near){
    solid(x,9.94,6.8,8.62,4.03)
    shadeEdge(b,f,x,5.63,9.42,3.4,.06,.91)
    box(x,2.05,9.94,6.8,4,8.62,coat)
    box(x,4.12,9.78,7.2,.26,9.42,iron)
    box(x,.27,9.94,6.98,.54,8.79,slate)
    for(const s of both){
      const u=x+s*3.43
      const window=(m,n)=>f.at(u,n,9.82+s*m)
      b.posters.quad(window(-2.7,1.34),window(2.7,1.34),window(2.7,2.94),window(-2.7,2.94),
        white,poster(s*k===1?'hearth':'twilight'),.88)
      box(u,3.96,9.94,.28,.14,8.69,iron)
      box(u,1.29,9.82,.26,.095,5.67,slate)
    }
    f.wall(b.posters,x+.83,2.11,5.59,4.04,1.62,poster('hearth'),white)
    if(b.panes)f.wall(b.panes,x+.83,2.11,5.55,4.04,1.62,undefined,0xcbd6f3)
    box(x-2.04,1.21,5.59,1.37,2.31,.153,iron)
    box(x,3.96,5.12,2.13,.083,.19,tint,b.lights)
    b.spill(f.at(x,3.97,4.76),11,tint,.83)
    if(ink)f.wall(b.fascia,x,3.49,5.56,4.68,.79,placard(2),white)
  }else{
    for(const s of both){
      for(let j=-2;j<=2;j++)box(x+3.42*s,2.14,9.82+j*1.351,.15,1.78,.079,iron)
      for(const v of [5.67,14.21])box(x+3.4*s,2.15,v,.21,3.88,.19,slate)
      box(x+3.503*s,3.06,9.82,.35,.12,5.65,slate)
      box(x+2.98*s,2.19,5.63,.097,3.55,.11,iron)
    }
    for(let j=-2;j<=2;j++)box(x+.83+j,2.12,5.498,.073,1.72,.078,iron)
    box(x+.83,1.27,5.53,4.13,.12,.37,zinc)
    box(x+.83,2.94,5.44,4.13,.103,.51,iron)
    box(x+.83,2.4,5.51,4.04,.083,.11,slate)
    box(x-2.04,.102,5.35,1.73,.169,.76,slate)
    for(let j=0;j<12;j++)box(x,4.285,6+j*.705,7.17,.094,.047,slate)
    box(x-2.04,1.74,5.42,.87,.68,.11,0x476072)
    box(x-1.56,1.04,5.42,.09,.26,.062,zinc)
    for(let i=0;i<8;i++)box(x,1.48+i*.19,14.31,4.01,.095,.16,slate)
  }
  const trolley=(-5+(seed%18-9)*.45)*k
  if(!near){
    box(-4.62*k,5.11,10.12,17.68,.72,.59,safety)
    box(-4.62*k,4.81,10.12,17.74,.13,.83,iron)
    box(-4.62*k,5.5,10.12,17.71,.11,.88,iron)
    box(trolley,4.64,10.12,1.52,.87,1.16,red)
    box(trolley,3.02,10.12,.068,2.49,.065,zinc)
    box(trolley,1.86,10.12,.35,.34,.45,safety)
    for(const s of both){
      const u=(-4.62+s*7.99)*k
      solid(u,10.12,1.22,6.31,5.18)
      box(u,.28,10.12,1.22,.51,6.31,iron)
      box(u,2.73,10.12,.6,4.86,.6,safety)
      box(u,4.93,9.68,.82,.16,.36,0xe0efff,b.lights)
      b.spill(f.at(u,4.77,9.49),11,0xcbddff,.57)
    }
    for(let i=0;i<2;i++){
      const X=(-5+(i-.5)*1.7)*k,Z=7.44+i*4.18
      const {w,h,d}=chassis(b,f,14+((seed+i)%2),X,.053,Z,i===0?k:-k)
      solid(X,Z,w,d,h)
      shadeEdge(b,f,X,Z+d*.76,w*1.2,d*1.64,.061,.92)
    }
  }else{
    for(const s of both){
      const u=(-4.62+s*7.99)*k
      for(let j=0;j<3;j++)box(u,.83+j*.53,10.12,.61,.24,.63,iron)
      for(const l of both){
        box(u,.56,10.12+l*2.81,.97,.27,.54,zinc)
        box(trolley,3.12,10.12+l*.24,.043,2.69,.043,iron)
      }
    }
    for(let j=-3;j<=3;j++)if(j)box(-4.62*k+j*2.28,5.1,10.12,.073,.78,.74,iron)
    const {arch,beam}=workshop(b,{...site,depth:0},'detail',true)
    for(const s of both){
      box(trolley,4.47,10.12+s*.566,1.25,.27,.058,iron)
      box(trolley+s*.66,4.98,10.12,.14,.53,1.31,red)
      for(let j=0;j<3;j++)box(trolley+s*.66,4.85+j*.121,9.44,.085,.056,.037,zinc)
      const u=(-4.62+s*7.99)*k
      // The folded legs and wheels run on the two continuous base rails.
      box(u,3.34,9.79,.61,2.79,.053,0xa67123)
      for(const edge of both){
        box(u+edge*.28,2.48,9.76,.077,4.45,.096,iron)
        beam([u,2.4,10.12+edge*.18],[u,.46,10.12+edge*2.61],.149,safety)
        box(u,.6,10.12+edge*.44,1.12,.234,.44,slate)
      }
      box(u,4.85,9.66,.67,.032,.247,0xffe5a9,b.lights)
    }
    arch(trolley,1.52,10.07,.2,.21,.061,iron,mat,b.ultra?18:10,Math.PI*.61,Math.PI*2.11)
    if(ink)f.wall(b.fascia,-4.62*k,5.07,9.79,3.91,.62,placard(6),white)
  }
}

export function freightLot(b,site,f,near,solid){
  const {width:w,depth:d,seed,deck,block,operation}=site
  const id=(seed>>>7)%8,short=8+(seed>>>16)%10
  apron(b,f,site,near)
  if(!block){
    // A skewed boundary has a single row at the back. The street side
    // stays open for vehicles, the loose crates and a lamp standard.
    if(operation==='trailer')trailer(b,f,solid,near,w,d/2-2.54,seed)
    else if(operation==='steel')steelStock(b,f,solid,near,0,d/2-2.01,Math.min(12,w-2),seed)
    else{
      const rows=d>=16?2:1
      stack(b,f,solid,near,0,d/2-(rows===1?1.97:3.26),deck?1:1+seed%2,rows,w>=14?id:short)
    }
    return
  }
  switch(operation){
    case 'depot':depot(b,f,solid,near,site);break
    case 'silo':silos(b,f,solid,near,site);break
    case 'salvage':salvage(b,f,solid,near,site);break
    case 'steel':
      steelStock(b,f,solid,near,-6.87,11.7,10.71,seed)
      steelStock(b,f,solid,near,6.48,11.7,11.56,seed+1)
      steelStock(b,f,solid,near,-3.19,6.11,12.16,seed+3)
      break
    case 'trailer':
      trailer(b,f,solid,near,w,7.36,seed)
      if(seed%2)trailer(b,f,solid,near,w,12.45,hash(seed,7))
      else stack(b,f,solid,near,4.62,12.25,1,2,id)
      break
    default:
      for(const s of both){
        const tiers=deck?1:2+((seed>>>(s===1?15:11))%3)
        stack(b,f,solid,near,s*6.67,9.68,tiers,2+(seed+(s===1?1:0))%2,s===1?id:(id+3)%8)
      }
  }
  // The low row on the other side leaves the cross aisles, the work
  // lamp and the movable delivery crates clear of wheels and cargo.
  if(operation==='steel'||operation==='salvage'||(seed>>>3)%5===2){
    steelStock(b,f,solid,near,6.71,-8.61,10.41,seed+10)
    stack(b,f,solid,near,-6.59,-9.32,1,2,id)
  }else if(!deck&&operation!=='trailer'&&seed%3===1){
    trailer(b,f,solid,near,w,-9.35,hash(seed,9))
  }else{
    stack(b,f,solid,near,4.03,-9.35,deck?1:1+(seed>>>5)%2,2,id)
    stack(b,f,solid,near,-7.99,-9.35,deck?1:1+(seed>>>6)%3,seed%2+1,short)
  }
}
