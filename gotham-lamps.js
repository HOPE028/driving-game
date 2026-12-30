// Swept poles and luminaires. Split the packed geometry at the first
// bend to allow an impact to shear the arm off at the elbow.
const iron=0x334154,steel=0x8995a0,bronze=0xb39468
const angles=Array.from({length:9},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)])

function pipe(batch,at,path,joint){
  // Build rings perpendicular to the centreline. Use a single highlight
  // along the galvanized side of the arm rather than flat box faces.
  let prior
  for(let i=0;i<path.length;i++){
    const [u,v,r]=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)]
    const dx=b[0]-a[0],dy=b[1]-a[1],k=r/Math.hypot(dx,dy)
    const ring=angles.map(([c,s])=>at(u+c*dy*k,v-c*dx*k,s*r))
    if(prior)for(let j=0;j<8;j++){
      batch.quad(prior[j],ring[j],ring[j+1],prior[j+1],steel,undefined,
        [.28,.41,.67,1.09,.79,.43,.33,.25][j])
    }
    if(i===1)joint?.()
    prior=ring
  }
}

function arm(batch,at,h,length,r,joint){
  const bend=Math.min(1.55,length*.55)
  pipe(batch,at,[[0,1.04,r*1.34],[0,h-bend,r],
    [.07*bend,h-.62*bend,r],[.28*bend,h-.31*bend,r*.94],
    [.59*bend,h-.111*bend,r*.89],[bend,h-.04,r*.83],[length,h,r*.73]],joint)
}

function head(b,at,h,length,color,fixture){
  const ring=(rise,w,l)=>angles.map(([x,z])=>at(length+l*x,h+rise,w*z))
  const crown=ring(.125,.105,.3),rim=ring(.02,.326,.76)
  const seam=ring(-.074,.29,.71),glass=ring(-.13,.23,.515)
  const lid=at(length,h+.16,0),bulb=at(length,h-.17,0)
  for(let i=0;i<8;i++){
    const j=i+1
    b.hardware.quad(crown[i],crown[j],lid,lid,steel)
    b.hardware.quad(rim[i],rim[j],crown[j],crown[i],0x728197,undefined,.7+.23*angles[i][1])
    b.hardware.quad(seam[i],seam[j],rim[j],rim[i],iron)
    b.hardware.quad(glass[i],glass[j],seam[j],seam[i],0x8695a3)
    b.lights.quad(glass[i],glass[j],bulb,bulb,color,undefined,1.62)
  }
  const lamp=at(length,h-.23,0)
  b.halo(lamp,h>9?7.8:5.67,color,1.36)
  b.spill(lamp,h>9?24:16,color,.94,fixture)
}

export function streetlamp(b,p,u,cool){
  const at=(x,y,d)=>p.at(u+d,y,.87-x)
  const tint=cool?0xc4e7ff:0xffbf79
  p.fixture('lamp',u,.87,.3,.3,7.94,[b.hardware,b.lights,b.bloom],(joint,fixture)=>{
    fixture.bolted=true
    const batch=b.hardware
    pipe(batch,at,[[0,.14,.218],[0,.37,.215],[0,.48,.147],[0,1.13,.14],[0,1.27,.092]])
    p.box(u,1.07,.87,.29,.08,.29,bronze,batch)
    arm(batch,at,7.68,3.22,.073,joint)
    head(b,at,7.68,3.22,tint,fixture)
  })
}

// A cutoff luminaire. The dark lip sits below the casting, with a
// recessed luminous glass edge and two banks of individual optics.
function cutoff(b,at,h,len,spec){
  const {color,classic}=spec
  const metal=b.hardware
  const aluminium=classic?0x6a6661:0x96a2ae
  const l=classic?.495:.716,r=classic?.284:.312
  const outline=[[-1,-.49],[-.94,-.78],[-.69,-1],[.74,-1],[.95,-.82],[1,-.49],
    [1,.49],[.95,.82],[.74,1],[-.69,1],[-.94,.78],[-1,.49]]
  const point=(x,y,z)=>at(len+l*x,h+y,r*z)
  const ring=(ratio,y)=>outline.map(([x,z])=>point(x*ratio,y,z*ratio))
  const band=(A,B,tint,shine)=>{
    for(let i=0;i<A.length;i++){
      const j=(i+1)%A.length
      metal.quad(A[i],A[j],B[j],B[i],tint,undefined,shine*(.79+.26*outline[i][1]))
    }
  }
  const peak=ring(.6,.135),top=ring(1,.032)
  const brim=ring(1,-.076),gasket=ring(.898,-.129)
  const face=ring(.809,-.151)
  band(peak,top,aluminium,1.23)
  band(top,brim,classic?0x424547:iron,.81)
  band(brim,gasket,aluminium,.83)
  band(gasket,face,0xced8dd,1.21)
  for(let i=0;i<outline.length;i++){
    const j=(i+1)%outline.length
    const centre=point(0,.169,0)
    metal.quad(peak[i],peak[j],centre,centre,steel)
    const lens=point(0,-.189,0)
    b.lights.quad(face[i],face[j],lens,lens,color,undefined,.98)
  }
  if(!b.ultra)return
  // The slight downturned lens edge is visible from the driver's seat.
  for(const k of [-1,1]){
    for(let j=0;j<5;j++){
      const u=-.7+j*.288,v=u+.261
      b.lights.quad(point(u,-.141,.808*k),point(v,-.141,.808*k),
        point(v,-.203,.72*k),point(u,-.203,.72*k),color,undefined,2.43)
      b.lights.quad(point(u,-.204,.72*k),point(v,-.204,.72*k),
        point(v,-.206,.061*k),point(u,-.206,.061*k),color,undefined,1.83)
    }
    metal.quad(point(-1.39,.09,k*.225),point(-.71,.099,k*.225),
      point(-.73,-.07,k*.225),point(-1.37,-.072,k*.225),steel)
  }
  for(let j=-2;j<=2;j++){
    const x=j*.196
    metal.quad(point(x,.131,-.59),point(x,.198,-.59),point(x,.198,.59),point(x,.131,.59),iron)
  }
}

function standard(b,at,spec,main){
  const {length,height}=spec
  const metal=b.hardware
  const bend=spec.classic?1.65:length>4?1.83:1.37
  const radius=main?.108:.091
  const bottom=height-bend-.28
  const path=[]
  if(main){
    // A bolted double sleeve over the base, hand hole and anchor rings.
    pipe(metal,at,[[0,.86,.192],[0,1.284,.192],[0,1.377,.151],[0,2.31,.143],[0,2.389,.119]])
    for(const y of [1.35,2.255,bottom-.17]){
      pipe(metal,at,[[0,y-.05,.151],[0,y+.05,.151]])
    }
    path.push([0,2.29,.127])
  }
  for(let i=0;i<=8;i++){
    const t=i*Math.PI/16
    path.push([bend*(1-Math.cos(t)),bottom+bend*Math.sin(t),radius*(1-.188*i/8)])
  }
  path.push([length-.235,height,.055])
  pipe(metal,at,path)
  cutoff(b,at,height,length,spec)
}


export function highwayLamp(b,p,u,y,side,color,spec){
  // The central mast has two outward-facing heads. Single-arm fixtures
  // face inwards from the guardrail along narrower ramps.
  const at=k=>(x,h,d)=>p.at(u+k*x,y+h,d)
  const len=side?3.4:5.65,h=side?9.74:12.1
  p.box(u,y+1.18,0,.31,1.46,.31,iron,b.hardware)
  if(spec){
    if(side){
      p.box(u,y+.17,0,.44,.38,.45,steel,b.hardware)
      p.box(u,y+.412,0,.38,.17,.39,iron,b.hardware)
    }
    standard(b,at(side||1),spec,true)
    if(!side)standard(b,at(-1),spec,false)
    for(const k of [-1,1]){
      p.wall(b.lights,0,y+1.772,k*.161,.205,.068,undefined,0xffcb65,.74)
      if(!b.ultra)continue
      p.wall(b.hardware,0,y+1.34,k*.162,.18,.372,undefined,0x202a35)
      for(const j of [-1,1])p.wall(b.hardware,.064*j,y+1.49,k*.171,.029,.031,undefined,steel)
    }
    return
  }
  arm(b.hardware,at(side||1),h,len,.092)
  head(b,at(side||1),h,len,color)
  if(!side){
    const left=at(-1)
    pipe(b.hardware,left,[[0,h-1.55,.094],[.17,h-.85,.091],[.55,h-.35,.084],
      [1.2,h-.09,.08],[len,h,.068]])
    head(b,left,h,len,color)
  }
  const pole=p.at(u,y+1.74,0)
  b.lights.quad([pole[0]-.135,pole[1],pole[2]-.14],[pole[0]+.135,pole[1],pole[2]-.14],
    [pole[0]+.135,pole[1]+.095,pole[2]-.14],[pole[0]-.135,pole[1]+.095,pole[2]-.14],0xffbd46)
}

function signalHead(b,p,u,d,id){
  const {wall,at}=p
  const body=b.hardware
  const cast=b.ultra&&b.fabric
  const rim=(x,y,z)=>at(u+x,5.5+y,d+z)
  // Chamfer the top and bottom of the amber backplate. A dark bezel and
  // three separate visors shield the inactive lenses from overhead light.
  const outline=[[-.215,-.8],[.215,-.8],[.293,-.72],[.293,.72],
    [.215,.8],[-.215,.8],[-.293,.72],[-.293,-.72]]
  for(let i=0;i<8;i++){
    const [x,y]=outline[i],[a,h]=outline[(i+1)%8]
    body.quad(rim(x,y,.14),rim(a,h,.14),rim(a,h,-.143),rim(x,y,-.143),0xd28831)
    body.quad(rim(x,y,.14),rim(a,h,.14),rim(0,0,.14),rim(0,0,.14),0x995e27)
    body.quad(rim(x,y,-.143),rim(a,h,-.143),rim(0,0,-.143),rim(0,0,-.143),0xf2a039)
  }
  if(b.ultra){
    // Cast backs, access doors, bracket clamps and the cable conduit
    // are often the first things visible when joining the avenue.
    p.box(u,5.5,d+.18,.401,1.359,.097,0x5e5646,body)
    p.box(u-.094,5.643,d+.258,.049,1.37,.055,iron,body)
    for(let i=-1;i<=1;i++){
      const y=5.5+i*.459
      p.box(u,y,d+.242,.396,.39,.04,0x996d38,body)
      p.box(u+.16,y,d+.278,.046,.182,.057,steel,body)
      p.box(u-.098,y+.17,d+.288,.135,.067,.067,iron,body)
    }
    p.box(u,6.38,d+.115,.131,.097,.348,iron,body)
  }
  if(cast){
    for(const band of [-.232,.232])p.box(u,5.5+band,d,.596,.031,.298,iron,body)
    for(const side of [-1,1]){
      for(const band of [-.232,.232]){
        p.box(u+side*.25,5.5+band,d-.094,.049,.106,.166,steel,body)
      }
      for(const s of [-1,1])p.box(u+side*.194,5.5+s*.753,d-.153,.029,.029,.033,steel,body)
    }
    p.box(u,5.5,d-.17,.489,1.456,.058,0x151d24,body)
    p.box(u,6.412,d,.223,.092,.223,0x42444d,body)
    for(const k of [-1,0,1]){
      p.box(u+.305,5.5+k*.46,d-.031,.039,.22,.103,bronze,body)
      p.box(u-.295,5.5+k*.46,d-.083,.064,.153,.101,iron,body)
    }
  }else wall(body,u,5.5,d-.151,.479,1.47,undefined,0x111925)
  for(let k=0;k<3;k++){
    const y=5.04+k*.46
    wall(b.signals,u,y,d-(cast ? .227 : .164),.428,.428,[k+.01,id+.01,k+.99,id+.99])
    if(cast){
      const lip=(i,w,r)=>{
        const t=(i/14-.5)*3.77
        return at(u+r*Math.sin(t),y+r*Math.cos(t),d-.215-w*(.173+.143*Math.cos(t)))
      }
      let back=lip(0,0,.215),front=lip(0,1,.21),edge=lip(0,1,.225)
      for(let j=1;j<=14;j++){
        const a=lip(j,0,.215),c=lip(j,1,.21),e=lip(j,1,.225)
        b.signals.quad(back,a,c,front,0xffffff,[3+k+.01,id+.01,3+k+.99,id+.99])
        body.quad(front,c,e,edge,0x536071,undefined,.95-.33*Math.abs(7-j)/7)
        back=a
        front=c
        edge=e
      }
      continue
    }
    const lip=(i,v)=>{
      const t=(i/6-.5)*3.52
      return at(u+.212*Math.sin(t),y+.211*Math.cos(t),d-.16-v*(.135+.147*Math.cos(t)))
    }
    for(let j=0;j<6;j++)body.quad(lip(j,0),lip(j+1,0),lip(j+1,1),lip(j,1),
      0x26313a,undefined,j<3?.62:1)
  }
}

// The Crosstown ramps run beside the elevated carriageway. Suspend
// the corner signals and route boards from its underside, leaving the
// whole flared turn clear of standards and their collision boxes.
export function rampBracket(b,[x,y,z],centre){
  const p=b.frame(x,z,1,0)
  const reach=z-centre-12*Math.sign(z-centre)
  const top=11.55
  p.box(0,y,reach/2,.26,.31,Math.abs(reach)+.34,steel,b.metal)
  p.box(0,(y+top)/2,reach,.37,top-y,.52,iron,b.metal)
  p.box(0,top-.14,reach,.85,.36,2.31,steel,b.metal)
  const a=p.at(-.073,y+.13,0),c=p.at(-.073,top-.58,reach)
  b.metal.quad(a,c,p.at(.073,top-.58,reach),p.at(.073,y+.13,0),iron)
  b.metal.quad(a,c,p.at(-.073,top-.44,reach),p.at(-.073,y+.27,0),steel)
}

// The same support can approach from the far kerb. On skew streets a
// short longitudinal boom keeps the heads visible beyond the stop line.
export function signalMast(b,p,u,d,id,joint,suspended=false,lanes=[2,6],anchor=d){
  const tip=u<0?Math.max(6.6,Math.max(...lanes)+.86):Math.min(...lanes)-.67
  const steelwork=b.hardware
  if(!suspended){
    p.box(u,.66,anchor,.34,1.16,.34,iron,steelwork)
    p.box(u,1.12,anchor,.35,.094,.35,0xffbc47,steelwork)
    if(d===anchor){
      const at=(x,y,z)=>p.at(u-Math.sign(u)*x,y,d+z)
      arm(steelwork,at,6.59,Math.abs(u-tip),.104,joint)
    }else arm(steelwork,(x,y,z)=>p.at(u+z,y,anchor+x),6.59,d-anchor,.104,joint)
  }
  if(suspended||anchor!==d){
    p.box((u+tip)*.5,6.59,d,Math.abs(u-tip),.21,.21,steel,steelwork)
  }
  for(const lane of lanes){
    p.box(lane,6.42,d,.11,.31,.11,steel,steelwork)
    signalHead(b,p,lane,d,id)
  }
}
