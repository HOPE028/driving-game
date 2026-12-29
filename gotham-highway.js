import {tideHeight} from './gotham-bay.js'
import {gotham} from './gotham-layout.js'
import {tunnelStart,tunnelEnd} from './gotham-expressway.js'
import {panel,windowPanel,storefront,streetSign} from './gotham-art.js'
import {cable} from './city-route-art.js'
import {randomSequence} from './scenery.js'

const deck=gotham.highway,sides=[-1,1],stone=0x424f64,iron=0x273143
const gold=0xffb545,white=0xe3e0d1,blue=0x78baff

// Masonry pylons, stepped lanterns and a pointed rib over each carriageway.
function narrows(b,max){
  const p=b.frame(0,-1430,0,1)
  const block=(u,y,d,w,h,l,color)=>p.box(u,y,d,w,h,l,color,b.metal)
  for(const d of [632,1352]){
    block(0,5,d,49,21,21,iron)
    block(0,18,d,41,8,16,stone)
    block(0,23,d,39,2,15,iron)
    for(const k of sides){
      const x=15.8*k
      block(x,70,d,9.7,112,12.2,stone)
      for(const dir of sides){
        for(const y of [40,82,113])block(x,y,d,10.5,1.84,13,iron)
        for(const u of [-3.6,0,3.6]){
          block(x+u,74,d+6*dir,1.51,101,1.15,iron)
          block(x+u,78,d+6.68*dir,.23,90,.2,blue)
        }
      }
      for(let step=0;step<4;step++){
        block(x,125+step*4,d,11-step*2,4,13-step*2,stone)
        block(x,126+step*4,d,11.4-step*2,.6,13.4-step*2,0xffc884)
      }
      block(x,144,d,.64,15,.64,iron)
      p.box(x,151,d,.63,1.1,.63,0xff3523,b.lights)
      b.halo(p.at(x,151,d),9,0xff6343,1.16)
    }
    for(const y of [45,85]){
      for(const k of sides){
        // Extrude two continuous pointed ribs. The inner curve also
        // supplies the soffit seen by a driver passing under the tower.
        const point=(t,s,depth)=>p.at(k*(11*(1-t*t)+s),y+24*t,depth+d)
        for(let i=0;i<20;i++){
          const u=i/20,v=(i+1)/20
          b.metal.quad(point(u,0,-6),point(v,0,-6),point(v,0,6),point(u,0,6),iron)
          for(const side of sides){
            const at=(t,r)=>point(t,r,6.01*side)
            const edge=t=>p.at(11.6*k,y+24*t,d+6.01*side)
            b.metal.quad(at(u,0),edge(u),edge(v),at(v,0),stone)
            if(max){
              const q=(t,w)=>point(t,w,6.19*side)
              b.metal.quad(q(u,-.12),q(u,1.05),q(v,1.05),q(v,-.12),0x8491a5)
              b.lights.quad(q(u,-.21),q(u,-.12),q(v,-.12),q(v,-.21),blue)
            }
          }
        }
      }
      block(0,y+26,d,26,6,11.7,stone)
      block(0,y+29,d,31,1,13,ivory)
      block(0,y+32,d,27,6,10,iron)
      for(const dir of sides){
        for(let j=-5;j<=5;j++){
          block(j*1.88,y+32,d+dir*5.1,1.08,4.58,.27,0x9fbfff)
        }
      }
    }
  }
  for(const k of sides){
    const point=(s,y)=>p.at(k*13.9,y,s)
    for(const [a,d,n] of [[425,632,25],[632,1352,85],[1352,1560,25]]){
      const height=t=>a===632?36+88*(t*2-1)**2:28+96*(a===425?t:1-t)**1.55
      for(let i=0;i<n;i++){
        const along=a+(d-a)*i/n,y=height(i/n)
        const A=point(along,y),B=point(a+(d-a)*(i+1)/n,height((i+1)/n))
        cable(b.metal,A,B,.9,stone)
        cable(b.metal,point(along,27),A,.21,stone)
        cable(b.lights,point(along,y+1),[B[0],B[1]+1,B[2]],.19,ivory)
        p.box(k*13.9,y+1.1,along,.44,.46,.44,ivory,b.lights)
        b.halo(point(along,y+1.1),3.6,0xffd089,.7)
      }
    }
    block(k*12,26,991,5.2,1.75,1140,iron)
    block(k*12,27.04,991,5.2,.26,1140,stone)
  }
}
const ivory=0xffcf86

// The west end carries the city streets overhead. On the river side a
// pair of ventilator towers and a lit quay frame the tunnel mouth.
function wharf(b,max){
  const p=b.frame(tunnelEnd,deck.east.z,0,-1)
  const {box,wall,at}=p
  box(0,11,109,37,2.7,209,stone,b.metal)
  // Keep the tunnel wings clear of the new 51st Street crossing.
  const bays=2,outer=33+bays*12,center=(outer+14.5)/2,width=outer-14.5
  for(const k of sides){
    const u=k*21.5
    box(k*center,3.8,64,width,8,128,stone,b.metal)
    box(k*center,7.93,64,width,.37,129,iron,b.metal)
    box(k*center,8.13,64,width,.16,129,ivory,b.metal)
    box(u,10.95,9,12,22,22,0x3d4b65,b.metal)
    box(u,16.08,-2.11,9,9,.24,iron,b.metal)
    for(let j=-3;j<=3;j++){
      wall(b.props,u+j*1.2,16,-2.25,.62,7.84,undefined,0x7a9fb2)
      wall(b.lights,u+j*1.2,16,-2.27,.16,7.72,undefined,0xffcd87)
    }
    for(let i=0;i<3;i++){
      box(u,22+i*1.9,9,13-i*3,2,23-i*4,stone,b.metal)
      box(u,22.78+i*1.9,9,13.3-i*3,.17,23.3-i*4,ivory,b.lights)
    }
    for(let j=0;j<bays;j++){
      const x=k*(33+j*12)
      box(x,3.8,-.62,2,8.49,1.51,0x586277,b.metal)
      wall(b.city,x+6*k,4,-.03,9.6,5.57,panel(15,.5),0xafa894)
      if(max){
        box(x,8.82,-.3,.14,1.41,.14,iron,b.metal)
        box(x+6*k,9.41,-.3,12,.065,.09,stone,b.metal)
      }
      box(x,5.86,-1.58,.74,.49,.54,0xffc578,b.lights)
      b.halo(at(x,5.82,-1.93),6,0xffad67,.95)
    }
    // Recessed stone wings carry the approach out above the water.
    for(let j=0;j<bays;j++){
      const x=(33+j*12)*k
      b.spill(at(x,0,-43),19,ivory,.74)
    }
    const run=6
    for(let i=0;i<run;i++){
      const x=(i*7+14.5)*k,d=-2.1-(run-i)*6
      box(x,-2.9,d/2,7.1,6.14,-d,stone,b.metal)
      box(x,.3,d/2,7.15,.26,-d,0x9ba6b5,b.metal)
      box(x,.79,d+.6,.44,.97,.46,iron,b.metal)
      box(x,1.32,d+.6,.34,.26,.34,blue,b.lights)
      b.halo(at(x,1.32,d+.6),3,blue,.82)
    }
  }
}

// Lane-use signals face both ways. Only the two lanes on the driver's
// right carry green arrows. The centre barrier starts before the portal.
function laneLights(b,p){
  const y=6.88
  p.box(0,y+.76,0,19.7,.31,.37,iron,b.metal)
  for(const k of sides)for(const lane of [2,6]){
    const u=k*lane
    p.box(u,y,0,1.48,1.44,.36,0x101923,b.metal)
    const ink=k>0?0x48ffa7:0xff382b
    for(const side of sides){
      const q=(x,h)=>p.at(u+side*x,y+h,-.19)
      const a=k>0?-.42:-.43,c=k>0?.04:.46
      const l=k>0?0:-.41
      b.lights.quad(q(l,a-.12),q(.49,c-.12),q(.49,c+.11),q(l,a+.11),ink)
    }
    if(k>0)p.wall(b.lights,u,y+.12,-.21,.19,.81,undefined,ink)
    b.halo(p.at(u,y,-.29),2.76,ink,.47)
  }
}

function tunnel(b,max){
  wharf(b,max)
  const p=b.frame(0,deck.east.z,0,1)
  const x=tunnelStart,n=20,step=(tunnelEnd-x)/n
  const rib=(u,y,d,w,h,l,color)=>p.box(u,y,d,w,h,l,color,b.metal)
  for(const v of [x,x+n*step]){
    rib(0,10.8,v,32,4.6,4,stone)
    rib(0,13.24,v,33,.37,4,ivory)
    for(const k of sides)rib(k*13.4,5.43,v,6.44,11.27,5.31,stone)
    for(const k of sides){
      const face=b.frame(v+k*2.03,deck.east.z,0,-k)
      face.wall(b.city,0,10.86,0,13.3,2.91,streetSign(26),0xffffff,1.47)
      for(const side of sides){
        face.box(side*13.4,5.7,-.8,3,11.7,.6,iron,b.metal)
        for(let j=-1;j<=1;j++){
          face.wall(b.lights,side*13.4+j*.71,6.11,-1.14,.23,9.87,undefined,ivory)
        }
        face.box(side*9.34,12,-.24,4,.13,.73,white,b.lights)
        b.halo(face.at(side*9.34,11.88,-.59),5.2,ivory,.84)
        b.spill(face.at(side*10.9,0,-2),12,ivory,.87)
      }
    }
  }
  for(let i=0;i<n;i++){
    const d=x+(i+.5)*step
    if(i%6===0)for(const k of sides)laneLights(b,b.frame(d+k*.22,deck.east.z,0,-k))
    rib(0,9,d,22,1.1,step,iron)
    rib(0,8.19,d,21,.5,.22,stone)
    for(const k of sides){
      const x=k*10.3
      rib(x,4.4,d,.71,8.8,step,0x746e61)
      rib(x*.953,4.4,d,.31,8.8,.48,0x4a4646)
      rib(x*.967,3,d,.17,.2,step,gold)
      if(max){
        for(const h of [4.5,6.6,7.2])rib(x*.951,h,d,.21,.12,step,iron)
        if(i%4===1){
          rib(x*.95,2.57,d+3.4,.33,3.31,2.4,iron)
          rib(x*.93,2.64,d+3.4,.13,3.14,1.96,0x954438)
          p.box(x*.924,4.44,d+3.4,.17,.45,1.67,0x72ffab,b.lights)
          b.halo(p.at(x*.903,4.46,d+3.4),3,0x68ffab,.57)
        }
      }
      rib(k*7.75,8.1,d,.93,.7,step,0x1c2834)
      p.box(k*7.75,7.68,d,.64,.21,step-.36,0xffedb8,b.lights)
      b.halo(p.at(k*7.75,7.52,d),6,0xffb056,.69)
      b.spill(p.at(k*6,0,d),14,0xffad50,.94)
    }
  }
}

// Continue the same floor spacing past setbacks, so that a service
// floor or a narrower penthouse never stretches the lit windows.
function riverTower(b,x,z,width,top,kind,seed,max){
  const count=Math.round((top+.6)/3.42),pitch=(top+.6)/count
  const plan=(seed>>>5)%5,stepped=count>22&&plan!==0
  const shoulder=stepped?count-6-(seed>>>11)%6:count
  const tint=[0xb3bcce,0xa6b2b9,0xc9bfb2,0x9daacc,0x9ebbbd][plan]
  const columns=kind===6?4:8
  let start=0,w=width,u=x
  function tier(end,scale){
    w=width*scale
    if(plan===3)u=x+(width-w)*.38
    const height=(end-start)*pitch,y=-.6+start*pitch+height/2
    const bays=Math.round(w/(kind===6?5.65:3.15))
    const f=b.frame(u,z,1,0),side=b.frame(u,z,0,1)
    for(const k of sides){
      const face=key=>windowPanel(kind,bays/columns,(end-start)/8,seed+key+start*831)
      f.wall(b.city,0,y,k*w/2,w,height,face(k),tint,.81)
      side.wall(b.city,0,y,k*w/2,w,height,face(k*5),tint)
      if(max&&plan===2)for(const a of sides){
        f.box(k*(w/2-.31),y,a*(w/2-.31),1.1,height,1.1,0x685e59,b.metal)
      }
    }
    f.box(0,y+height/2,0,w+.68,.8,w+.68,stone,b.metal)
    start=end
  }
  tier(shoulder,1)
  if(stepped){
    if(plan===2||plan===4)tier(count-3,.82)
    tier(count,plan===2||plan===4?.62:.77)
  }
  if(top<79)return
  const roof=b.frame(u,z,1,0),size=w*(.48+.06*(kind%5)),rise=4.5+kind*.85
  roof.box(0,top+rise/2,0,size,rise,size,iron,b.metal)
  if(plan%2===0)roof.box(0,top+rise,0,size+.18,.41,size+.18,iColor(kind),b.lights)
  if(kind%2){
    roof.box(0,top+rise+7,0,.51,14,.51,iron,b.metal)
    roof.box(0,top+rise+14,0,.76,.61,.76,0xff4335,b.lights)
  }
}

// A masonry podium at the foot of the high-rise or a separate loft
// building on the promenade. The same grid meets the return walls.
function quayside(b,x,z,w,d,stories,seed){
  const style=[0,1,2,6,7][seed%5],height=3.67+stories*3.42
  const columns=style===6?4:8
  const tint=[0xcfc0ac,0xd5b6ae,0x91a5b2,0x98908a][seed%4]
  for(const k of sides)for(const [dx,dz,width,depth] of [[k,0,w,d],[0,k,d,w]]){
    const f=b.frame(x,z,dx,dz),v=-depth/2
    const address=seed+dx*5+dz
    const bays=Math.round(width/(style===6?5.2:3.2))
    const skin=windowPanel(style,bays/columns,stories/8,address)
    f.wall(b.city,0,(height+3.67)/2,v,width,height-3.67,skin,tint)
    const n=Math.max(1,Math.round(width/12))
    for(let j=0;j<n;j++){
      const bay=width/n,u=bay*(j+.5)-width/2
      const use=(address+3*j)&7
      if(use===0)f.wall(b.city,u,1.52,v,bay+.01,4.4,panel(15,.5,1),0xfff0df,.27)
      else storefront(b,f,u,1.52,v,bay+.01,4.4,use,0xfff0df,.8)
    }
    f.wall(b.metal,0,3.68,v-.1,width,.47,undefined,stone)
    b.spill(f.at(0,1,v-2),width*.5,address%3?0xffbe70:0x97c6ee,.4)
  }
  const p=b.frame(x,z,1,0)
  p.box(0,height,0,w+.57,.64,d+.57,0x74695c,b.metal)
}

// Lower East River silhouettes continue behind the bridge. Leave both
// shorelines open from the driving deck, with lights mirrored below.
function waterfront(b,max,clear){
  const random=randomSequence(4193)
  const ground=b.frame(0,0,1,0)
  ground.strip(b.water,350,-80,9600,7300,tideHeight,0x101d31)
  // Seat the source buildings on land. Keep the foundation just below
  // the asphalt so the expressway can rise cleanly out of the park.
  const bank=gotham.river.west
  ground.box((bank-850)/2,-3.04,28,bank+850,5.92,1710,0x172338,b.foundation)
  const banks=[
    [0,-1015,1,0,725],[2630,-1600,0,1,2380],
    [2000,-1700,-1,0,2210],[-291,-1350,0,1,641]
  ]
  for(const [x,z,dx,dz,length] of banks){
    const p=b.frame(x,z,dx,dz)
    // Give the silhouettes continuous masonry quays down to the tide.
    p.box(length/2,-3.19,60,length+12,5.11,176,0x334457,b.foundation)
    p.strip(b.props,length/2,53.5,length+11,160,-.59,0x575852)
    p.strip(b.props,length/2,140,length+11,13,-.54,0x93928c)
    p.box(length/2,-.49,133.5,length+11,.28,.58,stone,b.metal)
    p.box(length/2,-.55,147.7,length+12,.52,1.4,stone,b.foundation)
    for(let u=7;u<length;u+=26){
      const [a,,c]=p.at(u,0,145.8)
      if(!clear(a,c,1.3,3.7))continue
      const lamp=(Math.floor(u/116)+dx)%3?0xffcb83:0xa7d3ff
      p.box(u,1.14,145.8,.32,3.54,.32,iron,b.metal)
      p.box(u,3.05,145.8,.96,.53,.96,lamp,b.lights)
      if(max)p.box(u,-3.07,148,.89,5.33,1.21,0x4d5357,b.foundation)
      b.spill(p.at(u,1,145.8),11.4,lamp,.79)
    }
    p.box(length/2,-.55,-27.9,length+12,.49,1.5,stone,b.foundation)
    for(let s=42;s<length;s+=45){
      const w=23+random()*19,h=35+random()**2*219
      const d=Math.min(random()*124,131.5-w/2)
      const [cx,,cz]=p.at(s,0,d)
      if(cx<1780&&cx> -240&&cz< -1180&&cz> -1600||cx>1820&&cx<2170&&cz<110||
        Math.abs(cz)<140&&cx<2020||Math.abs(cx)<130&&cz> -1140)continue
      const kind=Math.floor(random()*8),seed=Math.round(cx*91+cz*17)
      riverTower(b,cx,cz,w,h-5,kind,seed,max)
      if(clear(cx,cz,(w+3)*.71,18))quayside(b,cx,cz,w+2,w+2,2+kind%3,seed>>>0)
      // Fill the opposite side of deep parcels without blocking the
      // lane beneath the elevated approaches or the piers at either end.
      const front=d<70?117:5,width=30+(kind*7)%12,depth=20+(kind*5)%9
      const [a,,c]=p.at(s,0,front),stories=2+((seed>>>4)%6)
      if(s+width/2<length&&clear(a,c,Math.hypot(width,depth)*.5+1,8+stories*3.42)){
        const span=dx?width:depth,run=dx?depth:width
        quayside(b,a,c,span,run,stories,(seed^0x351d)>>>0)
        if(max){
          const q=b.frame(a,c,1,0)
          q.box(0,5.6+stories*3.42,0,span*.48,3.79,run*.45,iron,b.metal)
        }
      }
      for(let j=0;j<7;j++){
        const u=s+(random()-.5)*w
        const tint=iColor(kind+j)
        p.box(u,-.23,-28.7,.6,.63,.41,tint,b.lights)
        b.spill(p.at(u,0,-28.7),23,tint,.77)
      }
    }
  }
}
const iColor=i=>i%3===0?0xffcc74:i%3===1?0x88add9:0xe46247
export function buildHighway(b,max,clear){
  narrows(b,max)
  tunnel(b,max)
  waterfront(b,max,clear)
}
