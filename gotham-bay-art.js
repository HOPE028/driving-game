import {gotham} from './gotham-layout.js'
import {castPanel} from './gotham-barriers.js'
import {inEastTunnel} from './gotham-expressway.js'
import {parapets,cable} from './city-route-art.js'
import {barrierJoints} from './city-barriers.js'
import {dividerFace} from './gotham-viaduct.js'
import {highwayLamp} from './gotham-lamps.js'
import {directions} from './gotham-signs.js'

const {bay,highway}=gotham
const {artery,bridges}=bay
// Both towers and their outermost cable anchors must sit beyond the
// point where The Knot's westbound connector pulls away from the deck.
const channelTowers=[4082,4350]
const sides=[-1,1],gold=0xffbc43,white=0xeeeada,ice=0xa4d7ff
const steel=0x596880,iron=0x263247,stone=0x647181
const edge=(p,w,h=0)=>[p.x+w*p.nx,p.y+h,p.z+w*p.nz]

// A shared footprint test for piers, trees and light standards. Include
// both edges of a diverging ramp, including the extra merging lane.
export function roadClearance(){
  const cells=new Map(),cell=(x,z)=>Math.floor(x/64)+Math.floor(z/64)*1024
  for(const road of [highway,...bay.roads]){
    for(const q of road.line){
      const r=road.halfAt?.(q.s,1)??road.width,l=road.halfAt?.(q.s,-1)??road.width
      const center=edge(q,(r-l)*.5)
      const entry={x:center[0],z:center[2],y:q.y,radius:(r+l)*.5,road}
      const id=cell(entry.x,entry.z)
      for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
        const key=id+i+j*1024
        if(!cells.has(key))cells.set(key,[])
        cells.get(key).push(entry)
      }
    }
  }
  return (x,z,r,top,except,bottom=-6)=>{
    const entries=cells.get(cell(x,z))
    if(entries)for(const p of entries){
      if(p.road===except||p.y>top+2||p.y<bottom-4)continue
      if((x-p.x)**2+(z-p.z)**2<(r+p.radius)**2+10)return false
    }
    return true
  }
}

// Tapers are a continuous part of the asphalt. A dotted line leads
// through an exit, while the edge stripe always follows the parapet.
function pavement(b,deck){
  const {line,width,length}=deck,slip=width===4
  const half=(a,k,c)=>deck.halfAt?.(a.s,k,c.s)??width
  for(let i=1;i<line.length;i++){
    const a=line[i-1],c=line[i]
    const strip=(batch,x,u,y,v,h,color,uv)=>
      batch.quad(edge(a,x,h),edge(a,u,h),edge(c,v,h),edge(c,y,h),color,uv)
    const l=-half(a,-1,c),r=half(a,1,c),m=-half(c,-1,a),n=half(c,1,a)
    strip(b.road,l,r,m,n,0,0xffffff,[0,a.s/15,width/8,c.s/15])
    strip(b.foundation,l,r,m,n,-1,iron)
    for(const k of sides){
      const x=k>0?r:l,y=k>0?n:m,datum=deck.baseWidth?.(a.s)??width
      const mark=(u,v,w,tint=white)=>strip(b.paint,u-w,u+w,v-w,v+w,.009,tint)
      b.metal.quad(edge(a,x),edge(c,y),edge(c,y,-1),edge(a,x,-1),stone)
      b.metal.quad(edge(a,x,-.82),edge(c,y,-.82),edge(c,y,-1.25),edge(a,x,-1.25),iron)
      if(deck.opening?.(a,c,k)){
        // The open quays and street-level ramp turns use a low curb.
        // Mirror its driving face on the left side of the ramp.
        const u=x-.47*k,v=y-.47*k,l=x+.24*k,r=y+.24*k
        strip(b.metal,u,l,v,r,.115,slip?stone:i%2?0x444c57:0xebbd59)
        b.metal.quad(edge(a,u,.115),edge(c,v,.115),edge(c,y-.53*k),edge(a,x-.53*k),stone)
        b.foundation.quad(edge(a,l,.115),edge(c,r,.115),edge(c,r,-6),edge(a,l,-6),iron)
      }
      if(!slip&&a.s<4||deck===artery&&length-a.s<4)continue
      const outer=slip?.8:1.28
      mark(x-k*outer,y-k*outer,.088,slip&&k<0?gold:white)
      if(!slip){
        if(deck===highway||deck===artery||deck===bridges[1]&&length-a.s>135){
          mark(k*.48,k*.48,.077,gold)
        }else if(length-a.s>125)mark(k*.153,k*.153,.069,gold)
        if(i%2&&length-a.s>120){
          for(let u=4;u<datum-2;u+=4)mark(k*u,k*u,.085)
        }
        if(Math.abs(x)>width+1.1&&i%2)mark(k*(width-1.28),k*(width-1.28),.155)
        const wear=Math.min(width-1.7,datum-1.1)
        strip(b.rubber,.62*k,wear*k,.62*k,wear*k,.003,white,[0,a.s/42,1,c.s/42])
      }else{
        if(k>0)strip(b.rubber,-2.57,2.57,-2.57,2.57,.003,white,[0,a.s/42,1,c.s/42])
        if(x>width+1&&i%2)mark(width-.8,width-.8,.122)
      }
    }
  }
}

function underpass(b,deck,clear,max){
  const {line,width,length}=deck
  const divided=width>=10
  let nextPost=50,nextLight=26
  for(const q of line){
    const {x,z,s,y}=q
    const p=b.frame(x,z,q.nx,q.nz)
    const suspended=deck===highway&&z< -1415&&x>460&&x<1520||
      deck===artery&&s>artery.crossLength+channelTowers[0]-60&&s<artery.crossLength+channelTowers[1]+60||
      deck===bridges[0]&&s>105&&s<474||
      deck===bridges[1]&&s>901&&s<1216
    if(s>=nextPost){
      nextPost+=54
      if(y>.1){
        p.box(0,y-1.38,0,width*1.91,.91,1.86,stone,b.foundation)
        const overStreet=z< -285&&z> -430&&gotham.river.streetBelow(x,z,6)||
          Math.abs(x-1450)<16&&Math.abs(z)<85
        if(!suspended&&!overStreet&&clear(x,z,width*.45+1,y,deck)){
          const w=width*.72
          p.box(0,(y-7.94)*.5,0,w,y+4.54,2.15,iron,b.foundation)
          p.box(0,y-2.25,0,w+1.64,1.1,2.27,stone,b.foundation)
          if(max)for(const k of sides){
            p.box(k*w*.47,(y-8)*.5,0,.39,y+4,2.37,stone,b.foundation)
          }
        }
        if(max)p.box(0,y-.022,0,width*2,.067,.092,iron,b.metal)
      }
    }
    if(s<nextLight)continue
    if(width===4){
      // Low inset lighting along slip roads. There is no shoulder
      // to carry a lamp standard on either side of these lanes.
      nextLight+=24
      if(s<18||s>length-18)continue
      const k=(Math.floor(s/24)%2)?1:-1
      const u=k*((deck.halfAt?.(s,k)??width)-.16)
      p.box(u,y+.69,0,.086,.16,1.35,ice,b.lights)
      b.halo(p.at(u,y+.69,0),2.65,ice,.58)
      b.spill(p.at(u*.69,y+.69,0),15,ice,.79)
      continue
    }
    nextLight+=divided?41:48
    if(inEastTunnel(x,z)||s<46||s>length-43)continue
    const tint=deck===highway?z< -1410||x>1870?0xc4e7ff:0xffbf79:
      deck===artery?s<artery.crossLength+2000||s>artery.crossLength+3680&&s<artery.crossLength+5100?0xb8e1ff:0xffc381:
      deck.level===2?0x96cfff:deck.level===3?0xffae66:0xffdfaa
    if(divided&&s>85&&length-s>85){
      if(clear(x,z,.4,y+12.5,deck,y))highwayLamp(b,p,0,y,0,tint)
    }else{
      const sign=deck===bridges[0]||deck===bridges[1]?sides:[-1]
      for(const k of sign){
        const u=(deck.halfAt?.(s,k)??width)*k
        const [a,,c]=p.at(u,0,0)
        if(clear(a,c,1,y+10,deck,y))highwayLamp(b,p,u,y,-k,tint)
      }
    }
  }
}

// Steel through arches on the discontinued spans. Each arch follows
// the curved deck in plan, with a tied lower chord and crossed bracing.
function arch(b,road,start,end,h,max){
  const n=32
  const at=(j,side,high=0)=>{
    const q=road.sample(start+(end-start)*j/n)
    return edge(q,10*side,high===0?-1.8:4+4*h*j/n*(1-j/n)+high)
  }
  for(const k of sides){
    for(let j=0;j<n;j++){
      const a=at(j,k,1),c=at(j+1,k,1)
      const rim=(p,w)=>[p[0],p[1]+w,p[2]]
      b.metal.quad(a,c,rim(c,1.7),rim(a,1.7),steel)
      cable(b.metal,a,c,.85,stone)
      cable(b.lights,rim(a,1.68),rim(c,1.68),.225,ice)
      cable(b.metal,at(j,k),at(j+1,k),1.19,steel)
      cable(b.metal,at(j,k),a,.195,stone)
      if(j%4===0&&j>0){
        cable(b.metal,a,at(j,-k,1),.52,steel)
        if(max)cable(b.metal,a,at(j+2,-k,1),.29,steel)
      }
      if(j%2===0){
        b.halo(a,4.9,ice,.68)
        b.spill(a,19,ice,.39)
      }
    }
  }
  for(const s of [start,end]){
    const q=road.sample(s),p=b.frame(q.x,q.z,q.nx,q.nz)
    p.box(0,(q.y-6)/2,0,25,q.y+4,9.9,iron,b.foundation)
    for(const k of sides){
      p.box(k*10,q.y+3,0,3.5,10,7,stone,b.metal)
      p.box(k*10,q.y+8,0,3.8,1,7.3,steel,b.metal)
      p.box(k*10,q.y+8.55,0,3.2,.11,6.8,ice,b.lights)
    }
  }
}

// The ship channel is crossed by two independent fans of stays. The
// west pylon comes after the collector merges, clear of the slip road.
function channel(b){
  for(const distance of channelTowers){
    const s=artery.crossLength+distance
    const q=artery.sample(s),p=b.frame(q.x,q.z,q.nx,q.nz)
    for(const k of sides){
      const x=k*17.7
      p.box(x,(q.y-6)/2,0,7.5,q.y+6,11,stone,b.foundation)
      p.box(x,q.y+42,0,4.7,85,7.1,stone,b.metal)
      p.box(x,q.y+85,0,5.18,2.21,7.52,steel,b.metal)
      p.box(x,q.y+86.5,0,.54,1.16,.54,0xff3d29,b.lights)
      b.halo(p.at(x,q.y+87,0),8,0xff4629,1.2)
      for(const side of sides){
        p.box(x,q.y+43,side*3.59,.31,78,.15,ice,b.lights)
        for(let j=1;j<=14;j++){
          const a=p.at(x,q.y+59+j*1.65,side*3.4)
          const t=artery.sample(s+side*(j*8.3+12))
          const u=edge(t,k*15.1,.51)
          cable(b.metal,a,u,.26,0xa8b4bd)
          if(j%2===0)cable(b.lights,a,u,.082,0xffd589)
        }
      }
    }
    for(const h of [34,78]){
      p.box(0,q.y+h,0,35,3.7,5.13,steel,b.metal)
      p.box(0,q.y+h-1.88,0,34,.26,5.17,ice,b.lights)
    }
  }
}

// The Narrows and Aparo roads share their joints with the collision
// rails. Both faces meet on the bend, including the cut ends at exits.
export function bridgePanels(b,rails){
  const joints=barrierJoints(rails)
  return ({a,b:end,median})=>{
    const dx=end.x-a.x,dz=end.z-a.z,len=Math.hypot(dx,dz)
    const width=median?.28:.23,top=median?.81:.94,height=top+.03
    const miter=p=>{
      const n=joints.get(p),d=dx*n.z-dz*n.x<0?-width:width
      return [d*n.x,d*n.z]
    }
    const [ax,az]=miter(a),[bx,bz]=miter(end)
    const point=(t,side,y,depth=0)=>{
      const w=side*(1-.47*(y+.03)/height+depth/width)
      return [a.x+t*dx+w*(ax+t*(bx-ax)),a.y+t*(end.y-a.y)+y,a.z+t*dz+w*(az+t*(bz-az))]
    }
    // Only the traffic side needs a marker. Keep the housing on its
    // own panel when an 18 m station falls right on a casting seam.
    const station=a.s==null?Infinity:(Math.ceil(a.s/18-.5)+.5)*18
    for(const side of sides){
      const at=(t,h)=>point(t,side,h-.03)
      dividerFace(b,at,a,len,side,median?0xbab7b3:0xb2b5ba,height)
      if(station<end.s&&(median||side===-a.side)){
        const t=Math.max(.33/len,Math.min(1-.33/len,(station-a.s)/(end.s-a.s)))
        const plate=(batch,x,h,depth,tint)=>{
          const l=t-x/len,r=t+x/len,y=top-.195
          batch.quad(point(l,side,y-h,depth),point(r,side,y-h,depth),
            point(r,side,y+h,depth),point(l,side,y+h,depth),tint)
        }
        plate(b.metal,.22,.092,.009,0x202330)
        plate(b.lights,.16,.047,.02,median||a.side<0?gold:white)
      }
    }
    b.metal.quad(point(0,-1,top),point(1,-1,top),point(1,1,top),point(0,1,top),0xbec4c6)
    for(const t of [0,1])if(joints.get(t?end:a).end){
      b.metal.quad(point(t,-1,-.03),point(t,1,-.03),point(t,1,top),point(t,-1,top),0x7b8184)
    }
  }
}

export function buildExpressways(b,max,clear){
  for(const road of [highway,...bay.roads]){
    pavement(b,road)
    underpass(b,road,clear,max)
  }
  for(const rails of [highway.rails(),bay.rails()]){
    const draw=bridgePanels(b,rails)
    for(const [i,rail] of rails.entries())castPanel(b,rail,()=>parapets(b,b.frame,[rail],draw,i))
    for(let i=0;i<rails.length;i++){
      const r=rails[i]
      if(!r.median)continue
      for(const [j,a] of [[i-3,r.a],[i+3,r.b]]){
        if(rails[j]?.median)continue
        const p=b.frame(a.x,a.z,1,0)
        p.box(0,a.y+.53,0,.59,1.07,.6,iron,b.metal)
        for(const y of [.48,.87])p.box(0,a.y+y,0,.61,.16,.62,gold,b.lights)
      }
    }
  }
  arch(b,bridges[0],130,470,55,max)
  arch(b,bridges[1],912,1215,46,max)
  channel(b)
  directions(b,max)
}
