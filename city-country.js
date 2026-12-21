import {Batch,randomSequence,texture} from './scenery.js'
import {decks,circles} from './city-routes.js'

const sides=[-1,1],stone=0x717879,cedar=0x563b2c,iron=0x454d53,cream=0xf3e6d0
const clamp=t=>Math.max(0,Math.min(1,t))
const edge=(q,w,h)=>[q.x+q.nx*w,q.y+h,q.z+q.nz*w]
const section=name=>decks.find(d=>d.name===name)
const autumn=[0xe08a56,0xb8b566,0xb54f32,0xf7bc59,0x90a977,0x8b9565]

function woodland(b,x,y,z,h,type,tint,angle){
  const u=type*.25
  for(const a of [angle,angle+Math.PI*.5]){
    const dx=Math.cos(a)*h*.38,dz=Math.sin(a)*h*.38
    b.trees.quad([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz],
      tint,[u+.005,.005,u+.245,.995])
  }
}

// A coarse relief mesh makes the entire western shore continuous. Cut
// into the height field using the same centreline samples as the wheels.
// The final metres up to the guardrail are stitched to the road below.
function terrain(b,frame,max){
  const random=randomSequence(7944)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const c=canvas.getContext('2d')
  c.fillStyle='#eeeae0';c.fillRect(0,0,256,256)
  for(let j=0;j<11500;j++){
    c.fillStyle=random()>.5?'#231f1933':'#ffffff7d'
    c.fillRect(random()*256,random()*256,.6+random()*1.9,1+random()*4)
  }
  const land=b.terrain=new Batch('Hikari · mountain cuttings',texture(c))
  const cells=new Map(),key=(x,z)=>Math.floor(x/64)+256*Math.floor(z/64)
  function sample(p){
    const k=key(p.x,p.z)
    for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
      const j=k+z*256+x
      if(!cells.has(j))cells.set(j,[])
      cells.get(j).push(p)
    }
  }
  for(const {line} of decks)for(const q of line)if(q.x< -510)sample(q)
  for(const h of circles)if(h.x< -510)sample(h)
  function height(x,z){
    const peak=(a,b,s)=>Math.exp(-((x-a)**2+(z-b)**2)/(s*s))
    const noise=Math.cos(x*.029+Math.sin(z*.021))*Math.cos(z*.038)*.13+.09*Math.sin((x+z)*.077)
    const mountains=136*peak(-1540,-860,444)+97*peak(-1000,-700,311)+
      90*peak(-1120,-1290,185)+112*peak(-1780,215,296)+64*peak(-1470,1050,236)
    const shore=clamp(Math.min(-x-655+25*Math.sin(z*.015),x+2000,z+1560,1280-z)/170)
    let y=-6+shore*(6+mountains*(1+noise))
    const nearby=cells.get(key(x,z))
    let distance=65
    if(nearby)for(const q of nearby){
      const d=Math.hypot(x-q.x,z-q.z)-(q.outer??10)
      distance=Math.min(distance,d)
      y=Math.min(y,q.y-1.1+Math.max(0,d-15)*.96)
    }
    return {x,y,z,distance}
  }
  const step=max?13:19
  let prev
  for(let z=-1600;z<1320;z+=step){
    const row=[]
    for(let x=-2040;x< -520;x+=step){
      const p=height(x,z),i=row.length
      row.push(p)
      if(!prev||!i)continue
      const a=prev[i-1],e=prev[i],u=row[i-1]
      if(Math.max(p.y,a.y,e.y,u.y)< -4.1)continue
      const dx=(p.y-u.y+e.y-a.y)/(2*step),dz=(p.y-e.y+u.y-a.y)/(2*step)
      const slope=Math.hypot(dx,dz)
      const tint=slope>1.1?0x84817a:p.y>76?0x435942:p.y>16?0x607244:p.y< -2?0x686963:0x859548
      const at=q=>[q.x,q.y,q.z]
      const light=.78+.43*(.75*dx+.55*dz+.48)/Math.sqrt(1+slope*slope)
      land.quad(at(a),at(e),at(p),at(u),tint,[x/10,z/10,(x+step)/10,(z+step)/10],light)
      if(p.distance>14&&p.y>1&&slope<1.1&&random()<.74){
        woodland(b,x,p.y-1.1,z,9+random()*15,random()>.55?2:3,
          random()<.22?autumn[i%6]:0xbac691,random()*4)
      }
    }
    prev=row
  }
  const {line}=section('Hinoki Pass')
  for(const side of sides)for(let i=1;i<line.length;i++){
    const a=line[i-1],c=line[i]
    const at=(q,d)=>edge(q,d*side,-.22)
    const base=q=>{
      const [x,,z]=at(q,28)
      return [x,height(x,z).y-4,z]
    }
    const uv=[0,a.s/13,1,c.s/13]
    land.quad(at(a,5.2),at(a,16),at(c,16),at(c,5.2),0x8b955a,uv)
    land.quad(at(a,16),base(a),base(c),at(c,16),0x757f4e,uv)
    if(inTunnel(c))continue
    if(i%(max?2:3)===0){
      const [x,y,z]=at(c,9+random()*4.5)
      const green=random()<.42
      woodland(b,x,y-.22,z,green?10+random()*8:6+random()*6,green?2:i%2,green?0xc0c694:autumn[i%6],random()*3)
    }
    if(i%10===5){
      const [x,,z]=at(c,7.7),p=frame(x,z,c.nx,c.nz)
      p.box(0,c.y+.82,0,.09,1.75,.09,cream,b.metal)
      p.box(0,c.y+1.6,0,.15,.23,.15,0xf7a618,b.metal)
    }
  }
}

const inTunnel=q=>q.z>=-211&&q.z<=-72&&Math.abs(q.x+844)<1
function tunnel(b,frame){
  const path=section('Hinoki Pass').line.filter(inTunnel)
  const n=14
  for(const [i,q] of path.entries()){
    const prev=path[i-1],p=frame(q.x,q.z,q.nx,q.nz)
    const ring=(a,t,r)=>edge(a,r*Math.cos(Math.PI*t/n),2.8+r*.8*Math.sin(Math.PI*t/n))
    if(prev){
      for(let j=0;j<n;j++){
        const tint=j===0||j===n-1?0x66615b:j<4||j>n-5?0x454440:0x28282c
        b.metal.quad(ring(prev,j,7.5),ring(prev,j+1,7.5),ring(q,j+1,7.5),ring(q,j,7.5),
          tint,undefined,.8+.22*(i%2))
      }
      // Cover the vaulted lining with a rocky ridge, leaving the two
      // portals completely open and the edge of the deck unobstructed.
      for(const k of sides){
        const crown=a=>edge(a,0,14+13*Math.sin(Math.PI*(a.z+215)/151))
        const toe=a=>edge(a,k*35,-4)
        b.hills.quad(crown(q),crown(prev),toe(prev),toe(q),0x54613e)
        for(const [y,h,color] of [[1.38,2.9,0x878682],[1,.29,0xdea536],[2.59,.14,0xc4b488]]){
          const wall=(a,l)=>edge(a,7.47*k,l)
          b.metal.quad(wall(prev,y-h/2),wall(prev,y+h/2),wall(q,y+h/2),wall(q,y-h/2),color)
        }
      }
    }
    if(i===0||i===path.length-1){
      for(let j=0;j<n;j++){
        const a=ring(q,j,7.5),d=ring(q,j+1,7.5),top=v=>[v[0]*1.52-q.x*.52,q.y+14,v[2]]
        b.metal.quad(a,d,top(d),top(a),0x838076,undefined,1-.055*(j%2))
      }
      for(const k of sides){
        p.box(k*9.56,q.y+6.98,0,4,14,.95,stone,b.metal)
        for(let j=0;j<6;j++)p.box(k*9.56,q.y+1+j*2,0,4.08,.09,1.02,iron,b.metal)
      }
      p.box(0,q.y+14.08,0,24,.65,1.48,cream,b.metal)
      p.box(0,q.y+11.15,0,7.1,1.62,1.27,iron,b.metal)
      frame(q.x,q.z,i?1:-1,0).wall(b.signs,0,q.y+11.15,-.65,5.02,1.53,b.signUV(13))
    }
    for(const k of sides){
      p.box(k*5.8,q.y+6.38,0,.44,.2,2.9,0xffcb80,b.metal)
      if(i%2===0)b.lamps.push({position:p.at(k*5.8,q.y+6.24,0)})
      if(i%2===0)p.box(k*6.7,q.y+.56,0,.12,.12,.21,0xff8d32,b.metal)
    }
  }
}

function farmhouse(b,p,y,w,color,style=0,max=false){
  const {box,at}=p,h=style===1?6.72:style===2?3.83:4.9,d=6.1
  const roof=[0x344452,0x4f534e,0x7c4334,0x313a42][style]
  const beam=(x,t,z,w,h,d,tint)=>box(x,y+t,z,w,h,d,tint,b.metal)
  beam(0,h*.5-.28,0,w,h+.56,d,color)
  beam(0,.22,0,w+.22,.6,d+.22,stone)
  beam(0,h+2.57,0,w+2.35,.26,.43,iron)
  for(const k of sides){
    beam(0,1.97,k*3.07,w*.92,2.9,.11,cedar)
    for(let j=0;j<5;j++){
      const x=(j-2)*w*.168,lit=(j+style)%3===0
      box(x,y+1.97,k*3.16,w*.149,2.53,.095,lit?0xf7d49a:0x44575a,lit?b.accent:b.metal)
      if(max){
        beam(x,2,k*3.22,.052,2.56,.052,cedar)
        for(const t of [1.22,2.62])beam(x,t,k*3.22,w*.15,.06,.058,cedar)
      }
    }
    beam(0,3.61,k*3.38,w+.7,.2,1.67,iron)
    beam(0,.41,k*3.63,w+.4,.27,1.31,cedar)
    if(style===1){
      beam(0,5.15,k*3.07,w*.92,2.16,.11,cedar)
      for(let j=-3;j<=3;j++)beam(j*w*.128,5.14,k*3.15,w*.116,1.97,.068,0x566069)
      beam(0,4.06,k*3.39,w,.18,1.21,iron)
    }
    for(const s of sides)beam(k*(w*.5-.22),1.97,s*4,.13,3.44,.13,cedar)
    const rows=max?12:4
    for(let j=0;j<rows;j++){
      // Overlapping ceramic courses with deep shadow lines at the eaves.
      const tile=(s,t,r)=>at(s*(w*.5+1.1-t*.26),y+h+2.6-2.9*t+.22*t*t+r,k*4*t)
      const v=j/rows,t=(j+1)/rows
      b.metal.quad(tile(-1,v,0),tile(1,v,0),tile(1,t,.05),tile(-1,t,.05),roof,undefined,k>0?.82:1.15)
      b.metal.quad(tile(-1,t,.05),tile(1,t,.05),tile(1,t,-.04),tile(-1,t,-.04),roof,undefined,.39)
    }
    if(max){
      beam(k*w*.5,h,0,.27,.22,d+.33,cedar)
      beam(k*w*.5,h+1.17,0,.21,2.64,.21,cedar)
      beam(k*w*.5,1.88,0,.12,2.59,3.84,cedar)
      for(const z of [-1.22,0,1.22])beam(k*(w*.5+.1),1.92,z,.12,2.34,1.08,0x53605f)
      beam(k*(w*.5+.15),2.65,0,.14,.1,3.85,cedar)
      for(const s of sides)beam(k*(w*.5-.05),h/2,2.98*s,.21,h,.26,cedar)
    }
    const a=at(k*w/2,y+h,3.04),c=at(k*w/2,y+h,-3.04),e=at(k*w/2,y+h+2.6,0)
    b.metal.quad(a,c,e,e,color)
  }
}

function village(b,frame,max,cable){
  const random=randomSequence(291)
  const {line}=section('Inari Valley')
  const fields=[0x90ac55,0xb1b65c,0x708d42,0x9da64e,0x99b2a5]
  for(const k of sides){
    let pole
    for(let i=1;i<line.length;i++){
      const q=line[i],a=line[i-1],p=frame(q.x,q.z,q.nx,q.nz)
      const strip=(near,far,color,dy=-.2)=>{
        const at=(q,r)=>edge(q,k*r,dy)
        b.hills.quad(at(a,near),at(a,far),at(q,far),at(q,near),color)
      }
      strip(5.5,26,0x627a45)
      strip(7.1,8.4,0x99988b,-.16)
      strip(8.4,10.2,0x577d8a,-.14)
      strip(10.2,10.5,0xb9ac91,-.12)
      const tint=fields[Math.floor((i+6*k)/8+5)%fields.length]
      strip(11,26,tint,-.15)
      for(let j=0;j<8;j++)strip(11+j*1.87,11.19+j*1.87,0x7b9445,-.125)
      b.hills.quad(edge(a,k*26,-.2),edge(a,k*29,-8),edge(q,k*29,-8),edge(q,k*26,-.2),0x62753e)
      if(i%8===0)p.box(18.4*k,q.y-.12,0,15,.16,.44,0xa29662,b.metal)
      if((i+6*k)%19===0){
        p.strip(b.hills,15*k,0,12.5,15,q.y-.08,0x7b7968)
        const [x,,z]=edge(q,17*k,0)
        const style=(i+(k===1?1:3))%4
        const facing=style===0||style===1
        const home=facing?frame(x,z,-q.nz*k,q.nx*k):frame(x,z,q.nx*k,q.nz*k)
        farmhouse(b,home,q.y-.08,8+random()*3,random()<.6?cream:0xbe8868,style,max)
        for(const s of sides){
          p.box(10.6*k,q.y+.22,4.94*s,.56,.68,4.2,stone,b.metal)
          p.box(10.6*k,q.y+.65,4.94*s,.64,.27,4.23,iron,b.metal)
          if(max){
            for(let j=0;j<6;j++)p.box(10.65*k,q.y+1,4.94*s+j*.64-1.6,.12,.92,.11,cedar,b.metal)
            p.box(10.65*k,q.y+1.27,4.94*s,.13,.11,4.12,cedar,b.metal)
          }
        }
        p.box(10.25*k,q.y-.12,0,5.9,.24,4.4,stone,b.metal)
      }else if(i%6===0)woodland(b,...edge(q,11.2*k,-.18),5+random()*6,1,0xb9d19a,random()*3)
      if(k===1&&i%6===1){
        p.box(8.3,q.y+5,0,.21,10.6,.21,stone,b.metal)
        p.box(8.3,q.y+9,0,2.6,.2,.17,iron,b.metal)
        for(const x of [-1,1])p.box(8.3+x,q.y+9.28,0,.13,.46,.13,cream,b.metal)
        if(pole&&max)for(const x of [-1,1]){
          const point=t=>pole.at(8.3+x,pole.y+9.49-4.2*t*(1-t),0).map((v,j)=>
            v*(1-t)+p.at(8.3+x,q.y+9.49-4.2*t*(1-t),0)[j]*t)
          for(let j=0;j<5;j++)cable(b.metal,point(j/5),point((j+1)/5),.043,iron)
        }
        pole={at:p.at,y:q.y}
      }
    }
  }
}

export function country(b,frame,max,{torii,pagoda,cable}){
  terrain(b,frame,max)
  tunnel(b,frame)
  village(b,frame,max,cable)
  const west=circles.find(c=>c.name==='Cedar Circle')
  torii(b,frame,west.x,west.y+.26,west.z,1.2,.32)
  const mill=circles.find(c=>c.name==='Inari Mill')
  farmhouse(b,frame(mill.x,mill.z,1,0),mill.y+.25,16,cream,1,max)
  frame(-1102,580,1,0).box(0,2,0,19,10,19,stone,b.metal)
  pagoda(b,frame,-1102,7,580,.72)
  for(const h of [west,mill])for(let j=0;j<17;j++){
    const angle=2*Math.PI*j/17,r=h.inner-3
    woodland(b,h.x+r*Math.cos(angle),h.y+.2,h.z+r*Math.sin(angle),5+j%5,j%3,autumn[j%6],angle)
  }
}
