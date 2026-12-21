import * as T from 'three'
import {shores,parks,lakes,beaches,contains,shallowsEnd,tide,position} from './gotham-geography.js'
import {pylon} from './gotham-pylons.js'
import {offset} from './gotham-network.js'
import {vacant} from './gotham-pavement.js'

function slab(batch,points,holes,y,color){
  const contour=ring=>ring.map(p=>new T.Vector2(p.x,p.z))
  const triangles=T.ShapeUtils.triangulateShape(contour(points),holes.map(contour))
  const vertices=[points,...holes].flat().map(p=>[p.x,y,p.z])
  for(const [i,j,k] of triangles){
    const a=vertices[i],b=vertices[j],c=vertices[k]
    batch.quad(a,b,c,c,color)
  }
}
function cutouts(points){
  return lakes.filter(({points:[p]})=>contains(points,p.x,p.z)).map(lake=>lake.points)
}

export function banks(b,layout){
  for(const area of shores){
    const {points}=area
    const county=area.name==='Somerset'||area.name==='Gotham County'
    slab(county?b.lawn:b.walk,points,cutouts(points),-.065,county?0x485946:0x868e99)
    for(let i=0;i<points.length;i++){
      const a=points[i],c=points[(i+1)%points.length]
      if(beaches.some(o=>o.a.x===a.x&&o.a.z===a.z))continue
      const edge=(p,y)=>[p.x,y,p.z]
      b.props.quad(edge(a,-.064),edge(c,-.064),edge(c,tide-1),edge(a,tide-1),0x575b67)
      b.props.quad(edge(a,-.07),edge(c,-.07),edge(c,-.28),edge(a,-.28),0x958b7c)
    }
  }
  for(const {points} of parks)slab(b.lawn,points,cutouts(points),-.044,0x6a9955)
  for(const {points} of lakes)for(let i=0;i<points.length;i++){
    const a=points[i],c=points[(i+1)%points.length]
    b.lawn.quad([a.x,-.04,a.z],[c.x,-.04,c.z],[c.x,-1.96,c.z],[a.x,-1.96,a.z],0x6c7143)
  }
  for(const {point,length} of beaches){
    const p=(s,d)=>{
      const {x,y,z}=point(s,d)
      return [x,y,z]
    }
    // Longitudinal strips keep wet sand darker under receding foam.
    for(const [a,c,color] of [[-25,0,0xc29d67],[0,15,0xe6c58a],[15,22,0xc6a375],[22,shallowsEnd+6,0x9a8264]]){
      if(a<0){
        const inland=s=>{const q=p(s,a);q[1]=-.039;return q}
        b.sand.quad(inland(0),inland(length),p(length,0),p(0,0),color,[0,0,length/4,6])
      }else b.sand.quad(p(0,a),p(length,a),p(length,c),p(0,c),color,[0,0,length/4,(c-a)/4])
    }
  }
  // Runway centre lines and taxi lights are on the west side of the river.
  for(const [u,v,angle,len] of [[71,59,-.28,2040],[86,64,.177,2190]]){
    const p=position(u,v)
    const q=b.frame(p.x,p.z,Math.cos(angle),Math.sin(angle))
    q.strip(b.walk,0,0,46,len,-.027,0x383d4b)
    for(let d=-len/2+16;d<len/2;d+=40){
      q.strip(b.paint,0,d,.48,15,-.02,0xe0e7ee)
      for(const side of [-22,22])q.strip(b.lights,side,d,.35,.56,-.017,0x82caff)
    }
  }
  for(const {road,p,sign} of layout.pavement.barricades){
    const frame=b.frame(p.x,p.z,p.nx*sign,p.nz*sign)
    frame.box(0,p.y+.69,0,road.width*2,1.38,.45,0xc6c5bb,b.metal)
    for(let i=-13;i<=13;i+=2){
      const at=(x,h)=>frame.at(i+x,p.y+h,-.237)
      b.lights.quad(at(-.93,.14),at(.03,.14),at(.91,1.19),at(-.05,1.19),0xee4828)
      frame.box(i,p.y+1.53,0,.27,.27,.22,0xff9d35,b.lights)
    }
    for(let i=0;i<12;i++){
      const q=road.sample(p.s-sign*(13+7.5*i))
      pylon(b,q,sign*(i<5?11.8:12.35))
      if(i===0)for(let j=-5;j<=5;j++)pylon(b,q,j*1.95)
    }
  }
}

// Deck lighting and delineation continue past the final span. A pier is
// only built where there is clear space down to the water.
export function bridgeTowers(b,layout){
  const iron=0x606f80,white=0xc4e8ff
  for(const road of layout.network.highways)for(const [start,end] of road.bridges){
    const length=end-start
    if(length<850)continue
    const height=Math.min(86,length*.075)
    const left=start+length*.3,right=end-length*.3
    for(const s of [left,right]){
      const p=road.sample(s),f=b.frame(p.x,p.z,p.nx,p.nz)
      const base=p.y
      for(const side of [-1,1]){
        const x=side*16.45
        f.box(x,(base-4)/2,0,5.7,base+6,8.7,0x58616b,b.metal)
        f.box(x,base+height*.48,0,3.84,height*1.05,5.3,iron,b.metal)
        f.box(x,base+height,0,4.4,2.55,6,0x899690,b.metal)
        f.box(x,base+height+1.8,0,.86,.81,1,0xff3b37,b.lights)
        for(const u of [-1.51,1.51])f.box(x+u,base+height*.58,0,.38,height*.79,5.44,white,b.lights)
      }
      for(const h of [.29,.8,.945]){
        f.box(0,base+height*h,0,33,2.3,3.15,iron,b.metal)
        f.box(0,base+height*h-1.19,0,30,.18,3.17,0xffcd76,b.lights)
      }
    }
    // Bring both anchorages in past any merging road. The outer
    // cables need clearance themselves until their rise carries them
    // over traffic. Moving just the vertical hangers leaves a low wire.
    function anchor(edge,tower){
      const dir=Math.sign(tower-edge)
      let at=edge
      const low=Math.sqrt(7/height)
      for(let s=edge;Math.abs(s-at)<low*Math.abs(tower-at)&&dir*(tower-s)>32;s+=4*dir){
        const p=road.sample(s)
        for(const side of [-1,1]){
          const q=offset(p,side*16.45)
          if(!vacant(layout.network,q.x,q.z,1,p.y,p.y+8,road))at=s+8*dir
        }
      }
      return at
    }
    const first=anchor(start,left),lastAnchor=anchor(end,right)
    for(const [a,c] of [[first,left],[left,right],[right,lastAnchor]]){
      const count=Math.ceil((c-a)/17)
      for(const side of [-1,1]){
        let last
        for(let i=0;i<=count;i++){
          const t=i/count,p=road.sample(a+t*(c-a))
          const q=offset(p,side*16.45)
          const rise=a===first?t*t:c===lastAnchor?(1-t)**2:1-3.52*t*(1-t)
          const top=p.y+height*rise+1.2
          const high=[q.x,top,q.z],low=[q.x,top-.49,q.z]
          if(last)b.metal.quad(last.high,high,low,last.low,0x8b9eaf)
          last={high,low}
          if(!vacant(layout.network,q.x,q.z,.7,p.y,top+.4,road))continue
          const f=b.frame(q.x,q.z,p.nx,p.nz)
          f.box(0,(top+p.y)/2,0,.14,top-p.y,.14,iron,b.metal)
          f.box(0,top+.12,0,.42,.37,.42,white,b.lights)
        }
      }
    }
  }
}
