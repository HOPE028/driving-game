// The expressways sit level with the roofs of the older river blocks.
// Keep a tank's outline on both sides of the skyline handoff. The plant
// and the small fittings use the same two fades as the floors below.
const sides=[-1,1]
const zinc=0x929ead,steel=0x48556a,tar=0x272d38,black=0x161d28,rust=0x924f37
const oak=[0xbd885c,0x9f6f4b,0xa68160,0x87614c,0xac774d,0x866852,0xbb8766]
const tau=Math.PI*2

function footing(b,f,x,y,z,w,d){
  if(!b.contact)return
  f.strip(b.contact,x,z,w,d,y+.044,0xd8d8d8,[-1,-1,1,1])
}

function cistern(b,f,lot,y,pass){
  const {width:w,depth:d,seed}=lot
  const r=Math.min(1.81+(seed>>>16)%6*.097,w*.29,d*.29)
  const x=((seed&1)?1:-1)*Math.min(w*.16,w/2-r-1.13),z=-Math.min(d*.16,d/2-r-.85)
  const a=r*.64,floor=y+1.94+((seed>>>3)%4)*.23,lip=floor+r*2.11,peak=lip+r*.54
  const point=(i,Y,R=r)=>f.at(x+R*Math.cos(tau*i/16),Y,z+R*Math.sin(tau*i/16))
  const box=(u,Y,v,W,H,D,c)=>f.box(x+u,Y,z+v,W,H,D,c,pass==='shell'?b.metal:b.relief)
  if(pass==='shell'){
    const top=point(0,peak,0)
    for(let i=0;i<16;i++){
      const mid=tau*(i+.5)/16,key=.79+.36*Math.cos(mid+1.37)
      b.metal.quad(point(i,floor),point(i+1,floor),point(i+1,lip),point(i,lip),oak[(seed+i*2)%7],undefined,key)
      b.metal.quad(point(i,lip,r+.17),point(i+1,lip,r+.17),top,top,steel,undefined,key*1.2)
    }
    for(const u of sides)for(const v of sides)box(u*a,(y+floor)/2-.06,v*a,.19,floor-y+.22,.19,steel)
    box(0,floor-.135,0,a*2+.58,.26,r*1.91,tar)
    return
  }
  if(pass==='form'){
    for(const sign of sides){
      box(sign*a,floor-.12,0,.29,.23,r*2.08,steel)
      box(0,floor-.32,sign*a,2*a+.46,.23,.2,zinc)
      // Crossed steel ties. Each side reads as an open frame in silhouette.
      for(const v of sides){
        const X=v*a,Z=sign*a
        b.relief.quad(f.at(x+X,y,z+Z),f.at(x+X,y+.15,z+Z),
          f.at(x-X,floor-.35,z+Z),f.at(x-X,floor-.5,z+Z),steel)
        b.relief.quad(f.at(x+Z,y,z+X),f.at(x+Z,y+.15,z+X),
          f.at(x+Z,floor-.35,z-X),f.at(x+Z,floor-.5,z-X),steel)
      }
    }
    box(0,(y+floor)/2,0,.34,floor-y,.34,rust)
    box(0,peak+.055,0,.36,.18,.36,zinc)
    box(-r-.2,floor-.21,0,.82,.19,2*a+.47,steel)
    for(let i=0;i<16;i++){
      for(const t of [.055,.29,.67,.937,1]){
        const h=floor+(lip-floor)*t,R=t===1?r+.17:r+.042
        b.relief.quad(point(i,h-.084,R),point(i+1,h-.084,R),point(i+1,h,R),point(i,h,R),black)
      }
    }
    return
  }
  footing(b,f,x,y,z,Math.min(r*2.67,w-2*Math.abs(x)-.54),Math.min(r*2.96,d-2*Math.abs(z)-.54))
  const [x0,,z0]=f.at(x,0,z)
  for(let i=0;i<16;i++){
    // Project each stain onto the actual flat stave panel. A larger
    // concentric drum would leave seams hovering at the joints.
    const p=point(i,floor),q=point(i+1,floor)
    const mark=(t,Y)=>[x0+(p[0]+(q[0]-p[0])*t-x0)*(1+.018/r),Y,z0+(p[2]+(q[2]-p[2])*t-z0)*(1+.018/r)]
    for(let j=0;j<5;j++){
      const v=j*.2,h=j%3===0?floor+(lip-floor)*.34:lip
      b.relief.quad(mark(v,floor),mark(v+.027,floor),mark(v+.027,h),mark(v,h),0x664739)
    }
    const ridge=point(i,lip+.038,r+.169),tip=point(0,peak+.038,0)
    b.relief.quad(ridge,point(i+.069,lip+.038,r+.169),tip,tip,zinc)
    for(const t of [.136,.418,.796]){
      const h=floor+(lip-floor)*t
      b.relief.quad(point(i,h-.042,r+.049),point(i+1,h-.042,r+.049),point(i+1,h,r+.049),point(i,h,r+.049),steel)
    }
  }
  for(const s of sides){
    box(-r-.36,(y+lip+.57)/2,s*.305,.067,lip+.57-y,.067,zinc)
    box(-r-.49,floor+.4,s*a,.062,1.12,.062,zinc)
    box(-a,floor+.37,s*a,.061,1.12,.061,steel)
    const rail=r+.49-a
    box(-a-rail/2,floor+.9,s*a,rail,.063,.062,zinc)
    for(const level of [floor+.85,lip-.53])box(-r-.17,level,s*.305,.4,.09,.088,steel)
    box(-r-.49,floor+.9,s*(a+.19)*.5,.068,.064,a-.26,zinc)
    box(-a,floor-.52,s*a,.31,.31,.3,rust)
    for(const v of sides)box(s*a,y+.105,v*a,.5,.21,.47,zinc)
  }
  for(let Y=y+.22;Y<lip+.32;Y+=.31)box(-r-.36,Y,0,.057,.053,.62,zinc)
  box(a+.24,(floor+y)/2,a*.5,.15,floor-y,.16,steel)
  box(a+.24,y+.43,a*.5,.23,.1,.22,rust)
  box(-r-.5,floor-.37,-a,.22,.23,.24,tar)
  f.box(x-r-.5,floor-.465,z-a,.235,.105,.26,0xffc580,b.lights)
}

// Condensers share two louvred sides. Fan blades, cages and isolation
// pads are confined to the near range, visible mostly from a flyover.
function unit(b,f,x,y,z,w,d,h,near){
  const box=(u,Y,v,W,H,D,c)=>f.box(x+u,y+Y,z+v,W,H,D,c,b.relief)
  if(!near){
    box(0,h*.5+.14,0,w,h,d,0x95999b)
    box(0,.15,0,w-.24,.33,d-.19,tar)
    box(0,h+.15,0,w+.11,.12,d+.1,steel)
    for(const side of sides)f.wall(b.relief,x,y+h*.52+.12,z+side*(d/2+.046),w-.23,h*.7,undefined,black)
    return
  }
  footing(b,f,x,y,z,w+1.14,d+1.5)
  for(const side of sides){
    for(let j=0;j<8;j++)f.wall(b.relief,x,y+h*(.21+j*.091)+.12,z+side*(d/2+.083),w-.24,h*.035,undefined,zinc)
    box(0,h*.5+.1,side*(d/2+.093),.077,h,.05,steel)
    box(side*(w/2+.034),h*.5+.12,0,.09,h*.76,d*.8,steel)
    for(let j=-4;j<=4;j++)box(side*(w/2+.104),h*.5+.12,j*d*.081,.066,h*.74,.037,zinc)
  }
  const n=w>d*1.26?2:1
  const R=Math.min(w/n,d)*.38,Y=y+h+.24
  for(let k=0;k<n;k++){
    const u=x+w*((k+.5)/n-.5)
    const p=(i,r,t=0)=>f.at(u+R*r*Math.cos(tau*i/16),Y+t,z+R*r*Math.sin(tau*i/16))
    const axis=f.at(u,Y,z)
    for(let i=0;i<16;i++){
      b.relief.quad(p(i,1),p(i+1,1),axis,axis,black)
      b.relief.quad(p(i,1),p(i+1,1),p(i+1,1,.11),p(i,1,.11),zinc)
      if(i%2===0)b.relief.quad(p(i,.1,.033),p(i+1,.22,.033),p(i+1.5,.89,.033),p(i+.48,.84,.033),steel)
    }
    for(let i=0;i<8;i++)b.relief.quad(p(i,1,.12),p(i+.11,1,.12),p(i+8,1,.12),p(i+8.11,1,.12),zinc)
    box(u-x,h+.369,0,R*.46,.089,R*.46,zinc)
  }
}

function access(b,f,x,y,z,w,d,h,near,seed){
  const edge=z-d/2
  if(!near){
    f.box(x,y+h*.5-.06,z,w,h+.12,d,seed%3?0x996757:0x7d8288,b.relief)
    f.box(x,y+h,z,w+.32,.21,d+.32,steel,b.relief)
    f.wall(b.relief,x,y+1.14,edge-.051,1.37,2.3,undefined,tar)
    f.box(x,y+2.49,edge-.21,1.74,.14,.57,steel,b.relief)
    return
  }
  footing(b,f,x,y,z,w+1.88,d+2.1)
  f.box(x,y+.086,edge-.34,1.68,.18,.72,0x9f9385,b.relief)
  f.wall(b.relief,x,y+1.08,edge-.088,1.13,2.13,undefined,0x526177)
  f.wall(b.relief,x-.41,y+1.08,edge-.115,.14,.06,undefined,0xddc797)
  for(let j=0;j<5;j++)f.wall(b.relief,x,y+.27+j*.065,edge-.117,.85,.033,undefined,tar)
  for(const sign of sides){
    f.box(x+sign*(w*.5-.14),y+h*.5,edge-.055,.19,h,.19,0x907967,b.relief)
    f.box(x+sign*(w*.5-.36),y+h+.34,z+.27,.18,.61,.16,zinc,b.relief)
  }
  f.box(x,y+2.42,edge-.31,.62,.083,.147,0xffd78f,b.lights)
  if(seed%3===0){
    const X=x-.34*w
    f.box(X,y+h+1.91,z-.37,.076,3.82,.075,zinc,b.relief)
    f.box(X,y+h+3.72,z-.37,1.87,.048,.052,zinc,b.relief)
    for(let j=-3;j<=3;j++)f.box(X+j*.29,y+h+3.78,z-.37,.035,.044,1.27-.116*j,zinc,b.relief)
  }
}

function flues(b,f,x,y,z,h,near){
  const box=(u,Y,v,w,H,d,c)=>f.box(x+u,y+Y,z+v,w,H,d,c,b.relief)
  if(!near){
    box(0,h/2-.06,0,1.48,h+.12,.74,0x974d3d)
    box(0,h,0,1.63,.21,.91,0xb19e89)
    box(0,.18,0,1.79,.43,1,steel)
    for(let j=-1;j<=1;j++)box(j*.43,h+.32,0,.33,.5,.33,0xa7644c)
    return
  }
  footing(b,f,x,y,z,2.54,2.21)
  box(0,h-.24,0,1.53,.106,.8,0xb1674c)
  for(let j=-1;j<=1;j++){
    box(j*.43,h+.55,0,.381,.12,.38,0xb57660)
    f.strip(b.relief,x+j*.43,z,.257,.26,y+h+.635,black)
  }
  for(const side of sides){
    for(let k=.49;k<h-.41;k+=.218)f.wall(b.relief,x,y+k,z+side*.401,1.48,.027,undefined,0xc59377)
  }
}

export function roofWorks(b,f,lot,pass){
  const {width:w,depth:d,seed,height:h,profile,roof}=lot
  if(!b.ultra||!b.fabric||lot.inner||lot.crown||profile?.group==='office'||
    lot.style==='country'||(lot.docks&&seed%3)||w<7.5||d<7.5)return
  const y=h+(profile ? .26 : 0)+.065
  if(roof===1)cistern(b,f,lot,y,pass)
  if(pass==='shell')return
  const near=pass==='street'
  if(!near){
    f.strip(b.relief,0,0,w-.13,d-.13,y,0x4b4d55)
    const coping=seed%3===0?0x8b8275:0x68727d
    for(const dir of sides){
      f.box(dir*(w/2-.16),y+.11,0,.28,.44,d-.1,coping,b.relief)
      f.box(0,y+.11,dir*(d/2-.16),w-.6,.44,.28,coping,b.relief)
    }
  }else{
    for(let x=1.41-w/2;x<w/2-.47;x+=1.35)f.strip(b.relief,x,0,.043,d-.64,y+.024,0x34373f)
    for(const dir of sides)f.strip(b.relief,dir*(w/2-.18),0,.36,d,y+.37,zinc)
    for(const dir of sides)f.strip(b.relief,0,dir*(d/2-.18),w-.73,.36,y+.37,zinc)
  }
  const size=Math.min(w*.33,4.35),long=Math.min(d*.41,3.17)
  if(roof===0||roof===2){
    for(const dir of sides)unit(b,f,dir*w*.239,y,d*(roof===0?-.15:.19),size,long,roof===0?1.21:1.91,near)
    if(!near){
      const sign=roof===0?-1:1
      f.box(0,y+.44,sign*d*.15,w*.48,.61,.84,zinc,b.relief)
      f.box(0,y+.31,sign*d*.012,.72,.68,d*.28,steel,b.relief)
    }
  }
  if(roof===3)access(b,f,0,y,-.114*d,size,long,3.14,near,seed)
  if(roof===4)for(const dir of sides)flues(b,f,w*.33*dir,y,-d*.11,2.19+(seed%3)*.65,near)
  // On wide roofs leave the stair bulkhead and the mechanical plant
  // on opposite sides of an open service aisle.
  if(w>12&&d>13){
    const sign=seed&2?1:-1
    if(roof===1||roof===4)access(b,f,sign*w*.19,y,d*.252,size,long,2.85,near,seed)
    else unit(b,f,-sign*w*.21,y,(roof===2?-.245:.26)*d,3.26,2.26,1.24,near)
  }
}
