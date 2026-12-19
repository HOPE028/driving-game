// Loaded only when the driver requests Monaco's full city.
import {Batch} from './scenery.js'
import {createGardens} from './monaco-gardens.js'
import {createArchitecture} from './monaco-architecture.js'
import {lighting} from './monaco-light.js'

const steel=0x667481,alloy=0xdce0df,navy=0x1b3048,red=0xe51332,stone=0xebdfbc
const sides=[-1,1]

// The front lobes follow the exact collision plane. The corrugations,
// folded rear lip and posts occupy the pavement behind the barrier.
function rail(b,{a,c,d,f,side,strip,wall,fence,i,tunnel,point,block}){
  if(wall){
    strip(b.props,d,f,-.05,d,f,1.12,tunnel?0x76695d:0xbab7af)
    strip(b.props,d,f,1.12,d+.44,f+.44,1.12,0xf0eee5)
    strip(b.props,d+.44,f+.44,1.12,d+.44,f+.44,-.04,0x868784)
    strip(b.props,d-.01,f-.01,.07,d-.01,f-.01,.2,0x41474e)
    if(i%3===0)block(b,a,side*d,.55,0,.027,1.11,.034,0x444042)
    return
  }
  const light=.86-.16*side*(-a.nx-.7*a.nz)
  for(let k=0;k<3;k++){
    const y=.03+.29*k
    let start=.088,h=y
    for(const [u,v,tint] of [[.056,.081,.5],[.011,.122,.8],[0,.162,1],[.005,.193,.89],[.088,.29,1.16]]){
      strip(b.metal,d+start,f+start,h,d+u,f+u,y+v,0xffffff,[i/2,k/3,(i+1)/2,k/3+.01],light*tint)
      h=y+v;start=u
    }
  }
  strip(b.props,d+.088,f+.088,.9,d+.26,f+.26,.9,alloy)
  strip(b.props,d+.23,f+.23,.9,d+.23,f+.23,.03,0x6d7375)
  if(i%2)return
  const x=side*(d+.17),ht=fence?3.46:1.06
  block(b,a,x,ht/2,0,.115,ht,.124,steel)
  for(let k=0;k<3;k++)block(b,a,side*d,.19+.29*k,0,.04,.058,.059,0x737777)
  if(fence){
    const top=point(a,x-side*.56,4),low=point(a,x,3.42)
    beam(b.props,low,top,.063,steel)
    block(b,a,x,1.37,0,.15,.16,.15,alloy)
    block(b,a,x,3.38,0,.15,.14,.15,alloy)
  }else if(i%8===(side===1?0:4)){
    block(b,a,x,1.13,0,.17,.47,.11,alloy)
    block(b,a,x,1.16,.06,.154,.224,.026,0xff7f22)
  }
}

// A four-sided diagonal steel spar with lit upper and shaded lower faces.
function beam(batch,a,c,r,tint){
  const dx=c[0]-a[0],dy=c[1]-a[1],dz=c[2]-a[2]
  const d=Math.hypot(dx,dz),l=Math.hypot(dx,dy,dz)
  const u=d?dz*r/d:r,v=d?-dx*r/d:0
  const corner=([x,y,z],i,j)=>[x+u*i+v*dy/l*j,y+r*d/l*j,z+v*i-u*dy/l*j]
  const ring=p=>[corner(p,1,1),corner(p,-1,1),corner(p,-1,-1),corner(p,1,-1)]
  const A=ring(a),B=ring(c)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    batch.quad(A[i],A[j],B[j],B[i],tint,undefined,[1.18,.84,.53,.71][i])
  }
}

function balcony(b,p,side,k,{point,block}){
  const target={props:b.relief,occluders:b.occluders}
  const box=(x,y,z,w,h,d,color)=>block(target,p,3+side*x,3*k+y,z,w,h,d,color)
  for(const y of [.51,1.19])box(10.9,y,0,.083,.072,56,navy)
  for(let j=-27;j<28;j+=2)box(10.9,.69,j,.088,1.13,.095,alloy)
  for(let j=-26;j<28;j+=4){
    if((j+2*k)%6===0)continue
    const awning=(k+j)%3===0?0x196472:0xe4c292
    const at=(x,y,z)=>point(p,3+side*x,3*k+y,j+z)
    for(let i=0;i<8;i++){
      const a=.46*i-1.84,z=a+.46,col=i%2?0xfff9e9:awning
      b.relief.quad(at(9.63,2.75,a),at(9.63,2.75,z),at(11.3,2.33,z),at(11.3,2.33,a),col)
      b.relief.quad(at(11.3,2.33,a),at(11.3,2.33,z),at(11.3,2.15,z),at(11.3,2.15,a),col,undefined,.83)
    }
    if(k%2)continue
    box(10.91,.82,j,.48,.37,2.31,0xb15c40)
    box(10.91,1.08,j,.56,.29,2.33,0x458337)
    for(let t=-1;t<=1;t++)box(11.12,1.26,j+t*.72,.24,.27,.48,t?red:stone)
  }
}

function topside(b,p,scale,h,at,ring,block,sail){
  b.pier??=new Batch('Port Hercule · teak and polished steel')
  const deck={props:b.pier,occluders:b.occluders}
  const box=(x,y,z,w,height,d,tint)=>block(deck,p,x*scale,y*scale,z*scale,w*scale,height*scale,d*scale,tint)
  const railing=(width,y,bow,stern)=>{
    const lower=ring(width,y,bow,stern),upper=ring(width,y+.83,bow,stern)
    for(let j=0;j<lower.length;j++){
      const k=(j+1)%lower.length
      beam(b.pier,upper[j],upper[k],.045*scale,alloy)
      beam(b.pier,lower[j],upper[j],.048*scale,steel)
    }
  }
  railing(4.18,2.45,-16.3,12.6)
  railing(3.24,h,-5.7,4.1)
  for(const side of sides){
    // Cabin mullions, rope rub rails, teak sun loungers and swim ladders.
    for(let j=-4;j<=4;j++)box(side*3.42,3.66,j*1.75,.14,1.57,.072,0x91adbc)
    for(let j=0;j<4;j++)box(side*1.36,2.6,9.4+j*.76,1.2,.23,.72,0xb5794c)
    box(side*1.36,2.79,10.51,1.1,.18,2.93,0xfff7dc)
    box(side*1.36,2.96,9.41,1.1,.28,.58,0x24577c)
    box(side*.42,1.83,12.71,.065,2.61,.06,alloy)
    box(side*1.74,2.78,-9.13,.84,.54,2.24,0xfff8df)
  }
  for(let j=0;j<8;j++)box(0,.59+.32*j,12.71,.86,.05,.08,alloy)
  if(!sail){
    for(const side of sides){
      beam(b.pier,at(side*2.27,h,2.9),at(side*1.47,h+2.23,1.5),.12*scale,alloy)
      box(side*1.72,h+.22,1.6,1.18,.39,2.9,0xcc9764)
    }
    box(0,h+2.22,1.42,4.44,.21,3.32,0x203e5c)
    box(0,h+2.39,1.42,4.19,.12,3.27,0xfff9ed)
  }
}

function dress(b,{point,block,randomSequence,gardens}){
  const {sample}=b.track,random=randomSequence(996)
  const props=b.props
  // Trussed backing for each gantry. Mark out the top catwalk, ladders,
  // bolt plates and the signal heads on the start straight.
  for(const s of [28,164,442,851,1046,1212,1396,2033,2323,2510,2880,2991]){
    const p=sample(s),w=s===28?10.75:Math.max(p.left,p.right)+.91
    const y=s===28?9.17:7.56,x=s===28?-.8:0
    const at=(u,h,z)=>point(p,x+u,y+h,z)
    const n=Math.ceil(w*1.45),step=2*w/n
    for(const sign of sides){
      const z=sign*.38
      for(const h of [.06,.83])beam(props,at(-w,h,z),at(w,h,z),.037,steel)
      for(let i=0;i<n;i++){
        const a=-w+i*step
        beam(props,at(a,.06,z),at(a+step,.83,z),.036,alloy)
        beam(props,at(a,.83,z),at(a+step,.06,z),.038,steel)
      }
      for(let j=0;j<14;j++)block(b,p,x+sign*(w-.32),.3+j*.35,.4,.59,.063,.074,alloy)
      for(const h of [.1,.84])beam(props,at(sign*w,h,-.38),at(sign*w,h,.38),.046,steel)
    }
  }
  // Pit garage interiors have rolled shutters, a lighting strip,
  // numbered work stations, equipment cases and a pit-wall time stand.
  const grid=sample(0)
  for(let i=-9;i<=9;i++){
    const z=7.9*i
    for(const side of sides){
      block(b,grid,15.36,1.6,z+side*3.54,1.09,3.22,.23,alloy)
      block(b,grid,15.24,1.36,z+side*3.48,1.2,.23,.28,red)
      block(b,grid,14.96,3.34,z+side*1.67,.74,.09,2.92,0xffefbb)
    }
    for(let k=0;k<3;k++)block(b,grid,15.62,1.57+k*.18,z,.4,.15,6.88,0x38495c)
    for(const dz of [-2.47,2.41]){
      block(b,grid,14.55,.59,z+dz,1.08,1.14,1.46,i%2?red:steel)
      for(let j=0;j<4;j++)block(b,grid,13.992,.32+.21*j,z+dz,.056,.043,1.3,navy)
      block(b,grid,14.55,1.2,z+dz,1.12,.1,1.51,navy)
    }
    if(i%3!==0)continue
    block(b,grid,10.58,2.71,z,2.45,.136,5.4,navy)
    for(const dz of [-2.53,2.53])block(b,grid,10.67,1.42,z+dz,.128,2.84,.128,steel)
    for(let j=-2;j<=2;j++){
      block(b,grid,10.15,1.72,z+j*.96,.14,.52,.84,0x1e293a)
      for(let t=0;t<4;t++)block(b,grid,10.06,1.57+.094*t,z+j*.96,.054,.04,.31+random()*.42,t===1?0x96e7ce:0x62849d)
    }
  }
  // Hotel tunnel service conduit, suspended fluorescent housings, and
  // illuminated ventilation slats give the inner wall depth at speed.
  for(let s=1512;s<1789;s+=3){
    const p=sample(s),q=sample(s+3)
    for(const side of sides){
      for(const x of [1.84,3.67,4.93]){
        beam(props,point(p,side*x,5.92),point(q,side*x,5.92),.052,0x857664)
      }
      if((s-1512)%12===0)block(b,p,side*3.38,5.82,0,3.47,.082,.15,steel)
    }
    if(s%9===0){
      block(b,p,6.5,3.11,0,.13,1.48,2.31,0x4b4641)
      for(let k=0;k<7;k++)block(b,p,6.414,2.56+k*.18,0,.083,.07,2.26,0xbfa785)
    }
  }
  // Terraces facing the sea and the Casino gardens.
  for(const s of [309,353,401,445,514,551,590,614,663,691,725,817,843,892,932,1015,1055,1842,1882,1913,1951,2001,2232,2293]){
    const p=sample(s)
    gardens.tree(p,p.right+3.74,0,7.6+4*random(),3)
  }
}

export const maxMap={rail,createGardens,createArchitecture,dress,lighting,balcony,topside}
