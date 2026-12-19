import * as T from './vendor/three.core.min.js'

// A fan is modelled looking down local +Z, with both arms by their sides.
// Near and distant versions share the same shoulders, palette and animation.
// Each vertex stores its fabric, moving limb (-1 / 0 / 1) and baked light.
function figure(close) {
  const positions=[], parts=[], indices=[]
  const jersey=0, face=1, hat=2, pants=3, white=4, dark=5, peak=6, sleeve=7
  function vertex(x,y,z,fabric,arm,light) {
    positions.push(x,y,z)
    parts.push(fabric,arm,close?light:-light)
    return positions.length/3-1
  }
  // Cross-sections are height, half-width and half-depth in metres.
  function form(x,z,fabric,levels,arm=0,light=1) {
    if(!close) {
      const [[lo,w],[hi,W]]=levels
      const first=vertex(x-w,lo,z,fabric,arm,.62*light)
      vertex(x+w,lo,z,fabric,arm,.72*light)
      vertex(x+W,hi,z,fabric,arm,light)
      vertex(x-W,hi,z,fabric,arm,.88*light)
      indices.push(first,first+1,first+2,first,first+2,first+3)
      return
    }
    const n=x===0&&z<.05?6:4, start=positions.length/3
    for(const [j,[y,w,d]] of levels.entries()) {
      for(let k=0;k<n;k++) {
        const angle=(k+.5)*Math.PI*2/n, dx=Math.sin(angle), dz=Math.cos(angle)
        const brightness=.78-.23*dx+.18*dz-(j===0?.17:0)
        const a=vertex(x+w*dx*(n===4?1.35:1),y,z+d*dz/Math.cos(Math.PI/n),fabric,arm,light*brightness)
        if(j>0) {
          const b=k===n-1?a-n+1:a+1
          indices.push(a,b,b-n,a,b-n,a-n)
        }
      }
    }
    const top=start+n*(levels.length-1)
    for(let k=1;k<n-1;k++) {
      if(fabric!==pants&&fabric!==sleeve&&fabric!==face)indices.push(top,top+k,top+k+1)
      if(fabric!==pants&&fabric!==sleeve)indices.push(start,start+k+1,start+k)
    }
  }
  if(close) {
    for(const s of [-1,1]) {
      form(.105*s,0,pants,[[.05,.066,.08],[.47,.078,.082],[.94,.108,.123]])
      form(.105*s,.05,dark,[[0,.076,.155],[.09,.07,.13]])
      form(.226*s,0,jersey,[[1.24,.071,.083],[1.43,.079,.093],[1.48,.047,.057]],s)
      form(.226*s,0,sleeve,[[.88,.043,.048],[1.12,.055,.066],[1.265,.063,.071]],s)
      form(.226*s,.011,face,[[.755,.039,.049],[.823,.048,.064],[.904,.04,.045]],s)
    }
    form(0,0,jersey,[[.86,.201,.136],[1.04,.19,.127],[1.43,.251,.153],[1.498,.117,.096]])
    form(0,0,face,[[1.48,.07,.066],[1.58,.07,.073]],0,.64)
    form(0,.012,face,[[1.537,.072,.079],[1.606,.104,.116],[1.74,.102,.114]])
    form(0,0,hat,[[1.686,.118,.124],[1.767,.116,.122],[1.817,.068,.074]])
    // Sunglasses, cap brim and a laminated paddock pass on a lanyard.
    form(0,.053,dark,[[1.632,.105,.083],[1.68,.11,.087]])
    form(0,.125,peak,[[1.68,.108,.114],[1.697,.108,.114]])
    form(0,.134,white,[[1.119,.046,.012],[1.222,.046,.012]])
    for(const s of [-1,1]) {
      const a=vertex(.005*s,1.213,.15,dark,0,1)
      vertex(.018*s,1.215,.15,dark,0,1)
      vertex(.112*s,1.462,.134,dark,0,1)
      vertex(.097*s,1.462,.134,dark,0,1)
      indices.push(a,a+1,a+2,a,a+2,a+3)
    }
    // The flagstick shares the same elbow and shoulder as the waving hand.
    function pennant(type,y1,y2,right) {
      const a=vertex(.219,y1,.026,type,1,1)
      vertex(right,y1,.026,type,1,1)
      vertex(right,y2,.026,type,1,1)
      vertex(.219,y2,.026,type,1,1)
      indices.push(a,a+1,a+2,a,a+2,a+3)
    }
    pennant(8,.31,.85,.235)
    pennant(9,.32,.437,.561)
    pennant(10,.437,.554,.561)
  } else {
    // Below a few pixels of width, keep just the silhouette. The arms
    // still articulate and retain their poses through a change of detail.
    form(0,0,pants,[[0,.145],[.93,.19]])
    form(0,0,jersey,[[.87,.19],[1.49,.25]])
    form(0,0,face,[[1.49,.08],[1.7,.11]])
    form(0,0,hat,[[1.69,.12],[1.806,.088]])
    for(const s of [-1,1])form(.226*s,0,sleeve,[[.77,.047],[1.47,.073]],s)
  }
  return {
    position:new T.Float32BufferAttribute(positions,3),
    color:new T.Float32BufferAttribute(parts,3),
    index:new T.Uint16BufferAttribute(indices,1)
  }
}

function fanMaterial(clock,maximum) {
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.crowdTime=clock
    shader.uniforms.raceDay=maximum
    shader.vertexShader=`
      uniform float crowdTime, raceDay;
      attribute vec4 seat, stance, shirt, skin, cap;
      mat2 bend(float a) {
        float c=cos(a), s=sin(a);
        return mat2(c,-s,s,c);
      }
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      float fabric=color.x, arm=color.y, phase=stance.z, pose=stance.w;
      bool marshal=pose<0.;
      vec3 tint=shirt.rgb;
      if(fabric==1. || (fabric==7. && !marshal)) tint=skin.rgb;
      if(fabric==2. || fabric==6.) tint=cap.rgb;
      if(fabric==3. && !marshal) tint=vec3(.028,.046,.081)*(.6+phase*.22);
      if(fabric==4.) tint=vec3(.96,.94,.86);
      if(fabric==5.) tint=vec3(.008,.012,.021);
      if(fabric==6. && cap.w==0.) transformed=vec3(0.,1.7,0.);
      if(fabric>=8.) {
        tint=fabric==9. ? vec3(.97,.008,.03) : vec3(.98,.97,.92);
        if(raceDay<.5 || pose<.84 || phase>3.6) transformed=vec3(.226,.82,0.);
        else transformed.z+=(position.x-.219)*.18*sin(phase+position.x*15.-crowdTime*8.);
      }
      vColor.rgb=tint*abs(color.z)*shirt.w;

      vec2 viewer=cameraPosition.xz-seat.xz;
      float nearby=raceDay*(1.-smoothstep(13.,46.,length(viewer)));
      float beat=phase+crowdTime*(4.8+phase*.62);
      float cheer=marshal?0.:smoothstep(.28,.69,pose+.31*nearby);
      if(arm!=0.) {
        vec3 joint=vec3(.226*arm,1.43,0.);
        vec3 delta=transformed-joint;
        // Bend at the elbow before rotating the entire arm at the shoulder.
        if(delta.y<-.31) {
          delta.y+=.31;
          delta.yz=bend(.21+cheer*.48)*delta.yz;
          delta.y-=.31;
        }
        float raised=arm>0. ? cheer : cheer*smoothstep(.56,.76,pose+.13*nearby);
        float swing=.08+.09*sin(beat*.51)+raised*(2.46+.29*sin(beat+arm*.3));
        delta.yz=bend(swing)*delta.yz;
        delta.xy=bend(-arm*(.065+raised*(.12+.21*sin(beat*.64))))*delta.xy;
        transformed=joint+delta;
      }
      float weight=arm!=0. ? 1. : smoothstep(.26,1.43,position.y);
      transformed.x=transformed.x*skin.w+weight*(.012+.043*cheer)*sin(beat*.59);
      transformed.y+=weight*cheer*(.032+.023*nearby)*sin(beat);
      // Nearby fans follow the passing car, keeping their feet planted.
      vec2 front=stance.xy;
      float turn=clamp(dot(viewer,vec2(front.y,-front.x))*.069,-.67,.67);
      front=bend(weight*turn*nearby)*front;
      if(fabric==4. && marshal) transformed.x*=2.8;
      if(color.z<0.) front=normalize(viewer+vec2(.001));
      transformed.xz=mat2(front.y,-front.x,front.x,front.y)*transformed.xz;
      transformed=seat.xyz+seat.w*transformed;
    `)
  }
  return material
}

// One cloth draw per circuit. The pole edge stays fixed. Phase varies with
// world position so the crests of the waves travel down a line of flags.
function pennants(clock,maximum) {
  const positions=[], colors=[], uv=[], indices=[]
  function add([x,y,z],p) {
    const along=.52*p.nx-1.72*p.nz, back=.52*p.nz+1.72*p.nx
    for(let j=0;j<2;j++)for(let i=0;i<=12;i++) {
      const t=i/12, a=positions.length/3
      for(const k of [0,1]) {
        const h=(j+k)*.5
        positions.push(x+t*along,y+2.25+1.07*h,z+t*back)
        uv.push(t,h)
        if(j)colors.push(.95,.008,.038)
        else colors.push(.99,.97,.92)
      }
      if(i)indices.push(a-2,a,a+1,a-2,a+1,a-1)
    }
  }
  function mesh() {
    if(!indices.length)return
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(indices)
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
    material.onBeforeCompile=shader=>{
      shader.uniforms.crowdTime=clock
      shader.uniforms.raceDay=maximum
      shader.vertexShader='uniform float crowdTime, raceDay;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float a=8.2*uv.x+.13*position.x+.07*position.z+.72*uv.y-5.7*crowdTime;
        float gust=sin(a)+.24*raceDay*sin(a*1.94+crowdTime);
        transformed+=uv.x*vec3(.18*gust,.09*sin(a-1.)-.084,-.14*gust);
        vColor.rgb*=.89+.26*cos(a)+.075*raceDay*cos(a*1.94+crowdTime);
      `)
    }
    const flag=new T.Mesh(geometry,material)
    flag.name='Monaco flags'
    return flag
  }
  return {add,mesh}
}

const shirts=[0xea2539,0xef343e,0xf97d25,0x183953,0xf4ede2,0xe8eaf4,0x169e9e,
  0x2978ce,0x1f2840,0xeeeeea,0xffbc1d,0xc21530,0x111829,0x5fadb8]
const complexions=[0xffcb98,0xc88660,0x8d543a,0xedb486,0xe49b74,0xb27453,0x724433]
const hair=[0x371f18,0xd6a565,0x492d24,0x282024,0x965134,0x584c44]

// Each cell has a single immutable buffer of people. Nearby geometry
// draws directly from that buffer, while distant blocks share larger draws.
function geometryFor(shape,instances,bounds) {
  const geometry=new T.InstancedBufferGeometry()
  geometry.setIndex(shape.index)
  geometry.setAttribute('position',shape.position)
  geometry.setAttribute('color',shape.color)
  for(const [i,key] of ['seat','stance','shirt','skin','cap'].entries())
    geometry.setAttribute(key,new T.InterleavedBufferAttribute(instances,4,i*4))
  geometry.boundingSphere=bounds
  geometry.instanceCount=instances.count
  return geometry
}

export function createCrowd(scene,b,{point,block,randomSequence}) {
  const clock={value:0}, maximum={value:0}, flags=pennants(clock,maximum)
  const material=fanMaterial(clock,maximum)
  const random=randomSequence(1931), pick=list=>list[Math.floor(random()*list.length)]
  const cells=new Map(), districts=new Map(), center=new T.Vector3(), tint=new T.Color()
  const steel=0x617180, red=0xd61932, white=0xfbfbf4, navy=0x162338
  const box=(...args)=>block(b,...args)
  let cloth

  // Local x and z in this API follow the circuit frame. 'offset' is always
  // positive and 'side' chooses which edge. 'y' is the height of the feet.
  function person(p,side,offset,y,z,shade,official=false) {
    const [X,Y,Z]=point(p,side*offset,y,z)
    const key=Math.floor(X/14)+4096*Math.floor(Z/14)
    if(!cells.has(key))cells.set(key,{box:new T.Box3(),data:[]})
    const {box,data}=cells.get(key)
    box.expandByPoint(center.set(X,Y+1,Z))
    const shirt=official?0xff5a0b:pick(shirts)
    const capped=official||random()<.52
    const hat=official?white:capped?(random()<.7?shirt:pick(shirts)):pick(hair)
    const turn=.33+(random()-.5)*.75, c=-side*Math.cos(turn), s=Math.sin(turn)
    data.push(X,Y,Z,.852+.19*random(),
      c*p.nx-s*p.nz,c*p.nz+s*p.nx,random()*6.283,official?-1:random())
    function color(rgb,value) {
      tint.setHex(rgb)
      data.push(tint.r,tint.g,tint.b,value)
    }
    color(shirt,shade*(.78+.42*random()))
    color(pick(complexions),.88+.25*random())
    color(hat,+capped)
  }
  function spectators(p,side,offset,y,z,length,shade) {
    const count=Math.max(1,Math.floor(length/.69))
    for(let i=0;i<count;i++) {
      if(count>4&&random()<.064)continue
      const dz=((i+.5)/count-.5)*length+(random()-.5)*.096
      person(p,side,offset+.16*(random()-.5),y,z+dz,shade)
    }
  }
  function row(p,side,offset,y,length) {
    spectators(p,side,offset,y,0,length,1)
  }
  function marshal(p,side,offset) {
    person(p,side,offset,0,0,1,true)
  }
  function flag(p,x,y,z) {
    box(p,x,y+1.7,z,.048,3.4,.048,0xe6e8e6)
    box(p,x,y+3.4,z,.09,.085,.09,0xe5b554)
    flags.add(point(p,x,y,z),p)
  }

  // A 0.9 m tread and 0.44 m rise per tier, plus 1 m total for the
  // walkway and rear structure. Covered stands have a raked white canopy.
  function stand(p,side,offset,length,rows,covered) {
    const depth=.9*rows+1, top=1.8+(rows-1)*.44, roof=top+3
    const bays=Math.max(1,Math.round(length/12)), span=length/bays
    const at=d=>side*(offset+d)
    const beam=(x,y,X,Y,z,width,color)=>{
      const h=width*.5
      b.props.quad(point(p,at(x),y-h,z),point(p,at(X),Y-h,z),
        point(p,at(X),Y+h,z),point(p,at(x),y+h,z),color)
    }
    box(p,at(depth/2),.6,0,depth,2,length,navy)
    box(p,at(.055),1.58,0,.11,.44,length,white)
    box(p,at(.04),1.68,0,.1,.21,length,red)
    box(p,at(depth-.4),(top+1.46)/2,0,.8,top-1.46,length,steel)
    for(let j=0;j<rows;j++) {
      const d=.65+.9*j, y=1.8+.44*j
      box(p,at(d),(y+1.46)/2,0,.9,y-1.46,length,j%2?0x405673:0x374d64)
      for(let i=0;i<bays;i++) {
        const z=(i+.5)*span-length/2
        spectators(p,side,offset+d+.13,y,z+.32,span-1.39,covered?.74:1)
        const aisle=z-span/2+.52
        box(p,at(d),y-.18,aisle,.92,.4,.91,0xb2babe)
        box(p,at(d-.41),y+.033,aisle,.08,.034,.9,0xffd686)
      }
    }
    for(const d of [.1,depth-.12]) {
      const y=d<1?1.8:top
      for(const height of [.43,.96])box(p,at(d),y+height,0,.065,.055,length,steel)
      for(let j=0;j<=bays*4;j++)box(p,at(d),y+.46,(j/(4*bays)-.5)*(length-.1),.061,1,.061,steel)
    }
    for(let i=0;i<=bays;i++) {
      const z=(i/bays-.5)*(length-.2)
      if(i===0||i===bays)beam(.3,2.74,depth-.48,top+1,z,.065,white)
      if(covered) {
        box(p,at(depth-.23),(roof-.4)/2,z,.18,roof-.4,.17,steel)
        box(p,at(1.03),roof/2,z,.093,roof-.06,.105,white)
        beam(.2,roof-.13,depth,roof-.53,z,.21,steel)
        beam(depth*.53,roof-.33,depth-.26,roof-1.18,z,.13,steel)
      }
      if(i<bays) {
        if(i%2===0)flag(p,at(depth-.25),covered?roof-.31:top,z+.7)
        // Fans hang national colours over the near guardrail.
        const a=z+2.6
        for(const [j,tint] of [white,red].entries()) {
          const lo=1.82+j*.48, hi=lo+.48
          b.props.quad(point(p,at(.03),lo,a),point(p,at(.03),lo,a+1.8),
            point(p,at(.03),hi,a+1.8),point(p,at(.03),hi,a),tint)
        }
      }
    }
    if(covered) {
      const corner=(d,h,s)=>point(p,at(d),roof+h-.4*d/depth,s*length/2)
      for(const [h,color] of [[.13,white],[-.13,0xa7adb4]])
        b.props.quad(corner(0,h,-1),corner(0,h,1),corner(depth,h,1),corner(depth,h,-1),color)
      for(const s of [-1,1])beam(0,roof,depth,roof-.4,s*length/2,.26,white)
      box(p,at(depth-.06),roof-.4,0,.12,.26,length,navy)
      box(p,at(.105),roof-.15,0,.23,.4,length,red)
      box(p,at(.105),roof-.3,0,.24,.09,length,white)
    }
  }

  // Repack only when a cell crosses a distance threshold. Frustum culling
  // still applies independently to the driver and each rear-view mirror.
  function refresh({tiles,instances,far}) {
    let cursor=0
    for(const tile of tiles)if(tile.distant) {
      instances.array.set(tile.data,cursor)
      cursor+=tile.data.length
    }
    far.visible=cursor>0
    far.geometry.instanceCount=cursor/instances.stride
    instances.needsUpdate=true
  }
  function draw(shape,instances,bounds,name) {
    const mesh=new T.Mesh(geometryFor(shape,instances,bounds),material)
    mesh.matrixAutoUpdate=false
    mesh.name=name
    scene.add(mesh)
    return mesh
  }
  function finish() {
    const full=figure(true), simple=figure(false)
    for(const {data,box} of cells.values()) {
      const bounds=box.getBoundingSphere(new T.Sphere())
      bounds.radius+=1.9
      const instances=new T.InstancedInterleavedBuffer(new Float32Array(data),20)
      const near=draw(full,instances,bounds,'Monaco fans & marshals')
      near.visible=false
      const {x,z}=bounds.center, key=Math.floor(x/84)+4096*Math.floor(z/84)
      if(!districts.has(key))districts.set(key,{tiles:[],box:new T.Box3(),size:0})
      const district=districts.get(key)
      district.box.union(box)
      district.size+=data.length
      district.tiles.push({near,bounds,data:instances.array,distant:true})
    }
    cells.clear()
    for(const district of districts.values()) {
      const bounds=district.box.getBoundingSphere(new T.Sphere())
      bounds.radius+=1.9
      district.instances=new T.InstancedInterleavedBuffer(new Float32Array(district.size),20)
        .setUsage(T.DynamicDrawUsage)
      district.far=draw(simple,district.instances,bounds,'Monaco distant crowd')
      refresh(district)
    }
    cloth=flags.mesh()
    if(cloth)scene.add(cloth)
  }
  function update(seconds,eye,graphics) {
    clock.value=seconds
    maximum.value=+(graphics==='max')
    const close=maximum.value?26:graphics==='performance'?10:17
    const reach=maximum.value?360:graphics==='performance'?165:235
    material.color.setHex(scene.fog?.density>.004?0xacbed2:0xffffff)
    if(!eye)return
    for(const district of districts.values()) {
      let changed=false
      for(const tile of district.tiles) {
        const {near,bounds}=tile
        const distance=bounds.center.distanceToSquared(eye)
        near.visible=distance<(close+bounds.radius*.54)**2
        const distant=!near.visible&&distance<(reach+bounds.radius)**2
        if(tile.distant!==distant)changed=true
        tile.distant=distant
      }
      if(changed)refresh(district)
    }
  }
  function dispose() {
    for(const {tiles,far} of districts.values()) {
      far.removeFromParent()
      far.geometry.dispose()
      for(const {near} of tiles) {
        near.removeFromParent()
        near.geometry.dispose()
      }
    }
    districts.clear()
    material.dispose()
    if(cloth) {
      cloth.removeFromParent()
      cloth.geometry.dispose()
      cloth.material.dispose()
    }
  }
  return {stand,row,marshal,flag,finish,update,dispose}
}
