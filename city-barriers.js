import {Batch,randomSequence,texture} from './scenery.js'
import {circles} from './city-routes.js'

// A panel spans one section of road, usually about five metres. Light
// and dark pours share form ties, drainage stains and an expansion joint.
// Leave a gutter at both edges for oblique views along the motorway.
function concrete(max){
  const c=document.createElement('canvas')
  c.width=c.height=max?1024:512
  const ctx=c.getContext('2d'),random=randomSequence(4852)
  ctx.scale(c.width/1024,c.width/1024)
  function rect(x,y,w,h,color){
    ctx.fillStyle=color
    ctx.fillRect(x,y,w,h)
  }
  function disc(x,y,r,color){
    ctx.fillStyle=color
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
  }
  for(let row=0;row<4;row++){
    ctx.save()
    ctx.translate(0,row*256)
    ctx.beginPath();ctx.rect(0,0,1024,256);ctx.clip()
    const top=row===3
    const paint=ctx.createLinearGradient(0,0,0,256)
    for(const [y,color] of top?
      [[0,'#7e888e'],[.12,'#d2d4cd'],[.82,'#bfbbb6'],[1,'#929697']]:
      [[0,'#8f928e'],[.048,'#d9d5ce'],[.085,'#b1aeac'],[.55,'#a69f93'],
       [.68,'#948f87'],[.71,'#b0afa9'],[.86,'#696b6c'],[1,'#53565a']])
      paint.addColorStop(y,color)
    rect(0,0,1024,256,paint)
    for(let j=0;j<1400;j++){
      const x=random()*1024
      const d=random()**4
      const color=random()>.6?'#fff8e016':'#2c25300b'
      rect(x,random()*256,top?2+d*90:1+d*12,top?4:d*110+2,color)
    }
    if(!top){
      for(const x of [110,508,911])for(const y of [57,142]){
        disc(x,y+1,6,'#dbd8cf')
        disc(x,y,5,'#6d6b66')
        disc(x,y-1,3,'#4c4f52')
        rect(x-2,y+5,4,80*random(),'#5d3d2b30')
      }
      // Small recessed roadside reflectors are staggered from one
      // segment to the next. Larger arrows face incoming traffic.
      if(row===1){
        rect(92,19,59,53,'#4b4642')
        rect(95,22,53,47,'#eee4d0')
        rect(100,27,43,37,'#f99e19')
        rect(101,30,41,5,'#fff3a3')
      }
      if(row===2){
        rect(32,26,960,143,'#564e43')
        rect(35,25,954,137,'#fff8dc')
        ctx.fillStyle='#d64222'
        ctx.beginPath()
        ctx.moveTo(65,25);ctx.lineTo(141,25);ctx.lineTo(218,93)
        ctx.lineTo(141,162);ctx.lineTo(65,162);ctx.lineTo(142,93)
        ctx.closePath();ctx.fill()
      }
    }
    for(let i=0;i<14500;i++)rect(random()*1024,random()*256,1+random()*2,1+random()*2,
      random()>.5?'#16162124':'#ffffff1e')
    for(const x of [0,1016]){
      rect(x,0,8,256,'#78736c');rect(x+2,0,4,256,'#393c3f')
    }
    rect(9,0,3,256,'#d8d5cd')
    ctx.restore()
  }
  return texture(ctx,max?8:2)
}

// Join both faces on the angle bisector, even at a ramp where the two
// sections can be ordered in opposite directions. The perpendicular
// distance to the centre remains the exact physical half-width.
export function barrierJoints(rails){
  const nodes=new Map(),ends=new Map()
  function join(p,nx,nz){
    const key=[p.x,p.y,p.z].map(v=>Math.round(v*1000)).join('/')
    let joint=nodes.get(key)
    if(joint){
      const dot=nx*joint.x+nz*joint.z
      const sign=dot<0?-1:1
      joint.x=(joint.x+sign*nx)/(1+Math.abs(dot))
      joint.z=(joint.z+sign*nz)/(1+Math.abs(dot))
      joint.end=false
    }else{
      joint={x:nx,z:nz,end:true}
      nodes.set(key,joint)
    }
    ends.set(p,joint)
  }
  for(const {a,b,open} of rails){
    if(open)continue
    const x=b.x-a.x,z=b.z-a.z,d=Math.hypot(x,z)
    join(a,-z/d,x/d)
    join(b,-z/d,x/d)
  }
  return ends
}

// Faces, tops and ends remain in a single culled batch. Hikari circulates
// clockwise, so arrows across the entry point left around the island.
export function roadBarriers(b,rails,max){
  const mesh=b.fence=new Batch('Bay · concrete barriers',concrete(max))
  const ends=barrierJoints(rails),arrows=new Map()
  const random=randomSequence(12790)
  for(const h of circles){
    if(!h.inner)continue
    // Entries cut a few of the regular panels into very short pieces.
    // Continue the same chevron across the cut without squeezing it.
    const step=2*Math.PI/h.steps
    const angle=e=>Math.atan2(e.z,e.x)/step
    for(let i=1;i<h.edges.length;i++){
      const a=h.edges[i-1],b=h.edges[i]
      const k=Math.floor(angle(a)+1e-7)
      const x=Math.cos((k+.5)*step),z=Math.sin((k+.5)*step)
      if(!h.mouths.some(m=>m.dx*x+m.dz*z>.86))continue
      const start=angle(a)-k,end=angle(b)-k
      const u=t=>(40+t*203)/1024
      arrows.set(a.inner,[u(start),.26,u(end<0?end+h.steps:end),.49])
    }
  }
  return (rail,i)=>{
    const {a,b:c,median}=rail
    const x=c.x-a.x,z=c.z-a.z,d=Math.hypot(x,z)
    const width=median?.28:.23,h=median?.81:.94
    function at(p,k,y){
      const n=ends.get(p),dir=x*n.z-z*n.x<0?-1:1
      return [p.x+dir*n.x*k*width,p.y+y,p.z+dir*n.z*k*width]
    }
    const tint=median?0xfff9ef:0xe4edf8
    const exposed=.97+random()*.06
    const marker=d>2&&i%5===0
    for(const k of [-1,1]){
      const v=marker?.50:.75
      const uv=k<0&&arrows.get(a)||[.003,v+.01,.997,v+.24]
      const light=exposed*(k*(.75*z-.55*x)>0?1:.73)
      mesh.quad(at(a,k,-.17),at(c,k,-.17),at(c,k,h),at(a,k,h),tint,uv,light)
    }
    mesh.quad(at(a,-1,h),at(c,-1,h),at(c,1,h),at(a,1,h),0xffffff,[.003,.01,.997,.24],exposed)
    for(const p of [a,c])if(ends.get(p).end)
      mesh.quad(at(p,-1,-.17),at(p,1,-.17),at(p,1,h),at(p,-1,h),tint,[.032,.76,.133,.99],.73)
  }
}
