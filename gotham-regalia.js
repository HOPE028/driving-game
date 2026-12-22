import {printWindow} from './gotham-posters.js'
import {authorities} from './gotham-public-art.js'
import {both,tau,iron,brass,bronze,limestone,slate,gold} from './gotham-masonry.js'

// The flag is attached along its heading. The hem hangs in shallow
// folds, darkening on the inward faces and casting a shadow at the rod.
export function banner(s,u,y,z,w,h){
  const {box,b,at,site}=s
  const top=y+h/2,half=w/2,cell=authorities.indexOf(site.kind)
  box(u,top+.054,z,w+.78,.136,.14,bronze)
  for(const dir of both){
    box(u+dir*(half+.324),top+.053,z,.173,.273,.24,brass)
    box(u+dir*half*.86,top+.027,z+.531,.147,.124,1.176,iron)
  }
  const [l,v,r,t]=printWindow('standards',cell*128+3,3,122,250)
  const m=14
  function fold(j,k){
    const a=j/m
    const depth=Math.sin(a*3*tau+1.13*k)*.077+k*.079
    const lift=k*(.18*Math.sin(a*2*tau+.35)+.24*Math.abs(a-.56))
    return at(u+(a-.5)*w,top-h*k+lift,z-depth)
  }
  for(let j=0;j<m;j++)for(let i=0;i<3;i++){
    const lo=(i+1)/3,hi=i/3
    const uv=[l+(r-l)*j/m,t+(v-t)*lo,l+(r-l)*(j+1)/m,t+(v-t)*hi]
    b.posters.quad(fold(j,lo),fold(j+1,lo),fold(j+1,hi),fold(j,hi),
      0xffffff,uv,.84+.22*Math.cos((j+.5)*3*tau/m+lo))
  }
}

export function inscription(s,x,y,z,w,h){
  const row=authorities.indexOf(s.site.kind)
  s.box(x,y,z+.091,w+.166,h+.166,.21,bronze)
  s.f.wall(s.b.posters,x,y,z-.051,w,h,printWindow('lintels',5,row*64+4,502,56),0xffffff,1.12)
}

export function serviceDoor(s,u,y,z,w){
  s.box(u,y+1.933,z+.045,w+.31,3.87,.31,bronze)
  s.art('carvedDoors',u,y+1.91,z-.141,w,3.64)
  for(const dir of both){
    s.box(u+.182*dir,y+1.317,z-.224,.057,.58,.128,brass)
    s.box(u+.245*w*dir,y+.274,z-.164,w*.427,.24,.051,bronze)
  }
  s.box(u,y+3.901,z-.17,w+.53,.153,.57,limestone)
}

// The plinth and cage surround a tapered glass lantern.
// Shape the foot and cap from the same centreline at every court.
export function lampMetal(s,u,y,v){
  const {box,drum}=s
  for(const h of [.26,1.487])box(u,y+h,v,1.847,.142,1.847,limestone)
  for(let i=-2;i<=2;i++)s.wall(u+i*.28,y+.872,v-.909,.078,.911,slate)
  for(const h of [2.08,2.28,2.89,3.083,4.143]){
    const r=h>4?.604:h<2.67?.51:.34
    drum(u,y+h,v,r,.099,brass,r,12)
  }
  for(let i=0;i<8;i++){
    const t=i*tau/8
    const p=(Y,r)=>[u+r*Math.sin(t),y+Y,v+r*Math.cos(t)]
    s.beam(p(3.104,.294),p(4.126,.527),.044,iron)
  }
  drum(u,y+4.403,v,.084,.23,bronze,.03,8)
}

export function pilaster(s,x,y,z,w,h){
  const {box,wall}=s
  box(x,y+h*.5,z,w,h,.37,limestone)
  for(let j=-1;j<=1;j++)wall(x+j*w*.27,y+h*.5,z-.202,w*.063,h-.7,0x9f907b)
  for(const Y of [y+.219,y+h-.217]){
    box(x,Y,z,w+.21,.18,.476,bronze)
    box(x,Y+.145,z,w+.29,.128,.473,limestone)
  }
}

// A shallow, stepped stone skyline in the tympanum. Model the lower
// lip and reveals to keep coronas from bleeding across the carving.
export function cityRelief(s){
  const {box,wall,body,at,lit}=s
  for(const sign of both){
    for(let i=0;i<15;i++){
      const x=sign*(3.82+i*1.018)
      const h=Math.min(5.25-.272*Math.abs(x),(.77+.146*((i*13)%5))*Math.min(2.75,(18.8-i)*.166))
      box(x,25.429+h*.5,-7.803,.975,h,.298,i%3?limestone:0xc7aa81)
      if(h<.62)continue
      box(x,25.412+h,-7.836,.77,.244,.28,limestone)
      for(const j of [-1,0,1])wall(x+j*.242,25.47+h*.5,-7.97,.072,h-.235,0x997d5b)
    }
    for(let j=0;j<13;j++){
      const a=j*.182-.96,r=3.08
      const p=(t,R,v)=>at(sign*Math.cos(t)*R,27.95+Math.sin(t)*R,v)
      const A=p(a-.086,r,-8.017),C=p(a+.086,r,-8.03)
      body.quad(A,p(a-.025,r+.244,-8.123),C,p(a+.03,r-.184,-8.164),brass)
    }
  }
  for(const [r,z,t,color] of [[2.924,-7.866,2.924,iron],[2.919,-7.909,.187,brass],[2.57,-7.913,.051,limestone]]){
    s.arch(0,27.95,z,r,r,t,color,body,48,0,tau)
  }
  for(let j=-2;j<=2;j++){
    const y=29.22-Math.abs(j)*.694,x=j*.665
    box(x,(y+26.81)/2,-8.018,.533,y-26.81,.176,bronze)
    wall(x,(y+26.81)/2,-8.132,.49,y-26.81,gold,lit,.917)
    const peak=at(x,y+.367,-8.131)
    lit.quad(at(x-.245,y,-8.13),at(x+.245,y,-8.13),peak,peak,gold)
  }
  box(0,26.617,-8.08,2.83,.113,.119,brass)
}
