import * as T from 'three'
import {gothamAir,skyScatter} from './atmospheric-light.js'
import {sunGlints} from './sun-glints.js'
import {replacePrefix} from './buffer-updates.js'
import {capacity, tireBase, TirePlume} from './tire-plume.js'

function cloudTexture(){
  const N=256,c=document.createElement('canvas');c.width=c.height=N
  const ctx=c.getContext('2d'),pixels=ctx.createImageData(N,N)
  let seed=457
  for(let i=0;i<pixels.data.length;i+=4){
    seed=Math.imul(seed,16807)>>>0
    // The red channel drives the clouds. Use two more bytes for the
    // sub-cell positions of stars without allocating another texture.
    pixels.data[i]=seed>>>24;pixels.data[i+1]=seed>>16&255
    pixels.data[i+2]=seed>>8&255;pixels.data[i+3]=255
  }
  ctx.putImageData(pixels,0,0)
  const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter
  return t
}
// Bake the relief into a cylindrical panorama when entering a circuit.
// Independent ridgelines and folded slopes cost a single texture lookup
// per horizon pixel, including in the rear-view mirrors.
function horizonTexture(trackId){
  const winter=trackId==='kelo',mesa=trackId==='mesa'
  const alpine=trackId==='monza'||winter,desert=trackId==='bahrain'||mesa,forest=trackId==='eifel'
  const drift=trackId==='drift',coast=trackId==='monaco'
  const W=4096,H=160,data=new Uint8Array(W*H*4)
  let seed=alpine?146:desert?347:forest?219:72
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const maxY=coast?.37:winter?.128:mesa?.19:drift?.31:alpine?.235:desert?.10:forest?.196:.166
  const palette=winter ? [[181,201,220],[153,177,198],[128,156,180],[80,113,139]]
    : mesa ? [[227,184,153],[214,156,127],[188,120,93],[162,90,66]]
    : desert
    ? [[220,166,133],[202,146,114],[190,133,105],[171,113,91]]
    : alpine ? [[184,177,177],[151,148,155],[122,130,132],[84,103,105]]
    : forest ? [[159,181,195],[124,155,162],[90,130,124],[61,101,83]]
    : drift ? [[130,137,164],[139,143,159],[100,115,131],[68,89,90]]
    : [[161,180,194],[135,156,168],[102,131,139],[86,112,110]]
  for(let layer=0;layer<4;layer++){
    const height=new Float32Array(W).fill(drift?.46-layer*.106:.62-layer*.137)
    // Periodic, smooth 1-D noise. Shorter wavelengths contribute less
    // on the dunes than on the mountainous courses.
    const roughness=desert?.36:alpine?.59:.49
    for(let k=0;k<8;k++){
      const N=(7+layer*3)<<k,samples=Float32Array.from({length:N},()=>random()-.5)
      for(let x=0;x<W;x++){
        const phase=x*N/W,i=phase|0,r=phase-i,u=r*r*(3-2*r)
        height[x]+=(samples[i]*(1-u)+samples[(i+1)%N]*u)*(drift?.26:.38)*roughness**k
      }
    }
    // A volcanic cone above the pad. Widen the folds down from the crater
    // rim so the snow fingers follow the contours on both faces.
    const cone=drift&&layer===0, summit=W*.451
    if(cone)for(let x=0;x<W;x++){
      const slope=Math.max(0,Math.abs(x-summit)/W-.005)
      height[x]=Math.max(height[x],.25+.65*Math.exp(-13*slope)+.07*height[x]+random()*.013)
    }
    const rgb=palette[layer]
    for(let x=0;x<W;x++){
      let top=height[x]
      // The Alps descend towards the open water southeast of the harbour.
      if(desert && layer<2)top=Math.min(.525-layer*.135,top)+random()*.003
      if(layer===3 && !desert)top+=random()*.018 // distant forest
      if(coast){
        top*=T.MathUtils.smoothstep(Math.cos(2*Math.PI*x/W-2.28),-.51,.42)
        if(top<1/H)continue
      }
      const ceiling=Math.min(H-1,Math.floor(top*H))
      const fall=.32*Math.sin(14*Math.PI*x/W+layer)
      for(let y=ceiling;y>=0;y--){
        const below=top-y/H,idx=4*(x+W*y)
        const u=(x+Math.floor((ceiling-y)*fall+3*Math.sin(below*6)))&(W-1)
        const slope=(height[(u+6)&(W-1)]-height[(u-6)&(W-1)])*10
        const relief=Math.max(-1,Math.min(1,slope))
        const grain=(random()-.5)*(layer*2+3)
        const haze=Math.max(0,1-y/(H*.42))*12
        let snow=alpine&&layer===0 ? Math.min(1,Math.max(0,(y/H-.58+relief*.065+grain*.013)*16)) : 0
        if(cone && y/H>.39){
          const r=(x-summit)/(1.05-y/H)
          const ridge=Math.sin(r*.053)+.67*Math.cos(r*.11)+.35*Math.sin(r*.43)
          const cover=Math.min(1,Math.max(0,(y/H-.73+ridge*.055+grain*.013)*25))
          snow=cover*(1.54+.18*ridge+.36*Math.sign(summit-x))+.14*ridge*Math.min(1,(y/H-.39)*5)
        }
        const light=relief*(alpine?18:10)+grain+haze
        for(let c=0;c<3;c++)data[idx+c]=Math.max(0,Math.min(255,rgb[c]+light+snow*51))
        data[idx+3]=255
      }
    }
  }
  const panorama=new T.DataTexture(data,W,H)
  panorama.wrapS=T.RepeatWrapping
  panorama.magFilter=panorama.minFilter=T.LinearFilter
  panorama.colorSpace=T.SRGBColorSpace
  panorama.needsUpdate=true
  return {panorama,maxY}
}

const conditions={
  tsukuba:{horizon:0xdce7ed,zenith:0x306fb4,sun:0xfff3df,ambient:0xb6aa94,
    rays:0xffefd4,elevation:.85,cover:.5,fog:.00178},
  monza:{horizon:0xf8e0c6,zenith:0x376ca8,sun:0xffdbab,ambient:0xa09b76,
    rays:0xffc680,elevation:.51,cover:.535,fog:.00168},
  monaco:{horizon:0xc2e4f4,zenith:0x0064b7,sun:0xffedc9,ambient:0xe4c9a5,
    rays:0xfff0cb,elevation:1.06,cover:.598,fog:.00194},
  eifel:{horizon:0xbcd5e1,zenith:0x2565a4,sun:0xfff4da,ambient:0xa6b09c,
    rays:0xffe6b7,elevation:.75,cover:.47,fog:.00163},
  mesa:{horizon:0xffd1aa,zenith:0x236da8,sun:0xffdfba,ambient:0xd59270,
    rays:0xffbe78,elevation:.56,cover:.61,fog:.00185},
  kelo:{horizon:0xffecdf,zenith:0x4889c5,sun:0xffedda,ambient:0xb1c4de,
    rays:0xffce97,elevation:.24,cover:.565,fog:.00232},
  drift:{horizon:0xffd8b2,zenith:0x3769a8,sun:0xffdfb5,ambient:0xbe9879,
    rays:0xffbf80,elevation:.44,cover:.55,fog:.00182},
  city:{horizon:0xffdbc2,zenith:0x4379bb,sun:0xffdfbd,ambient:0xb2a1a0,haze:0xb3c6d0,
    rays:0xffbd87,elevation:.48,cover:.57,fog:.0039},
  bahrain:{horizon:0xffbd85,zenith:0x596899,sun:0xffb178,ambient:0xe2ae87,
    rays:0xff984d,elevation:.185,cover:.614,fog:.00146}
}

export function sunDirection(trackId) {
  const {elevation}=conditions[trackId]??conditions.tsukuba
  return new T.Vector3(-.75,elevation,-.55).normalize()
}

// The harbour uses the same direction for the moon's reflection.
export const moonDirection=new T.Vector3(-.24,.275,-1).normalize()

export function atmosphere(scene,trackId='tsukuba',photograph=null,shelter=null,signal=null) {
  const light=conditions[trackId]??conditions.tsukuba
  const ground={monaco:0x115571,mesa:0xae644c,bahrain:0xc4a06f,kelo:0xa3b6cb}
  const skyPhoto=photograph?.userData??{}
  const {panorama,maxY}=photograph||trackId==='gotham'?{panorama:null,maxY:-1}:horizonTexture(trackId)
  const uniforms={
    ...signal?.uniforms,
    noisemap:{value:cloudTexture()},wet:{value:0},ridges:{value:panorama},
    valley:{value:trackId==='eifel'||trackId==='drift'||trackId==='mesa'||trackId==='kelo'},
    maxY:{value:maxY},horizon:{value:new T.Color(light.horizon)},
    zenith:{value:new T.Color(light.zenith)},rays:{value:new T.Color(light.rays)},
    sunDir:{value:sunDirection(trackId)},moonDir:{value:moonDirection},
    night:{value:false},haze:{value:new T.Color()},
    flyover:{value:0},basin:{value:new T.Color(ground[trackId]??0x445837)},
    cover:{value:light.cover}, photograph:{value:photograph},skyTime:{value:0},
    skyTone:{value:new T.Vector3(...(skyPhoto?.balance??[.93,1.11,1.24]))},
    skyFloor:{value:skyPhoto?.floor??.048},sunHeight:{value:skyPhoto?.sunHeight??0}
  }
  const sky=new T.Mesh(new T.SphereGeometry(850,48,24),new T.ShaderMaterial({
    defines:photograph?{PHOTOGRAPHIC_SKY:1}:trackId==='city'?{CITY_BAY:1}:trackId==='gotham'?{GOTHAM_SKY:1}:{},
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`varying vec3 dir;
    void main(){
      dir=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      gl_Position.z=gl_Position.w*.999999;
    }`,
    fragmentShader:`varying vec3 dir;
    uniform sampler2D noisemap, ridges;
    #ifdef PHOTOGRAPHIC_SKY
      uniform sampler2D photograph;
      uniform float skyFloor,sunHeight;
      uniform vec3 skyTone;
    #endif
    uniform float wet,maxY,cover,skyTime,flyover;
    uniform vec3 basin;
    uniform bool valley,night;
    uniform vec3 zenith,horizon,rays,sunDir,moonDir,haze;
    ${skyScatter}
    ${trackId==='gotham'?gothamAir:''}
    ${signal?.shader??''}
    float n(vec2 uv){return texture2D(noisemap,uv/256.).r;}
    float fbm(vec2 p){
      mat2 rot=mat2(1.62,1.21,-1.21,1.62);
      float a=.5*n(p);
      p=rot*p; a+=.26*n(p);
      p=rot*p; a+=.13*n(p);
      p=rot*p; a+=.072*n(p);
      p=rot*p; return a+.038*n(p);
    }
    vec3 nightSky(vec3 d,float t){
      #ifdef GOTHAM_SKY
        vec3 col=cityAir(d,haze);
      #else
        vec3 col=mix(vec3(.0015,.003,.014),haze,exp(-5.8*t));
      #endif
      vec2 wind=vec2(.007,.003)*skyTime;
      float cloud=fbm(d.xz*vec2(3.,6.)/(t+.10)+wind);
      #ifdef GOTHAM_SKY
        vec2 detail=d.xz/(t+.17);
        float ragged=fbm(detail*11.+wind*2.4);
        cloud+=.38*(ragged-.5);
        vec3 underside=cityAfterglow(d)*exp(-2.5*t)*(.5+ragged);
        ${signal?'vec3 beacon=signalLight(d,cloud,ragged);':''}
      #endif
      float veil=smoothstep(.01,.17,t);
      float edge=smoothstep(.46,.69,cloud);
      if(wet>.5){
        vec3 storm=mix(vec3(.003,.007,.016),haze,smoothstep(.25,.85,cloud));
        #ifdef GOTHAM_SKY
          return mix(col,storm+underside,veil)${signal?'+beacon':''};
        #endif
        return mix(haze,storm,veil);
      }
      // Stereographic coordinates keep the field fixed in the sky with
      // no seam at north or pole overhead. Filter to the camera's pixels.
      vec2 p=d.xz*116./(1.+t);
      vec3 seed=texelFetch(noisemap,ivec2(floor(p))&ivec2(255),0).rgb;
      float size=clamp(length(dFdx(p))*.9,.058,.20);
      float point=length(fract(p)-(.2+.6*seed.gb))/size;
      float star=smoothstep(.947,1.,seed.r)*exp(-3.*point*point);
      float r=distance(d,moonDir);
      float halo=aerosolPhase(clamp(dot(d,moonDir),-1.,1.),.86);
      vec3 glow=vec3(.52,.73,1.)*(.0011*halo+.17*exp(-52.*r));
      col+=glow+vec3(.56,.76,1.)*star*.73*veil;
      if(r<.019){
        vec2 uv=(d.xy-moonDir.xy)*1.6+.5;
        float maria=textureLod(noisemap,uv,0.).r+.42*textureLod(noisemap,uv*3.,0.).r;
        vec3 disc=vec3(.83,.91,1.)*(.63+.55*smoothstep(.26,.95,maria));
        col=mix(col,disc,1.-smoothstep(.015,.017,r));
      }
      vec3 vapour=mix(vec3(.026,.041,.082),vec3(.005,.011,.03),edge)+glow*.61;
      #ifdef GOTHAM_SKY
        vapour+=underside*(.56+.44*edge);
      #endif
      return mix(col,vapour,.88*veil*edge)${signal?'+beacon':''};
    }
    vec3 daySky(vec3 d,float t,float mu){
      float sun=max(0.,mu);
      vec3 airLight=skylight(t,mu);
      #ifdef PHOTOGRAPHIC_SKY
      // Rotate the panorama to the actual shadow direction. Hide the
      // original terrain below the haze and retain the local ridgelines.
      float az=(atan(d.x,-d.z)-atan(sunDir.x,-sunDir.z))*.15915494;
      float u=.59985+az;
      float v=asin(clamp(t,0.,1.))*.628;
      // Low-sun photos include a strip of local buildings and trees.
      // Reproject the clear hemisphere and align the solar elevation.
      if(sunHeight>0.){
        float y=asin(sunDir.y)*.628;
        v=mix(v*sunHeight/y,sunHeight+(v-y)*(1.-sunHeight)/(1.-y),step(y,v));
      }
      float skyV=skyFloor>.1?skyFloor+v*(1.-skyFloor):max(skyFloor,v);
      vec3 photo=textureLod(photograph,vec2(u,skyV),.1).rgb;
      vec3 col;
      if(wet>.5){
        // Pull a lower deck of moving cloud across the photographed sky.
        // Work from the luminance so a blue patch reads as a darker band.
        vec2 air=d.xz/(.17+t);
        vec2 drift=vec2(.016,.007)*skyTime;
        float cloud=n(air*6.+drift)+.54*n(air*16.+drift*2.)+.23*n(air*37.+drift*4.);
        float light=dot(photo,vec3(.26,.57,.17));
        vec3 storm=mix(vec3(.071,.098,.133),vec3(.34,.389,.443),
          smoothstep(.18,1.69,cloud*.69+light*.73));
        col=mix(airLight,storm,.86*smoothstep(.0,.32,t));
      }else{
        photo*=skyTone;
        if(skyFloor>.5){
          vec2 air=d.xz*vec2(2.62,6.34)/(.15+t)+vec2(.007,.003)*skyTime;
          float vapour=fbm(air+vec2(n(air),n(air*.75))*.76);
          float edge=smoothstep(.49,.76,vapour)*smoothstep(.02,.23,t);
          vec3 cirrus=mix(vec3(1.18,.75,.41),vec3(.37,.286,.32),smoothstep(.43,.83,vapour));
          photo=mix(photo,cirrus,edge*.64);
        }
        photo+=rays*(.07*pow(sun,9.)+.34*pow(sun,150.)+3.*pow(sun,2200.));
        col=mix(airLight,photo,.86*smoothstep(.025,.21,t));
      }
      #else
      vec3 col=airLight;
      vec2 p=d.xz*vec2(2.65,4.)/(t+.047);
      vec2 warp=vec2(n(p*1.65),n(p*.83+13.))-.5;
      p+=warp*.52;
      // A drifting low deck casts a soft shadow into its own bulk.
      // Wind shears the wispy boundary faster than the cloud core.
      p+=vec2(.025,.009)*skyTime;
      vec2 detail=p*6.7+warp*2.1+vec2(.032,-.013)*skyTime;
      float fringe=abs(2.*n(detail)-1.)+.48*abs(2.*n(detail*2.3)-1.);
      float water=fbm(p)-.105*(fringe-.73);
      float clouds=smoothstep(mix(cover-.045,.25,wet),.73,water);
      float rim=clamp(3.2*(water-fbm(p+sunDir.xz*.38))+.46,0.,1.);
      vec3 white=mix(vec3(.72,.765,.8),mix(rays,vec3(1.),.59)*1.3,rim);
      white=mix(white,mix(vec3(.22,.265,.322),vec3(.58,.64,.675),rim),wet);
      white*=1.-.28*smoothstep(.51,.75,water);
      white+=rays*(.55*rim*pow(sun,12.)*(1.-wet));
      col=mix(col,white,clouds*smoothstep(.02,.18,t));
      float glare=.17*pow(sun,96.)+1.45*pow(sun,1200.);
      col+=(rays*glare+vec3(3.)*smoothstep(.99990,.99995,sun))*(1.-.61*clouds)*(1.-wet);
      #endif
      return col;
    }
    void main(){
      vec3 d=normalize(dir);
      float t=max(0.,d.y);
      float sun=clamp(dot(d,sunDir),-1.,1.);
      vec3 lo=night?haze:mix(horizon,vec3(.46,.535,.61),wet);
      vec3 col=night?nightSky(d,t):daySky(d,t,sun);
      #ifndef PHOTOGRAPHIC_SKY
      if(d.y<maxY){
        vec2 uv=vec2(atan(d.x,-d.z)*.15915494+.5,t/maxY);
        vec4 ridge=texture2D(ridges,uv);
        // Outside the silhouette the atlas is transparent black.
        vec3 terrain=ridge.rgb/max(ridge.a,.001);
        if(night){
          float relief=dot(terrain,vec3(.27,.58,.15));
          terrain=lo*(.13+.77*relief+.28*wet);
        }else{
          terrain=mix(terrain,lo,.10+.13*max(0.,sun)+.47*wet);
          terrain+=rays*.16*pow(max(0.,sun),12.)*(1.-wet);
        }
        col=mix(col,terrain,ridge.a);
      }
      // Blend the lowest ridge into the same haze as distant 3D trees.
      // On a descent a significant part of the view can be below level.
      if(valley && d.y<.04)
        col=mix(col,lo,.73*(1.-smoothstep(-.14,.04,d.y)));
      #ifdef CITY_BAY
        // The water and far islands disappear into sea mist. Match the
        // panorama at the horizon so it never cuts across the 3D islands.
        col=mix(haze,col,smoothstep(.003,.115,d.y));
      #endif
      #endif
      // From above, the horizon alone leaves a void beyond the terrain
      // strips. Extend them into a valley using the sky's noise texture.
      // Anchor it in world space as the shot turns and descends.
      if(flyover>0. && d.y<-.08){
        vec2 ground=cameraPosition.xz-d.xz*cameraPosition.y/d.y;
        vec2 cell=ground*.004;
        cell+=vec2(fbm(cell),fbm(cell+24.))*1.7;
        float ridge=fbm(cell)+.25*fbm(cell*5.);
        float grain=fbm(ground*.17);
        vec3 land=basin*(.32+1.2*ridge)*(.55+.85*grain);
        land=mix(land,haze,.055+.12*wet);
        if(night)land=land*vec3(.057,.094,.172)+.1*haze;
        col=mix(col,land,flyover*smoothstep(.08,.4,-d.y));
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  }))
  sky.name='Sky'
  sky.renderOrder=8;sky.frustumCulled=false;scene.add(sky)
  const hemi=new T.HemisphereLight(0xfffaff,light.ambient,2)
  const sun=new T.DirectionalLight(light.sun,2.15)
  sun.position.copy(uniforms.sunDir.value);scene.add(hemi,sun)
  const glints=sunGlints(scene,sun)
  const trails=photograph||shelter
  const count=trails?4850:1850, pos=new Float32Array(count*6),geo=new T.BufferGeometry()
  for(let i=0;i<pos.length;i+=6){
    const x=(Math.random()-.5)*44,z=(Math.random()-.5)*44,y=Math.random()*16
    // Both endpoints must wrap together or a drop can stretch across
    // the view as its head crosses the edge of the camera's rain volume.
    pos.set([x,y,z,x,y,z],i)
  }
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  const rain=new T.LineSegments(geo,new T.ShaderMaterial({
    uniforms:{time:uniforms.skyTime,velocity:{value:new T.Vector2()},night:uniforms.night,...shelter?.uniforms,...shelter?.lamps},
    defines:trails?{RAIN_TRAILS:1}:{},transparent:true,depthWrite:false,
    vertexShader:(shelter?shelter.shader+shelter.litDrops:'')+`
      uniform float time;
      uniform vec2 velocity;
      uniform bool night;
      varying float fade;
      varying vec3 tint;
    void main(){
      vec3 p=position;
      p.xz=mod(p.xz-cameraPosition.xz+22.+time*vec2(2.,1.1),44.)-22.+cameraPosition.xz;
      float floorY=cameraPosition.y-7.;
      #ifdef RAIN_TRAILS
        float seed=fract(position.z*11.89+position.y*3.13);
        float fall=8.+9.*seed;
        p.y=mod(p.y-time*fall-floorY,16.)+floorY;
        vec3 travel=vec3(2.-velocity.x,-fall,1.1-velocity.y);
        float tail=mod(float(gl_VertexID),2.);
        float depth=distance(p,cameraPosition);
        p+=tail*travel*(.006+.007*seed);
        fade=(.088+.22*seed)*mix(.24,1.,tail)*smoothstep(1.64,4.,depth)*(1.-smoothstep(14.,26.,depth));
      #else
        p.y=mod(p.y-time*16.-floorY,16.)+floorY;
        p+=mod(float(gl_VertexID),2.)*vec3(.035,-.29,.02);
        fade=.32*smoothstep(1.5,5.,distance(p,cameraPosition));
      #endif
      tint=night?vec3(.42,.55,.72):vec3(.78,.86,.93);
      #ifdef RAIN_ROOF
        lightRain(p,tint,fade);
      #endif
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,fragmentShader:`varying float fade;varying vec3 tint;void main(){
      gl_FragColor=vec4(tint,fade);
    }`
  }))
  if(trails){
    // Measure the lens itself, so the rain falls straight past a stationary
    // replay camera. Ignore mirror renders and jumps between cameras.
    const last=new T.Vector3(),velocity=rain.material.uniforms.velocity.value
    let stamp=-Infinity
    rain.onBeforeRender=(renderer,scene,camera)=>{
      const target=renderer.getRenderTarget()
      if(target&&!target.isCityView)return
      const now=uniforms.skyTime.value,dt=now-stamp
      if(!dt)return
      const delta=last.sub(camera.position)
      if(dt<.26&&delta.lengthSq()<(dt*129)**2)velocity.set(-delta.x/dt,-delta.z/dt)
      else velocity.set(0,0)
      last.copy(camera.position)
      stamp=now
    }
  }
  rain.frustumCulled=false;scene.add(rain)
  let direct,fill,reflection
  function illuminate(shade,restart=false){
    const wet=uniforms.wet.value
    sun.intensity=direct*(1-shade)
    hemi.intensity=fill*(1-.38*shade)
    scene.environmentIntensity=reflection*(1-.67*shade)
    glints.set(wet||uniforms.night.value?0:1-shade,restart)
    rain.visible=!!wet&&shade<.5
  }
  return {
    scatter:glints.scatter,
    light:sun,
    flyover:uniforms.flyover,
    set(wet,night=false){
      uniforms.wet.value=+wet;uniforms.night.value=night
      const fog=photograph?(wet?0x92a2b1:skyPhoto.fog??0x98b4c8):(wet?0xabbaca:light.haze??light.horizon)
      const density=photograph?(wet?.00218:skyPhoto.density??.00131):(wet?.0057:light.fog)
      scene.fog=new T.FogExp2(night?(wet?0x26374e:0x293957):fog,density*(night?1.2:1))
      if(trackId==='gotham')scene.fog.density=wet?.0036:.00268
      uniforms.haze.value.copy(scene.fog.color)
      sun.position.copy(night?uniforms.moonDir.value:uniforms.sunDir.value)
      sun.color.setHex(night?0xc4dcff:wet?0xe7eef9:light.sun)
      hemi.color.setHex(night?0xadcaff:0xfffaff)
      hemi.groundColor.setHex(night?0x696e92:wet?0x959eab:light.ambient)
      direct=night?(wet?.12:.58):wet?.62:2.04
      fill=night?.51:wet?1.78:1.85
      reflection=night?(wet?.074:.092):wet?.33:.48
      if(trackId==='gotham'){
        // Neon signs and streetlamps add fill at car height.
        fill=wet?1.03:1.24
        reflection=wet?.22:.28
      }
      illuminate(0,true)
    },
    step(dt,s,cover=0){
      uniforms.skyTime.value+=dt
      if(trackId==='city'||trackId==='gotham')illuminate(cover)
      if(trackId==='monaco'){
        // Allow an instant for the eye to adapt at the two tunnel portals.
        const shade=T.MathUtils.smoothstep(Math.min(s-1505,1795-s),0,13)
        illuminate(shade)
      }
    },
    dispose(){
      scene.remove(sky,hemi,sun,rain)
      sky.material.dispose();sky.geometry.dispose()
      rain.material.dispose();geo.dispose()
      panorama?.dispose();uniforms.noisemap.value.dispose()
      hemi.dispose();sun.dispose()
      glints.dispose()
    }
  }
}

// Two cross sections on the same ribbon. Sand piles up at the edges
// of the compressed tread. Rubber darkens only where the tire skids.
function treadTexture(){
  const canvas=document.createElement('canvas')
  canvas.width=64;canvas.height=4
  const ctx=canvas.getContext('2d')
  const sand=ctx.createLinearGradient(0,0,64,0)
  for (const [u,color] of [[0,'#ffedc000'],[.09,'#ffedc04d'],[.18,'#58371755'],
    [.26,'#65411d30'],[.5,'#65411d21'],[.76,'#65411d32'],[.85,'#5837174e'],
    [.93,'#ffedc033'],[1,'#ffedc000']]) sand.addColorStop(u,color)
  ctx.fillStyle=sand;ctx.fillRect(0,0,64,2)
  ctx.fillStyle='#090c0f78';ctx.fillRect(0,2,64,2)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  return map
}

export function tireEffects(scene){
  // All four tires share the same bounded ribbon and particle buffers.
  const size=2304,geom=new T.BufferGeometry()
  const data=new Float32Array(size*30)
  const attr=new T.InterleavedBuffer(data,5).setUsage(T.DynamicDrawUsage)
  geom.setAttribute('position',new T.InterleavedBufferAttribute(attr,3,0))
  geom.setAttribute('uv',new T.InterleavedBufferAttribute(attr,2,3))
  geom.setDrawRange(0,0)
  const marks=new T.Mesh(geom,new T.MeshBasicMaterial({map:treadTexture(),side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
  marks.material.forceSinglePass=true
  marks.frustumCulled=false;scene.add(marks)
  const plume=new TirePlume(), wake=plumeMesh(scene,plume)
  const last=Array.from({length:4},()=>({active:false}))
  let cursor=0
  return {
    prepare(){wake.prepare()},
    visible(active){marks.visible=active;wake.visible(active)},
    reset(){
      for(const tire of last)tire.active=false
      geom.setDrawRange(0,0);cursor=0
      plume.reset();wake.sync()
    },
    step(car,dt,streetSpray){plume.step(car,dt,streetSpray)},
    update(car,track){
      wake.sync()
      const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
      const slicks=car.slicks?.active
      for(let i=0;i<4;i++){
        const front=i<2, slip=slicks?car.slicks.slip[i]:front?car.frontSlip:car.rearSlip
        const sliding=car.speed>2&&(slip>.34||(!slicks&&!front&&car.drifting))
        const prev=last[i], contact=car.tireContacts[i]
        if(slicks&&!car.suspension.normal[i]){prev.active=false;continue}
        const sand=contact?.surface==='gravel'
        // Desert circuits keep their own long-lived, terrain-fitted prints.
        if(contact?.soil||(sand&&track?.gravelBed)){prev.active=false;continue}
        if(sand ? car.speed<.1 : !sliding||contact?.grip<.8){prev.active=false;continue}
        const {across:off,along}=car.suspension.centers[i]
        const x=car.x+c*off-s*along,z=car.z-s*off-c*along
        const y=tireBase(car,i,x-car.x,z-car.z)+(sand ? -.004 : .013+(contact?.height??0))
        const width=sand ? .205 : .115, dx=c*width, dz=-s*width
        const road=contact??car.suspension.road
        const dy=road?.grade ? road.grade*(road.nz*dx-road.nx*dz) : 0
        if(prev.active && prev.sand===sand){
          // Distance sampling keeps the buffer from filling at low speed.
          if((x-prev.x)**2+(z-prev.z)**2<.01)continue
          const k=(cursor++%size)*30, v=sand ? .75 : .25
          data.set([prev.x-prev.dx,prev.y-prev.dy,prev.z-prev.dz,0,v, prev.x+prev.dx,prev.y+prev.dy,prev.z+prev.dz,1,v,
            x-dx,y-dy,z-dz,0,v, x+dx,y+dy,z+dz,1,v],k)
          data.copyWithin(k+20,k+5,k+15)
          attr.addUpdateRange(k,30)
          attr.needsUpdate=true;geom.setDrawRange(0,Math.min(cursor,size)*6)
        }
        prev.active=true;prev.sand=sand
        prev.x=x;prev.y=y;prev.z=z;prev.dx=dx;prev.dy=dy;prev.dz=dz
      }
    }
  }
}

// One instanced draw for airborne material and the much smaller pieces
// of gravel. Compute the billboard in view space so the same batch works
// for the chase camera and the rear-view mirror.
function plumeMesh(scene, plume) {
  const quad = new T.PlaneGeometry(1, 1)
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('uv', quad.attributes.uv)
  const data = new Float32Array(12*capacity)
  const instances = new T.InstancedInterleavedBuffer(data,12).setUsage(T.DynamicDrawUsage)
  for (const [name, start] of [['origin',0], ['tint',4], ['detail',8]]) {
    geometry.setAttribute(name, new T.InterleavedBufferAttribute(instances,4,start))
  }
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{noiseMap:{value:cloudTexture()}},
    vertexShader:`
      attribute vec4 origin, tint, detail;
      varying vec2 tex, offset;
      varying vec4 shade;
      varying float ground, grain;
      void main(){
        vec4 center=modelViewMatrix*vec4(origin.xyz,1.);
        // Positive height marks solid particles. A signed width separates
        // luminous rim streaks from gravel in the same particle buffer.
        bool spark=origin.w<0.;
        grain=spark?2.:step(0.,detail.w);
        vec2 corner=position.xy;
        if(grain>0.){
          // A short exposure streak along the projected flight path.
          vec2 v=(mat3(viewMatrix)*detail.xyz).xy;
          float speed=length(v);
          vec2 dir=speed>.01?v/speed:vec2(1.,0.);
          float width=abs(origin.w);
          float trail=spark?min(.36,speed*.032):min(.065,speed*.005);
          corner=dir*corner.x*(width+trail)
            +vec2(-dir.y,dir.x)*corner.y*width*.72;
        }else{
          float c=cos(detail.x), s=sin(detail.x);
          corner=mat2(c,s,-s,c)*corner*origin.w;
        }
        tex=uv;
        offset=detail.yz;
        shade=tint;
        shade.a*=smoothstep(.5,1.65,-center.z);
        // Height above local ground is stored as a magnitude.
        ground=abs(detail.w)+dot(viewMatrix[1].xy,corner);
        center.xy+=corner;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      uniform sampler2D noiseMap;
      varying vec2 tex, offset;
      varying vec4 shade;
      varying float ground, grain;
      float noiseAt(vec2 p){return texture2D(noiseMap,p/256.).r-.5;}
      void main(){
        vec2 q=tex*2.-1.;
        float r2=dot(q,q);
        if(r2>=1.||ground<=0.)discard;
        vec4 color=shade;
        if(grain>0.){
          color.a*=1.-smoothstep(.46,1.,r2);
          if(grain>1.){
            color.rgb*=mix(vec3(1.,.24,.04),vec3(1.25),tex.x);
            color.a*=smoothstep(0.,.64,tex.x);
          }
        }else{
          // Warp the edge and the wisps inside it at different rates.
          vec2 p=q*2.8+offset;
          float n=noiseAt(p)+.58*noiseAt(2.1*p+.4*offset)
              +.32*noiseAt(4.5*p)+.18*noiseAt(9.2*p);
          float density=1.-smoothstep(.04,1.,r2-.51*n);
          color.a*=density*(1.-smoothstep(.62,1.,r2))*clamp(.63+1.08*n,.04,1.);
          color.a*=smoothstep(0.,.19,ground);
          color.rgb*=.64+.43*smoothstep(.03,1.55,ground)+.22*n;
        }
        gl_FragColor=color;
        #include <colorspace_fragment>
      }`
  })
  const mesh = new T.Mesh(geometry,material)
  mesh.name='Tire plume'
  mesh.frustumCulled=false
  mesh.renderOrder=3
  mesh.visible=false
  scene.add(mesh)
  const colors = {
    engine:new T.Color(0x515968), steam:new T.Color(0xe1e8f2), spark:new T.Color(0xffc150),
    smoke:new T.Color(0xeaf0f6), sand:new T.Color(0xd5b88c),
    dirt:new T.Color(0xce8357), snow:new T.Color(0xe2efff),
    grass:new T.Color(0x989060), mist:new T.Color(0xcbd5df), grain:new T.Color(0x936b3c),
  }
  return {
    prepare(){mesh.visible=true;geometry.instanceCount=1},
    visible(active){mesh.visible=active&&plume.count>0},
    sync(){
      const n=plume.count
      mesh.visible=n>0
      geometry.instanceCount=n
      if (!n) return
      for (let i=0; i<n; i++) {
        const p=plume.particles[i], j=i*12
        const age=p.age, progress=age/p.life, spark=p.kind==='spark', grain=p.kind==='grain'
        const color=colors[p.kind], light=spark?1.4+.32*p.shade:
          (scene.userData.night?.21:1)*(1+p.shade*(grain ? .68 : .16))
        data[j]=p.x;data[j+1]=p.baseY+p.y;data[j+2]=p.z
        data[j+4]=color.r*light;data[j+5]=color.g*light;data[j+6]=color.b*light
        if(grain||spark){
          // White-hot flecks turn orange before they go out. Use the
          // gravel streak shader so damaged wheels need no extra draw.
          data[j+3]=spark?-p.size:p.size
          if(spark){
            data[j+5]*=1.8-1.65*progress
            data[j+6]*=7*(1-progress)**3
          }
          data[j+7]=p.alpha*Math.min(1,5*(1-progress))
          const vx=spark?p.vx-p.carVX:p.vx,vz=spark?p.vz-p.carVZ:p.vz
          data[j+8]=vx;data[j+9]=p.vy+p.gx*vx+p.gz*vz;data[j+10]=vz;data[j+11]=p.y
        }else{
          const rise=1-Math.exp(-6*age)
          data[j+3]=p.size*(.45+1.26*rise+1.5*age)
          data[j+7]=p.alpha*Math.min(1,age*24)*(1-progress)**(p.kind==='sand' ? 2.05 : 1.55)
          data[j+8]=p.angle+p.spin*(.21*rise+.13*age)
          data[j+9]=p.shade*93+age*.82
          data[j+10]=p.angle*34-age*.53
          data[j+11]=-p.y
        }
      }
      replacePrefix(instances,n)
    }
  }
}
