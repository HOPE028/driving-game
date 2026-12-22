import * as T from 'three'
import {Batch} from './scenery.js'
import {shores,parks,lakes,beaches,piers,contains,landAt,shallowsEnd,tide,runways} from './gotham-geography.js'
import {cranePier,feeder} from './gotham-freighters.js'
import {mooring} from './gotham-marina.js'
import {pylon} from './gotham-pylons.js'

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

export {bridgeTowers} from './gotham-spans.js'

// Distant cranes, markers and dock lights need a silhouette. Bolts,
// fenders, piles and decking are added only within the detail radius.
export function waterfront(b,layout,clock,vacant){
  const sites=layout.network.docks.walks.slice()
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
    if(b.ultra){
      f.box(0,-.57,mid,w,1,d+1,0x5d5753,b.props)
      // Negative texture coordinates keep the planks or freight slabs
      // square to this quay, independent of the compass orientation.
      const wood=pier.berth||pier.name==='Rogers Basin'||pier.name==='Aparo Pier'
      const start=wood?-256:-512
      f.strip(b.walk,0,mid,w,d+1,-.014,wood?0x9c8066:0x999895,[0,start,w,start+d+1])
    }else f.box(0,-.53,mid,w,1.03,d+1,0x6a5c53,b.props)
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
    // Keep the portal feet permanently solid. The working jib and
    // rigging facing the ship stream with the matching berth.
    const ship=b.max?feeder(pier,i):null
    if(cranePier(pier,i))harborCrane(b,f,w,d,ship)
    if(b.ultra&&pier.berth){
      for(const side of [-1,1])for(let j=0;j<d-3;j+=15){
        const x=side*(w/2-.45)
        const lamp=f.at(x,1.2,j+3)
        sites.push({x:lamp[0],z:lamp[2],lamp,lowLamp:true})
        b.solids.addBox(lamp[0],lamp[2],.34,.32,1.34,Math.atan2(-nx,-nz),0)
        f.box(x,.49,j+3,.34,1.01,.32,0x334353,b.hardware)
        f.box(x,1.14,j+3,.31,.32,.289,0xffcf82,b.lights)
        f.box(x,1.33,j+3,.41,.075,.4,0x424856,b.hardware)
        b.halo(f.at(x,1.17,j+3),2.42,0xffdfa3,.63)
      }
    }
    const dock=layout.network.docks.byPier.get(pier)
    sites.push({x:x+nx*mid,z:z+nz*mid,lamp,pier,dock,number:i+1,ship})
  }
  return sites
}

function harborCrane(b,f,w,d,ship){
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
  if(ship)return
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
  if(pier.berth&&!(b.quay&&pier.berth==='sail'))mooring(b,pier,max)
  const f=b.frame(x,z,-nz,nx)
  for(let v=1;v<d-1;v+=7.5){
    if(!b.ultra)f.strip(b.relief,0,v,w,.082,-.008,0x372f31)
    else{
      f.strip(b.relief,0,v,w,.132,-.003,0x343b41)
      for(const dir of [-1,1]){
        f.strip(b.relief,0,v+.052*dir,w,.024,.001,0x91887b)
        for(let i=0;i<3;i++){
          const x=dir*(w/2-.075)
          f.box(x,.076,v+.92+i*2.48,.174,.19,2.433,i%2?0x363943:0xd49643,b.relief)
        }
        if(!pier.berth)continue
        const x=dir*(w/2-.73)
        f.box(x,.048,v,.86,.11,.87,0x604031,b.relief)
        for(const a of [-.33,.33])for(const c of [-.31,.31])
          f.box(x+a,.112,v+c,.075,.061,.078,0xbfae93,b.relief)
        f.box(x,.278,v,.11,.122,.9,0xc0b69e,b.relief)
        f.box(x,.23,v+2,.39,.46,.71,0x304353,b.relief)
        f.box(x,.481,v+2,.51,.082,.75,0x7e8c8a,b.relief)
        f.box(x,.343,v+2-.37,.272,.081,.077,0xcee1e3,b.lights)
      }
    }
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
