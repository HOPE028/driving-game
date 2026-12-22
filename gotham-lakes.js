import {shadeEdge} from './gotham-finish.js'
import {hash} from './gotham-design.js'
import {tide} from './gotham-geography.js'

const iron=0x21353b,bronze=0xc49758,linen=0xffde9e
const steps=[0xb4aa99,0xc1b7a5,0xaea794,0xb2ae9e,0xc4bdaa]

// Use the actual shoreline vertices, including the longer normals at
// the mitres. Each ring then closes on itself even across tile seams.
function course(batch,a,c,low,high,outside,inside,col){
  const p=(q,y,d)=>[q.x+q.nx*d,y,q.z+q.nz*d]
  batch.quad(p(a,low,outside),p(c,low,outside),p(c,high,inside),p(a,high,inside),col)
}

function promenade(b,bank,f,near){
  const {a,b:c,len,part,seed,nx,nz}=bank
  const fenced=part%9<7
  const l=-len*.5,r=len*.5
  const spans=4
  // Lower sections along the promenade have a flush curb. At the
  // overlooks newels carry a pair of cast rails and low amber lamps.
  const base=fenced?.146:.026
  if(!near){
    course(b.metal,a,c,-2,base,-.125,-.125,0x706b5e)
    course(b.metal,a,c,base,base,-.125,1.16,steps[seed%5])
    course(b.metal,a,c,base,-.064,1.16,1.16,0x7e786b)
    course(b.metal,a,c,.006,.006,1.16,1.764,0x898883)
    if(!fenced)return
    const [x,,z]=f.at(0,0,.34)
    b.solid(x,z,len,.29,1.21,Math.atan2(-nx,-nz))
    for(const h of [.39,1.12])f.wall(b.metal,0,h,.34,len,.077,undefined,iron)
  }else{
    course(b.relief,a,c,base+.005,base+.005,.92,1.012,0x776e5d)
    course(b.relief,a,c,-.28,-.222,-.146,-.146,0x454745)
    for(let i=0;i<8;i++)f.strip(b.relief,l+i*len/8,.508,.021,1.257,base+.009,0x534e46)
    if(!fenced)return
    f.strip(b.relief,0,.34,len,.103,1.167,bronze)
    shadeEdge(b,f,0,.34,len+.05,-.81,.158,.55)
  }
  for(let i=0;i<=spans;i++){
    if(i===spans&&part%9!==6)break
    const u=l+i*len/spans
    const light=!i&&part%3===0
    const size=light?.297:.117
    if(!near){
      f.box(u,.694,.34,size,1.148,size,iron,b.metal)
      if(!light)continue
      f.box(u,1.414,.34,.238,.315,.238,linen,b.lights)
      f.box(u,1.609,.34,.423,.083,.423,iron,b.metal)
      b.spill(f.at(u,1.4,.36),10.58,0xffce85,.83)
      for(const s of [-1,1])b.halo(f.at(u,1.4,.34+s*.16),1.51,linen,.56)
      continue
    }
    shadeEdge(b,f,u,.43,.68,-.47,.165,.74)
    f.box(u,.252,.34,size+.092,.217,size+.092,0x485556,b.relief)
    f.box(u,1.237,.34,size+.071,.071,size+.071,bronze,b.relief)
    if(light){
      for(const s of [-1,1])for(const t of [-1,1])
        f.box(u+.125*s,1.411,.34+.125*t,.023,.336,.023,iron,b.relief)
      f.box(u,1.697,.34,.151,.093,.151,bronze,b.relief)
    }
    if(i===spans||!b.ultra)continue
    for(let j=1;j<12;j++){
      const x=u+j*len/(spans*12)
      f.wall(b.relief,x,.744,.34,.042,.704,undefined,iron)
      if(j%4)continue
      const p=(a,y,d)=>f.at(x+a,y,d)
      for(const s of [-1,1]){
        const d=.34+s*.021
        b.relief.quad(p(-.197,.74,d),p(0,.537,d),p(.197,.74,d),p(0,.943,d),0x364749)
        const t=d+s*.012
        b.relief.quad(p(-.094,.74,t),p(0,.645,t),p(.094,.74,t),p(0,.835,t),bronze)
      }
    }
  }
}

const basalt=[0x747b73,0x676c61,0x96958a,0x5d6659,0x838374]
const leaf=[0x779540,0x9caa55,0x576e36,0x657f43,0xbbb565]

function rock(batch,f,x,y,v,r,h,seed){
  const n=5+(seed&1),stone=basalt[seed%5]
  const ring=(i,t,top)=>{
    const a=i*Math.PI*2/n+seed*.0001
    const size=r*t*(.93+.17*Math.sin(3*a+.61))
    return f.at(x+size*Math.cos(a),y+(top?h*(.88+.12*Math.cos(a)):0),v+size*Math.sin(a)*.79)
  }
  const center=f.at(x,y+h,v)
  let low=ring(0,1,false),high=ring(0,.583,true)
  for(let j=1;j<=n;j++){
    const a=ring(j,1,false),c=ring(j,.583,true)
    batch.quad(low,a,c,high,stone,undefined,.68+.2*Math.cos(j))
    batch.quad(high,c,center,center,stone,undefined,.98+.146*Math.sin(j))
    low=a
    high=c
  }
}

// Short bunches of sedge on the upper slope, taller seed heads near
// the water. The fan leans out from a single tuft in the bank.
function rush(batch,f,x,y,d,h,seed){
  for(let j=0;j<16;j++){
    const a=j*2.4+seed*.01
    const u=Math.cos(a),v=Math.sin(a)
    const w=.022+.006*(j%4)
    const stem=(t,k,l)=>f.at(x+u*t+v*w*l,y+h*k,d+v*t-u*w*l)
    const s=.69+.28*Math.cos(3*a)
    const r=.122+j*.017
    batch.quad(stem(.08,0,-1),stem(.08,0,1),stem(r,.54*s,1),stem(r,.54*s,-1),leaf[j%5])
    const tip=stem(r*1.78,s,0)
    batch.quad(stem(r,.54*s,-1),stem(r,.54*s,1),tip,tip,leaf[(j+1)%5])
    if(j<2&&h>1){
      f.wall(batch,x+u*.143,y+h*.515,d+v*.143,.023,h,undefined,0xb0aa59)
      f.wall(batch,x+u*.143,y+h*1.036,d+v*.143,.057,.226,undefined,0x874827)
    }
  }
}

// A ragged, low fringe breaks the lawn silhouette. Keep tufts on
// the narrow shelf so flowers never grow through the winding walk.
function fringe(b,f,len,seed,thick){
  const n=thick?12:7
  for(let j=0;j<n;j++){
    const m=hash(seed,j+391)
    const x=len*((j+.5)/n-.5),v=(m%76)*.01-.07
    const h=.19+(m>>>9)%31*.012
    const d=.87*h+.43
    const mat=b.relief
    if(b.contact)f.strip(b.contact,x,v,d*1.94,d*1.74,-.021,0x979797,[-1,2,1,4])
    for(let k=0;k<25;k++){
      const a=j+k*2.4,vary=(m>>>(k%16))%91
      const r=.034+vary*.005
      const u=x+Math.cos(a)*r,z=v+Math.sin(a)*r
      const reach=h*(1.11-vary*.0071),w=.014+.009*Math.cos(a*.33),t=.017*Math.sin(a)
      const bend=(s,l,y)=>f.at(u+w*s+l*h*Math.cos(a),y,z+t*s+l*h*Math.sin(a))
      const tip=bend(0,.76,reach)
      const l=bend(-.74,.36,reach*.63),c=bend(.74,.36,reach*.63)
      mat.quad(bend(-1,0,-.104),bend(1,0,-.104),c,l,leaf[(k+j)%5],undefined,.68)
      mat.quad(l,c,tip,tip,leaf[(k+j)%5])
    }
    if(m%7>1)continue
    const petal=m&1?0x9d8aca:0xe9c658
    for(let k=0;k<3;k++){
      const u=x+Math.cos(k*3)*.14,y=h+.14*Math.sin(k*5)
      const p=(l,t,r)=>f.at(u+l,y+t,v+r)
      f.wall(mat,u,y*.5,v,.022,y,undefined,0x9cab63)
      for(let i=0;i<3;i++){
        const a=i*2.094+j,c=.073*Math.cos(a),s=.073*Math.sin(a)
        mat.quad(p(0,0,0),p(-s*.5,.026,c*.5),p(c,.124,s),p(s*.5,.026,-c*.5),petal)
      }
    }
  }
}

function shallows(b,bank,f,near){
  const {a,b:c,seed,part,len,pond}=bank
  const wide=pond===1,reedBed=Math.sin(part*.517)+.52*Math.cos(part*1.43)>(wide?.18:-.53)
  // Fit both ends to the same grade. The visible, wet slope stays
  // outside the surveyed edge where the ground ends.
  if(!near){
    course(b.metal,a,c,-.037,-.11,.03,-.31,0x4d6031)
    course(b.metal,a,c,-.11,-.882,-.31,-1.76,0x6f6c51)
    course(b.metal,a,c,-.882,tide-.45,-1.76,-3.22,0x3c4742)
    const count=(wide?6:3)+seed%4
    for(let j=0;j<count;j++){
      const m=hash(part,j+17),d=-.54-(m%227)*.01
      const x=len*((j+.5)/count-.5)
      const r=.44+(m>>>9)%71*.011
      rock(b.metal,f,x,d*.55-.25,d,r,.62*r+.44,m)
    }
    return
  }
  if(b.ultra)fringe(b,f,len,seed,reedBed)
  const count=reedBed?5+seed%6:2
  for(let i=0;i<count;i++){
    const m=hash(seed,i+51)
    const x=len*((i+.53)/count-.5)+((m>>>8)%41-20)*.012
    const d=reedBed?-.37-(m%172)*.01:.07
    rush(b.relief,f,x,d*.55-.164,d,reedBed?1.15+m%66*.01:.54+m%32*.01,m)
    if(b.ultra)rock(b.relief,f,x+.37,-.31,-.31,m%24*.012+.177,.348+(m>>>16)%21*.01,m+55)
  }
}

export function lakeBank(b,bank,near){
  const {a,b:c,nx,nz,pond}=bank
  const frame=b.frame((a.x+c.x)*.5,(a.z+c.z)*.5,-nz,nx)
  if(pond)shallows(b,bank,frame,near)
  else promenade(b,bank,frame,near)
}
