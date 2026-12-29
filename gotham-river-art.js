import {gotham,clip} from './gotham-layout.js'
import {tideHeight} from './gotham-bay.js'
import {riverLevel} from './gotham-river.js'
import {streetlamp} from './gotham-lamps.js'
import {windowPanel,shop} from './gotham-art.js'
import {cable} from './city-route-art.js'
import {randomSequence} from './scenery.js'

const {river}=gotham
const stone=0x697686,steel=0x4d6074,iron=0x222e3c
const white=0xf9dfbc,gold=0xffb45e,ice=0x96daff
const sides=[-1,1]

// Extend asphalt in small tiles, so the street culler never has to submit
// the entire east bank for a rear mirror or a distant glimpse of a bridge.
function streets(b){
  const p=b.frame(0,0,1,0)
  function road(l,r,a,d){
    for(let x=l;x<r;x+=48)for(let z=a;z<d;z+=48){
      const u=Math.min(r,x+48),v=Math.min(d,z+48)
      p.strip(b.road,(u+x)/2,-(v+z)/2,u-x,v-z,0,0xffffff,[x/14,-v/14,u/14,-z/14])
    }
  }
  for(const {l,r,a,b:end} of river.banks){
    road(l+2.4,r,a,end)
    p.box((l+r)/2,-3.05,-(a+end)/2,r-l,5.94,end-a,iron,b.foundation)
  }
  road(river.north.r,1823,river.north.a,-917)
  p.box(1707,-3.05,1005,232,5.94,176,iron,b.foundation)
  road(1441,1459,river.north.b,river.south.a)
  p.box(1450,-3.05,0,18,5.94,river.south.a-river.north.b,stone,b.foundation)
  for(const {a} of river.bridges)road(river.west-2.4,river.east+2.4,a.z-8.6,a.z+8.6)
  for(const {x,z,spec} of river.walls){
    const {width:w,length:d}=spec
    p.box(x,.48,-z,w,1.02,d,stone,b.metal)
    p.box(x,1.03,-z,w+.04,.08,d+.04,steel,b.metal)
  }
}

// Each parcel has a continuous street wall, shops, a roofline and the
// occasional recessed tower. Use the same metre-scaled glass as Midtown.
function apartment(b,x,z,w,d,h,random,max,front,end){
  const tower=h>65,kind=Math.floor(random()*8)
  const accent=[0xafa79f,0xc1a68f,0x9baebc,0xc4c7c3,0x999ca3][kind%5]
  const tint=kind%2?gold:ice,base=tower?19.4:h
  const top=b.frame(x,z,1,0)
  b.solids.addBox(x,z,w,d,h)
  for(const k of sides){
    for(const [p,len,street] of [
      [b.frame(x,z+k*d/2,k,0),w,k===front],
      [b.frame(x+k*w/2,z,0,-k),d,k===end]
    ]){
      const {box,wall}=p
      // Keep the silhouette and windows above the neighbours, without
      // building hidden awnings and balconies inside a shared wall.
      const bays=street?Math.max(1,Math.round(len/15)):0
      for(let i=0;i<bays;i++){
        const u=len*((i+.5)/bays-.5)
        wall(b.city,u,2.72,0,len/bays,5.44,shop((kind+i)%8),0xffffff,.93)
      }
      const foot=street?5.4:0,seed=Math.round(x*91+z*17+len*11)+k
      wall(b.city,0,(base+foot)/2,0,len,base-foot,windowPanel(kind,len/23,(base-foot)/24,seed),accent)
      if(street)box(0,5.45,-.32,len+.08,.42,.86,steel)
      if(tower){
        wall(b.city,0,(base+h)/2,2,len-4,h-base,windowPanel((kind+2)%8,(len-4)/24,(h-base)/26,seed+7),0xbecbdb)
        box(0,h-1,1.9,len-3.8,.34,.49,tint,b.lights)
      }
      if(!max||!street)continue
      box(0,3.66,-1.02,Math.min(len-1,8.6),.34,2.1,kind%2?0x653139:0x215451,b.relief)
      box(0,3.46,-2.02,Math.min(len-1,8.4),.07,.09,white,b.lights)
      if(len>23)for(const side of sides){
        box(side*(len/2-.26),base/2,-.18,.46,base,.49,stone,b.relief)
      }
      // Projecting terraces only on selected frontages. Thin horizontal
      // bands and a contrasting balustrade keep their silhouette in profile.
      if(kind%3===0&&len>17)for(let y=8;y<Math.min(29,base-2);y+=3.55){
        box(0,y,-.63,len*.52,.21,1.46,stone,b.relief)
        wall(b.relief,0,y+.57,-1.37,len*.52,1,undefined,0x405367)
        box(0,y+1.09,-1.36,len*.52,.07,.1,steel,b.relief)
      }
    }
  }
  top.box(0,base,0,w+.26,.64,d+.26,steel)
  if(tower)top.box(0,h,0,w-3.6,.73,d-3.6,iron)
  top.box(0,h+1.7,0,w*.48,3.4,d*.42,iron)
  if(tower)top.box(0,h+4,0,.31,1.2,.31,0xff422e,b.lights)
}

function residential(b,max){
  const random=randomSequence(62871)
  for(const {l,r,a,b:end} of river.lots){
    const w=r-l,d=end-a,x=(l+r)/2,z=(a+end)/2
    const p=b.frame(x,z,1,0)
    p.box(0,.07,0,w,.16,d,0xc7cbd2,b.walk)
    // Two rows of walk-ups with side entrances around an inner court.
    const n=Math.max(2,Math.round((w-10)/34)),span=(w-10)/n
    const depth=Math.min(32,d/2-6)
    for(const k of sides){
      for(let i=0;i<n;i++){
        const cx=l+5+span*(i+.5),cz=z+k*((d-depth)/2-5)
        const height=9+3.55*Math.floor(4+random()**2*23)
        apartment(b,cx,cz,span-.42,depth,height,random,max,k,i===0?-1:i===n-1?1:0)
      }
      // End buildings face the river and the avenues on deep blocks.
      if(d>108)apartment(b,x+k*(w/2-19),z,28,d-2*depth-12,
        27+Math.floor(random()*17)*3.55,random,max,0,k)
      for(const [frame,len] of [
        [b.frame(x,z+k*d/2,k,0),w],
        [b.frame(x+k*w/2,z,0,-k),d]
      ]){
        const count=Math.max(1,Math.floor(len/35)),step=len/count
        for(let j=0;j<count;j++){
          const u=step*(j+.5)-len/2
          streetlamp(b,frame,u,k>0)
          if(j%2===0)b.spill(frame.at(u,0,4),15,k<0?gold:ice,.6)
        }
      }
    }
  }
}

// Preserve the real corners along Broadway. Cut recesses into the
// sidewalk only at a ramp foot, until its asphalt rises above the curb.
function underpassWalks(b){
  const blocks=gotham.blocks.filter(block=>block.j===2).map(block=>block.curb)
  const cuts=gotham.bay.ramps.filter(r=>r.access).map(({access:{at,end}})=>({
    x:end.x,z:end.z,dir:Math.sign(end.x-at.x)
  })).sort((a,b)=>a.z-b.z)
  for(const ring of [...blocks,...river.aprons]){
    const xs=ring.map(p=>p[0]),l=Math.min(...xs),r=Math.max(...xs)
    const parts=[ring]
    for(const {x,z,dir} of cuts){
      if(x!==(dir>0?l:r))continue
      const mid=parts.pop()
      // Each side has matching cuts on both carriageways. Split into
      // bands from north to south without a seam across the road.
      const low=z-river.mouth,high=z+river.mouth
      const before=clip(mid,{x,z:low,dx:-1,dz:0},0)
      const rest=clip(mid,{x,z:low,dx:1,dz:0},0)
      const gap=clip(rest,{x,z:high,dx:-1,dz:0},0)
      const back=clip(gap,{x:x+dir*22,z,dx:0,dz:-dir},0)
      parts.push(before,back,clip(rest,{x,z:high,dx:1,dz:0},0))
    }
    for(const part of parts){
      const points=part.map(([x,z])=>[x,.15,z])
      for(let i=2;i<points.length;i++)b.walk.quad(points[0],points[i-1],points[i],points[i],0xb1bac3)
      for(const [i,a] of points.entries()){
        const c=points[(i+1)%points.length]
        b.walk.quad(a,c,[c[0],0,c[2]],[a[0],0,a[2]],0x718397)
      }
    }
  }
}

// Ground-floor service arches occupy the strip beneath the viaduct.
// The avenues, Broadway and the ramp feet all pass between the arches.
function viaduct(b,max){
  underpassWalks(b)
  const z=river.centre
  const roads=gotham.nodes.filter(n=>Math.abs(n.z-z)<44&&n.z<z)
  for(const {x} of roads){
    const p=b.frame(x,z,1,0)
    for(const k of sides){
      p.box(k*4.9,10.85,0,.45,.26,24,iron,b.metal)
      for(const d of [-9,0,9]){
        p.box(k*4.9,10.68,d,.38,.09,3.86,white,b.lights)
        b.spill(p.at(k*4.9,0,d),13,white,.65)
      }
    }
  }
  for(const [l,r] of [[-536,-298],[-262,-207],[-120,-17],[17,261],
    [295,578],[610,736],[1096,1320],[1352,1558]]){
    const n=Math.round((r-l)/26),w=(r-l)/n
    for(let j=0;j<n;j++){
      const x=l+(j+.5)*w,p=b.frame(x,z,1,0)
      // Leave access to the underside on footpath-width setbacks.
      b.solids.addBox(x,z,w,18,9.6)
      p.box(0,4.74,0,w,9.48,18,iron,b.foundation)
      p.box(0,10.38,0,w,1.8,25,steel,b.metal)
      for(const k of sides){
        const face=b.frame(x,z+k*9,k,0)
        face.wall(b.city,0,2.66,-.06,w-.86,5.32,shop(5),0xd1c8c2,.74)
        face.box(0,5.58,-.28,w,.43,.73,stone,b.metal)
        face.box(w*.5,4.65,-.33,1.2,9.3,1.02,steel,b.metal)
        if(max){
          face.box(0,6.04,-.23,w*.69,.12,.26,ice,b.lights)
          b.spill(face.at(0,0,-1.33),12,ice,.43)
        }
      }
    }
  }
}

// Continuous low quay at street height. The water plane has the same
// elevation as the splash trigger and falls away at the two harbour mouths.
function channel(b,max){
  const {west,east}=river
  const surface=b.channel??b.water
  const water=(z,y)=>[[west,y,z],[east,y,z]]
  for(const [a,h,c,t] of [[-1270,tideHeight,-1093,riverLevel],[-1093,riverLevel,883,riverLevel],[883,riverLevel,1040,tideHeight]]){
    const [l,r]=water(a,h),[u,v]=water(c,t)
    surface.quad(l,u,v,r,0x122a42)
  }
  for(const {x,a,b:end,side,solid} of river.shore){
    const len=end-a,p=b.frame(x,(a+end)/2,0,side)
    p.box(0,.055,-1.2,len,.19,2.4,0x97a7b0,b.walk)
    p.box(0,-2.95,0,len,5.93,.31,steel,b.foundation)
    const pieces=Math.ceil(len/2.7)
    for(let i=0;i<pieces;i++){
      const u=len*((i+.5)/pieces-.5)*side
      p.strip(b.paint,u,-.23,len/pieces,.44,.16,i%2?0xffc34d:0x263345)
      if(i%4===0){
        p.box(u,-.64,.21,.4,1.57,.42,iron,b.metal)
        p.box(u,.27,-.18,.27,.24,.21,white,b.lights)
      }
    }
    if(solid){
      const mid=side*(solid.l+solid.r-a-end)/2,width=solid.r-solid.l
      for(let i=0;i<3;i++)p.box(mid,1.17+i*.18,0,width,.07,.1,steel,b.metal)
      for(let i=-width/2;i<=width/2;i+=3)p.box(mid+i,1.22,0,.076,.75,.11,steel,b.metal)
    }
    const lamps=Math.floor(len/28)
    for(let i=0;i<lamps;i++){
      const u=((i+.5)/lamps-.5)*len
      const [, ,z]=p.at(u,0,0)
      if(Math.abs(z-river.centre)<36)continue
      streetlamp(b,b.frame(x-side*2.4,z,0,side),0,i%2===0)
      b.spill(p.at(u,0,1),14,i%2?gold:ice,.84)
      if(max){
        p.box(u,-.37,.29,4,.12,.2,i%2?gold:ice,b.lights)
        b.halo(p.at(u,-.37,.44),3.6,i%2?gold:ice,.55)
      }
    }
  }
}

// Alternating bowstring and girder spans keep the long view open from
// the embankment. Hangers and piers sit behind the collision rail.
function bridge(b,{a},index,max){
  const mid=(river.west+river.east)/2,length=river.east-river.west
  const p=b.frame(mid,a.z,1,0),tint=index%2?gold:ice
  p.box(0,-.83,0,length,1.64,17.6,iron,b.foundation)
  for(const k of sides){
    p.box(0,-.37,k*8.8,length,.71,.57,steel,b.metal)
    p.box(0,.87,k*8.86,length,.095,.13,tint,b.lights)
    for(let j=-4;j<=4;j++){
      const x=j*33
      p.box(x,3.2,k*8.49,.16,6.45,.16,steel,b.metal)
      p.box(x,6.39,k*7.64,.27,.19,2,steel,b.metal)
      p.box(x,6.22,k*6.88,.47,.1,.76,tint,b.lights)
      b.spill(p.at(x,0,k*5),19,tint,.96)
      b.halo(p.at(x,6.17,k*6.88),4,tint,.63)
    }
    if(index%2===0){
      const q=j=>p.at(6*j,1.2+22*(1-(j/14)**2),k*9.21)
      for(let j=-14;j<14;j++){
        cable(b.metal,q(j),q(j+1),.88,steel)
        if(j%2===0)cable(b.metal,p.at(6*j,0,k*9.21),q(j),.135,stone)
        if(max)b.halo(q(j),2.2,tint,.45)
        p.box(j*6,q(j)[1]+.39,k*9.21,.44,.18,.51,tint,b.lights)
      }
    }
  }
  for(const x of [-128,-84,84,128]){
    p.box(x,-3,0,4.5,4.1,17.64,stone,b.foundation)
    p.box(x,-.74,0,5.9,1.26,19,steel,b.metal)
    for(const k of sides)b.spill(p.at(x,0,k*10),14,tint,.87)
  }
}

// Working landing stages below the road, with a moored harbour launch.
function landing(b,x,z,side){
  const p=b.frame(x,z,0,side)
  p.box(0,-1.1,4,54,.75,8,stone,b.metal)
  for(let j=-24;j<=24;j+=6){
    p.box(j,-1.29,8.12,.34,2.15,.58,iron,b.metal)
    p.box(j,-.16,8.12,.37,.19,.62,white,b.lights)
    b.spill(p.at(j,0,9),9,gold,.55)
  }
  p.box(0,-1.48,12,24,1.82,5.5,0x293851,b.metal)
  p.box(0,-.49,12,24.3,.19,5.57,white,b.metal)
  p.box(-1,.78,12,18,2.5,5,0x977752,b.metal)
  for(const k of sides)for(let j=-4;j<=3;j++){
    p.box(j*2+.2,1.07,12+k*2.52,1.71,1.29,.07,white,b.lights)
  }
  p.box(-1,2.11,12,18.7,.24,5.4,steel,b.metal)
  p.box(4,3.04,12,5.24,1.67,3.6,stone,b.metal)
  p.box(4,4.77,12,.18,2.03,.18,iron,b.metal)
  p.box(4,5.86,12,.26,.27,.26,0xfe4839,b.lights)
  b.halo(p.at(4,5.86,12),4,0xff4d28,.83)
}

export function riverDistricts(b,max){
  streets(b)
  residential(b,max)
  viaduct(b,max)
  channel(b,max)
  river.bridges.forEach((span,i)=>bridge(b,span,i,max))
  for(const {x,z,side} of river.landings)landing(b,x,z,side)
}
