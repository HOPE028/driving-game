import * as T from './vendor/three.core.min.js'

// One set of articulated meshes for the whole city. Coordinates in metres,
// standing with arms down facing +Z. Every level retains the same shoulder,
// elbow, neck and hip locations. Material numbers are used in fanMaterial.
export function spectator(level,streetWear){
  const positions=[],parts=[],indices=[]
  const close=level===0,near=level<=1,remote=level===3
  const shirt=0,skin=1,hair=2,trousers=3,white=4,black=5,peak=6,arm=7
  const trim=11,lens=12,phone=13,screen=14,radio=15,cord=16,locks=17,sole=18,pass=19
  const neck=20,fringe=21,collar=22
  const sides=[-1,1]
  const count=close?12:near?7:remote?4:5
  const limb=close?7:near?5:remote?3:4
  function point(x,y,z,id,joint,value){
    parts.push(id,joint,value)
    positions.push(x,y,z)
    return positions.length/3-1
  }
  // A section contains the height, radii, and optional offset of its
  // centre. Offset the rings to form calves, chins, brows and cap brims.
  function loft(id,x,z,profile,joint=0,n=count,ao=1,caps=false){
    let previous
    for(const [i,[y,w,d,dz=0,dx=0]] of profile.entries()){
      const ring=[]
      for(let j=0;j<n;j++){
        const theta=(j+.5)*2*Math.PI/n
        const X=Math.sin(theta),Z=Math.cos(theta)
        const light=(.82+.12*Z-.18*X)*(i===0?.76:i===profile.length-1?1.05:.98)
        const radius=n===3?1.25:n===4?1.32:1
        ring.push(point(x+dx+w*radius*X,y,z+dz+d*radius*Z,id,joint,ao*light))
      }
      if(previous)for(let j=0;j<n;j++){
        const k=(j+1)%n
        indices.push(previous[j],previous[k],ring[j],ring[j],previous[k],ring[k])
      }
      if(caps&&(i===0||i===profile.length-1)){
        for(let j=2;j<n;j++)indices.push(ring[0],ring[j-(i?1:0)],ring[j-(i?0:1)])
      }
      previous=ring
    }
  }
  function band(id,x,z,y,w,d,height,joint=0,n=limb,value=1){
    loft(id,x,z,[[y,w,d],[y+height,w,d]],joint,n,value)
  }
  function strap(a,b,c,d,id,arm=0,shade=1){
    const i=point(...a,id,arm,shade)
    point(...b,id,arm,shade);point(...c,id,arm,shade);point(...d,id,arm,shade)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }

  // Each shoe has its own forward offset. The outside leg carries more
  // weight. Narrow at knee and ankle and flare towards the pelvis.
  for(const s of sides){
    const x=.103*s
    if(close){
      loft(trousers,x,0,[
        [.075,.066,.075,-.011,s*.039],[.12,.071,.07,-.017,s*.033],
        [.32,.071,.083,-.021,s*.018],[.466,.063,.071,.021],
        [.53,.076,.073,.026],[.569,.069,.081,.018],
        [.77,.097,.106],[.89,.112,.123,-.014],[.958,.102,.109,-.017]
      ],0,9)
      loft(black,x+s*.038,0,[[.021,.068,.143,.051],[.058,.071,.146,.051],
        [.084,.068,.132,.042],[.119,.064,.077,-.016],[.145,.064,.071,-.021]],0,8,.79,true)
      band(sole,x+s*.038,.051,.005,.071,.148,.029,0,8)
      band(trim,x+s*.021,0,.291,.074,.087,.038)
    }else if(near){
      loft(trousers,x,0,[[.06,.064,.07,-.013,.039*s],[.47,.068,.08,.029],[.93,.111,.13]],0,5)
      band(black,x+.039*s,.04,.012,.071,.14,.095,0,5)
    }else if(!remote){
      loft(trousers,x,0,[[.03,.063,.071,0,s*.04],[.488,.073,.084],[.93,.114,.126]],0,4)
    }else loft(trousers,x,0,[[.03,.056,.067,0,s*.035],[.488,.077,.081],[.93,.107,.122]],0,3)
  }
  if(close){
    loft(shirt,0,0,[
      [.852,.229,.144,-.016],[.888,.23,.15,-.012],[.925,.223,.148,-.012],
      [.976,.182,.13],[1.01,.19,.134],[1.044,.18,.132],
      [1.12,.179,.132],[1.23,.208,.14,.009],[1.345,.224,.145,.014],
      [1.408,.234,.135,.008],[1.447,.207,.117],[1.487,.104,.088]
    ],0,14,1,true)
    loft(trim,0,0,[[1.469,.126,.103],[1.494,.093,.092]],0,12)
    for(const s of sides){
      strap([s*.009,1.44,.126],[s*.088,1.489,.065],
        [s*.141,1.42,.111],[s*.107,1.398,.154],collar)
    }
  }else{
    const chest=near?[[.852,.208,.131],[1.062,.182,.123],[1.32,.224,.15,.016],
      [1.438,.23,.125],[1.493,.094,.081]]:remote?
      [[.858,.177,.128],[1.46,.208,.132]]:[[.858,.2,.128],[1.42,.231,.132],[1.492,.113,.09]]
    loft(shirt,0,0,chest,0,count,1,true)
  }

  for(const s of sides){
    const x=.226*s
    // The arm pieces overlap inside the elbow, so a moving wrist never
    // exposes the gap between the two sections.
    if(close){
      loft(shirt,x,0,[[1.213,.067,.071,0,s*.013],[1.277,.073,.081,0,s*.011],
        [1.36,.079,.09],[1.426,.073,.083,0,-s*.02],[1.463,.037,.063,0,-s*.041]],s,8,1,true)
      loft(arm,x,0,[[.874,.034,.039],[1.018,.05,.057],[1.081,.064,.062],
        [1.121,.055,.061],[1.169,.058,.065,0,s*.012],[1.25,.063,.065,0,s*.012]],s,8,.94,true)
      band(trim,x+.013*s,0,1.219,.069,.076,.024,s,8)
      band(trim,x,0,.893,.043,.046,.023,s,7)
      loft(skin,x,.014,[[.747,.019,.031,.018],[.777,.039,.046,.019],
        [.839,.043,.053],[.883,.031,.031,-.011]],s,7,.93,true)
      loft(skin,x-s*.033,.041,[[.801,.014,.014,.032],[.85,.018,.023],[.866,.013,.015]],s,5)
      for(let k=0;k<4;k++)band(skin,x+(k-1.5)*.016,.042,.723+.009*Math.abs(k-1.5),.011,.018,.063,s,4)
    }else if(!remote){
      loft(shirt,x,0,near?[[1.22,.068,.072],[1.415,.076,.082],[1.464,.047,.058,0,-s*.029]]:
        [[1.22,.062,.068],[1.448,.077,.083]],s,limb)
      loft(arm,x,0,[[.859,.031,.038],[1.118,.055,.066],[1.248,.058,.064]],s,limb)
      loft(skin,x,.013,[[.724,.026,.035,.017],[.812,.047,.048],[.879,.029,.033,-.011]],s,limb,.92,true)
      if(near)band(trim,x,0,.898,.039,.046,.022,s,5)
    }else loft(arm,x,0,[[.77,.045,.045],[1.44,.069,.067]],s,limb)
  }

  if(!remote)loft(neck,0,0,[[1.448,.076,.071],[1.521,.06,.063,.003],[1.606,.068,.07,.014]],0,limb,.78)
  const head=close?[
    [1.519,.038,.045,.073],[1.536,.063,.078,.038],[1.574,.082,.104,.017],
    [1.602,.096,.112,.009],[1.622,.098,.108,.007],[1.647,.097,.112,.002],
    [1.661,.098,.118,.004],[1.686,.097,.118,.005],
    [1.723,.098,.11,.001],[1.762,.072,.094]
  ]:near?[[1.523,.052,.078,.031],[1.589,.095,.113,.008],[1.718,.099,.113]]:
    [[remote?1.469:1.51,.067,.086,.021],[1.711,.101,.111]]
  loft(skin,0,0,head,0,close?18:count,1.12,true)
  const crown=near?[[1.696,.108,.124],[1.724,.11,.126],[1.775,.083,.099],
    [1.797,.036,.052]]:[[1.68,.109,.122],[1.79,.084,.094]]
  loft(hair,0,-.003,crown,0,count,1,true)
  if(!remote){
    loft(peak,0,.13,[[1.682,.091,.093],[1.697,.094,.093]],0,near?8:4,.83,true)
    // Long hair only appears on some of the spectators without caps.
    loft(locks,0,-.069,[[1.418,.104,.073,-.078],[1.637,.113,.088,-.015],
      [1.739,.098,.064]],0,near?8:4,.72)
  }
  if(near){
    band(lens,0,.124,1.635,.026,.006,.006,0,4)
    for(const s of sides){
      loft(lens,s*.047,.111,[[1.604,.019,.008],[1.613,.035,.015],[1.64,.043,.018],
        [1.65,.035,.015]],0,close?9:5,1,true)
      if(close){
        loft(skin,s*.096,0,[[1.575,.009,.017],[1.611,.016,.025],[1.641,.014,.022]],0,6)
        strap([.08*s,1.642,.107],[.081*s,1.633,.108],[.106*s,1.632,-.002],[.106*s,1.641,-.002],lens)
        band(radio,s*.109,0,1.57,.031,.046,.108,0,7,.9)
      }
      if(!streetWear){
        strap([.011*s,1.19,.17],[.021*s,1.19,.17],[.061*s,1.36,.165],[.051*s,1.36,.165],cord)
        strap([.051*s,1.36,.165],[.061*s,1.36,.165],[.091*s,1.48,.104],[.081*s,1.48,.104],cord)
      }
    }
    if(close){
      loft(skin,0,.114,[[1.58,.013,.016,.003],[1.59,.022,.022,.01],
        [1.605,.015,.017,.013],[1.628,.011,.013,.006],[1.658,.01,.012]],0,8,.94,true)
      loft(fringe,0,-.046,[[1.555,.057,.064],[1.628,.091,.086],
        [1.687,.106,.09],[1.73,.107,.088]],0,10,.86)
      // Sideburns, tucked behind the ears, and a short soft fringe.
      for(const s of sides){
        loft(fringe,s*.093,-.021,[[1.602,.006,.023],[1.672,.017,.075],[1.729,.014,.069]],0,7,.88)
        loft(fringe,s*.053,.063,[[1.675,.024,.028,.009],[1.704,.047,.047],[1.752,.037,.042]],0,7)
      }
    }else{
      loft(skin,0,.115,[[1.585,.021,.024,.01],[1.648,.011,.012]],0,5,.89)
    }
    if(!streetWear){
      band(white,0,.156,1.098,.042,.008,.112,0,4)
      band(pass,0,.165,1.175,.042,.004,.023,0,4)
    }
    band(phone,.226,.067,.722,.043,.014,.177,1,4)
    band(screen,.226,.081,.731,.038,.005,.157,1,4)
  }
  if(streetWear)streetWear(level,{loft,band,strap})
  else if(!remote){
    band(8,.226,.022,.31,.01,.01,.54,1,near?4:3)
    const folds=close?6:2
    for(const [id,h] of [[9,.32],[10,.437]])for(let j=0;j<folds;j++){
      const x=.226+j*.336/folds,X=x+.336/folds
      strap([x,h,.022],[X,h,.022],[X,h+.117,.022],[x,h+.117,.022],id,1)
    }
  }
  // This buffer is shared by every instance. Smooth the transitions over
  // cheeks, fingers and elbows, retaining the folds where fabric overlaps.
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setIndex(indices)
  shape.computeVertexNormals()
  return {...shape.attributes,color:new T.Float32BufferAttribute(parts,3),index:shape.index}
}

// Coordinates stay in the rest pose as arms move and heads turn. The
// smallest features fade with their screen footprint at racing distances.
export const fanFinish=`
  float part=floor(fanStyle.x+.5), phase=fanStyle.y;
  float cap=fanStyle.z, variety=fanStyle.w;
  vec3 eye=normalize(cameraPosition-fanWorld);
  vec3 N=normalize(fanNormal);
  if(dot(N,eye)<0.)N=-N;
  float sunlit=daylight(fanWorld+sunAxis*.092);
  float facing=max(dot(N,sunAxis),0.);
  float edge=pow(max(0.,1.-abs(dot(N,eye))),3.);
  vec2 uv=vec2(fanLocal.x+fanLocal.z*.67,fanLocal.y);
  float x=fanLocal.x,y=fanLocal.y,z=fanLocal.z;
  vec2 footprint=fwidth(fanLocal.xy);
  float grain=texture2D(clothMap,uv*vec2(1.73,.94)+phase).r;
  float fold=texture2D(clothMap,uv*vec2(.38,.57)+phase*.13).r;
  float fine=1.-smoothstep(.012,.075,footprint.y);
  if(part==0.||part==3.||part==11.||part==22.){
    // The material pulls towards the seams at the hips and underarms.
    // Creases run diagonally away from the pull, softening at the chest.
    float waist=1.-smoothstep(.028,.31,abs(y-.981));
    float v=y+.072*abs(x)+.037*sin(x*18.+y*11.+phase)+.09*fold;
    float crease=sin(v*93.+phase)*.54+sin(v*41.+grain*6.+x*7.)*.46;
    float tension=smoothstep(.058,.213,abs(x));
    outgoingLight*=.69+.89*grain+.28*fold+crease*fine*(.043+.16*waist+.092*tension);
    if(part==0.){
      float print=fract(phase*4.3);
      float seam=abs(abs(x)-.194-.065*(y-1.25));
      outgoingLight*=1.-.31*(1.-smoothstep(.0,.01+footprint.x,seam));
      if(print<.19){
        float stripe=abs(y-1.349-.44*x*sign(variety-.5));
        if(stripe<.038||(stripe>.053&&stripe<.065))
          outgoingLight=mix(outgoingLight,vec3(.8,.79,.68),.69);
      }
      if(print>.36&&print<.56&&abs(x+.113)<.034&&abs(y-1.36)<.024)
        outgoingLight=mix(outgoingLight,vec3(.96,.58,.08),.81);
      if(print>.8&&abs(x-.112)<.042&&abs(y-1.37)<.019&&z>.07)
        outgoingLight=mix(outgoingLight,vec3(.96),.86);
      if(print>.71&&abs(x)<.004)outgoingLight*=.43;
      if(print>.71&&abs(x)<.024&&y>1.38)outgoingLight*=.57;
      if(print<.32&&abs(x)>.168)outgoingLight*=.45;
      if(print>.47&&print<.68&&abs(y-1.31)<.114)
        outgoingLight*=.69+.29*cos((x-y)*97.);
      outgoingLight*=1.-.55*smoothstep(1.32,1.495,y)*(1.-smoothstep(.08,.19,abs(x)));
      outgoingLight*=.61+.39*smoothstep(.0,.058,y-.853);
    }else if(part==3.){
      float pocket=abs(y-.741-abs(x)*.48);
      outgoingLight*=.68+.32*smoothstep(.62,.78,y);
      outgoingLight*=1.-.49*(1.-smoothstep(.002,.012+footprint.y,pocket));
    }
  }
  if(part==4.){
    if(y<1.17&&abs(x)<.024)outgoingLight*=x<-.004?.35:step(.48,fract(y*132.));
  }
  if(part==1.&&y>1.51&&z>.029){
    // Shading is continuous across the head mesh. Include a moving brow,
    // cheek, smile, beard shadow and shadow cast by the peak of the cap.
    float u=abs(x),h=y-(1.626+.008*variety);
    float width=clamp(footprint.y*.48,.0015,.006);
    float jaw=1.-smoothstep(-.11,-.06,h);
    float tissue=smoothstep(.04,.107,u);
    outgoingLight*=vec3(1.08,.96,.92)*(.87+.66*grain)*(1.-.32*jaw-.33*tissue);
    float cheek=1.-smoothstep(.004,.041,length(vec2(u-.058,h+.034)));
    outgoingLight*=mix(vec3(1.),vec3(1.28,.86,.77),cheek*.66);
    float beardLine=h-u*.36-.71*max(.0,u-.047);
    float beard=(1.-smoothstep(-.1,-.062,beardLine))*
      smoothstep(.54,.88,fract(phase*5.24))*(.65+1.14*grain);
    outgoingLight*=1.-.86*min(1.,beard);
    outgoingLight*=1.-.61*cap*smoothstep(-.057,.055,h);
    float nose=1.-smoothstep(.004,.019,abs(u-.019));
    outgoingLight*=1.-.31*nose*(1.-smoothstep(.002,.026,abs(h+.037)));
    float blink=1.-smoothstep(.02,.082,abs(fract(crowdTime*(.17+.082*variety)+phase)-.52));
    float pupil=u-(.037+.009*variety);
    float eyelid=h-.002+.083*(.04-u);
    float eyeCorner=1.-smoothstep(.008,.019+width,abs(pupil));
    float brow=h-(.017+.007*variety)+13.*pupil*pupil;
    float socket=1.-smoothstep(.002,.029,length(vec2(pupil*.67,eyelid)));
    outgoingLight*=1.-socket*.64;
    float sclera=(1.-smoothstep(.001,.005+width,abs(eyelid)))*eyeCorner*(1.-blink);
    float gaze=length(vec2(pupil,eyelid));
    vec3 iris=mix(vec3(.009,.007,.005),vec3(.31,.27,.236),smoothstep(.004,.009,gaze));
    outgoingLight=mix(outgoingLight,iris,sclera*fine);
    outgoingLight*=1.-.77*(1.-smoothstep(.0015,.005+width,abs(brow)))*
      (1.-smoothstep(.014,.027,abs(pupil)))*fine;
    float smile=phase*4.37+crowdTime*(1.7+variety);
    float opened=.001+.011*smoothstep(.36,.95,cos(smile));
    float lip=h+.066-(1.+6.7*variety)*x*x;
    float mouth=1.-smoothstep(.62,1.15,length(vec2(x/.029,lip/(opened+width))));
    float blush=1.-smoothstep(.74,1.23,length(vec2(x/.032,lip/.011)));
    outgoingLight*=mix(vec3(1.),vec3(.83,.39,.37),blush);
    outgoingLight=mix(outgoingLight,vec3(.038,.011,.009),mouth*fine);
    if(opened>.006&&lip>.0)outgoingLight+=vec3(.36,.31,.27)*mouth*fine;
  }
  if(part==20.)outgoingLight*=mix(.88,.42,smoothstep(1.49,1.563,y));
  if(part==2.||part==6.||part==17.||part==21.){
    float strands=sin(uv.x*642.+sin(y*58.)+phase);
    outgoingLight*=.66+1.21*grain+.17*strands*(1.-smoothstep(.003,.012,footprint.x));
    if(cap>.5&&z>.092&&abs(x)<.026&&abs(y-1.727)<.014)
      outgoingLight=mix(outgoingLight,vec3(.87),.73);
  }
  float ambient=.81+.27*N.y+.19*dot(N,sunAxis);
  outgoingLight*=mix(irradiance(sunlit*facing),vec3(1.),.12)*ambient;
  outgoingLight+=vec3(.11,.071,.048)*sunlit*edge*dryCity;
  if(part==12.||part==14.){
    float shine=smoothstep(.014,.52,reflect(-eye,N).y);
    outgoingLight=outgoingLight*.42+vec3(.23,.38,.49)*(.044+.71*shine+.46*edge);
  }
`

export const ankleMotion=`
  vec2 ankle(float stride,float left,float pace){
    float cycle=fract(stride+left*.5);
    float swing=max(0.,cycle*2.-1.);
    float arc=sin(3.141593*swing);
    return vec2(.123*arc*arc,1.26*(.25-cycle+smoothstep(0.,1.,swing)))*pace;
  }
`

// Ease through seven metres of pavement and turn at either end. The
// contact shadows use the same distance, heading, speed and gait cycle.
export const walkingMotion=ankleMotion+`
  vec4 walkAt(float time,float phase,float height){
    float t=mod(time*(.97+.33*fract(phase*7.7))+phase*2.8,17.6);
    float leg=mod(t,8.8),back=step(8.8,t);
    float d=min(leg,7.5);
    float start=max(0.,.5-d),stop=max(0.,d-7.);
    d=d-.25+start*start-stop*stop;
    return vec4((d-3.5)*(1.-2.*back),3.141593*(back+smoothstep(7.62,8.68,leg)),
      smoothstep(0.,.39,min(d,7.-d)),d/(1.26*height));
  }
`

export function footShadows(clock,walkers,title='Monaco'){
  const geometry=new T.BufferGeometry(),positions=[],directions=[],corners=[],indices=[]
  for(const {x,baseY,z,nx,nz,phase,height} of walkers){
    const i=positions.length/3
    for(let j=0;j<4;j++){
      positions.push(x,baseY+.004,z)
      directions.push(nx,nz,phase,height)
    }
    corners.push(-1,-1,1,-1,1,1,-1,1)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('path',new T.Float32BufferAttribute(directions,4))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(corners,2))
  geometry.setIndex(indices)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{clock},
    vertexShader:walkingMotion+`
      attribute vec4 path;
      uniform float clock;
      varying vec2 offset,left,right;
      void main(){
        vec4 gait=walkAt(clock,path.z,path.w);
        float s=sin(gait.y),c=cos(gait.y);
        vec2 front=mat2(c,-s,s,c)*path.xy;
        offset=uv*vec2(.42,.7);
        left=ankle(gait.w,1.,gait.z);
        right=ankle(gait.w,0.,gait.z);
        vec3 p=position;
        p.xz+=path.xy*gait.x+mat2(front.y,-front.x,front.x,front.y)*offset*path.w;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying vec2 offset,left,right;
      float contact(vec2 stepAt,float x){
        vec2 p=(offset-vec2(x,stepAt.y+.05))*vec2(7.,4.5);
        return exp(-dot(p,p)-13.*stepAt.x);
      }
      void main(){
        float shade=.115*exp(-dot(offset,offset)*9.);
        shade+=.49*(contact(left,-.13)+contact(right,.13));
        gl_FragColor=vec4(.012,.017,.028,shade);
        #include <colorspace_fragment>
      }
    `
  })
  material.forceSinglePass=true
  const mesh=new T.Mesh(geometry,material)
  mesh.name=title+' · pavement contact'
  mesh.frustumCulled=false
  return mesh
}

// The seat base opens under a seated spectator. One instanced draw per
// stand covers occupied seats and the folded seats behind standing fans.
export function seatBanks(scene,title='Monaco') {
  const positions=[], colors=[], indices=[], banks=[]
  const matrix=new T.Matrix4(), color=new T.Color()
  const geometry=new T.BufferGeometry()
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float seatOpen;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      if(seatOpen>.5&&position.x<0.){
        transformed.x=-.073-max(.0,.54-position.y)*.95;
        transformed.y=.47+position.x;
      }
    `)
  }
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
    const shape=geometry.clone()
    const opened=new Uint8Array(seats.length)
    shape.setAttribute('seatOpen',new T.InstancedBufferAttribute(opened,1))
    const mesh=new T.InstancedMesh(shape,material,seats.length)
    mesh.name=title+' grandstand seats'
    const c=p.nx*side,s=p.nz*side
    for(let i=0;i<seats.length;i++) {
      const [x,y,z,tint,sitting]=seats[i]
      opened[i]=+sitting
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
      mesh.geometry.dispose()
    }
    material.dispose()
    geometry.dispose()
  }
  return {add,update,dispose}
}
