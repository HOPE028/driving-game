import {Batch,texture} from './scenery.js'
import {bank} from './eifel-scenery.js'
import {sides,edge,tau} from './max-structures.js'
import {steel,alloy} from './max-common.js'

const rock=0xa79a80,stone=0xc3b89b,pale=0xe5ddbd,slate=0x334053,timber=0x703b21

function summit(b,{sample,point,at,box,lathe,bar,cylinder,randomSequence}){
  const p=sample(6120),random=randomSequence(849)
  // Nested curtain walls, stepped gables, arrow loops and the drum keep
  // sit on the existing high bank. Open up the ruined ends irregularly.
  function turret(x,z,top,r,n,roof=false){
    const q=at(p,x,0,z)
    lathe(q,0,0,0,[[-6,r+.84],[top-10,r,rock],[top-4.6,r,stone],
      [top-4.32,r+.14,pale],[top-4.06,r+.14,rock],[top-3.91,r,stone],
      [top-1,r,rock],[top-.64,r+.27,stone],[top-.19,r+.38,stone],[top,r+.38,pale],
      [top,r-.47,pale],[top-1.32,r-.47,rock],[top-1.32,0,0x3a3631]],2*n,b.masonry)
    for(let k=0;k<n;k++){
      const a=tau*k/n
      const face=at(q,r*Math.cos(a),0,r*Math.sin(a),a)
      if(k%3!==2){
        box(face,.027,top-2.65,0,.14,1.28,.32,0x202123)
        box(face,.138,top-1.94,0,.31,.2,.83,pale,b.relief)
        box(face,.135,top-3.36,0,.32,.17,.67,pale,b.relief)
        for(const j of sides)box(face,.077,top-2.68,j*.243,.22,1.19,.17,stone,b.relief)
      }
      if(roof||random()>.14){
        const height=roof?.34:.75+.47*random()
        box(face,-.07,top+height*.5,0,.89,height,tau*r/(n*1.92),stone,b.masonry)
        box(face,-.03,top+height,0,.98,.14,tau*r/(n*1.74),pale)
      }
      if(k%2===1)box(face,.11,top-1.12,0,.66,.44,.49,stone)
    }
    if(roof){
      lathe(q,0,top,0,[[.04,r+.84],[.35,r+.91,0x243138],[2.21,r*.7,slate],[10,.16,slate]],22)
      cylinder(q,0,top+9.66,0,.1,2.71,0xb89055)
    }else{
      cylinder(q,0,top-1.4,0,.115,6.12,steel)
      b.crowd.flag(q,0,top+4.4,0)
    }
  }
  for(let j=-9;j<12;j++){
    const y=21+.96*Math.sin(j*.46)+random()*.59,z=j*3.02
    box(p,-32,y*.5-2,z,4.16,y+4,3.035,rock,b.masonry)
    box(p,-32,y,z,4.33,.31,3.08,pale)
    for(const k of [-1,1])if(random()>.21){
      box(p,-30.39,y+.44,z+.75*k,.92,1.06,.89,stone,b.masonry)
    }
    if(j%2===0)box(p,-29.91,y-2.76,z,.14,1.31,.38,0x262421)
  }
  turret(-31,-18,38,5.41,15)
  turret(-33,9,29,4.85,13,true)
  turret(-31,29,25,3.22,10)
  turret(-50,-31,31,4.91,13,true)
  for(let k=0;k<8;k++){
    box(p,-38-k*.65,13,-2+k*2.54,2.3,29+3.8*random(),2.61,0x958772,b.masonry)
  }
  // Stone stair and parapets run down the face of the hill.
  for(let k=0;k<28;k++){
    const x=-16-k*.47,y=.42*k+2.3
    box(p,x,y,13,.61,.52,2.94,stone,b.masonry)
    if(k%3===0)for(const s of sides)box(p,x,y+.62,13+s*1.41,.17,1.13,.17,timber)
  }
  for(const z of [11.59,14.41])bar(p,[-16,3.51,z],[-28.69,14.85,z],.072,timber)
}

function village(b,api,q,i,church){
  api.reserve(q,14,10)
  const {box,point,bar,cylinder,lathe}=api
  const color=[0xf5dfb3,0xe2d0b6,0xd9b998,0xe3d4ae][i%4]
  const w=5+i%2,d=4,h=6.7+i%3
  box(q,0,h*.5-6,0,2*w,h+12,2*d,color)
  for(const side of sides){
    const a=x=>point(q,x,h,side*(d+.21))
    b.props.quad(a(w),a(-w),point(q,0,h+4,side*(d+.21)),point(q,0,h+4,side*(d+.21)),color)
    b.props.quad(point(q,side*(w+.74),h-.09,-d-.61),point(q,side*(w+.74),h-.09,d+.61),
      point(q,0,h+4.38,d+.61),point(q,0,h+4.38,-d-.61),i%2?slate:0x874632)
    for(const u of [-1,0,1]){
      for(const y of [1.71,h-1.84]){
        box(q,u*3.13,y,side*(d+.087),1.33,1.74,.18,0x345770,b.glass)
        box(q,u*3.13,y,side*(d+.18),.09,1.73,.064,pale,b.relief)
        box(q,u*3.13,y,side*(d+.18),1.32,.08,.067,pale,b.relief)
      }
      bar(q,[u*3.13-1.51,3.8,side*(d+.14)],[u*3.13+1.51,h,side*(d+.14)],.083,timber,b.timber)
    }
    for(let j=-2;j<=2;j++)box(q,j*w*.49,h/2,side*(d+.03),.13,h,.17,timber,b.timber)
    for(const y of [.37,3.69,h])box(q,0,y,side*(d+.11),w*2,.15,.15,timber,b.timber)
  }
  box(q,2,h+2,-1,.94,3,.88,rock,b.masonry)
  if(church){
    box(q,-4.41,7,1,5.6,23,5.6,stone,b.masonry)
    for(const side of sides)for(const k of [-1,1])box(q,-4.41+k*.63,16.22,1+side*2.82,.67,2.66,.14,0x191c22)
    lathe(q,-4.41,18.44,1,[[0,4.34],[.55,4.39,slate],[3.14,2.26,slate],[15,.15,slate]],8)
    cylinder(q,-4.41,33.04,1,.09,2.14,0xba974b)
    box(q,-4.41,34.31,1,1.29,.094,.13,0xba974b)
  }
}

function camping(b,tools){
  const {sample,site,at,box,bar,clear,point,railing,tent,randomSequence}=tools
  const random=randomSequence(511)
  for(const [s,side,n] of [[1430,-1,6],[2540,1,7],[5790,-1,4],[7150,1,7],[7930,1,5],[8550,1,7]]){
    for(let i=0;i<n;i++){
      const station=s+i*19,p=sample(station),slope=bank(p,side)
      const q=site(station,side,8,.41+Math.max(0,slope*9.5))
      if(!clear(q,8,13.8))continue
      tools.reserve(q,8.2,14)
      // Platforms are level even where the campers pitch on rising ground.
      box(q,0,-.19,0,8.2,.38,14,0x987f5e,b.timber)
      for(const a of [-3.84,3.84])for(const z of [-6.61,0,6.61]){
        box(q,a,-3.74,z,.27,7.54,.22,timber,b.timber)
        bar(q,[a,-2,z],[a,-.12,z+Math.sign(-z)*2.3],.06,timber)
      }
      railing(q,-side*4,0,0,13.96,1,steel)
      b.crowd.row(q,side,-3.39,.03,12.73)
      b.crowd.row(q,side,-2.18,.03,9.8)
      b.crowd.walk(point(q,-side*.91,.03),point(q,-side*.91,.03,5))
      b.crowd.flag(q,-side*3.68,.02,6.74)
      const pad=at(q,side*1.84,0,-1.3)
      const tint=[0xc43434,0x4b82ba,0xf6cc50,0xf1eee4,0x304368][Math.floor(random()*5)]
      if(i%2===0)tent(pad,3.81,5.61,2.48,tint,1.02)
      else{
        for(const k of sides){
          const A=k*1.63
          b.props.quad(point(pad,A,0,-2.51),point(pad,A,0,2.51),point(pad,0,2.68,2.16),point(pad,0,2.68,-2.16),
            tint,undefined,k>0?.96:.63)
          const a=point(pad,-1.62,0,k*2.49),c=point(pad,1.62,0,k*2.49),d=point(pad,0,2.67,k*2.16)
          b.props.quad(a,c,d,d,0x293846)
          bar(pad,[A,0,-2.53],[0,2.73,-2.22],.053,alloy)
          bar(pad,[A,0,2.53],[0,2.73,2.22],.053,alloy)
        }
      }
      box(q,side*1.71,.41,4.32,2.93,.82,1.16,timber,b.timber)
      for(let k=0;k<5;k++)tools.cylinder(q,side*(.73+.5*k),.87,4.3,.09,.27,k%2?0xf35325:0x3684b7,7,b.relief)
    }
  }
  for(const [station,side] of [[1536,-1],[2650,1],[7310,1],[8210,1]]){
    for(let i=-3;i<4;i++){
      const s=station+i*22,p=sample(s)
      const q=site(s,side,23,Math.max(0,bank(p,side)*19),side*1.19+random()*.59)
      if(clear(q,14,14))village(b,tools,q,i+3,i===0)
    }
  }
}

function chalk(b,{sample,point,randomSequence}){
  // Whitewash follows the slope in strips as narrow as the kerbs. The
  // offset is only a few millimetres and never participates in grip.
  const canvas=document.createElement('canvas')
  canvas.width=2048;canvas.height=1024
  const ctx=canvas.getContext('2d'),random=randomSequence(127)
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=4
  ctx.font='italic 900 128px Arial, sans-serif'
  const names=['NORD','VOLLGAS!','EIFEL','KEEP LEFT','FANS','KARUSSELL','RING','VELOCITY']
  for(let i=0;i<8;i++){
    const x=512+(i%2)*1024,y=128+Math.floor(i/2)*256
    ctx.save();ctx.translate(x,y)
    ctx.strokeStyle=i%4===0?'#ffd852':i%4===2?'#f55c42':'#ffffed'
    ctx.rotate((random()-.5)*.084)
    ctx.strokeText(names[i],0,-6,904)
    ctx.beginPath();ctx.moveTo(-337,80);ctx.lineTo(352,66);ctx.stroke()
    ctx.restore()
  }
  for(let i=0;i<17000;i++)ctx.clearRect(random()*2048,random()*1024,random()*6,random()*3)
  const paint=b.chalk=new Batch('Eifelring · Fan markings',texture(ctx,8),{
    transparent:true,depthWrite:false,opacity:.73,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  })
  for(const station of [406,981,1400,1640,2086,2650,3940,4210,5150,5820,6065,6379,6530,7110,7410,7920,8690,9715]){
    for(let i=0;i<4;i++){
      const s=station+7*i,x=(random()-.5)*4.6
      const k=Math.floor(random()*8)
      const u=k%2*.5,v=.75-Math.floor(k/2)*.25
      const w=1.51+random()*1.16
      for(let j=0;j<3;j++){
        const p=sample(s+j*.46),q=sample(s+(j+1)*.46)
        paint.quad(point(p,x-w,.009),point(p,x+w,.009),point(q,x+w,.009),point(q,x-w,.009),0xffffff,
          [u,v+j/12,u+.5,v+(j+1)/12])
      }
    }
  }
}

export function build(scene,b,tools){
  const {sample,site,at,point,box,bar,truss}=tools
  tools.reserve(at(sample(6120),-36),40,78)
  for(const station of [3140,8840])tools.reserve(sample(station),42,6)
  summit(b,tools)
  camping(b,tools)
  chalk(b,tools)
  for(const s of [3140,8840]){
    const p=sample(s)
    truss(p,0,5.81,0,26.66,.99,3.69)
    truss(p,0,8.19,0,26,.85,3.61,alloy)
    b.crowd.row(at(p,0,7.77,.28,Math.PI/2),-1,0,0,22.26)
    for(const x of [-9.74,10.41])b.crowd.flag(p,x,7.75,1.24)
  }
  for(const s of [579,2614,4124,6224,7964]){
    const q=site(s,-1,3.7)
    tools.reserve(q,6.6,6)
    for(const side of sides){
      box(q,side*2.02,2.78,0,.15,1.25,4.03,0x23435a,b.glass)
      bar(q,[side*2.15,3.69,-2.54],[side*2.15,3.69,2.54],.13,timber)
    }
    b.crowd.marshal(at(q,2.66,.22,1.72),-1,0)
    b.crowd.flag(q,1.72,3.6,-.14)
  }
  for(let s=342;s<10190;s+=143){
    const p=sample(s)
    for(const side of sides){
      const x=side*(edge(p,side)+1.35)
      for(const dz of [-.66,.66])box(p,x,.46,dz,.2,1.89,.21,0xf1e5ce,b.relief)
      box(p,x,1.4,0,.15,.47,1.92,0xe14b32)
      if(s%2===1)b.crowd.marshal(at(p,x+side*1.05,.15,-1.18),side,0)
    }
  }
}
