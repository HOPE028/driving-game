import {poster} from './gotham-posters.js'
import {Batch,randomSequence,texture} from './scenery.js'

// One sheet on the existing metal batch. Outside the viaducts the
// metalwork samples a single white texel, including in the mirror pass.
const sheet=(x,y,w,h)=>[(x+3)/2048,1-(y+h-3)/1024,(x+w-3)/2048,1-(y+3)/1024]
const plain=[.982,.031,.982,.031]
const boards=[0,1,2].map(i=>sheet(8,8+i*204,1360,188))
const reverse=boards.map(([a,b,c,d])=>[c,b,a,d])
const web=sheet(8,620,1360,188)
const flange=sheet(8,824,1360,192)
export const castPanels=[0,1].map(i=>sheet(1384+i*332,8,316,648))
const caution=sheet(1384,672,648,86)
const drain=sheet(1384,774,344,68)
export const accessCover=sheet(1744,773,72,72)
export const utilityVault=sheet(1824,773,120,72)
export const tactileTile=sheet(1952,773,86,72)
const flyers=['parkMusic','recital','midway','tickets','mural','mosaic'].map(poster)
const plaques=[0,1,2,3].map(i=>sheet(1384+146*i,858,130,132))

class BridgeBatch extends Batch{
  quad(a,b,c,d,tint,uv=plain,light){
    super.quad(a,b,c,d,tint,uv,light)
  }
}

export function bridgeMetal(max,plus=max){
  const name='Gotham · bridges and viaducts'
  if(!max)return new Batch(name)
  return new BridgeBatch(name,bridgeSheet(plus?2048:1024,false))
}

export function expresswayMetal(max){
  return new BridgeBatch('Gotham · expressway and bridge',bridgeSheet(max?1024:512,true))
}

// Keep the same positions at every resolution. The original expressway
// uses only the three barrier strips and the white texel for plain steel.
function bridgeSheet(size,panelsOnly){
  const canvas=document.createElement('canvas')
  canvas.width=size
  canvas.height=size/2
  const c=canvas.getContext('2d',{alpha:false})
  c.scale(size/2048,size/2048)
  const rng=randomSequence(22838)
  const rect=(x,y,w,h,fill)=>{
    c.fillStyle=fill
    c.fillRect(x,y,w,h)
  }
  const strip=(x,y,w,h,...colors)=>{
    const g=c.createLinearGradient(x,y,x,y+h)
    for(let i=0;i<colors.length;i++)g.addColorStop(i/(colors.length-1),colors[i])
    rect(x,y,w,h,g)
  }
  const bolt=(x,y,r)=>{
    for(const [off,size,color] of [[1.5,1,'#ffffffab'],[0,1,'#202631cc'],[-.6,.6,'#9e9999']]){
      c.beginPath()
      c.arc(x,y+off,r*size,0,Math.PI*2)
      c.fillStyle=color
      c.fill()
    }
  }
  function streaks(x,y,w,h,n){
    for(let i=0;i<n;i++){
      const s=x+10+rng()*(w-20),height=h*(.09+.86*rng())
      for(let k=0;k<5;k++){
        const r=s+rng()*11-6
        strip(r,y,1+rng()*4,height*(.3+.68*rng()),k===1?'#8d603e51':'#221d231e','#2d1e2100')
      }
    }
  }
  rect(0,0,2048,1024,'white')
  // Salt spray, casting seams, ties and old wheel scuffs on the barrier.
  for(let j=0;j<3;j++){
    const y=8+204*j
    strip(0,y-8,1376,204,'#e4e2dc','#f7f4ec','#ebebe9','#d3cec4','#817d7c')
    streaks(8,y,1360,163,38)
    for(let i=0;i<12;i++){
      const x=57+115*i
      for(const dy of [39,129])bolt(x,y+dy,3.4)
      if(i%3===0){
        rect(x+53,y,1.6,184,'#454d5255')
        rect(x+55,y,2.7,184,'#ffffff8b')
      }
    }
    for(let i=0;i<20;i++){
      const x=15+1290*rng(),h=99+80*rng()
      for(let k=0;k<18;k++)rect(x+rng()*21,y+h+rng()*8,1+rng()*42,.3+1.4*rng(),'#12161c1c')
    }
    const marks=287+j*417
    rect(marks,y+113,87,22,'#c4bfac67')
    c.fillStyle='#23252b97'
    c.font='bold 16px monospace'
    c.fillText(['B–60','GK 04','E–08'][j],marks+11,y+129)
    strip(0,y+6,1376,8,'#ffffff','#6e747444')
    strip(0,y+148,1376,6,'#5a575680','#ffffff75')
    rect(0,y+173,1376,15,'#423c383c')
    // The county draws its joints as separate geometry up close.
    // Bake them here so all original ramps share one draw per tile.
    if(panelsOnly){
      rect(0,y-8,19,204,'#34343bb5')
      rect(19,y-8,3.25,204,'#fff5e6')
      strip(0,y+116,1376,80,'#1d1e2200','#17181d3b')
    }
  }
  if(panelsOnly)return texture(c,size/256)
  // Rolled steel, splice plates and bolted diaphragms under each span.
  strip(0,612,1376,204,'#454343','#f1f0e8','#a4acb2','#747d88','#454347')
  streaks(8,625,1360,171,43)
  for(let j=0;j<2;j++){
    const y=626+j*148
    strip(0,y,1376,24,'#e9edf2','#87929b','#cbd0d1','#5c5754')
    for(let x=19;x<1360;x+=41)bolt(x,y+12,3.8)
  }
  for(let i=0;i<6;i++){
    const x=11+i*231
    rect(x,649,26,124,'#141a2354')
    strip(x,649,12,124,'#edece9','#8b9395','#494f57')
    rect(x-3,649,4,124,'#d6d9db')
  }
  strip(0,816,1376,208,'#eff0ec','#a49d94','#c3c0bd','#ecebe7','#888581')
  for(let x=15;x<1375;x+=86){
    rect(x,822,2,196,'#49505a73')
    for(const y of [839,1000])bolt(x+27,y,5)
  }
  for(let j=0;j<2;j++){
    const x=1384+332*j
    strip(x-8,0,332,664,'#c2bdb6','#d5d2cb','#ece7e0','#f2f0e8','#c2bdb6')
    for(let i=0;i<28;i++)rect(x+i*11,6,1+9*rng(),651,'rgba(52,46,39,'+rng()*.09+')')
    for(let i=0;i<6;i++){
      const y=21+i*114
      rect(x,y,316,2,'#6c62598d')
      rect(x,y+3,316,1,'#ffffffaa')
      for(let u=0;u<3;u++){
        rect(x+105*u,y,1,114,'#3e37331c')
        for(const dy of [19,92])bolt(x+51+105*u,y+dy,2.3)
      }
    }
    streaks(x,10,316,614,30)
    for(let i=0;i<17;i++)rect(x+rng()*307,654,2+5*rng(),-155*rng(),'#23232713')
  }
  c.save()
  c.beginPath()
  c.rect(1376,664,664,102)
  c.clip()
  rect(1376,664,664,102,'#292a2e')
  c.transform(1,0,-.64,1,1380+668*.64,0)
  for(let i=-1;i<9;i++)rect(91*i,664,45,102,'#ffb437')
  c.restore()
  streaks(1384,670,647,88,43)
  for(let i=0;i<12;i++)bolt(1399+55*i,714,5.1)
  strip(1376,768,360,80,'#444b4d','#898989','#383d3e')
  rect(1391,784,329,48,'#17181b')
  for(let i=0;i<13;i++){
    rect(1402+i*25,784,8,48,'#595c5b')
    rect(1402+i*25,784,2,48,'#a5a29c')
  }
  for(let j=0;j<4;j++){
    const x=1384+j*146
    rect(x-5,853,140,142,'#151c21')
    rect(x+6,865,118,118,'#d9d1bc')
    rect(x+9,868,112,112,['#284152','#1d584b','#623e37','#51494a'][j])
    c.textAlign='center'
    c.fillStyle='#f0dfc1'
    c.font='bold 18px sans-serif'
    c.fillText('GOTHAM',x+65,894)
    c.font='bold 50px monospace'
    c.fillText(['B17','A04','E09','C26'][j],x+65,942)
    c.font='bold 14px monospace'
    c.fillText('VIADUCT',x+65,969)
    for(const m of [13,117])bolt(x+m,873,3)
  }
  // At street level the spare strip beside the deck drains carries
  // cast iron, a double telecom vault and truncated warning domes.
  rect(1740,769,84,82,'#404045')
  for(const [r,ink] of [[33,'#29262b'],[31,'#8a8072'],[29,'#26282b'],[27,'#4e4e51']]){
    c.beginPath()
    c.arc(1780,809,r,0,Math.PI*2)
    c.fillStyle=ink
    c.fill()
  }
  for(let j=-4;j<=4;j++)for(let k=-4;k<=4;k++){
    if(k*k+j*j>20||Math.abs(j)<2)continue
    rect(1778+k*5.3,807+j*5.5,3,4,'#222326')
    rect(1777.5+k*5.3,806+j*5.5,3,3,'#79726b')
  }
  for(const x of [1756,1801])rect(x,805,4,8,'#15161a')
  c.font='900 12px Arial'
  c.fillStyle='#a59784'
  c.fillText('G W S',1780,813)
  strip(1821,769,126,81,'#343639','#787771','#303037')
  for(const x of [1828,1884]){
    rect(x,777,55,64,'#1d2027')
    rect(x+2,779,51,59,'#535459')
    for(let i=0;i<8;i++)for(let j=0;j<7;j++){
      rect(x+6+i*5.7,785+j*7.4,3,4,'#292a2c')
      rect(x+6+i*5.7,785+j*7.4,3,1,'#aaa99b')
    }
    for(const h of [781,835])for(const dx of [5,50])bolt(x+dx,h,1.72)
    rect(x+17,803,21,9,'#141919')
    rect(x+18,809,19,2,'#818485')
  }
  strip(1949,769,95,80,'#b37529','#e9b348','#c18b2d')
  for(let i=0;i<10;i++)for(let j=0;j<8;j++){
    const x=1959+i*8,y=780+j*8.24
    for(const [off,r,ink] of [[1,2.76,'#814922'],[-.49,2.5,'#ffeaaa'],[.4,2.15,'#e8aa3f']]){
      c.fillStyle=ink
      c.beginPath()
      c.arc(x,y+off,r,0,Math.PI*2)
      c.fill()
    }
  }
  return texture(c,size/256)
}

function barrierSkin(a,i,side){
  // Choose by position, without depending on the sequence tiles arrive in.
  return (side<0?reverse:boards)[Math.abs(Math.floor(a.x*.748+a.z*.38)+i+(side<0?2:0))%3]
}

// A long chord gets several castings. Even where a rail has been clipped
// to an exit, none of the joint, inset or drain detail crosses the cut.
export function dividerFace(b,at,a,len,side,color,height){
  const n=Math.max(1,Math.round(len/7.8))
  for(let i=0;i<n;i++){
    const p=i/n,q=(i+1)/n
    b.metal.quad(at(p,0),at(q,0),at(q,height),at(p,height),color,barrierSkin(a,i,side))
  }
}

export function barrierDrain(batch,at,t,len){
  const d=.62/len
  batch.quad(at(t-d,.018,.016),at(t+d,.018,.016),at(t+d,.212,.016),at(t-d,.212,.016),0xdfdbd1,drain)
}

function joint(p,q,t){
  return [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t]
}
export function girderSkin(batch,p,q,u,v,color,uv=web){
  // Keep rivets and splice plates at a comparable scale even on a
  // thirty-metre straight chord between two finely sampled curves.
  const count=Math.max(1,Math.round(Math.hypot(p[0]-q[0],p[2]-q[2])/9.5))
  let a=p,b=v
  for(let i=1;i<count;i++){
    const c=joint(p,q,i/count),d=joint(v,u,i/count)
    batch.quad(a,c,d,b,color,uv)
    a=c
    b=d
  }
  batch.quad(a,q,u,b,color,uv)
}

// Hold the same girder count through a taper. Use the independent
// shoulders at the two stations so both spans share their end vertices.
export function plateGirders(batch,{road,a,b},compact=false){
  const deck=road.kind==='highway',w=road.width
  const at=(p,x,y)=>[p.x+p.nx*x,p.y-y,p.z+p.nz*x]
  function girder(l,r){
    const A=(u,h)=>at(a,l+u,h),B=(u,h)=>at(b,r+u,h)
    // Keep the full depth of the web and the highlight on its lower
    // flange with two faces per chord, even on Performance.
    if(compact){
      batch.quad(A(0,1.87),B(0,1.87),B(0,1.12),A(0,1.12),0x526170,web)
      batch.quad(A(-.195,1.88),B(-.195,1.88),B(.195,1.88),A(.195,1.88),0x95a3ae,flange)
      return
    }
    girderSkin(batch,A(0,1.87),B(0,1.87),B(0,1.12),A(0,1.12),0x687179)
    girderSkin(batch,A(-.195,1.88),B(-.195,1.88),B(.195,1.88),A(.195,1.88),0x89939d,flange)
    batch.quad(A(-.31,1.143),B(-.31,1.143),B(.31,1.143),A(.31,1.143),0x30363d)
  }
  if(!deck)girder(0,0)
  for(const side of [-1,1]){
    const l=side<0?-(a.left??w):a.right??w
    const r=side<0?-(b.left??w):b.right??w
    if(deck&&compact)girder(.31*l,.31*r)
    else if(deck){
      girder(.14*l,.14*r)
      girder(.48*l,.48*r)
    }
    girder(.87*l,.87*r)
    if(compact)continue
    // Copper and steel services sit behind the fascia, including
    // the shadow line and highlight on the curved underside.
    const A=(d,h)=>at(a,l-side*d,h),B=(d,h)=>at(b,r-side*d,h)
    batch.quad(A(.29,1.14),B(.29,1.14),B(.29,1.43),A(.29,1.43),0x292d33)
    batch.quad(A(.29,1.43),B(.29,1.43),B(.43,1.53),A(.43,1.53),0x7c6961)
    batch.quad(A(.43,1.53),B(.43,1.53),B(.54,1.43),A(.54,1.43),0x43464d)
    batch.quad(A(.54,1.43),B(.54,1.43),B(.54,1.17),A(.54,1.17),0x30333b)
  }
}

// Chamfered pier with poured sections and a pair of flared corbels.
// The footing, downpipe and lamps stay within the three metre radius
// reserved by the highway builder. Bearings sit behind the edge beam.
export function viaductPier(b,p,mid,w,foot,compact=false){
  const {metal}=b
  const H=mid.y,base=foot+.6,top=H-1.91
  const faces=[[-1.45,-1.9],[1.45,-1.9],[1.675,-1.675],[1.675,1.675],[1.45,1.9],[-1.45,1.9],[-1.675,1.675],[-1.675,-1.675]]
  const count=Math.max(1,Math.round((top-base)/6.5))
  const zone=(mid.x>0?2:0)+(mid.z<0?1:0)
  const id=Math.abs(Math.floor(mid.z*.55)-Math.floor(mid.x*.7))
  if(!foot){
    // Sanded footing and a painted service margin. Parking and lawn
    // polygons always leave this space around the column.
    p.strip(metal,0,0,5.28,5.86,.026,0x6e6c68,flange)
    for(const s of [-1,1]){
      p.strip(b.paint,2.45*s,0,.093,5.58,.033,0xe3b35f)
      p.strip(b.paint,0,2.745*s,4.92,.093,.033,0xe3b35f)
      p.strip(metal,0,2.35*s,1.31,.31,.034,0xc9b8a5,drain)
    }
  }
  for(let i=0;i<8;i++){
    const [u,v]=faces[i],[x,z]=faces[(i+1)%8]
    const at=t=>base+t*(top-base)/count
    const n=i%2?1:count
    for(let j=0;j<n;j++){
      const lo=at(j),hi=n===1?top:at(j+1)
      metal.quad(p.at(u,lo,v),p.at(x,lo,z),p.at(x,hi,z),p.at(u,hi,v),
        i%2?0x797875:i%4?0xada999:0xaaa89f,i%2?plain:castPanels[(j+zone+(i>>1))%2])
    }
  }
  p.box(0,foot+.33,0,3.52,.62,3.89,0x525354,metal)
  const reach=Math.max(2.52,w*.773)
  p.box(0,H-1.53,0,reach*2,.92,4.22,0x737d82,metal)
  p.box(0,H-1.89,0,reach*2+.04,.13,4.27,0x393f41,metal)
  p.box(0,H-3.13,0,4.09,.11,4.04,0x575c5f,metal)
  for(const sign of [-1,1]){
    const a=2.02*sign,d=Math.min(4.61,reach-.36)*sign
    const face=(x,y)=>p.at(x,H-y,sign*2.01)
    metal.quad(face(-a,3.14),face(a,3.14),face(d,1.98),face(-d,1.98),0x777778,flange)
    metal.quad(face(a,3.14),face(d,1.98),p.at(d,H-1.98,-sign*2.01),p.at(a,H-3.14,-sign*2.01),0x52555a)
    const box=(x,y,z,w,h,l,c)=>p.box(sign*x,y,sign*z,w,h,l,c,metal)
    // Diagonal black and yellow wraps stop above the footing.
    const line=(x,v,y)=>p.at(sign*x,foot+y,sign*v)
    metal.quad(line(-1.45,-1.93,.74),line(1.45,-1.93,.74),line(1.45,-1.93,1.18),line(-1.45,-1.93,1.18),0xffffff,caution)
    metal.quad(line(1.71,-1.68,.74),line(1.71,1.68,.74),line(1.71,1.68,1.18),line(1.71,-1.68,1.18),0xffffff,caution)
    if(compact||foot<0||H<6.6)continue
    const faceAt=(x,y)=>p.at(x*sign,y,-1.945*sign)
    const side=id+(sign<0?13:0)
    if(side%5<2){
      metal.quad(faceAt(-.48,1.64),faceAt(.48,1.64),faceAt(.48,2.6),faceAt(-.48,2.6),0xffffff,plaques[zone])
    }else if(side%5<4){
      const print=flyers[side%flyers.length]
      box(0,2.14,-1.934,2.73,1.414,.075,0x262a30)
      const at=(x,y)=>p.at(x*sign,y,-1.982*sign)
      b.posters.quad(at(-1.31,1.49),at(1.31,1.49),at(1.31,2.79),at(-1.31,2.79),0xe2ded1,print)
    }else{
      box(.85,1.72,-1.951,.553,.764,.112,0x54585b)
      for(let j=0;j<4;j++)box(.85,1.88+j*.034,-2.013,.31,.017,.024,0x191a1c)
      box(.91,2.56,-1.93,.041,.95,.043,0x6e7477)
      box(.632,3.02,-1.93,.589,.043,.043,0x6e7477)
      box(.35,3.101,-1.93,.043,.2,.043,0x6e7477)
    }
    box(1.67,(H-2.46)/2,1.72,.23,H-3.7,.23,0x4a4946)
    for(let y=1.35;y<H-3.4;y+=4.1)box(1.67,y,1.72,.27,.09,.27,0xa79d88)
    box(1.67,1.36,1.72,.32,.73,.32,0x3c4047)
    if(H>8.2){
      box(0,3.21,-1.985,1.05,.15,.37,0x242f3a)
      b.lights.quad(p.at(-.45,3.18,-2.182*sign),p.at(.45,3.18,-2.182*sign),
        p.at(.45,3.118,-1.977*sign),p.at(-.45,3.118,-1.977*sign),0xffedbb)
      b.halo(p.at(0,3.12,-sign*2.21),1.6,0xffe1ab,.54)
      b.spill(p.at(0,3.05,-sign*2.58),6.54,0xffd693,.93)
    }
  }
}
