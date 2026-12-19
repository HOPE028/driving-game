import { padRadius } from './drift-layout.js'

const sides=[-1,1], orange=0xff522b, gold=0xffbe32, white=0xfff7e7, ink=0x1b202d
const wall=(p,side)=>side<0 ? p.left : p.right

function skidPad(b,random) {
  // Paint and tire deposits are flat decals. All of the pad, including
  // the centre and the arrowed exits, is continuous drivable asphalt.
  const polar=(r,t,x=0,z=0)=>[x+r*Math.sin(t),.003,z-r*Math.cos(t)]
  for(const [r,n] of [[6,12],[20,24],[38,36],[58,48],[padRadius-6,60]]){
    for(let i=0;i<n*4;i++){
      const a=i*Math.PI/(n*2),c=(i+1)*Math.PI/(n*2)
      if(i%4!==3){
        b.paint.quad(polar(r,a),polar(r,c),polar(r+.24,c),polar(r+.24,a),white)
      }
      if(i%n<4){
        b.paint.quad(polar(r-.7,a),polar(r-.7,c),polar(r-.35,c),polar(r-.35,a),gold)
      }
    }
  }
  for(const side of sides){
    for(const end of sides){
      for(const d of [11,13.5,28,47,68,90,99,108]){
        // Broad forward chevrons point to both gates.
        const p=(x,z)=>[side*x,.003,end*(d-z)]
        b.paint.quad(p(0,0),p(3,1.4),p(3,2.27),p(0,.87),gold)
      }
    }
  }
  for(let i=0;i<10;i++){
    const x=(random()-.5)*18, z=(random()-.5)*18
    const radius=8+random()*46, phase=random()*2*Math.PI
    const edge=(t,d)=>polar(radius+d+1.6*Math.sin(2*t+phase),phase+t,x,z)
    const repeats=Math.round(2*Math.PI*radius/38)
    for(let k=0;k<120;k++){
      const a=k*Math.PI/60, c=(k+1)*Math.PI/60
      b.rubber.quad(edge(a,-3),edge(a,3),edge(c,3),edge(c,-3),0xffffff,
        [0,k*repeats/120,1,(k+1)*repeats/120])
    }
  }
}

function gates(b,{block,panel,grandstand}){
  const {sample}=b.track
  for(const end of sides){
    const p=sample(end*128)
    // Twin vermilion portals frame a clear view through to the first bend.
    for(const side of sides){
      const x=side*(wall(p,side)+1.6)
      block(b,p,x,6.2,0,1.54,12.5,1.7,orange,true)
      block(b,p,x,2.15,0,2.03,4.4,2.08,ink)
      block(b,p,x,4.42,0,2.1,.27,2.18,gold)
      block(b,p,x,11.67,0,2.4,.46,2.54,orange)
      if(b.crowd)b.crowd.flag(p,x,15.24,0)
      else{
        block(b,p,x,14.4,0,.12,5.64,.12,ink)
        panel(b,'flag',p,x+1.85,16,.5,3.9,2.45,.26)
      }
    }
    block(b,p,0,9,0,47,4.84,1.08,ink,true)
    block(b,p,0,6.47,0,49,.42,1.64,orange)
    block(b,p,0,11.56,0,51,.35,2.16,gold)
    block(b,p,0,12,0,52,.65,2.67,ink)
    panel(b,'course',p,0,9,end*.56,44,4.84,end===1?0:Math.PI)
    panel(b,'pad',p,0,9,-end*.56,42,4.84,end===1?Math.PI:0)
    // Slanted billboards and banners follow the funnel into each gate.
    for(const side of sides){
      for(const d of [55,80,104]){
        const a=sample(end*(d-9)),c=sample(end*(d+9))
        const dx=wall(a,side)-wall(c,side),len=Math.hypot(dx,18)
        const f={x:side*((wall(a,side)+wall(c,side))/2+5),z:-end*d,nx:end*dx/len,nz:side*18/len}
        for(const u of [-7,7])block(b,f,u,3.6,0,.29,7.4,.29,ink)
        block(b,f,0,6.25,0,18,3.7,.36,ink)
        panel(b,d===80?'tsukuba':d===55?'velocity':'kaze',f,0,6.25,.2,17.8,3.44)
      }
    }
  }
  for(const side of sides){
    const p=sample(0)
    p.x=side*(p.left-12)
    p.nx=-side
    grandstand(b,p,21,4,true)
  }
}

function clippingZones(b,{point,block,panel}){
  const {sample,corners}=b.track
  for(const [s,side] of corners){
    // Outside chevrons and inside clipping boxes pick out both sides of
    // each bend. Keep the supports behind the collidable guardrails.
    for(let i=-3;i<=3;i++){
      const p=sample(s+5*i), x=side*(wall(p,side)+1.9)
      block(b,p,x,1.05,0,.15,2.43,.18,ink)
      // Fold the two faces around the post. From the other approach
      // the same bend turns the opposite way.
      for(const end of sides){
        const angle=side*(end===1?Math.PI/6:5*Math.PI/6)
        panel(b,side*end===1?'turn1':'turn0',p,x,2.45,end*.87,3.48,2.12,angle)
      }
    }
    for(const d of [-12,12]){
      const p=sample(s+d),x=-side*(wall(p,-side)+.45)
      block(b,p,x,3.08,0,.21,6.25,.23,ink)
      for(let i=0;i<5;i++)block(b,p,x,1.59+i,0,.64,.98,.73,i%2?white:orange)
      block(b,p,x,6.22,0,.88,.36,.89,gold)
    }
    for(let i=-12;i<12;i++){
      const p=sample(s+i),q=sample(s+i+1)
      const edge=(p,w)=>point(p,-side*(p.halfWidth-w),.006)
      b.paint.quad(edge(p,.23),edge(q,.23),edge(q,2.2),edge(p,2.2),i%4===0?ink:gold)
    }
  }
}

function hills(b,{point,randomSequence}){
  const {centerline:line,length,sample}=b.track
  const random=randomSequence(443)
  const padDistance=p=>Math.min(p.s,length-p.s)
  const rise=(p,side)=>Math.max(0,Math.min(1,(padDistance(p)-140)/50))*
    (2+side*6*Math.sin(p.s*.017)+2*Math.cos(p.s*.037+side))
  const rubber=p=>{
    const offset=7*Math.tanh(Math.sin(sample(p.s-23).yaw-sample(p.s+23).yaw)*2.1)
    const width=4*Math.max(0,Math.min(1,(padDistance(p)-90)/50))
    return [point(p,offset-width,.003),point(p,offset+width,.003)]
  }
  for(let i=0;i<line.length;i++){
    const a=line[i],c=line[(i+1)%line.length]
    if(padDistance(a)>90){
      const [l,r]=rubber(a),[u,v]=rubber(c)
      b.rubber.quad(l,r,v,u,0xffffff,[0,a.s/48,1,c.s/48])
    }
    for(const side of sides){
      // Grade the shoulders with the actual road. Vary the banks behind
      // the rails so one side opens up as the other rises into the woods.
      const section=p=>{
        const d=wall(p,side),y=rise(p,side)
        return [point(p,side*p.halfWidth,-.032),point(p,side*d,-.032),
          point(p,side*(d+3),0),point(p,side*(d+15),y),point(p,side*(d+24),-p.baseY-18)]
      }
      const row=section(a),next=section(c)
      for(let k=0;k<4;k++){
        const ground=padDistance(a)<140&&k===1?b.grit:b.grass
        const light=[1,.73,.86+.14*side*a.nx,.4][k]
        ground.quad(row[k],next[k],next[k+1],row[k+1],0xffeec2,undefined,light)
      }
      if(padDistance(a)<38)continue
      for(const layer of [0,1]){
        if(random()<(layer===0?.68:.52))continue
        const pad=padDistance(a)<135
        const offset=pad?13+2*random():6+layer*5+random()*4
        const bank=rise(a,side)
        const h=(10+random()*8+layer*4)*(bank<0?.62:pad?.64:1)
        const r=Math.min(offset-.5,h*.44)
        const [tx,ty,tz]=point(a,side*(wall(a,side)+offset),bank*(offset-3)/12-.65)
        const u=(random()<.48?0:.5)+(random()<.6?0:.25)
        const uv=[u+.004,.004,u+.246,.998]
        const light=.72+random()*.48,angle=random()*Math.PI
        const dx=r*Math.cos(angle),dz=r*Math.sin(angle)
        if(b.plant){b.plant([tx,ty,tz],Math.round(u*4),h,r/h,false,offset);continue}
        for(const [x,z] of [[dx,dz],[-dz,dx]]){
          b.trees.quad([tx-x,ty,tz-z],[tx+x,ty,tz+z],[tx+x,ty+h,tz+z],[tx-x,ty+h,tz-z],
            0xffffff,uv,light)
        }
        if(layer||side*(a.nx*.88+a.nz*.65)>-.45)continue
        const end=side*(wall(a,side)-h*.89)
        for(let j=0;j<6;j++){
          const p=line[(i+j)%line.length],q=line[(i+j+1)%line.length]
          b.shade.quad(point(p,side*wall(p,side),.009),point(p,end,.009),point(q,end,.009),
            point(q,side*wall(q,side),.009),0xffffff,[0,j/6,1,(j+1)/6])
        }
      }
    }
  }
  // Fill the valleys visible between banks from the higher crests.
  const xs=line.map(p=>p.x),zs=line.map(p=>p.z)
  const right=Math.max(...xs)+500,back=Math.max(...zs)+500
  for(let x=Math.min(...xs)-500;x<right;x+=100)for(let z=Math.min(...zs)-500;z<back;z+=100){
    b.grass.quad([x,-18,z],[x+100,-18,z],[x+100,-18,z+100],[x,-18,z+100],0xb7bf96,undefined,.6)
  }
}

export function driftScenery(b,helpers){
  // A constant texture scale keeps aggregate the same size as the asphalt
  // fans from a 32 m course into the wide, flat practice area.
  for(let i=0;i<b.road.pos.length/3;i++){
    b.road.uv[i*2]=b.road.pos[i*3]/16
    b.road.uv[i*2+1]=b.road.pos[i*3+2]/16
  }
  skidPad(b,helpers.randomSequence(718))
  gates(b,helpers)
  clippingZones(b,helpers)
  hills(b,helpers)
}
