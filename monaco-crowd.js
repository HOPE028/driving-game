import * as T from './vendor/three.core.min.js'

// A fan is modelled looking down local +Z, with both arms by their sides.
// Near and distant versions share the same shoulders, palette and animation.
// Each vertex stores its fabric, moving limb (-1 / 0 / 1) and baked light.
function figure(level) {
  const positions=[], parts=[], indices=[]
  const jersey=0, face=1, hat=2, pants=3, white=4, dark=5, peak=6, sleeve=7
  const close=level!=='flat'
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
    const n=x===0&&z<.05?6:4
    const radius=n===4?1.35:1,depth=1/Math.cos(Math.PI/n)
    const start=positions.length/3
    for(const [j,[y,w,d]] of levels.entries()) {
      for(let k=0;k<n;k++) {
        const angle=(k+.5)*Math.PI*2/n, dx=Math.sin(angle), dz=Math.cos(angle)
        const brightness=.78-.23*dx+.18*dz-(j===0?.17:0)
        const a=vertex(x+w*dx*radius,y,z+d*dz*depth,fabric,arm,light*brightness)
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
  } else {
    // Below a few pixels of width, keep just the silhouette. The arms
    // still articulate and retain their poses through a change of detail.
    form(0,0,pants,[[0,.145],[.93,.19]])
    form(0,0,jersey,[[.87,.19],[1.49,.25]])
    form(0,0,face,[[1.49,.08],[1.7,.11]])
    form(0,0,hat,[[1.69,.12],[1.806,.088]])
    for(const s of [-1,1])form(.226*s,0,sleeve,[[.77,.047],[1.47,.073]],s)
  }
  // The flagstick shares the same elbow and shoulder as the waving hand.
  function pennant(type,y1,y2,right) {
    const a=vertex(.219,y1,.026,type,1,1)
    vertex(right,y1,.026,type,1,1)
    vertex(right,y2,.026,type,1,1)
    vertex(.219,y2,.026,type,1,1)
    indices.push(a,a+1,a+2,a,a+2,a+3)
  }
  if(close) {
    pennant(8,.31,.85,.235)
    pennant(9,.32,.437,.561)
    pennant(10,.437,.554,.561)
  }
  return {
    position:new T.Float32BufferAttribute(positions,3),
    color:new T.Float32BufferAttribute(parts,3),
    index:new T.Uint16BufferAttribute(indices,1)
  }
}

function fanMaterial(clock,maximum,ultra) {
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  if(ultra)material.defines={MONACO_VOLUME:1}
  material.onBeforeCompile=shader=>{
    shader.uniforms.crowdTime=clock
    shader.uniforms.raceDay=maximum
    shader.vertexShader=`
      #ifdef MONACO_VOLUME
        varying vec3 fanWorld,fanLocal,fanNormal;
        varying vec4 fanStyle;
      #endif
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
      if(fabric>=8. && fabric<=10.) {
        tint=fabric==9. ? vec3(.97,.008,.03) : vec3(.98,.97,.92);
        if(raceDay<.5 || pose<.84 || phase>3.6) transformed=vec3(.226,.82,0.);
        else transformed.z+=(position.x-.219)*.18*sin(phase+position.x*15.-crowdTime*8.);
      }
      #ifdef MONACO_VOLUME
        bool filming=pose>.11 && pose<=.23;
        fanLocal=position;
        float variant=fract(phase*17.32+seat.z*.171);
        fanStyle=vec4(fabric,phase,cap.w,variant);
        fanNormal=normal;
        // Separate face and body proportions so a stand reads as a mix of
        // individuals. Work in local space before the two arm rotations.
        if(arm==0.&&position.y>1.51){
          transformed.x*=.89+.17*variant;
          transformed.y=1.51+(position.y-1.51)*(.95+.1*fract(phase*1.81));
        }
        float fit=fract(phase*3.13);
        if(!marshal){
          // Diversify the silhouettes as well as the kit and skin tones.
          transformed.x*=.87+fit*.24;
          if(arm==0.&&(fabric==0.||fabric==4.||fabric==16.||fabric==19.||fabric==11.)){
            float waist=1.-smoothstep(.0,.28,abs(position.y-1.085));
            float gather=sin(67.*position.y+phase+position.x*8.);
            transformed.z+=waist*(fit*.035+.006*gather);
            if(fabric==4.||fabric==16.||fabric==19.)transformed.z+=.014;
            transformed.x*=1.+waist*(fit-.49)*.3;
          }
          transformed.z*=.83+fit*.32;
          if(fabric==3.){
            tint=mix(vec3(.018,.028,.05),vec3(.16,.24,.32),fract(phase*4.7));
            if(phase<1.05)tint=vec3(.55,.46,.32);
            if(phase>4.2&&position.y<.52)tint=skin.rgb;
          }
        }
        if(fabric==7.&&!marshal&&phase<1.62)tint=shirt.rgb;
        if(fabric==16.) tint=vec3(.018,.021,.026);
        if(!marshal&&variant>.56&&(fabric==16.||fabric==4.||fabric==19.))
          transformed=vec3(0.,1.19,0.);
        if(fabric==17.){
          if(cap.w>0.||phase<2.9)transformed=vec3(0.,1.65,0.);
          tint=cap.rgb;
        }
        if(fabric==18.) tint=vec3(.76,.73,.65);
        if(fabric==19.) tint=mix(cap.rgb,shirt.rgb,.52);
        if(fabric==12.&&!marshal&&variant>.48)transformed=vec3(0.,1.65,0.);
        bool clapping=pose>.23 && pose<=.39;
        if(fabric==11.) tint=marshal ? vec3(.92,1.,.74) : mix(cap.rgb,vec3(1.),.62);
        if(fabric==12.) tint=mix(vec3(.012,.025,.036),vec3(.025,.13,.205),abs(sin(phase)));
        if(fabric==13. || fabric==14.) {
          if(!filming) transformed=vec3(.226,.82,0.);
          tint=fabric==13. ? vec3(.016,.017,.018) : vec3(.26,.61,.81);
        }
        if(fabric==15.) {
          if(!marshal) transformed=vec3(0.,1.64,0.);
          tint=vec3(.014,.017,.024);
        }
        tint*=mix(.6,1.04,smoothstep(0.,1.3,position.y));
        if(fabric==11.&&!marshal&&phase>3.1)tint=shirt.rgb*1.2;
      #endif
      vColor.rgb=tint*abs(color.z)*shirt.w;

      vec2 viewer=cameraPosition.xz-seat.xz;
      float nearby=raceDay*(1.-smoothstep(13.,46.,length(viewer)));
      float beat=phase+crowdTime*(4.8+phase*.62);
      float cheer=marshal?0.:smoothstep(.28,.69,pose+.31*nearby);
      #ifdef MONACO_VOLUME
        // Keep attentive onlookers between little groups of cheering fans.
        float response=.5+.5*sin(phase*3.2+crowdTime*(1.07+.16*phase));
        cheer=smoothstep(.54,.89,pose+nearby*.17)*mix(.24,1.,smoothstep(.05,.58,response));
        if(pose>=.84&&phase<3.6)cheer=.94;
      #endif
      if(arm!=0.) {
        vec3 joint=vec3(.226*arm,1.43,0.);
        vec3 delta=transformed-joint;
        float elbow=.21+cheer*.48;
        float raised=arm>0. ? cheer : cheer*smoothstep(.56,.76,pose+.13*nearby);
        float swing=.08+.09*sin(beat*.51)+raised*(2.46+.29*sin(beat+arm*.3));
        float spread=-arm*(.065+raised*(.12+.21*sin(beat*.64)));
        #ifdef MONACO_VOLUME
          if(!clapping&&!filming){
            // Some spectators rest against a rail, some wave with one arm,
            // others keep their hands near the chest or shade their eyes.
            if(pose>.39&&pose<.54){
              elbow=.97+.15*sin(phase);
              swing=.32+.12*sin(beat*.19+arm);
              spread=-arm*.11;
            }else if(!marshal&&pose<.11&&arm<0.){
              elbow=1.96;
              swing=1.04+.05*sin(beat*.24);
              spread=.31;
            }else{
              spread+=.21*sin(phase+arm*.37)*raised;
              swing+=.12*sin(phase*4.21+arm*1.65);
              elbow+=.22*fract(phase*2.73);
              if(arm<0.&&phase>3.3) swing=.14;
            }
          }
          if(clapping) {
            elbow=1.55;
            swing=.51+.09*sin(beat);
            spread=0.;
          }
          if(filming && arm>0.) {
            elbow=1.36;
            swing=1.16+.04*sin(beat*.26);
            spread=.08;
          }
        #endif
        // Bend at the elbow before rotating the entire arm at the shoulder.
        if(delta.y<-.31) {
          delta.y+=.31;
          delta.yz=bend(elbow)*delta.yz;
          #ifdef MONACO_VOLUME
            float twist=clapping?-arm*(.42+.22*sin(beat*1.91)):filming&&arm>0.?-.39:0.;
            delta.xz=bend(twist)*delta.xz;
            fanNormal.yz=bend(elbow)*fanNormal.yz;
            fanNormal.xz=bend(twist)*fanNormal.xz;
          #endif
          delta.y-=.31;
        }
        delta.yz=bend(swing)*delta.yz;
        delta.xy=bend(spread)*delta.xy;
        #ifdef MONACO_VOLUME
          fanNormal.yz=bend(swing)*fanNormal.yz;
          fanNormal.xy=bend(spread)*fanNormal.xy;
        #endif
        transformed=joint+delta;
      }
      float weight=arm!=0. ? 1. : smoothstep(.26,1.43,position.y);
      transformed.x=transformed.x*skin.w+weight*(.012+.043*cheer)*sin(beat*.59);
      transformed.y+=weight*cheer*(.032+.023*nearby)*sin(beat);
      #ifdef MONACO_VOLUME
        // Shift each person's weight around the hips. Both feet stay still.
        float lean=sin(phase*13.)*.102+.026*sin(beat*.23);
        transformed.z+=weight*(.074+lean+.049*nearby);
        transformed.x+=weight*lean*.63;
        transformed.y-=weight*.018*abs(sin(phase));
      #endif
      // Nearby fans follow the passing car, keeping their feet planted.
      vec2 front=stance.xy;
      float turn=clamp(dot(viewer,vec2(front.y,-front.x))*.069,-.67,.67);
      front=bend(weight*turn*nearby)*front;
      #ifdef MONACO_VOLUME
        if(arm==0. && position.y>1.53)
          front=bend(.35*turn*nearby+.1*sin(phase+crowdTime*1.9))*front;
      #else
        if(fabric==4. && marshal) transformed.x*=2.8;
        if(color.z<0.) front=normalize(viewer+vec2(.001));
      #endif
      transformed.xz=mat2(front.y,-front.x,front.x,front.y)*transformed.xz;
      transformed=seat.xyz+seat.w*transformed;
      #ifdef MONACO_VOLUME
        fanWorld=transformed;
        fanNormal.xz=mat2(front.y,-front.x,front.x,front.y)*fanNormal.xz;
      #endif
    `)
  }
  return material
}

// One cloth draw per circuit. The pole edge stays fixed. Phase varies with
// world position so the crests of the waves travel down a line of flags.
function pennants(clock,maximum,ultra) {
  const positions=[], colors=[], uv=[], indices=[], breeze=[]
  const columns=ultra?16:12, rows=ultra?4:2
  function add([x,y,z],p) {
    const along=.52*p.nx-1.72*p.nz, back=.52*p.nz+1.72*p.nx
    for(let j=0;j<rows;j++)for(let i=0;i<=columns;i++) {
      const t=i/columns, a=positions.length/3
      for(const k of [0,1]) {
        const h=(j+k)/rows
        positions.push(x+t*along,y+3.32-(ultra?1.23:1.07)*(1-h),z+t*back)
        uv.push(t,h)
        if(ultra)breeze.push(-back/1.797,along/1.797)
        if(j>=rows/2)colors.push(.95,.008,.038)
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
    if(ultra)geometry.setAttribute('windNormal',new T.Float32BufferAttribute(breeze,2))
    geometry.setIndex(indices)
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
    if(ultra)material.defines={MONACO_VOLUME:1}
    material.onBeforeCompile=shader=>{
      shader.uniforms.crowdTime=clock
      shader.uniforms.raceDay=maximum
      shader.vertexShader=`
        uniform float crowdTime, raceDay;
        #ifdef MONACO_VOLUME
          attribute vec2 windNormal;
        #endif
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float a=8.2*uv.x+.13*position.x+.07*position.z+.72*uv.y-5.7*crowdTime;
        float gust=sin(a)+.24*raceDay*sin(a*1.94+crowdTime);
        #ifdef MONACO_VOLUME
          float fold=1.94*a+crowdTime+uv.y;
          float pull=uv.x*(.81+.19*uv.y);
          transformed.xz+=windNormal*pull*(.24*gust+.055*sin(fold));
          transformed.y+=pull*(.083*sin(a-.8)-.14+.034*cos(fold));
          vColor.rgb*=.83+.28*cos(a)+.17*cos(fold);
        #else
          transformed+=uv.x*vec3(.18*gust,.09*sin(a-1.)-.084,-.14*gust);
          vColor.rgb*=.89+.26*cos(a)+.075*raceDay*cos(a*1.94+crowdTime);
        #endif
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

// Folded stadium seats sit behind the standing spectators. The whole
// grandstand, including its empty seats, needs just one instanced draw.
function seatBanks(scene) {
  const positions=[], colors=[], indices=[], banks=[]
  const matrix=new T.Matrix4(), color=new T.Color()
  const geometry=new T.BufferGeometry()
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const profile=[[-.037,.23,.18],[-.083,.54,.22],[-.056,.56,.22],
    [-.021,.51,.22],[.02,.79,.226],[.047,.84,.198],[.08,.83,.2],[.062,.23,.18]]
  for(const [i,[x,y,w]] of profile.entries()) {
    const a=2*i,c=(a+2)%(2*profile.length),light=[.63,1,.38,.86,1.22,.92,.63,.24][i]
    positions.push(x,y,-w,x,y,w)
    colors.push(light,light,light,light,light,light)
    indices.push(a,a+1,c,c,c+1,a+1)
  }
  for(const s of [0,1]) {
    indices.push(s,s+2,s+4,s,s+4,s+6,s,s+6,s+14,s+6,s+14,s+12,s+6,s+12,s+8,s+8,s+10,s+12)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  function add(p,side,seats) {
    const mesh=new T.InstancedMesh(geometry,material,seats.length)
    mesh.name='Monaco grandstand seats'
    const c=p.nx*side,s=p.nz*side
    for(let i=0;i<seats.length;i++) {
      const [x,y,z,tint]=seats[i]
      matrix.set(c,0,-s,x, 0,1,0,y, s,0,c,z, 0,0,0,1)
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color.setHex(tint))
    }
    mesh.computeBoundingSphere()
    banks.push(mesh)
    scene.add(mesh)
  }
  function update(eye) {
    for(const mesh of banks) {
      const {center,radius}=mesh.boundingSphere
      mesh.visible=center.distanceToSquared(eye)<(radius+76)**2
    }
  }
  function dispose() {
    for(const mesh of banks) {
      mesh.removeFromParent()
      mesh.dispose()
    }
    material.dispose()
    geometry.dispose()
  }
  return {add,update,dispose}
}

// Each cell has a single immutable buffer of people. Nearby geometry
// draws directly from that buffer, while distant blocks share larger draws.
function geometryFor(shape,instances,bounds) {
  const geometry=new T.InstancedBufferGeometry()
  geometry.setIndex(shape.index)
  geometry.setAttribute('position',shape.position)
  if(shape.normal)geometry.setAttribute('normal',shape.normal)
  geometry.setAttribute('color',shape.color)
  for(const [i,key] of ['seat','stance','shirt','skin','cap'].entries())
    geometry.setAttribute(key,new T.InterleavedBufferAttribute(instances,4,i*4))
  geometry.boundingSphere=bounds
  geometry.instanceCount=instances.count
  return geometry
}

export function createCrowd(scene,b,{point,block,randomSequence},ultra=false) {
  const clock={value:0}, maximum={value:+ultra}, flags=pennants(clock,maximum,ultra)
  const material=fanMaterial(clock,maximum,ultra)
  const banks=ultra?seatBanks(scene):null
  const shadows=[]
  let shadowShape
  const cellWidth=ultra?10:14
  const random=randomSequence(1931), pick=list=>list[Math.floor(random()*list.length)]
  const cells=new Map(), districts=new Map(), center=new T.Vector3(), tint=new T.Color()
  const steel=0x617180, red=0xd61932, white=0xfbfbf4, navy=0x162338
  const box=(...args)=>block(b,...args)
  let cloth

  // Local x and z follow the circuit frame. The spectator offset is
  // measured away from the viewer. Use a negative offset to face outward.
  function person(p,side,offset,y,z,shade,official=false) {
    const [X,Y,Z]=point(p,side*offset,y,z)
    const key=Math.floor(X/cellWidth)+4096*Math.floor(Z/cellWidth)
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
  function spectators(p,side,offset,y,z,length,shade,seats) {
    const count=Math.max(1,Math.floor(length/.69))
    for(let i=0;i<count;i++) {
      const slot=((i+.5)/count-.5)*length
      if(seats) {
        const tint=i%6===0?0xe5eaef:i%6<3?0xd3243a:0x205b83
        seats.push([...point(p,side*(offset+.23),y,z+slot),tint])
      }
      if(count>4&&random()<.064)continue
      const dz=slot+(random()-.5)*.096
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
    if(ultra) {
      box(p,x,y+.068,z,.18,.136,.18,steel)
      box(p,x-.06,y+1.91,z,.013,2.85,.013,white)
      for(const h of [.51,2.11,3.3])box(p,x-.02,y+h,z,.117,.043,.061,steel)
    }
    flags.add(point(p,x,y,z),p)
  }

  // A 0.9 m tread and 0.44 m rise per tier, plus 1 m total for the
  // walkway and rear structure. Covered stands have a raked white canopy.
  function stand(p,side,offset,length,rows,covered) {
    const depth=.9*rows+1, top=1.8+(rows-1)*.44, roof=top+3
    const bays=Math.max(1,Math.round(length/12)), span=length/bays
    const seats=ultra?[]:null
    const at=d=>side*(offset+d)
    const beam=(x,y,X,Y,z,width,color)=>{
      const h=width*.5
      if(!ultra) {
        b.props.quad(point(p,at(x),y-h,z),point(p,at(X),Y-h,z),
          point(p,at(X),Y+h,z),point(p,at(x),y+h,z),color)
        return
      }
      // Closed square-section steel. Angle the top face along the rake.
      const slope=Math.atan2(Y-y,X-x),dx=h*Math.sin(slope),dy=h*Math.cos(slope)
      function end(d,v) {
        return [point(p,at(d-dx),v+dy,z-h),point(p,at(d-dx),v+dy,z+h),
          point(p,at(d+dx),v-dy,z+h),point(p,at(d+dx),v-dy,z-h)]
      }
      const a=end(x,y),c=end(X,Y)
      b.props.quad(...a,color,undefined,.58)
      b.props.quad(...c,color,undefined,.65)
      for(let j=0;j<4;j++) {
        const k=(j+1)%4
        b.props.quad(a[j],a[k],c[k],c[j],color,undefined,[1.1,.82,.43,.61][j])
      }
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
        spectators(p,side,offset+d+.13,y,z+.32,span-1.39,covered?.74:1,seats)
        const aisle=z-span/2+.52
        box(p,at(d),y-.18,aisle,.92,.4,.91,0xb2babe)
        box(p,at(d-.41),y+.033,aisle,.08,.034,.9,0xffd686)
        if(ultra&&j%2===0)box(p,at(d),y+.45,aisle+.38,.048,.93,.048,steel)
      }
    }
    banks?.add(p,side,seats)
    if(ultra) {
      // Sloping handrails, front crash rail brackets and canopy purlins.
      for(let i=0;i<bays;i++) {
        const z=i*span-length/2+.9
        beam(.57,2.71,depth-1.17,top+.95,z,.063,white)
        for(let k=0;k<4;k++) {
          const u=z-.88+k*span/4
          beam(-.16,1.43,.04,.42,u,.112,steel)
          box(p,at(.068),1.74,u,.147,.18,.17,steel)
        }
      }
      if(covered)for(let d=1;d<depth;d+=1.43)
        box(p,at(d),roof-.22-.4*d/depth,0,.12,.19,length,steel)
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
        if(ultra) {
          // Trussed roof, speaker horns and the floodlight bank over the
          // front row. The last bay stops inside the end of the canopy.
          const low=d=>roof-.34-.4*d/depth
          const spacing=(depth-.8)/12
          beam(.4,low(.4)-.51,depth-.4,low(depth-.4)-.51,z,.12,navy)
          for(let j=0;j<12;j++) {
            const d=.4+j*spacing, e=d+spacing
            beam(d,low(d)-(j%2?.51:0),e,low(e)-(j%2?0:.51),z,.072,steel)
          }
          if(i<bays) {
            const u=z+span*.5
            box(p,at(.43),roof-.6,u,.37,.51,3.72,navy)
            for(let j=-3;j<=3;j++) {
              box(p,at(.235),roof-.61,u+j*.52,.1,.38,.455,steel)
              box(p,at(.169),roof-.61,u+j*.52,.05,.31,.386,0xffedb6)
            }
            box(p,at(.72),roof-1.01,z+.35,.54,.76,.52,navy)
            for(const dy of [.16,-.16])
              box(p,at(.43),roof-1.01+dy,z+.35,.1,.245,.37,0x445465)
          }
        }
      }
      if(i<bays) {
        if(i%2===0)flag(p,at(depth-.25),covered?roof-.31:top,z+.7)
        // Fans hang national colours over the near guardrail.
        const a=z+2.6
        if(ultra) {
          // Fabric bends over the top tube. Model the folds so the
          // projected depth and shadows change as the car draws level.
          const fabric=(t,h)=>{
            const fold=Math.sin(25*t+.65*h)*(.038+.029*(1-h))
            return point(p,at(-.026+fold),1.82+.98*h-.28*t*(1-t)*(1-h),a+1.8*t)
          }
          for(let j=0;j<18;j++) {
            const t=j/18,u=(j+1)/18
            for(const h of [0,.5])b.props.quad(fabric(t,h),fabric(u,h),
              fabric(u,h+.5),fabric(t,h+.5),h?red:white,undefined,.84+.23*Math.cos(25*t))
            b.props.quad(fabric(t,1),fabric(u,1),point(p,at(.16),2.8,a+1.8*u),
              point(p,at(.16),2.8,a+1.8*t),red)
          }
          for(const dz of [.06,1.74])box(p,at(.02),2.8,a+dz,.29,.062,.043,steel)
        } else {
          for(const [j,tint] of [white,red].entries()) {
            const lo=1.82+j*.48, hi=lo+.48
            b.props.quad(point(p,at(.03),lo,a),point(p,at(.03),lo,a+1.8),
              point(p,at(.03),hi,a+1.8),point(p,at(.03),hi,a),tint)
          }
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
    const full=ultra?b.map.spectator(0):figure('near'), simple=ultra?b.map.spectator(3):figure('flat')
    const middle=ultra?b.map.spectator(1):null, standard=ultra?b.map.spectator(2):null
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
      const mid=middle&&geometryFor(middle,instances,bounds)
      const low=standard&&geometryFor(standard,instances,bounds)
      district.tiles.push({near,full:near.geometry,mid,low,bounds,data:instances.array,distant:true})
    }
    cells.clear()
    if(ultra){
      // Fixed, low resolution silhouettes share the remote geometry. Small
      // arm gestures don't need a redraw of the whole street shadow map.
      shadowShape=new T.BufferGeometry()
      shadowShape.setIndex(simple.index)
      shadowShape.setAttribute('position',simple.position)
    }
    const transform=new T.Matrix4()
    for(const district of districts.values()) {
      const bounds=district.box.getBoundingSphere(new T.Sphere())
      bounds.radius+=1.9
      district.instances=new T.InstancedInterleavedBuffer(new Float32Array(district.size),20)
        .setUsage(T.DynamicDrawUsage)
      district.far=draw(simple,district.instances,bounds,'Monaco distant crowd')
      refresh(district)
      if(ultra){
        const {array,stride,count}=district.instances
        const mesh=new T.InstancedMesh(shadowShape,material,count)
        mesh.boundingSphere=bounds
        for(let i=0;i<count;i++){
          const j=i*stride,u=array[j+4],v=array[j+5],h=array[j+3],w=h*array[j+15]
          transform.set(v*w,0,u*h,array[j],0,h,0,array[j+1],-u*w,0,v*h,array[j+2],0,0,0,1)
          mesh.setMatrixAt(i,transform)
        }
        shadows.push(mesh)
      }
    }
    cloth=flags.mesh()
    if(cloth)scene.add(cloth)
  }
  function update(seconds,eye,graphics) {
    clock.value=seconds
    maximum.value=+(ultra||graphics==='max')
    const close=ultra?70:maximum.value?26:graphics==='performance'?10:17
    const reach=ultra?285:maximum.value?360:graphics==='performance'?165:235
    material.color.setHex(scene.fog?.density>(ultra?.002:.004)?0xacbed2:0xffffff)
    if(!eye)return
    banks?.update(eye)
    for(const district of districts.values()) {
      let changed=false
      for(const tile of district.tiles) {
        const {near,bounds,full,mid,low}=tile
        const distance=bounds.center.distanceToSquared(eye)
        near.visible=distance<(close+bounds.radius*.54)**2
        if(mid&&near.visible)near.geometry=distance<(17+bounds.radius*.38)**2?full:distance<(36+bounds.radius*.38)**2?mid:low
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
      for(const {near,full,mid,low} of tiles) {
        near.removeFromParent()
        full.dispose()
        mid?.dispose()
        low?.dispose()
      }
    }
    districts.clear()
    for(const mesh of shadows)mesh.dispose()
    shadowShape?.dispose()
    banks?.dispose()
    material.dispose()
    if(cloth) {
      cloth.removeFromParent()
      cloth.geometry.dispose()
      cloth.material.dispose()
    }
  }
  return {stand,row,marshal,flag,finish,update,dispose,material,shadows}
}
