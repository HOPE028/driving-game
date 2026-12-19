import {sides} from './max-structures.js'

const lacquer=0xcf331c, ink=0x24242c, jade=0x346761, slate=0x364151
const gold=0xe6b567, ivory=0xffdea1, wood=0x602d1f, rock=0x8d8380

// Swept eaves rise towards each hip. Lay the tile runs along the pitch
// and hang a carved fascia below the overhang on all four faces.
function roof(b,{point,at,bar},p,y,r,height,top){
  const n=12
  for(let i=0;i<4;i++){
    const face=at(p,0,y,0,i*Math.PI/2)
    const curve=(j,t,h=0)=>{
      const u=j*2/n-1,size=r*(1-t)+top*t
      return [size*u,height*t**1.82+size*.113*u**4*(1-t)+h,size]
    }
    const pt=(...args)=>point(face,...curve(...args))
    for(let j=0;j<n;j++){
      for(let k=0;k<4;k++){
        const a=k/4,c=a+.25
        b.props.quad(pt(j,a),pt(j+1,a),pt(j+1,c),pt(j,c),slate,undefined,[.69,.53,1,1.19][i])
        if(j===0||j%2===1)bar(face,curve(j,a,.034),curve(j,c,.034),j===0?.114:.046,j===0?gold:jade)
      }
      const trim=(low,high,tint)=>b.props.quad(pt(j,0,low),pt(j+1,0,low),pt(j+1,0,high),pt(j,0,high),tint)
      trim(-.13,.021,jade)
      trim(-.234,-.13,gold)
      trim(-.47,-.234,lacquer)
      const back=k=>point(face,r*.56*(k*2/n-1),-.47,r*.56)
      b.timber.quad(pt(j,0,-.47),pt(j+1,0,-.47),back(j+1),back(j),wood)
      bar(face,curve(j,0,-.48),[r*.56*(j*2/n-1),-.51,r*.56],.061,lacquer)
    }
  }
}

function pagoda(b,api,p,levels){
  const {box,bar,at,lathe,railing,reserve}=api
  reserve(p,23,24)
  box(p,0,-7,0,16,18,16,rock,b.masonry)
  for(let i=0;i<9;i++)box(p,0,.22*i,11.4-i*.39,6.9,.23,.47,0xb5a694,b.masonry)
  for(const side of sides){
    bar(p,[side*3.33,.98,11.58],[side*3.33,2.85,8.02],.089,lacquer)
    for(const k of [0,4,8])box(p,side*3.33,k*.22+.59,11.4-k*.39,.17,1.31,.18,lacquer)
  }
  let y=2
  for(let j=0;j<levels;j++){
    const h=j===0?7.6:6.23,r=5.32-j*.53,cap=j===levels-1
    box(p,0,y+h*.47,0,2*r,h*1.08,2*r,wood,b.timber)
    box(p,0,y,0,2*r+3.41,.49,2*r+3.41,lacquer)
    box(p,0,y+.28,0,2*r+3.46,.14,2*r+3.46,gold)
    for(let k=0;k<4;k++){
      const f=at(p,0,y,0,k*Math.PI/2)
      if(j||k)railing(f,0,.35,r+1.57,r*2+3.19,1.28,lacquer,true)
      for(let i=-2;i<=2;i++){
        const x=i*r/2
        box(f,x,h*.39,r+.08,.34,h*.78,.32,lacquer)
        for(let n=0;n<3;n++)box(f,x,h*.57+n*.24,r+.24+n*.17,.47+n*.34,.22,.64+n*.38,n===1?gold:lacquer)
        if(i===2)continue
        const u=x+r*.25
        box(f,u,2.31,r+.04,r*.41,2.89,.096,j%2?0xde8644:ivory,b.lights)
        for(const v of [-1,0,1]){
          box(f,u+v*r*.106,2.31,r+.12,.041,2.94,.068,ink,b.relief)
          box(f,u,2.31+v*.73,r+.12,r*.41,.062,.072,ink,b.relief)
        }
      }
    }
    roof(b,api,p,y+h-2,r+3.22,cap?4.68:2.17,cap?.44:r-.53)
    y+=h
  }
  const crown=[[0,.2],[3.04,.37,gold]]
  for(let i=0;i<8;i++){
    crown.push([3.16+i*.52,1.07-i*.073,jade],[3.36+i*.52,.23,gold])
  }
  crown.push([7.74,.16,gold],[7.97,.56,gold],[8.42,.57,gold],[9.94,.02,gold])
  lathe(p,0,y,0,crown,14)
}

// Paper lanterns have collars, ribbed shades and small brass tassels.
// All the stationary fittings share the same tiled batches as the pad.
function lantern(b,{lathe,bar},p,x,top,z,k,diameter=1){
  const red=k%3!==2
  const lit=red?0xf74317:ivory,band=red?0xbc3318:0xd2a977
  const paper=[[0,.17],[.09,.32,band],[.21,.425,lit],[.27,.43,band],
    [.46,.471,lit],[.61,.47,lit],[.66,.462,band],[.82,.42,lit],[1,.21,band]]
  const y=top-1.21*diameter
  lathe(p,x,y,z,paper.map(([t,r,c])=>[t*diameter,r*diameter,c]),8,b.lights)
  const caps=[[-.21,.045],[-.079,.067,gold],[-.074,.236,ink],[.03,.236,ink],
    [.99,.181,band],[1,.24,ink],[1.058,.24,ink],[1.06,0,ink]]
  // The rim and the base enclose the shell without obscuring the light.
  for(const part of [caps.slice(0,4),caps.slice(4)]){
    lathe(p,x,y,z,part.map(([t,r,c])=>[t*diameter,r*diameter,c]),8,b.relief)
  }
  bar(p,[x,y+diameter,z],[x,top,z],.029,ink)
}

function procession(b,api,s,wide){
  const {sample,cylinder,point,bar,lathe,cable}=api
  const p=sample(s),r=p.left+1.83
  const top=wide?14.71:10.12,slack=wide?4.38:1.47
  for(const side of sides){
    const x=side*r
    cylinder(p,x,-2,0,.27,top+2.33,lacquer,12,b.timber)
    lathe(p,x,0,0,[[-1,.65],[.88,.64,rock],[1.1,.45,ink],[2.27,.39,ink],[2.37,.43,gold]],10)
    for(const y of [top-1.42,top+.12])cylinder(p,x,y,0,.38,.21,gold)
    for(const k of sides)bar(p,[x,top-3,0],[x,top,k*1.49],.079,wood)
    bar(p,[x,top,-1.56],[x,top,1.56],.116,wood)
  }
  cable(point(p,-r,top),point(p,r,top),slack,.042,ink,b.props,32)
  const n=Math.round(r/(wide?2.05:1.74))
  for(let j=1;j<n;j++){
    const t=j/n
    lantern(b,api,p,r*(2*t-1),top-4*slack*t*(1-t),0,j,wide?1.53:.87)
  }
}

// Add the upswept cap over the existing two-sided wayfinding boards.
// The lower beam and both signs remain fully legible from either side.
function gate(b,api,end){
  const {sample,bar,point,box,cylinder}=api
  const p=sample(end*128),r=p.left+1.6
  const curve=(j,h,z)=>[j*1.5,12.36+h+2.19*(j/20)**6,z]
  for(let j=-20;j<20;j++){
    for(const k of sides){
      const edge=(u,h,d)=>point(p,...curve(u,h,k*d))
      b.props.quad(edge(j,.46,2.14),edge(j+1,.46,2.14),edge(j+1,2.53,0),edge(j,2.53,0),jade)
      b.props.quad(edge(j,.11,2.14),edge(j+1,.11,2.14),edge(j+1,.49,2.14),edge(j,.49,2.14),ink)
      bar(p,curve(j,.09,k*2.14),curve(j+1,.09,k*2.14),.1,gold)
      bar(p,curve(j,2.58,0),curve(j,.46,k*2.14),.069,slate)
    }
    bar(p,curve(j,2.56,0),curve(j+1,2.56,0),.16,gold)
    b.timber.quad(point(p,...curve(j,.13,-2.14)),point(p,...curve(j+1,.13,-2.14)),
      point(p,...curve(j+1,.13,2.14)),point(p,...curve(j,.13,2.14)),wood)
  }
  for(const side of sides){
    const x=r*side
    cylinder(p,x,-.58,0,1.18,12.44,lacquer,16,b.timber)
    cylinder(p,x,.02,0,1.49,3.4,ink,16)
    for(const y of [3.41,4.44,9.92,11.61])cylinder(p,x,y,0,1.32,.23,gold,16)
    for(let j=0;j<4;j++)box(p,x,10.41+.48*j,0,2.72+j*.98,.39,3.25,j%2?lacquer:gold)
    for(const d of [24.72,27.81])lantern(b,api,p,side*d,12.11,0,d>26?2:1,1.98)
  }
}

function market(b,api,s,side,index){
  const {site,at,box,point,bar,lathe,railing}=api
  const q=site(s,side,8.4,2.91)
  if(!api.clear(q,10,19))return
  api.reserve(q,10,19)
  const color=[0x236e80,0xa93018,0x194469,0xe48b29][index%4]
  box(q,0,-5.1,0,10,10,19,rock,b.masonry)
  box(q,0,0,0,10.3,.32,19.33,wood,b.timber)
  railing(q,-side*5.02,.16,0,19.1,1.13,lacquer)
  b.crowd.row(q,side,-4.24,.17,17.87)
  b.crowd.walk(point(q,-side*3.06,.16),point(q,-side*3.06,.16,6))
  b.crowd.flag(q,-side*4.89,.17,9.3)
  for(const dz of [-5,4.29]){
    const f=at(q,side*1.63,.18,dz)
    for(const a of sides){
      for(const c of sides)box(f,a*2.15,1.88,c*3.97,.17,3.76,.17,wood,b.timber)
      const rim=(x,y,z)=>point(f,a*x,y,z)
      b.props.quad(rim(2.97,3.34,4.27),rim(2.97,3.34,-4.27),rim(0,4.63,-4.27),rim(0,4.63,4.27),color)
      bar(f,[a*2.94,3.33,-4.26],[a*2.94,3.33,4.26],.087,gold)
      box(f,0,1.45,a*3.93,4.28,2.93,.12,wood,b.timber)
    }
    box(f,side*2.16,1.46,0,.21,2.93,7.86,wood,b.timber)
    box(f,-side*1.65,.52,0,.95,1.03,7.92,lacquer,b.timber)
    box(f,-side*1.65,1.09,0,1.13,.13,8.07,ivory)
    for(let i=0;i<9;i++){
      const z=(i-4)*.84
      box(f,-side*2.81,3.06,z,.065,.62,.81,i%2===1?ivory:color)
      if(i%2===0)lantern(b,api,f,-side*2.91,2.86,z,i,.61)
      lathe(f,-side*1.57,1.15,z,[[0,.12],[.23,.24,ivory],[.24,.19,wood],[.22,0,0x9d5627]],8,b.relief)
    }
    b.crowd.marshal(f,side,.32)
  }
}

function stoneLamp(b,{site,lathe,box},s,side){
  const p=site(s,side,2.34)
  lathe(p,0,0,0,[[-2,.78],[.49,.78,rock],[.71,.46,0xc0ad94],[.88,.26,rock],
    [2.27,.32,rock],[2.49,.72,rock],[2.71,.77,0xdac9a0],[2.82,.37,rock],
    [3.39,.36,rock],[3.58,.98,ink],[3.68,.94,rock],[3.88,.59,rock],[4.32,.16,ink],[4.62,0,gold]],8)
  box(p,0,3.13,0,.78,.67,.78,0xffb042,b.lights)
  for(const i of sides)for(const j of sides)box(p,i*.37,3.16,j*.37,.093,.68,.095,ink,b.relief)
}

export function build(scene,b,api){
  for(const end of sides){
    gate(b,api,end)
    for(const d of [42,73,98])procession(b,api,end*d,true)
    for(const side of sides){
      for(let i=0;i<7;i++)stoneLamp(b,api,end*(13+i*4),side)
    }
  }
  for(const [s,side,height,levels] of [[159,-1,2,5],[734,1,5,3],[1670,-1,6,3],[2592,1,3,3],[-188,1,1,5]]){
    const q=api.site(s,side,22,height,side*.49)
    if(api.clear(q,22,23))pagoda(b,api,q,levels)
  }
  for(const [i,[s,side]] of b.track.corners.entries()){
    market(b,api,s-36,side,i)
    for(const d of [-26,26])stoneLamp(b,api,s+d,side)
    if(i%3===0)procession(b,api,s+36,false)
    for(const d of [-16,16])b.crowd.flag(api.site(s+d,side,3.41),0,.14,0)
  }
}
