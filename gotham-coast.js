import * as T from 'three'
import {Batch,randomSequence} from './scenery.js'
import {shores,parks,lakes,beaches,piers,contains,landAt,beachScale,shallowsEnd,tide,runways} from './gotham-geography.js'
import {cranePier,feeder} from './gotham-shipping.js'
import {mooring} from './gotham-marina.js'
import {poster} from './gotham-posters.js'
import {fascia} from './gotham-retail.js'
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

// Carry texture coordinates through every row. Blending wetness per
// corner keeps the sand continuous across bends, even in headlights.
function sandBank(b,{point,length},random){
  const mesh=b.sand
  const colors=mesh.col,uv=mesh.uv
  const dune=new T.Color(0xcfc4ab),dry=new T.Color(0xeee3c9),wet=new T.Color(0x948b7e)
  const rows=[-1,-.8,-.4,0,7,12,16,19,22,25,29,shallowsEnd+6]
  function edge(s){
    const width=beachScale(s,length)
    const inland=Math.min(25,22*width+1.2*Math.sin(.31*s)*width)
    const tint=dune.clone().lerp(dry,.53+.32*Math.sin(.16*s)+.15*Math.sin(.35*s))
    return rows.map(row=>{
      const d=row<0?row*inland:row
      const {x,y,z}=point(s,d)
      const ink=tint.clone().lerp(wet,T.MathUtils.smoothstep(d+.76*Math.sin(.37*s),12,25))
      if(row===-1)ink.lerp(new T.Color(0x888e94),.91)
      ink.multiplyScalar(.94+.09*random())
      return {p:[x,y,z],ink,u:s/6+.26*Math.sin(.16*s),v:d*(d>0?width:1)/6+.14*Math.sin(.05*s)}
    })
  }
  const steps=Math.ceil(length/4)
  let prev=edge(0)
  for(let i=1;i<=steps;i++){
    const next=edge(i*length/steps)
    for(let j=1;j<rows.length;j++){
      const quad=[prev[j-1],next[j-1],next[j],prev[j]]
      mesh.quad(...quad.map(v=>v.p))
      for(let k=0;k<4;k++){
        const {ink,u,v}=quad[k]
        ink.toArray(colors,colors.length-12+k*3)
        const start=uv.length-8+k*2
        uv[start]=u
        uv[start+1]=v
      }
    }
    prev=next
  }
  // Interlocking granite at the sea wall hides the last steep, narrow
  // section of the ramp and breaks up the silhouette against the surf.
  for(const end of [0,length])for(let i=0;i<22;i++){
    const s=(end?length-1.4:1.4)+(random()-.5)*2.7
    const {x,y,z}=point(s,1+random()*36)
    const size=.34+random()*.76
    const base=y-.36*size,h=size*(.52+random()*.47)
    const top=[x+.16*size,base+h,z-.16*size]
    const rock=Array.from({length:6},(_,j)=>{
      const t=(j+random()*.42)*Math.PI/3,r=size*(.74+random()*.36)
      return [x+Math.cos(t)*r,base+h*random()*.43,z+Math.sin(t)*r]
    })
    for(let j=0;j<6;j++){
      const a=rock[j],c=rock[(j+1)%6]
      const brightness=.62+.41*random()
      b.props.quad(a,c,top,top,0x7b808a,undefined,brightness)
      b.props.quad([a[0],base-1,a[2]],[c[0],base-1,c[2]],c,a,0x4b5258,undefined,brightness)
    }
  }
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
  const random=randomSequence(654823)
  for(const beach of beaches)sandBank(b,beach,random)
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
function beachShop(b,sites,p,nx,nz,key){
  const f=b.frame(p.x,p.z,-nz,nx)
  const {box,at,wall}=f
  const shade=[0x0c6963,0xa7352e,0x285281,0xbe652c][key%4]
  const trade=[0,13,14,11][key%4],name=((key*7+9)%16)*16+trade
  const counter=['backbar','pantry','greenGrocer','marketHall'][key%4]
  const ivory=0xffefcc,oak=0x98613d,dark=0x242b32,warm=0xffc16a
  b.solids.addBox(p.x,p.z,7.52,4.62,4.07,Math.atan2(-nx,-nz),4.07)
  box(0,.079,0,8.04,.23,5.28,oak)
  box(0,.61,0,7.51,.96,4.55,shade)
  box(0,1.66,0,7.42,1.94,2.48,dark)
  box(0,3.02,0,7.49,1.06,4.52,shade)
  box(0,3.57,0,7.92,.13,4.94,ivory)
  box(0,3.73,0,8.14,.21,5.07,dark)
  box(1.52,3.99,.3,1.19,.45,1.19,0x666c73)
  box(1.52,4.23,.3,1.28,.076,1.28,dark)
  for(const k of [-1,1]){
    box(k*3.69,1.78,0,.23,3.49,4.56,shade)
    const side=b.frame(p.x-nz*k*3.82,p.z+nx*k*3.82,-nx*k,-nz*k)
    side.wall(b.posters,0,1.72,-.012,2.85,1.74,poster('hearth'),0xffd096,.88)
    const v=k*2.28
    // A serving hatch on the promenade and a second counter overlooking
    // the water. Flip the far sign to keep the lettering readable.
    wall(b.fascia,0,3.08,v*1.009,-k*5.93,.73,fascia(name,b.ultra),ivory,1.26)
    wall(b.posters,0,1.81,k*1.251,-k*7.31,1.49,poster(counter),0xffddad,1.07)
    box(0,1.11,v,7.7,.16,.72,oak)
    box(0,2.46,v,7.51,.064,.16,warm,b.lights)
    box(0,.37,v,7.52,.14,.09,ivory)
    for(let i=-2;i<=2;i++)box(1.79*i,1.31,v,.111,2.55,.12,ivory)
    const lamp=at(0,2.51,k*2.86)
    b.halo(lamp,4.29,0xffbf74,.31)
    sites.push({x:lamp[0],z:lamp[2],lamp,lowLamp:true})
    for(let i=0;i<16;i++){
      const l=-4+i*.5,r=l+.5,color=i%2?shade:ivory
      b.props.quad(at(l,2.72,v),at(r,2.72,v),at(r,2.45,v+k*1.09),at(l,2.45,v+k*1.09),color)
      wall(b.props,l+.25,2.37,v+k*1.09,.5,.16,undefined,color)
      if(i%2)box(l+.25,2.29,v+k*.99,.058,.103,.064,0xffcf85,b.lights)
    }
    if(!b.max)continue
    for(let i=-2;i<=2;i++){
      box(i*.81,.132,v+k*.696,.793,.25,.899,oak)
      box(i*.81,.536,v+k*.73,.072,.64,.072,dark)
      box(i*.81,.838,v+k*.73,.372,.089,.34,shade)
      box(i*.81,.783,v+k*.73,.357,.044,.32,ivory)
    }
    for(let i=-8;i<=8;i++){
      const a=i*.391
      box(a,.7,v,.028,.53,.044,0x58524a)
      const h=.15+.13*Math.abs(Math.sin(i*4+key))
      box(a,1.19+h*.5,k*2.07,.12,h,.151,[0xeec37a,0x964029,0x286846][(i+9)%3],b.hardware)
    }
    for(const u of [-2.73,2.73]){
      box(u,1.6,v,.89,.89,.11,dark)
      for(let i=0;i<6;i++)box(u,1.92-i*.113,v+k*.064,i%2?.56:.63,.032,.014,i?ivory:warm,b.lights)
    }
  }
}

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
  for(const [index,{nx,nz,point,length}] of beaches.entries()){
    // Stay clear of the lifeguard hut and the access road at mid-beach.
    for(const [i,t] of [.136,.66,.875].entries()){
      const p=point(length*t,-8.43)
      if(landAt(p.x,p.z)&&vacant(layout.network,p.x,p.z,5.8,0,5.4))
        beachShop(b,sites,p,nx,nz,index*3+i)
    }
    const count=Math.ceil(length/32)
    for(let j=0;j<=count;j++){
      const p=point(13+(length-26)*j/count,shallowsEnd+.45)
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
