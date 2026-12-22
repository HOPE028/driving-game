import * as T from 'three'
import {Batch} from './scenery.js'

// Keep the tiled harbour batches intact. Every part of a vessel, including
// the animated guests and pennants, reads the same rigid transform. Row zero
// belongs to the fixed pontoons, breakwater and people watching from land.
export function moorings(){
  const boats=[],parts=['quay','pier']
  const rotation=new T.Euler(),matrix=new T.Matrix4(),delta=new T.Vector3()
  const clock={value:0}
  let poses
  function place(b,p,scale,build,offshore=false){
    const craft=boats.length+1
    const starts=parts.map(key=>(b[key]?.pos.length||0)/3)
    build({...p,craft})
    const ranges=parts.map((key,i)=>[starts[i],(b[key]?.pos.length||0)/3])
    const pivot=new T.Vector3(p.x,p.baseY,p.z)
    boats.push({craft,ranges,pivot,offshore,nx:p.nx,nz:p.nz,phase:.18*p.x-.27*p.z,
      frequency:(1.42+.23*Math.sin(p.x+p.z))/Math.sqrt(scale),scale})
  }
  // Shelter the water immediately beside each anchored hull. The boats
  // turn about their waterlines, so one shore mask lasts the whole lap.
  function shelter(){
    // Include the outer anchorage east of the lighthouse. Leave a clear
    // edge so clamped samples never stretch a hull's shadow out to sea.
    const width=1152,height=1024,mask=new Uint8Array(width*height)
    for(const {pivot,nx,nz,scale,offshore} of boats){
      if(offshore)continue
      const radius=Math.ceil(16*scale)+5
      const cx=Math.round(pivot.x)+48,cz=Math.round(pivot.z)+560
      for(let j=Math.max(1,cz-radius);j<Math.min(height-1,cz+radius);j++){
        for(let i=Math.max(1,cx-radius);i<Math.min(width-1,cx+radius);i++){
          const dx=i+.5-48-pivot.x,dz=j+.5-560-pivot.z
          const u=Math.abs(dx*nx+dz*nz),v=(dz*nx-dx*nz)/scale
          const bow=Math.min(1,Math.max(0,-v/15.3))
          const beam=3.86*scale*(1-bow**3)
          const side=Math.max(0,u-beam),end=Math.max(0,v-11.7,-v-15.3)*scale
          const proximity=1/(1+.41*(side*side+end*end))
          mask[j*width+i]=Math.max(mask[j*width+i],Math.round(255*proximity))
        }
      }
    }
    const texture=new T.DataTexture(mask,width,height,T.RedFormat)
    texture.minFilter=texture.magFilter=T.LinearFilter
    texture.needsUpdate=true
    return texture
  }
  function animate(material,people=false){
    const base=material.onBeforeCompile,key=material.customProgramCacheKey()
    material.customProgramCacheKey=()=>key+'-moorings'
    material.onBeforeCompile=(shader,renderer)=>{
      base.call(material,shader,renderer)
      shader.uniforms.vesselPoses={value:poses}
      shader.uniforms.marineTime=clock
      shader.vertexShader=`
        attribute float craft;
        uniform highp sampler2D vesselPoses;
      `+shader.vertexShader.replace('#include <project_vertex>',`
        if(craft>.5){
          int i=int(craft);
          mat4 motion=mat4(texelFetch(vesselPoses,ivec2(0,i),0),texelFetch(vesselPoses,ivec2(1,i),0),
            texelFetch(vesselPoses,ivec2(2,i),0),texelFetch(vesselPoses,ivec2(3,i),0));
          transformed=(motion*vec4(transformed,1.)).xyz;
          ${people?'fanWorld=transformed; fanNormal=mat3(motion)*fanNormal;':''}
        }
        #include <project_vertex>
      `)
    }
  }
  // Label original corners before packing. Two boats can touch at
  // their moorings and still move independently in the swell.
  function identify(b){
    const Ids=boats.length<=255?Uint8Array:Uint16Array
    for(const [i,key] of parts.entries()){
      if(!b[key])continue
      const ids=new Ids(b[key].pos.length/3)
      for(const {craft,ranges} of boats)ids.fill(craft,...ranges[i])
      b[key].parts={name:'craft',ids}
      // The same metre of clearance protects both tiles and the smaller
      // sections inside them. Peak travel including roll is under 71 cm.
      b[key].mat.userData.motionMargin=1
    }
  }
  function prepare(meshes,crowd){
    const data=new Float32Array(16*(boats.length+1))
    poses=new T.DataTexture(data,4,boats.length+1,T.RGBAFormat,T.FloatType)
    for(let i=0;i<=boats.length;i++)matrix.identity().toArray(data,16*i)
    poses.needsUpdate=true
    for(const key of parts){
      const mesh=meshes[key]
      if(!mesh)continue
      mesh.traverse(tile=>{
        tile.geometry.boundingSphere.radius+=mesh.material.userData.motionMargin
      })
      animate(mesh.material)
    }
    if(crowd)animate(crowd.material,true)
    if(crowd?.cloth)animate(crowd.cloth.material)
  }
  function update(seconds,wet){
    clock.value=seconds
    for(const {craft,pivot,frequency,phase,offshore,scale} of boats){
      // The harbour wall breaks up the swell. Big yachts respond more
      // slowly than the sailing boats out at sea, especially in the rain.
      const t=seconds*frequency+phase
      const swell=(wet?1.42:1)*(offshore?2.65:1)
      const angle=swell*.0046/scale
      const height=.038*swell*(Math.sin(t)+.25*Math.sin(t*1.62+phase))
      rotation.set(angle*.61*Math.cos(t),0,angle*Math.sin(t*.78+phase))
      matrix.makeRotationFromEuler(rotation)
      delta.copy(pivot).applyMatrix4(matrix).negate().add(pivot)
      delta.y+=height
      matrix.setPosition(delta).toArray(poses.image.data,craft*16)
    }
    poses.needsUpdate=true
  }
  return {place,identify,prepare,update,shelter,dispose(){poses?.dispose()}}
}

// Local metres, bow towards -Z. Keep the large shapes in the reflection
// pass. The steelwork, deck fittings and mooring lines are culled nearby.
const pearl=0xf3f1e6,ivory=0xfff8df,teak=0xb98251,chrome=0xbcc6cb,brass=0xbc9664
const navy=0x11253c,window=0x143d61,slate=0x394453,rubber=0x1e242d
const sides=[-1,1]
const TAU=2*Math.PI
export function yacht(b,p,scale,options){
  b.berths.place(b,p,scale,anchor=>vessel(b,anchor,scale,options))
}
export function vessel(b,p,scale,{point,crowd,sail,guests,paint,style,lines=true}){
  const hull=b.quay,detail=b.pier??=new Batch('Port Hercule · teak and polished steel')
  const at=([x,y,z])=>point(p,x*scale,y*scale,z*scale)
  const sport=style===1&&!sail,classic=style===2&&!sail
  const explorer=style===3&&!sail
  const color=sail?pearl:classic?navy:explorer?0x344756:paint
  const tiers=sail?1:sport?scale<1.04?1:2:scale>1.26||classic||explorer?3:2
  const deckY=sail?1.88:2.53
  const step=2.43
  function sheet(batch,a,c,tint,light=1,closed=true){
    for(let k=0;k<(closed?a.length:a.length-1);k++){
      const j=(k+1)%a.length
      // Cabin coordinates are in window widths, with the height offset
      // below zero so teak and plain metal can share this material.
      if(tint===window){
        const length=Math.hypot(a[k][0]-a[j][0],a[k][2]-a[j][2])
        const intervals=Math.max(.24,Math.round(length/2.5))
        const phase=.79*a[k][1]+k*1.41
        batch.quad(at(a[k]),at(a[j]),at(c[j]),at(c[k]),tint,[phase,-3,phase+intervals,-2],light)
      }else batch.quad(at(a[k]),at(a[j]),at(c[j]),at(c[k]),tint,undefined,light)
    }
  }
  // A radial fan with local teak coordinates. Keep the planks straight
  // across all the little triangles on a curved foredeck.
  function deck(batch,rim,tint,y,level=1,x=0){
    const z=(rim[0][2]+rim[Math.floor(rim.length/2)][2])/2
    for(let i=0;i<rim.length;i++){
      const a=rim[i],c=rim[(i+1)%rim.length],o=at([x,y,z])
      batch.quad(at(a),at(c),o,o,tint,undefined,level)
      if(tint===teak)batch.uv.splice(-8,8,a[0],a[2]+64,c[0],c[2]+64,x,z+64,x,z+64)
    }
  }
  function shaft(a,c,r,tint,batch=detail,n=5){
    const dx=c[0]-a[0],dy=c[1]-a[1],dz=c[2]-a[2]
    const d=Math.hypot(dx,dz),length=Math.hypot(d,dy)
    if(length<.001)return
    const u=d?dz/d:1,v=d?-dx/d:0
    const circle=([x,y,z])=>Array.from({length:n},(_,i)=>{
      const h=Math.cos(i*TAU/n)*r,w=Math.sin(i*TAU/n)*r
      return [x+w*u+h*v*dy/length,y+h*d/length,z+w*v-h*u*dy/length]
    })
    sheet(batch,circle(a),circle(c),tint)
  }
  function cable(a,c,sag=.085,r=.014,tint=chrome){
    let last=a
    for(let i=1;i<=4;i++){
      const t=i/4,next=a.map((x,j)=>x+(c[j]-x)*t)
      next[1]-=sag*4*t*(1-t)
      shaft(last,next,r,tint,detail,3)
      last=next
    }
  }
  function turned(x,y,z,profile,tint,batch=detail,n=10){
    let edge
    for(const [h,r] of profile){
      const line=Array.from({length:n},(_,i)=>[x+r*Math.cos(i*TAU/n),y+h,z+r*Math.sin(i*TAU/n)])
      if(edge)sheet(batch,edge,line,tint)
      edge=line
    }
  }
  // Rounded corners with flat runs between them. Deckhouses use a swept
  // windscreen, slanted pillars and a deep reveal under the overhang.
  function contour(w,y,front,aft,r,n=guests?5:2,x=0){
    const rim=[]
    for(let i=0;i<4;i++){
      const cx=(i===0||i===3?1:-1)*(w-r)+x
      const cz=i<2?aft-r:front+r
      for(let j=0;j<=n;j++){
        const t=(i+j/n)*Math.PI/2
        rim.push([cx+r*Math.cos(t),y,cz+r*Math.sin(t)])
      }
    }
    return rim
  }
  function pad(x,y,z,w,h,d,tint,r=.12,batch=detail){
    r=Math.min(w*.45,d*.45,r)
    const layer=(Y,offset)=>contour(w/2-offset,Y,z-d/2+offset,z+d/2-offset,r-offset,guests?3:1,x)
    const bevel=Math.min(.043,r*.55,h*.29)
    const floor=layer(y,bevel),lower=layer(y+bevel,0),upper=layer(y+h-bevel,0),top=layer(y+h,bevel)
    sheet(batch,floor,lower,tint,.7)
    sheet(batch,lower,upper,tint)
    sheet(batch,upper,top,tint)
    deck(batch,top,tint,y+h,1,x)
  }
  function rail(line){
    for(let i=0;i<line.length;i++){
      const a=line[i],c=line[(i+1)%line.length]
      const steps=Math.max(1,Math.ceil(Math.hypot(a[0]-c[0],a[2]-c[2])/1.65))
      let last=a
      const up=([x,y,z],h)=>[x,y+h,z]
      shaft(up(a,.97),up(c,.97),.039,chrome)
      shaft(up(a,.48),up(c,.48),.016,chrome,detail,3)
      for(let j=0;j<steps;j++){
        shaft(last,up(last,.97),.024,chrome)
        last=a.map((x,k)=>x+(c[k]-x)*(j+1)/steps)
      }
    }
  }

  // Half-breadths of the hull at stations along the keel. Flare outward
  // above the waterline. The sheer rises to meet the stem of the yacht.
  const stations=[[-16.6,.008],[-15.8,.15],[-14.6,.32],[-12.8,.52],[-10.7,.7],[-8.4,.836],
    [-6.1,.924],[-4,.967],[-1,.996],[2,1],[5,.993],[8,.966],[10.8,.915],[11.65,.86],[12,.777]]
  const beam=sail?3.61:4.28
  const side=guests?stations:stations.filter((_,i)=>i%2===0)
  const sections=[...side,...side.slice().reverse().map(([z,w])=>[z,-w])]
  const waterline=(width,y,shorten=0,sheer=0)=>sections.map(([z,w])=>{
    const bow=Math.max(0,-z/16.6)
    return [beam*w*width,y+sheer*bow**2.75,z*(1-shorten*.022)+shorten*bow**2]
  })
  let rim=waterline(.82,-.46,1.76)
  function strake(next,tint,light){
    sheet(hull,rim,next,tint,light)
    rim=next
  }
  strake(waterline(.904,.23,1.48),rubber)
  strake(waterline(.913,.32,1.45),classic?brass:pearl)
  strake(waterline(.967,deckY*.52,.62,.18),color)
  strake(waterline(.994,deckY-.51,.13,.47),color)
  strake(waterline(1,deckY-.26,.04,.63),color)
  strake(waterline(1.008,deckY-.217,0,.65),chrome)
  strake(waterline(1.008,deckY-.137,0,.65),classic?brass:slate)
  strake(waterline(1.004,deckY-.085,0,.65),chrome)
  strake(waterline(1,deckY,0,.65),pearl)
  deck(hull,rim,teak,deckY)
  if(guests)rail(rim)

  const w=beam-1.05
  const pilothouse=(i)=>{
    const y=deckY+i*step
    const width=w-(explorer?.24:.38)*i,front=(sail?-7.7:sport?-9.56:explorer?-8.02:-8.56)+i*(sport?3.32:explorer?1.28:2.12)
    const aft=(explorer?5.64:7.86)-(explorer?.71:1.74)*i,overhang=1.63-i*.12
    const rake=sail?2.88:sport?3.16:classic?.77:explorer?-.44:1.86
    const shape=(h,extra,shift=0,end=0,radius=.83)=>
      contour(width+extra,y+h,front+shift,aft+end,radius)
    let edge=shape(0,0)
    const wall=(next,tint,light=1)=>{sheet(hull,edge,next,tint,light);edge=next}
    wall(shape(.25,.04,.04),pearl,.74)
    wall(shape(.61,0,.15),explorer?color:pearl)
    wall(shape(.72,.018,.18),sport?navy:chrome)
    wall(shape(.76,-.058,.25,-.07),rubber)
    wall(shape(1.92,-.29,rake,-.52),window)
    wall(shape(1.98,-.26,rake,-.52),navy)
    wall(shape(2.04,.32,rake-.95,overhang),slate,.43)
    wall(shape(2.11,.49,rake-1.13,overhang+.1),pearl,.76)
    wall(shape(2.18,.51,rake-1.14,overhang+.11),classic?brass:chrome)
    wall(shape(2.36,.49,rake-1.12,overhang+.1),sport?navy:pearl)
    wall(shape(step,.43,rake-1.05,overhang+.03),pearl)
    deck(hull,edge,teak,y+step)
    // Even the outer berths retain the windshield frames, rail silhouette
    // and arched supports. Keep the small running rigging on the near boats.
    if(!guests){
      for(const s of sides){
        for(let j=-2;j<3;j++){
          if(s>0)shaft([j*.84,y+.74,front+.22],[j*.75,y+1.94,front+rake-.03],.047,chrome,hull,3)
          shaft([s*width,y+.74,j*1.64],[s*(width-.26),y+1.97,j*1.4+.2],.051,chrome,hull,3)
        }
        shaft([s*(width+.3),y+step,front+rake],[s*(width+.3),y+step+.68,front+rake],.045,chrome,hull,3)
        shaft([s*(width+.3),y+step+.68,front+rake],[s*(width+.3),y+step+.68,aft],.045,chrome,hull,3)
        shaft([s*(width+.3),y+step,aft],[s*(width+.3),y+step+.68,aft],.045,chrome,hull,3)
      }
      return
    }
    rail(edge)
    for(const side of sides){
      const X=side*width
      const louvre=classic?teak:explorer?color:navy
      // Cooling vents and a polished top rail below the glass.
      for(let j=0;j<4;j++)shaft([X+.052*side,y+.26+.084*j,aft-3.12],
        [X+.052*side,y+.26+.084*j,aft-1.01],.023,louvre)
      shaft([X+.061*side,y+.608,front+1.07],[X+.061*side,y+.608,aft-1.05],.034,chrome)
      for(let j=0;j<=6;j++){
        const t=j/6,z=front+1.18+t*(aft-front-2.04)
        const A=[X-.037*side,y+.696,z],B=[X-.257*side,y+1.98,z+(1-t)*rake-t*.51]
        shaft(A,B,j===0||j===6?.105:.044,j%3?chrome:pearl)
      }
      shaft([X+.19*side,y+.04,aft+1.68],[X-.06*side,y+2.16,aft+.45],.095,chrome)
      for(let j=0;j<2;j++)shaft([side*(.61+j*1.27),y+.7,front+.215],
        [side*(.58+j*1.1),y+1.97,front+rake],.052,slate)
      pad(side*1.64,y+.055,aft+.84,1.5,.35,.95,slate)
      pad(side*1.64,y+.39,aft+.84,1.51,.16,.96,ivory)
      pad(side*1.64,y+.525,aft+.58,1.5,.39,.32,ivory)
    }
  }
  for(let i=0;i<tiers;i++)pilothouse(i)

  const h=deckY+step*tiers
  if(sail){
    shaft([0,h-.3,0],[0,h+22.3,0],.125,pearl,hull,8)
    for(const y of [6.2,11.5,16.4]){
      const w=2.5-y*.068
      shaft([-w,h+y,0],[w,h+y,0],.081,chrome,hull)
      if(guests)for(const side of sides){
        const a=[side*w,h+y,0]
        shaft(a,[0,h+y+5.47,0],.017,slate)
        shaft(a,[side*3.45,deckY,1],.016,slate)
      }
    }
    for(const z of [-15.9,11.8])shaft([0,h+22.3,0],[0,deckY+.64,z],.028,chrome,hull,3)
    shaft([0,h+.89,0],[0,h+1.03,10.72],.109,chrome,hull)
    shaft([0,h+1.25,0],[0,h+1.37,9.83],.32,navy,hull,7)
    if(guests)for(let j=1;j<10;j++)shaft([0,h+1.25+j*.012,j],[0,h+1.25+j*.012,j+.06],.331,pearl,detail,8)
  }else{
    // Raked radar arch and sun canopy. Twin radomes and navigation lights
    // catch the sky even from below the level of the top deck.
    const top=sport?2.08:explorer?2.78:2.46
    if(explorer){
      // A forward stack and a compact hoist above the swim platform.
      turned(0,h,-2.4,[[0,.86],[1.3,.72],[1.49,.84],[1.76,.81],[1.76,0]],slate,hull)
      turned(0,h,-2.4,[[1.27,.75],[1.41,.8]],brass,hull)
      turned(0,deckY,8.86,[[0,.34],[1.2,.28],[1.6,.17]],ivory,hull)
      shaft([0,deckY+1.33,8.86],[0,deckY+2.42,12.47],.126,pearl,hull)
      shaft([0,deckY+2.42,12.47],[0,deckY+1.02,12.47],.025,slate,hull)
    }
    for(const s of sides){
      const foot=s*(w-.73)
      shaft([foot,h,3.2],[foot*.68,h+top,1.42],.16,pearl,hull,6)
      shaft([foot,h,.15],[foot*.68,h+top,1.42],.09,chrome,hull)
      const x=(explorer?.87:1.21)*s
      turned(x,h+top+.23,1.47,[[0,.31],[.15,.31],[.19,.48],[.54,.48],
        [.69,.42],[.84,.3],[.9,.13],[.91,0]],pearl,hull,guests?14:6)
      if(guests){
        turned(x,h+top+.63,1.47,[[0,.49],[.051,.49]],slate)
        shaft([x,h+top+.03,2.56],[x,h+top+2.42,2.59],.021,chrome)
      }
    }
    const roof=contour(2.27,h+top,-.61,4.36,.92)
    deck(hull,roof,navy,h+top,.52)
    const roofEdge=contour(2.32,h+top+.1,-.76,4.46,.97)
    sheet(hull,roof,roofEdge,classic?teak:navy)
    const crown=contour(2.24,h+top+.26,-.7,4.38,.95)
    sheet(hull,roofEdge,crown,pearl)
    deck(hull,crown,pearl,h+top+.26)
    shaft([0,h+top,1.24],[0,h+top+2.47,1.94],.092,chrome,hull)
    shaft([-.97,h+top+1.92,1.78],[.97,h+top+1.92,1.78],.089,pearl,hull)
    if(guests){
      // Curved, tinted wind deflector and adjustable helm chairs.
      for(let i=0;i<8;i++){
        const windshield=(j,t)=>{
          const u=(j-4)/4
          return [(1.95-.13*t)*u,h+.043+.74*t,(sport?-2.42:-1.66)+.56*u*u+.29*t]
        }
        const a=windshield(i,1),c=windshield(i+1,1)
        detail.quad(at(windshield(i,0)),at(windshield(i+1,0)),at(c),at(a),window,[i,-3,i+1,-2],.86)
        shaft(a,c,.028,chrome)
        if(i%2===0)shaft(windshield(i,0),a,.027,chrome)
      }
      for(const s of sides){
        turned(s*.86,h,.16,[[.025,.19],[.51,.096]],chrome)
        pad(s*.86,h+.51,.16,.86,.16,.77,ivory)
        pad(s*.86,h+.64,.52,.87,.6,.18,navy)
      }
      pad(0,h+.02,2.24,2.68,.62,1.93,ivory)
      pad(0,h+.62,2.24,2.81,.13,2,navy)
      turned(0,h+top+2.41,1.94,[[0,.109],[.23,.109],[.28,0]],0xff5143)
    }
  }
  if(!guests){
    // Window belt and stainless pulpit on the moorings across the basin.
    for(const s of sides){
      for(let k=1;k<5;k++){
        const [z,x]=side[k],[Z,X]=side[k+1]
        shaft([s*beam*x,deckY+.81,z],[s*beam*X,deckY+.81,Z],.04,chrome,hull,3)
        shaft([s*beam*x,deckY,z],[s*beam*x,deckY+.81,z],.036,chrome,hull,3)
      }
      shaft([s*beam*.827,deckY-.61,-8.35],[s*beam*.987,deckY-.61,-1.02],.114,navy,hull,4)
    }
    return
  }

  // Steel-framed ports follow the curve of the hull. The rubber seals and
  // inset glass are separate so they remain visible past grazing angles.
  function port(s,k){
    const [z,w]=side[k],[Z,W]=side[k+1]
    function panel(dx,dy,size){
      const u=(t,y)=>[s*(beam*(w*(1-t)+W*t)*(.979+y*.011)+dx),
        deckY*.586+y,z*(1-t)+Z*t+.047]
      return [u(size,-dy*.74),u(1-size,-dy),u(1-size*1.58,dy),u(size*1.4,dy)]
    }
    const outside=panel(.114,.306,.075),inside=panel(.122,.234,.105)
    sheet(detail,outside,inside,chrome)
    detail.quad(...inside.map(at),0x134777,[k,-3,k+1,-2])
  }
  for(const s of sides){
    for(let k=6;k<12;k++)port(s,k)
    for(let k=0;k<3;k++){
      const x=s*(.55+k*.94)
      pad(x,deckY+.19,-10.05,.89,.23,2.83,teak)
      pad(x,deckY+.405,-10.05,.84,.21,2.78,ivory)
      pad(x,deckY+.606,-9.02,.82,.25,.62,sport?navy:ivory)
    }
    for(let k=0;k<4;k++){
      const z=-4.12+k*3.77,x=s*beam*(1-Math.abs(z)*.006)
      cable([x,deckY+.97,z-.28],[x+s*.41,deckY-.18,z],.15,.029,ivory)
      const foot=[x+s*.41,deckY-1.76,z],fender=k%2?ivory:navy
      turned(...foot,[[0,.04],[.08,.17],[.21,.26],[1.18,.26],[1.32,.21],[1.42,.09],[1.52,.065],[1.53,0]],fender)
      for(const y of [.28,1.08])turned(...foot,[[y,.271],[y+.044,.271]],chrome)
      cable([x,deckY+.97,z+.29],[x+s*.41,deckY-.28,z],.19,.019,ivory)
    }
    for(const z of [-7.1,9.75]){
      const x=beam*.858*s
      for(const dz of [-.26,.26])turned(x,deckY,z+dz,[[0,.139],[.26,.139],[.28,0]],chrome)
      shaft([x,deckY+.28,z-.51],[x,deckY+.28,z+.51],.068,chrome)
      if(lines)cable([x,deckY+.27,z],[s*beam*1.54,.02,z*1.57],.47,.046,ivory)
    }
    pad(s*1.24,deckY+.06,10.47,2.21,.36,1.93,teak)
    pad(s*1.24,deckY+.42,10.47,2.16,.26,1.91,ivory)
    shaft([s*3.07,.93,14.11],[s*3.07,deckY+1,11.91],.048,chrome)
    for(let j=0;j<7;j++)pad(s*2.44,.48+j*(deckY-.48)/7,13.94-j*.297,1.17,.13,.33,teak,.034)
  }
  pad(0,.39,12.76,6.42,.19,3.41,teak)
  pad(0,.62,12.31,3.61,deckY-.71,1.49,color)
  if(!sail&&crowd){
    // Facing the circuit (+local X). The guests stand inside the guardrails.
    crowd.row(p,-1,-(beam-.52)*scale,deckY*scale,8.76*scale)
    crowd.row(p,-1,-(w-.081)*scale,(deckY+step)*scale,4.81*scale)
    crowd.flag(p,0,deckY*scale,11.82*scale)
  }
}
