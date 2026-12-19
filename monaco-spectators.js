import * as T from './vendor/three.core.min.js'

// One set of articulated meshes for the whole city. Coordinates in metres,
// standing with arms down facing +Z. Every level retains the same shoulder,
// elbow, neck and hip locations. Material numbers are used in fanMaterial.
export function spectator(level){
  const positions=[],parts=[],indices=[]
  const close=level===0,near=level<=1,remote=level===3
  const shirt=0,skin=1,hair=2,trousers=3,white=4,black=5,peak=6,arm=7
  const trim=11,lens=12,phone=13,screen=14,radio=15,cord=16,locks=17,sole=18,pass=19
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
      loft(trousers,x,0,[[.03,.063,.071,0,s*.04],[.93,.114,.126]],0,4)
    }else loft(trousers,x,0,[[.03,.056,.067,0,s*.035],[.93,.107,.122]],0,3)
  }
  if(close){
    loft(shirt,0,0,[
      [.852,.229,.144,-.016],[.888,.23,.15,-.012],[.925,.223,.148,-.012],
      [.976,.182,.13],[1.01,.19,.134],[1.044,.18,.132],
      [1.12,.179,.132],[1.23,.208,.14,.009],[1.345,.224,.145,.014],
      [1.408,.234,.135,.008],[1.447,.207,.117],[1.487,.104,.088]
    ],0,14,1,true)
    loft(trim,0,0,[[1.469,.143,.109],[1.494,.093,.092]],0,12)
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
      loft(arm,x,0,[[.764,.036,.043],[1.118,.055,.066],[1.248,.058,.064]],s,limb)
    }else loft(arm,x,0,[[.77,.045,.045],[1.44,.069,.067]],s,limb)
  }

  if(!remote)band(skin,0,0,1.454,.061,.064,.126,0,limb,.68)
  const head=close?[
    [1.519,.043,.054,.059],[1.536,.066,.083,.033],[1.574,.085,.105,.016],
    [1.616,.098,.114,.006],[1.658,.099,.113,.004],[1.686,.097,.118,.005],
    [1.723,.098,.11,.001],[1.762,.072,.094]
  ]:near?[[1.523,.052,.078,.031],[1.589,.095,.113,.008],[1.718,.099,.113]]:
    [[remote?1.469:1.51,.067,.086,.021],[1.711,.101,.111]]
  loft(skin,0,0,head,0,close?14:count,1.12,true)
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
      strap([.011*s,1.19,.17],[.021*s,1.19,.17],[.061*s,1.36,.165],[.051*s,1.36,.165],cord)
      strap([.051*s,1.36,.165],[.061*s,1.36,.165],[.091*s,1.48,.104],[.081*s,1.48,.104],cord)
    }
    if(close){
      loft(skin,0,.117,[[1.58,.012,.016,.003],[1.599,.019,.02,.007],[1.658,.011,.008]],0,7,.96)
      loft(hair,0,-.038,[[1.661,.096,.079],[1.73,.107,.088]],0,10,.86)
      // Sideburns, tucked behind the ears, and a short soft fringe.
      for(const s of sides){
        loft(hair,s*.093,-.021,[[1.595,.008,.03],[1.673,.017,.075],[1.729,.014,.069]],0,7,.88)
        loft(hair,s*.053,.063,[[1.675,.024,.028,.009],[1.704,.047,.047],[1.752,.037,.042]],0,7)
      }
    }
    band(white,0,.156,1.098,.042,.008,.112,0,4)
    band(pass,0,.165,1.175,.042,.004,.023,0,4)
    band(phone,.226,.067,.722,.043,.014,.177,1,4)
    band(screen,.226,.081,.731,.038,.005,.157,1,4)
  }
  if(!remote){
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
  float edge=pow(1.-abs(dot(N,eye)),3.);
  vec2 uv=vec2(fanLocal.x+fanLocal.z*.67,fanLocal.y);
  float x=fanLocal.x,y=fanLocal.y,z=fanLocal.z;
  vec2 footprint=fwidth(fanLocal.xy);
  float grain=texture2D(clothMap,uv*vec2(1.73,.94)+phase).r;
  if(part==0.||part==3.||part==11.){
    // Folds around the waist, a soft collar and several cuts of team kit.
    float crease=sin(y*86.+sin(uv.x*13.+phase)*2.6+phase);
    outgoingLight*=.74+.76*grain+crease*.118;
    if(part==0.){
      float print=fract(phase*4.3);
      float seam=abs(abs(x)-.194-.065*(y-1.25));
      outgoingLight*=1.-.31*(1.-smoothstep(.0,.01+footprint.x,seam));
      if(print<.16&&abs(y-1.36)<.033)
        outgoingLight=mix(outgoingLight,vec3(.86),.73);
      if(print>.36&&print<.56&&abs(x+.113)<.034&&abs(y-1.36)<.024)
        outgoingLight=mix(outgoingLight,vec3(.96,.58,.08),.81);
      if(print>.8&&abs(x-.112)<.042&&abs(y-1.37)<.019&&z>.07)
        outgoingLight=mix(outgoingLight,vec3(.96),.86);
      if(print>.71&&abs(x)<.004)outgoingLight*=.43;
      if(print>.47&&print<.68&&abs(y-1.31)<.114)
        outgoingLight*=.69+.29*cos((x-y)*97.);
      outgoingLight*=1.-.36*smoothstep(1.37,1.495,y);
    }
  }
  if(part==4.){
    if(y<1.17&&abs(x)<.024)outgoingLight*=x<-.004?.35:step(.48,fract(y*132.));
  }
  if(part==1.&&y>1.51&&z>.029){
    // Shading is continuous across the head mesh. Include a moving brow,
    // cheek, smile, beard shadow and shadow cast by the peak of the cap.
    float u=abs(x),h=y-1.63;
    float width=max(.002,footprint.y*.53);
    float cheek=1.-smoothstep(.004,.041,length(vec2(u-.058,h+.034)));
    outgoingLight*=mix(vec3(1.),vec3(1.12,.78,.72),cheek*.51);
    float beard=(1.-smoothstep(-.104,-.035,h-u*.29))*
      smoothstep(.47,.52,fract(phase*5.24))*(.43+1.17*grain);
    outgoingLight*=1.-.79*beard;
    outgoingLight*=1.-.39*cap*smoothstep(-.045,.062,h);
    float eyelid=h-.002+.09*(.04-u);
    float eyeCorner=1.-smoothstep(.012,.021+width,abs(u-.043));
    float brow=h-.022+13.*(u-.044)*(u-.044);
    float socket=1.-smoothstep(.003,.031,length(vec2((u-.043)*.69,eyelid)));
    outgoingLight*=1.-socket*.52;
    float sclera=(1.-smoothstep(.003,.007+width,abs(eyelid)))*eyeCorner;
    vec3 iris=mix(vec3(.012,.009,.007),vec3(.53,.48,.42),smoothstep(.004,.009,abs(u-.043)));
    outgoingLight=mix(outgoingLight,iris,sclera);
    outgoingLight*=1.-.82*(1.-smoothstep(.002,.006+width,abs(brow)))*
      (1.-smoothstep(.017,.028,abs(u-.043)));
    float smile=phase*4.37+crowdTime*(1.7+variety);
    float opened=.003+.012*smoothstep(.25,.89,cos(smile));
    float lip=h+.069-7.8*x*x;
    float mouth=1.-smoothstep(.68,1.21,length(vec2(x/.033,lip/(opened+width))));
    outgoingLight=mix(outgoingLight,vec3(.054,.012,.012),mouth);
    if(opened>.008&&lip>.0)outgoingLight+=vec3(.58,.48,.41)*mouth;
  }
  if(part==2.||part==6.||part==17.){
    float strands=sin(uv.x*642.+sin(y*58.)+phase);
    outgoingLight*=.66+1.21*grain+.17*strands*(1.-smoothstep(.003,.012,footprint.x));
    if(cap>.5&&z>.092&&abs(x)<.026&&abs(y-1.727)<.014)
      outgoingLight=mix(outgoingLight,vec3(.87),.73);
  }
  outgoingLight*=mix(irradiance(sunlit*facing),vec3(1.),.18)*(.86+.2*N.y);
  outgoingLight+=vec3(.11,.071,.048)*sunlit*edge*dryCity;
  if(part==12.||part==14.){
    float shine=smoothstep(.014,.52,reflect(-eye,N).y);
    outgoingLight=outgoingLight*.42+vec3(.23,.38,.49)*(.044+.71*shine+.46*edge);
  }
`
