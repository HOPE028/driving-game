import * as T from 'three'
import {Batch} from './scenery.js'
import {shores,parks,lakes,beaches,piers,contains,landAt,shallowsEnd,tide,runways} from './gotham-geography.js'
import {mooring} from './gotham-marina.js'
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
  // Inset threshold bars and edge lights leave both runways clear.
  for(const {x,z,rx,rz,width,depth:len} of runways){
    const q=b.frame(x,z,rx,rz)
    q.strip(b.road,0,0,width,len,-.027,0x686e84)
    for(const sign of [-1,1]){
      q.strip(b.paint,sign*21.2,0,.28,len,-.019,0xcbd6da)
      for(let i=-8;i<=8;i++)if(i){
        q.strip(b.paint,i*2.27,sign*(len/2-17),1.45,24,-.02,0xe9eae2)
        q.strip(b.lights,i*2.45,sign*(len/2-2),.55,.72,-.015,0x54ffae)
      }
      for(const t of [-1,1]){
        q.strip(b.paint,t*9.4,sign*(len/2-168),4.3,32,-.02,0xe0e7ee)
        for(let i=0;i<4;i++)q.strip(b.paint,t*9.4,sign*(len/2-242-62*i),1.36,17,-.02,0xe0e7ee)
      }
    }
    for(let d=-len/2+16;d<len/2;d+=40){
      q.strip(b.paint,0,d,.48,15,-.02,0xe0e7ee)
      for(const side of [-22,22])q.strip(b.lights,side,d,.49,.65,-.017,
        Math.abs(d)>len/2-320?0xffad55:0x98deff)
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
    // Span all the acceleration lanes, including where a slip joins
    // near a tower. Keep the cables in the same plane as the legs.
    let span=16.45
    for(const p of road.line)if(p.s>=start&&p.s<=end)span=Math.max(span,p.left+3,p.right+3)
    const height=Math.min(86,length*.075)
    // The second Kane approach turns off next to the east anchorage.
    const inset=road.key==='trigate'&&start>road.length/2?.343:.3
    const left=start+length*inset,right=end-length*inset
    for(const s of [left,right]){
      const p=road.sample(s),f=b.frame(p.x,p.z,p.nx,p.nz)
      const base=p.y
      for(const side of [-1,1]){
        const x=side*span
        f.box(x,(base-4)/2,0,5.7,base+6,8.7,0x58616b,b.metal)
        f.box(x,base+height*.48,0,3.84,height*1.05,5.3,iron,b.metal)
        f.box(x,base+height,0,4.4,2.55,6,0x899690,b.metal)
        f.box(x,base+height+1.8,0,.86,.81,1,0xff3b37,b.lights)
        for(const u of [-1.51,1.51])f.box(x+u,base+height*.58,0,.38,height*.79,5.44,white,b.lights)
      }
      for(const h of [.29,.8,.945]){
        f.box(0,base+height*h,0,2*span,2.3,3.15,iron,b.metal)
        f.box(0,base+height*h-1.19,0,2*span-3,.18,3.17,0xffcd76,b.lights)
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
          const q=offset(p,side*span)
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
          const q=offset(p,side*span)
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

// Distant cranes, markers and dock lights need a silhouette. Bolts,
// fenders, piles and decking are added only within the detail radius.
export function waterfront(b,layout,clock,vacant){
  const sites=[]
  const seaGlass=b.floats=new Batch('Gotham · navigation buoys',null,{
    onBeforeCompile(shader){
      shader.uniforms.surfTime=clock
      shader.vertexShader='uniform float surfTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 p=position.xz;
        transformed.y+=.12*sin(dot(p,vec2(.248,.186))-surfTime*1.744)
          +.051*sin(dot(p,vec2(-.7104,.2072))-surfTime*2.694);
      `)
    }
  })
  seaGlass.mat.userData.vertexMotion=true
  for(const {nx,nz,point,length} of beaches){
    const count=Math.ceil(length/32)
    for(let j=0;j<=count;j++){
      const p=point(3+(length-6)*j/count,shallowsEnd+.45)
      const f=b.frame(p.x,p.z,-nz,nx)
      // Orange and white float cans mark the drop. They are not walls.
      for(let k=0;k<8;k++){
        const a=k*Math.PI/4,c=a+Math.PI/4
        const ring=(t,y,r)=>f.at(Math.cos(t)*r,tide+y,Math.sin(t)*r)
        for(const [h,v,r,u,ink] of [[-.36,.21,.39,.42,0xff6928],[.21,.39,.42,.29,0xffebcd],[.39,.59,.29,.12,0xfb6222]]){
          seaGlass.quad(ring(a,h,r),ring(c,h,r),ring(c,v,u),ring(a,v,u),ink,undefined,.73+.29*Math.cos(a))
        }
      }
      f.box(0,tide+.7,0,.19,.27,.19,0xffca60,seaGlass)
    }
    const p=point(length*.21,-7.8)
    if(!landAt(p.x,p.z)||!vacant(layout.network,p.x,p.z,5.8,0,6))continue
    const f=b.frame(p.x,p.z,-nz,nx)
    b.solids.addBox(p.x,p.z,4.9,5.4,5.2,Math.atan2(-nx,-nz),0)
    for(const x of [-1.84,1.84])for(const z of [-1.52,1.52]){
      f.box(x,1.09,z,.24,2.3,.24,0x715039,b.props)
    }
    f.box(0,2.12,0,5.1,.24,5.45,0xb5a183,b.props)
    f.box(0,2.91,-.56,4.25,1.39,3.46,0xffefd7,b.props)
    f.box(0,3.96,-.56,4.15,.99,3.42,0x274357,b.hardware)
    for(const x of [-2,-.67,.67,2])f.box(x,4,1.16,.088,1.13,.095,0xd4d3c7,b.hardware)
    f.box(0,4.59,-.56,4.83,.31,4.07,0xc03c36,b.props)
    f.box(0,2.83,1.19,4.2,.24,.085,0xca3834,b.props)
    for(const u of [-2.45,2.45])f.box(u,2.79,0,.082,.89,5.32,0x85909e,b.hardware)
    for(let i=0;i<9;i++)f.box(-1.24,.13+i*.24,5.21-i*.3,1.35,.14,.34,0x866846,b.props)
    f.box(0,4.4,1.44,2.35,.08,.08,0xffe1af,b.lights)
    const lamp=f.at(0,4.4,1.44)
    b.halo(lamp,4.6,0xffe6b2,.85)
    sites.push({x:p.x,z:p.z,lamp})
  }
  for(const [i,pier] of piers.entries()){
    const {x,z,nx,nz,length:d,width:w}=pier
    const f=b.frame(x,z,-nz,nx),mid=(d-1)/2
    f.box(0,-.53,mid,w,1.03,d+1,0x6a5c53,b.props)
    const lamp=f.at(w/2-.74,4.78,d-2)
    f.box(w/2-.74,2.36,d-2,.15,4.72,.15,0x696f78,b.metal)
    f.box(w/2-.74,4.78,d-2,.44,.23,.42,0xffce8d,b.lights)
    b.halo(lamp,4.9,0xffc88a,1.05)
    const beacon=i%2?0xff5533:0x45ffbf
    for(const side of [-1,1]){
      f.strip(b.paint,side*(w/2-.32),mid,.17,d+1,.004,0xffc257)
      f.box(side*(w/2-.43),.36,d-.64,.39,.76,.38,0x303841,b.metal)
      f.box(side*(w/2-.43),.8,d-.64,.41,.14,.4,beacon,b.lights)
    }
    // Leave the centre of every quay open to cars. The jib points
    // along the outside edge and never crosses the approach road.
    if(w>=23&&d>96&&i%3===1)harborCrane(b,f,w,d)
    sites.push({x:x+nx*mid,z:z+nz*mid,lamp,pier})
  }
  return sites
}

function harborCrane(b,f,w,d){
  const u=-w/2+2.56,v=d*.73
  const ink=0xb2522c
  for(const a of [-1.46,1.46])for(const c of [-1.92,1.92]){
    f.box(u+a,7.3,v+c,.42,14.6,.42,ink,b.metal)
  }
  const [x,,z]=f.at(u,0,v),q=f.at(u,0,v+1)
  b.solids.addBox(x,z,3.55,4.4,14.6,Math.atan2(x-q[0],z-q[2]),0)
  f.box(u,14.66,v,4.5,1.1,5.29,0x64636a,b.metal)
  f.box(u,16.23,v,3.67,2.18,3.74,ink,b.metal)
  f.box(u,16.48,v,3.76,.89,3.83,0x324756,b.metal)
  for(const h of [17.5,19.15])f.box(u,h,v+8,1.1,.31,33,ink,b.metal)
  for(let j=0;j<20;j++){
    const t=v-8.5+j*1.65,h=j%2?17.6:19.15
    const a=f.at(u+.55,h,t),c=f.at(u+.55,36.75-h,t+1.65)
    b.metal.quad(a,c,[c[0],c[1]+.21,c[2]],[a[0],a[1]+.21,a[2]],0xd3773b)
  }
  f.box(u,11.7,v+21,.059,11.6,.059,0x232939,b.metal)
  f.box(u,5.78,v+21,.58,.85,.42,0xd79435,b.metal)
  f.box(u,19.51,v+24,.46,.46,.46,0xff4528,b.lights)
}

export function wharfDetail(b,pier,max){
  const {x,z,nx,nz,length:d,width:w}=pier
  if(pier.berth)mooring(b,pier,max)
  const f=b.frame(x,z,-nz,nx)
  for(let v=1;v<d-1;v+=7.5){
    f.strip(b.relief,0,v,w,.082,-.008,0x372f31)
    for(const dir of [-1,1]){
      const u=w*.5*dir
      f.box(u,-1.08,v,.48,2.61,.49,0x564739,b.relief)
      if(!max)continue
      f.box(u,-.68,v,.61,.76,.75,0x1c2833,b.relief)
      f.box(u-dir*.73,.18,v,.38,.4,.44,0x373e4b,b.relief)
      f.box(u-dir*.73,.41,v,.44,.09,.74,0xc2a573,b.relief)
    }
  }
}
