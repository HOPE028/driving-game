import {both,tau,iron,limestone,bronze,brass,gold,ice} from './gotham-masonry.js'
import {roundel,lancet,pinnacle,bed,bench} from './gotham-ornament.js'

const stone=0xa9a397,ivory=0xede0c1,copper=0x38796f,roof=0x284554
const blue=0x9acbff,scarlet=0xffa5b9,granite=0x655d60

function rose(s,u,y,v,r){
  if(!s.near){
    roundel(s,'rose',u,y,v,r,1.18)
    for(let j=0;j<48;j++){
      const p=(i,d)=>s.at(u+r*Math.cos(i*tau/48),y+r*Math.sin(i*tau/48),v+d)
      s.body.quad(p(j,-.18),p(j+1,-.18),p(j+1,.86),p(j,.86),granite)
    }
    s.arch(u,y,v-.18,r*1.04,r*1.04,.148*r,limestone,s.body,48,0,tau)
    return
  }
  for(const [a,c] of [[.87,bronze],[.934,ivory],[.99,granite]]){
    s.arch(u,y,v-.55,r*a,r*a,r*.019,c,s.body,48,0,tau)
  }
  for(let i=0;i<16;i++){
    const point=(j,q,z)=>[u+q*r*Math.sin(tau*j/16),y+q*r*Math.cos(tau*j/16),v-z]
    for(const k of both)s.beam(point(i,.69,.26),point(i+k*.5,.87,.36),r*.015,granite)
    s.beam(point(i+.5,.21,.22),point(i+.5,.56,.22),r*.014,iron)
  }
  s.halo(u,y,v-.76,2.9*r,blue,.26)
}

// The two tall belfries frame the rose. The stone gallery and
// spire ribs are part of the shell so they read from the overpass.
function belfry(s,k){
  const x=k*21.72,z=8.65
  const {box,wall,drum,near,far,w,d,beam}=s
  if(!near){
    box(x,32.3,z,17.9,64.66,19.14,stone)
    drum(x,64.56,z,9.18,11,granite,8.27,8)
    drum(x,75.38,z,8.79,38.41,roof,.23,8)
    drum(x,113.78,z,.21,3.11,brass,.039,6)
    for(const a of both)for(const b of both){
      const u=x+a*8.66,v=z+b*9.34
      box(u,32.43,v,1.46,64.84,1.57,limestone)
      pinnacle(s,u,63.37,v,1.15,15.36,stone,copper)
    }
    if(far)return
    for(const y of [2,18,39,49,64.55]){
      box(x,y,z,19.51,.61,20.39,limestone)
      box(x,y-.52,z,19.17,.46,20.2,granite)
    }
    for(let i=0;i<8;i++){
      const a=i*tau/8,X=Math.cos(a),Z=Math.sin(a)
      beam([x+8.9*X,75.61,z+8.9*Z],[x+.24*X,113.55,z+.24*Z],.19,bronze)
      drum(x+X*8.45,67.14,z+Z*8.45,.86,5.71,i%2?brass:gold,.52,6,s.lit)
    }
    s.solid(x,z,18.81,20.04,116,64)
    s.glow(x,5,-2,24,0xffb568,.97)
    for(const a of [x-4.73,x,x+4.73])wall(a,56.72,-1.19,2.53,9.63,gold,s.lit,.96)
    return
  }
  const face=s.flank(k),v=w/2-30.67
  for(const [side,u,Q,W] of [[s,x,-1.36,17.24],[face,k*(z-d/2),v-.27,18.74]]){
    side.stone(u,32.19,Q,W,64.38,0xc0b8a7)
    for(let i=-1;i<=1;i++){
      const p=u+i*4.55
      lancet(side,p,20.47,Q-.18,3.2,15.39,i===0?gold:null)
      lancet(side,p,51.1,Q-.18,2.87,11,i===0?0xd39f69:gold)
      for(let j=0;j<10;j++)side.wall(p,51.64+j*.78,Q-.39,2.68,.27,iron)
      side.box(p,41.33,Q-.18,1.08,3,.87,limestone)
    }
    for(const i of both)lancet(side,u+3.41*i,2.51,Q-.23,4.73,13.34,i*k>0?blue:scarlet)
    roundel(side,'rose',u,44.01,Q-.73,3.45,1.14)
  }
}

function cathedral(s){
  const {near,far,body,box,beam,solid,w,d,at}=s
  for(const k of both)belfry(s,k)
  if(!near){
    box(0,19.43,d/2,26.6,38.9,d,granite)
    box(0,10.15,60,49,20.4,85,stone)
    box(0,10.44,55,62,20.85,20,limestone)
    // Ridge of the nave and the two transepts.
    const wing=s.flank(1)
    for(const k of both){
      beam([k*14.24,38,51.49],[0,52.88,51.49],1.12,roof,body,104)
      wing.beam([3.5+k*10.54,20.68,31.5],[3.5,31.62,31.5],.71,copper,body,63.4)
      const g=(x,y)=>at(k*x,y,-.1)
      body.quad(g(0,38),g(14,38),g(0,52.73),g(0,52.73),stone)
      for(const v of [5,36,68,99])pinnacle(s,k*13.03,38,v,1,10,stone,copper)
    }
    pinnacle(s,0,49.75,55,3.86,31,limestone,roof)
    if(far)return
    solid(0,60,49,85,53,20)
    solid(0,55,62,20,32,20)
    solid(0,7,27,20,39)
    solid(0,-7.54,26.83,9.32,2.33,1.8)
    box(0,1.11,-2.39,27,2.31,4.84,granite)
    s.stairs(0,-4.65,26.62,13,.174,.56,stone)
    box(0,17,-.89,28.13,2.51,2.12,granite)
    s.sign(0,17,-2.03,25.74)
    s.glow(0,6,-6,24,0xffcf83,1)
    s.stone(0,19.35,-.24,26.31,38.7,0xbeb7aa)
    for(const k of both){
      beam([13.99*k,38,-.69],[0,52.96,-.69],.55,limestone)
      for(let j=0;j<8;j++){
        const u=(j+.5)*1.5
        box(u*k,39.22+(11-u)*.47,-.36,.44,1.36+(11-u)*.94,.35,granite)
      }
    }
  }
  rose(s,0,27.47,-.88,8.61)
  for(const k of both){
    const wing=s.flank(k),v=w/2-24.5
    if(!near){
      wing.stone(k*8.5,10.07,v-.21,84.65,20.14)
      wing.stone(k*8.5,29,w/2-13.5,84.94,18.27,0xdbd6cb)
      wing.stone(k*3.5,10.38,.39,20,20.8)
      const l=wing.at(3.5*k-10,20.71,.21),r=wing.at(3.5*k+10,20.71,.21)
      const top=wing.at(3.5*k,31.46,.21)
      body.quad(l,r,top,top,granite)
      wing.glow(3.5*k,4,-2,19,blue,.9)
    }
    rose(wing,3.5*k,14.66,-.25,7.06)
    if(near)wing.doors(3.5*k,.15,-.22,4.87)
    for(const z of [20,28,36,44,66,74,82,90,98]){
      const u=(z-d/2)*k
      if(!near){
        box(k*26.31,12,z,1.78,24.05,2.07,stone)
        solid(k*25.57,z,3.2,2.07,24,21)
        beam([k*26.4,21,z],[k*13.28,34,z],1.17,limestone,body,1.59)
        pinnacle(s,k*26.31,23.94,z,1.07,8.29,stone,copper)
        wing.box(u,11.12,v-.65,1.52,22.24,1.27,granite)
        wing.wall(u,28.76,w/2-13.72,3.1,9.47,z%3?gold:ice,s.lit,.55)
      }else{
        lancet(wing,u,23.44,w/2-13.94,3.6,12.41,z%3?gold:blue)
        for(const y of [3.14,17.92])box(26.31*k,y,z,2.41,.4,2.49,limestone)
        if(z!==44&&z!==98)lancet(wing,u+4*k,2.33,v-.41,4.88,15.5,z%3?blue:scarlet)
      }
    }
    bed(s,k*16.15,-10.1,4.1,4.29,.92,granite)
    bench(s,k*16.15,-13.52,4.2)
  }
  const rear=s.flank(0)
  if(!near){
    rear.stone(0,19.41,-.18,26.57,38.8)
    for(const k of both)rear.stone(k*18.86,10.11,.21,11.14,20.22)
    const apex=rear.at(0,52.52,0),a=rear.at(-13.8,38.69,0),b=rear.at(13.8,38.69,0)
    body.quad(a,b,apex,apex,stone)
  }else{
    for(let i=-2;i<=2;i++)lancet(rear,i*4.96,2,-.45,3.9,14.17,i%2?gold:scarlet)
    for(const k of both)for(let i=0;i<2;i++)lancet(rear,k*(16.24+4.67*i),2,-.11,2.67,14.31,blue)
    for(let i=-1;i<=1;i++){
      const u=i*8.52
      lancet(s,u,2.26,-.82,6.32,12.47,i?blue:scarlet,stone)
      for(let j=0;j<3;j++)for(const k of both)s.column(u+k*(3.16+j*.32),-1.21-j*.26,2.26,7.04,.186,stone)
      s.box(u,4.49,-1.02,5.81,4.49,.59,0x39221d)
      for(const k of both){
        const X=u+k*1.39
        for(let j=0;j<4;j++){
          const y=2.91+j*1.04
          s.wall(X,y,-1.34,2.48,.92,0x86512c)
          s.wall(X,y,-1.38,2.32,.79,0x51291c)
          for(const a of both)s.box(X+a*1.12,y,-1.41,.056,.83,.051,bronze)
        }
        for(const y of [2.54,4.97,6.52]){
          s.box(X+k*.74,y,-1.42,1.34,.137,.1,iron)
          s.box(X+k*1.16,y,-1.47,.093,.29,.119,brass)
        }
        s.arch(u+k*.39,4.44,-1.53,.19,.24,.069,brass,body,16,0,tau)
      }
      for(const k of both){
        s.box(u+2.43*k,7.12,-1.17,.091,1,.19,gold,s.lit)
        s.halo(u+2.43*k,7.12,-1.28,3.46,gold,.47)
      }
    }
  }
  rose(rear,0,27.45,-.6,8.62)
}

export const heritage={cathedral}
