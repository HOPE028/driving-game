import * as T from './vendor/three.core.min.js'
import {replacePrefix} from './buffer-updates.js'
import {createCrowdAudio} from './monaco-audio.js'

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

function fanMaterial(clock,maximum,map) {
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  if(map)material.defines={MONACO_VOLUME:1}
  if(map?.street)material.defines.CITY_WALK=1
  material.onBeforeCompile=shader=>{
    shader.uniforms.crowdTime=clock
    shader.uniforms.raceDay=maximum
    shader.vertexShader=`
      #ifdef MONACO_VOLUME
        ${map?.walkingMotion||''}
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
      #ifdef MONACO_VOLUME
        bool walking=pose>=3.;
        bool seated=pose>=2.&&!walking;
        if(seated)pose-=2.;
        if(walking)pose=.05;
      #endif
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
        #ifdef CITY_WALK
          // Keep the face and clothing constant as the person moves.
          variant=motion.z;
        #endif
        fanStyle=vec4(fabric,phase,cap.w,variant);
        fanNormal=normal;
        // Separate face and body proportions so a stand reads as a mix of
        // individuals. Work in local space before the two arm rotations.
        float fit=fract(phase*3.13);
        float cut=fract(phase*6.33);
        float slim=step(.59,cut);
        bool head=arm==0.&&fabric!=20.&&fabric<23.&&(position.y>1.51||fabric==17.);
        if(head){
          // Jaw width and hairlines vary independently of shoulder breadth.
          float jaw=1.-smoothstep(1.518,1.631,position.y);
          transformed.x*=.84+.11*variant-jaw*(slim*.11+.097*fract(phase*6.11));
          transformed.z*=.93;
          transformed.y=1.559+(position.y-1.519)*(.81+.10*fract(phase*1.81));
          if((fabric==2.||fabric==21.)&&cap.w<.5){
            float wave=sin(phase*18.+position.x*99.+position.z*67.);
            float volume=fract(phase*11.75);
            transformed.x+=.018*(volume-.48)+.007*wave;
            transformed.y+=smoothstep(1.61,1.79,position.y)*(.082*volume-.031+.014*wave);
            transformed.z+=.009*wave;
          }
        }
        if(fabric==20.)tint=skin.rgb;
        if(fabric==21.)tint=cap.w>.5?vec3(.032,.02,.014):cap.rgb;
        if(fabric==22.){
          if(variant<.58||marshal)transformed=vec3(0.,1.41,0.);
          tint=mix(tint,vec3(.83),cut>.72?.85:.052);
        }
        if(!marshal){
          // Diversify the silhouettes as well as the kit and skin tones.
          if(arm==0.&&(fabric==0.||fabric==4.||fabric==16.||fabric==19.||fabric==11.)){
            float waist=1.-smoothstep(.0,.28,abs(position.y-1.085));
            float gather=sin(67.*position.y+phase+position.x*8.);
            transformed.z+=waist*(fit*.035+.006*gather);
            if(fabric==4.||fabric==16.||fabric==19.)transformed.z+=.014;
            transformed.x*=1.+waist*((fit-.43)*.39-.11*slim);
            if(fabric==0.)transformed.y+=.024*position.x*sin(phase*27.);
          }
          if(!head)transformed.z*=.79+fit*.3-.072*slim;
          if(arm!=0.&&fabric!=8.&&fabric!=9.&&fabric!=10.){
            transformed.x=mix(.226*arm,transformed.x,.91-.13*slim);
            if(cut>.84&&fabric==0.)tint=skin.rgb;
            if(cut>.84&&fabric==11.&&position.y>1.2)transformed=vec3(.226*arm,1.23,0.);
          }
          if(fabric==3.){
            tint=mix(vec3(.018,.028,.05),vec3(.16,.24,.32),fract(phase*4.7));
            if(phase<1.05)tint=vec3(.55,.46,.32);
            if(phase>4.2&&position.y<.52)tint=skin.rgb;
          }
        }
        if(fabric==7.&&!marshal&&cut<.19)tint=shirt.rgb;
        if(fabric==16.) tint=vec3(.018,.021,.026);
        if(!marshal&&variant>.56&&(fabric==16.||fabric==4.||fabric==19.))
          transformed=vec3(0.,1.19,0.);
        if(fabric==17.){
          if(cap.w>0.||slim<.5)transformed=vec3(0.,1.65,0.);
          else if(position.y<1.48){
            transformed.y-=.16*variant;
            transformed.x+=.069*sin(phase*5.6);
          }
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
        #ifdef CITY_WALK
          if(fabric==3.&&phase>4.2)tint=mix(vec3(.023,.029,.048),vec3(.14,.11,.096),variant);
          if(fabric==7.&&variant<.71)tint=shirt.rgb*.92;
          if(fabric>=26.){
            tint=fabric==26.?vec3(.047,.028,.022):mix(vec3(.17,.096,.057),vec3(.04,.07,.088),variant);
          }else if(fabric>=23.){
            tint=fabric==23.?canopy.rgb:fabric==24.?canopy.rgb*.71:vec3(.037,.044,.058);
          }
        #endif
      #endif
      vColor.rgb=tint*abs(color.z)*shirt.w;

      vec2 viewer=cameraPosition.xz-seat.xz;
      float nearby=raceDay*(1.-smoothstep(13.,46.,length(viewer)));
      float beat=phase+crowdTime*(4.8+phase*.62);
      float cheer=marshal?0.:smoothstep(.28,.69,pose+.31*nearby);
      vec2 centre=seat.xz,front=stance.xy;
      #ifdef MONACO_VOLUME
        // Keep attentive onlookers between little groups of cheering fans.
        float response=.5+.5*sin(phase*3.2+crowdTime*(1.07+.16*phase));
        cheer=smoothstep(.54,.89,pose+nearby*.17)*mix(.24,1.,smoothstep(.05,.58,response));
        if(pose>=.84&&phase<3.6)cheer=.94;
        float pace=0.,stride=0.,lower=0.;
        if(walking){
          vec4 gait=walkAt(crowdTime,phase,seat.w);
          centre+=stance.xy*gait.x;
          front=bend(gait.y)*front;
          pace=gait.z;
          stride=gait.w;
          float planted=1.26*(.25-mod(stride,.5));
          lower=pace*(.841-sqrt(.835*.835-planted*planted));
          nearby*=.19;
        }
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
            if(seated&&pose<.63){
              elbow=1.04+.14*sin(phase);
              swing=.31+.06*sin(beat*.23);
              spread=arm*.092;
            }else if(pose>.39&&pose<.54){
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
          if(walking){
            swing=-.1-.37*arm*pace*cos(6.283185*stride);
            elbow=.29;
            spread=-.067*arm;
            #ifdef CITY_WALK
              if(arm>0.&&canopy.w>.5){
                swing=.25;
                elbow=1.76;
                spread=.07;
              }
            #endif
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
        #ifdef CITY_WALK
          lean*=.28;
        #endif
        if(!head)transformed.x*=.87+.18*fit-.11*slim;
        else{
          float tilt=.076*sin(phase*7.6)+.039*cos(beat*.31);
          transformed.yz=vec2(1.576,.0)+bend(tilt)*(transformed.yz-vec2(1.576,.0));
          fanNormal.yz=bend(tilt)*fanNormal.yz;
        }
        #ifdef CITY_WALK
          transformed.z+=weight*((walking?.04:.018)+lean);
        #else
          transformed.z+=weight*(.074+lean+.049*nearby);
        #endif
        transformed.x+=weight*lean*.63;
        transformed.y-=weight*.018*abs(sin(phase));
        bool legPart=arm==0.&&(fabric==3.||fabric==5.||fabric==18.||(fabric==11.&&position.y<.4));
        if(seated){
          // Rotate the thigh at the knee and translate the pelvis, torso,
          // and arms together. Leave the shoes on the tread in front.
          if(legPart){
            float along=clamp(position.y-.485,0.,.42);
            float angle=1.41*smoothstep(.43,.559,position.y)*(1.-smoothstep(.8,.96,position.y));
            vec2 depth=bend(angle)*vec2(0.,transformed.z);
            transformed.y=position.y-.84*along+depth.x;
            transformed.z=.246+.048*smoothstep(.0,.48,position.y)-.987*along+depth.y;
            fanNormal.yz=bend(angle)*fanNormal.yz;
          }else{
            transformed.y-=.353;
            transformed.z+=-.12+.104*max(0.,position.y-.96);
          }
        }else if(walking){
          if(legPart){
            // Solve hip and knee angles from each ankle. During contact
            // the shoe moves back exactly as fast as the body advances.
            vec2 foot=ankle(stride,step(position.x,0.),pace);
            float lift=foot.x,reach=foot.y;
            float rise=.835-lower-lift;
            float span=clamp(length(vec2(rise,reach)),.06,.835);
            float hip=atan(reach,rise)+acos(clamp((.435*.435+span*span-.16)/(.87*span),-1.,1.));
            float knee=-acos(clamp((span*span-.435*.435-.16)/(.87*.4),-1.,1.));
            if(position.y<=.15){
              transformed.yz+=vec2(lift,reach);
            }else{
              float bendKnee=knee*(1.-smoothstep(.443,.55,position.y));
              vec2 shin=bend(bendKnee)*(transformed.yz-vec2(.49,0.));
              vec2 thigh=vec2(.925-lower,0.)+bend(hip)*(shin-vec2(.435,0.));
              float waist=smoothstep(.76,.94,position.y);
              transformed.yz=mix(thigh,vec2(transformed.y-lower,transformed.z*.76),waist);
              transformed.x*=1.-.16*waist;
              fanNormal.yz=bend(hip+bendKnee)*fanNormal.yz;
            }
          }else transformed.y-=lower;
        }
        // Eyes, lanyards and hair move with the upper body as it turns.
        float look=.22*sin(phase*9.45)+.11*cos(beat*.26);
        float turnChest=look*smoothstep(.77,1.3,position.y);
        if(arm!=0.)turnChest=look;
        if(head)turnChest+=look*.83;
        transformed.xz=bend(turnChest)*transformed.xz;
        fanNormal.xz=bend(turnChest)*fanNormal.xz;
      #endif
      // Nearby fans follow the passing car, keeping their feet planted.
      float turn=clamp(dot(viewer,vec2(front.y,-front.x))*.069,-.67,.67);
      front=bend(weight*turn*nearby)*front;
      #ifdef MONACO_VOLUME
        if(head)
          front=bend(.35*turn*nearby+.1*sin(phase+crowdTime*1.9))*front;
      #else
        if(fabric==4. && marshal) transformed.x*=2.8;
        if(color.z<0.) front=normalize(viewer+vec2(.001));
      #endif
      transformed.xz=mat2(front.y,-front.x,front.x,front.y)*transformed.xz;
      transformed=vec3(centre.x,seat.y,centre.y)+seat.w*transformed;
      #ifdef MONACO_VOLUME
        fanWorld=transformed;
        fanNormal.xz=mat2(front.y,-front.x,front.x,front.y)*fanNormal.xz;
        #ifdef CITY_WALK
          clothDetail=1.-smoothstep(32.,40.,distance(cameraPosition,seat.xyz));
          if((fabric>=23.&&fabric<26.&&canopy.w==0.)||(fabric>=26.&&motion.w==0.))
            transformed=seat.xyz;
        #endif
      #endif
    `)
  }
  return material
}

// One cloth draw per circuit. The pole edge stays fixed. Phase varies with
// world position so the crests of the waves travel down a line of flags.
function pennants(clock,maximum,ultra,b) {
  const positions=[], colors=[], uv=[], indices=[], breeze=[], craft=[]
  const columns=ultra?16:12, rows=ultra?4:2
  function add([x,y,z],p) {
    const along=.52*p.nx-1.72*p.nz, back=.52*p.nz+1.72*p.nx
    for(let j=0;j<rows;j++)for(let i=0;i<=columns;i++) {
      const t=i/columns, a=positions.length/3
      for(const k of [0,1]) {
        const h=(j+k)/rows
        positions.push(x+t*along,y+3.32-(ultra?1.23:1.07)*(1-h),z+t*back)
        uv.push(t,h)
        if(ultra){
          breeze.push(-back/1.797,along/1.797)
          craft.push(p.craft||0)
        }
        if(b.fabric)colors.push(1,1,1)
        else if(j>=rows/2)colors.push(.95,.008,.038)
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
    if(ultra){
      geometry.setAttribute('windNormal',new T.Float32BufferAttribute(breeze,2))
      geometry.setAttribute('craft',new T.Uint8BufferAttribute(craft,1))
    }
    geometry.setIndex(indices)
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
    if(b.fabric)material.map=b.fabric.mat.map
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
    flag.name=(b.map?.title??'Monaco')+' flags'
    return flag
  }
  return {add,mesh}
}

const shirts=[0xea2539,0xef343e,0xf97d25,0x183953,0xf4ede2,0xe8eaf4,0x169e9e,
  0x2978ce,0x1f2840,0xeeeeea,0xffbc1d,0xc21530,0x111829,0x5fadb8]
const trackside=[...shirts,0xcdd4cc,0x1e2124,0xfaf5e9,0xae3039,0xcdcfda,
  0x213648,0xeb8478,0x26374c,0x323239,0xdbd6ca,0x8ea29a,0xdaaf79,0x912f26]
const complexions=[0xffcb98,0xc88660,0x8d543a,0xedb486,0xe49b74,0xb27453,0x724433]
const hair=[0x371f18,0xd6a565,0x492d24,0x282024,0x965134,0x584c44]

// Keep each of the three near spectator shapes in the same vertex and
// index buffers. Each draw uses one range and a camera-specific list
// of people, regardless of how many grandstands are in view.
function nearSpectators(spectator){
  const shapes=[spectator(0),spectator(1),spectator(2)]
  const vertices=shapes.reduce((n,s)=>n+s.position.count,0)
  const indices=shapes.reduce((n,s)=>n+s.index.count,0)
  const Index=vertices>65535?T.Uint32BufferAttribute:T.Uint16BufferAttribute
  const result={ranges:[],index:new Index(indices,1)}
  const keys=['position','normal','color']
  for(const key of keys)result[key]=new T.Float32BufferAttribute(vertices*3,3)
  let base=0,start=0
  for(const shape of shapes){
    for(const key of keys)result[key].array.set(shape[key].array,3*base)
    const {array,count}=shape.index
    for(let i=0;i<count;i++)result.index.array[start+i]=base+array[i]
    result.ranges.push({start,count})
    start+=count
    base+=shape.position.count
  }
  return result
}

function people(instances){
  const attributes={}
  for(const [i,key] of ['seat','stance','shirt','skin','cap'].entries())
    attributes[key]=new T.InterleavedBufferAttribute(instances,4,i*4)
  if(instances.stride===21)attributes.craft=new T.InterleavedBufferAttribute(instances,1,20)
  return attributes
}

function geometryFor(shape,instances,bounds) {
  const geometry=new T.InstancedBufferGeometry()
  geometry.setIndex(shape.index)
  geometry.setAttribute('position',shape.position)
  if(shape.normal)geometry.setAttribute('normal',shape.normal)
  geometry.setAttribute('color',shape.color)
  Object.assign(geometry.attributes,people(instances))
  geometry.boundingSphere=bounds
  geometry.instanceCount=instances.count
  return geometry
}

export {fanMaterial as peopleMaterial,geometryFor as peopleGeometry}

export function createCrowd(scene,b,{point,block,randomSequence},ultra=false) {
  const clock={value:0}, maximum={value:+ultra}, flags=pennants(clock,maximum,ultra,b)
  const material=fanMaterial(clock,maximum,b.map)
  const title=b.map?.title??'Monaco'
  const banks=b.map?.seatBanks(scene,title)
  const shadows=[],walkers=[],groups=[]
  let shadowShape,roster,records
  const cellWidth=ultra?5:14, districtWidth=ultra?35:84
  const random=randomSequence(1931), pick=list=>list[Math.floor(random()*list.length)]
  const seating=randomSequence(9261)
  const cells=new Map(), districts=new Map(), center=new T.Vector3(), tint=new T.Color()
  const steel=0x617180, red=0xd61932, white=0xfbfbf4, navy=0x162338
  const box=(...args)=>block(b,...args)
  let cloth,contacts,audio

  // Local x and z follow the circuit frame. The spectator offset is
  // measured away from the viewer. Use a negative offset to face outward.
  function person(p,side,offset,y,z,shade,official=false,sitting=false,walking=false) {
    const [X,Y,Z]=point(p,side*offset,y,z)
    const key=Math.floor(X/cellWidth)+4096*Math.floor(Z/cellWidth)
    if(!cells.has(key))cells.set(key,{box:new T.Box3(),data:[]})
    const {box,data}=cells.get(key)
    box.expandByPoint(center.set(X,Y+1,Z))
    if(walking)for(const d of [-3.5,3.5])box.expandByPoint(center.set(X+d*p.nx,Y+1,Z+d*p.nz))
    const shirt=official?0xff5a0b:pick(ultra?trackside:shirts)
    const capped=official||random()<.52
    const hat=official?white:capped?(random()<.7?shirt:pick(shirts)):pick(hair)
    const turn=walking?0:sitting?(random()-.5)*.36:.33+(random()-.5)*.75
    const c=-side*Math.cos(turn), s=Math.sin(turn)
    const height=.852+.19*random(), phase=random()*6.283
    data.push(X,Y,Z,height,
      c*p.nx-s*p.nz,c*p.nz+s*p.nx,phase,official?-1:walking?3:random()+(sitting?2:0))
    if(walking){
      p.height=height
      p.phase=phase
    }
    function color(rgb,value) {
      tint.setHex(rgb)
      data.push(tint.r,tint.g,tint.b,value)
    }
    color(shirt,shade*(ultra?.61+.52*random():.78+.42*random()))
    color(pick(complexions),.88+.25*random())
    color(hat,+capped)
    if(ultra)data.push(p.craft||0)
  }
  function spectators(p,side,offset,y,z,length,shade,seats) {
    const count=Math.max(1,Math.floor(length/.69))
    let sitting=false
    for(let i=0;i<count;i++) {
      const slot=((i+.5)/count-.5)*length
      const empty=count>4&&random()<.064
      if(seats) {
        if(i===0||seating()<.41)sitting=seating()<.31
        const tint=i%6===0?0xe5eaef:i%6<3?0xd3243a:0x205b83
        seats.push([...point(p,side*(offset+.23),y,z+slot),tint,sitting&&!empty])
      }
      if(empty)continue
      const dz=slot+(random()-.5)*(sitting?.037:.096)
      person(p,side,offset+(sitting?.035:.16)*(random()-.5),y,z+dz,shade,false,sitting)
    }
  }
  function group(p,x,y,length,rows=1) {
    // A full grandstand carries much farther than a few fans on a balcony.
    const size=Math.min(1,.08+length*rows/155)
    groups.push({origin:point(p,x,y),nx:p.nx,nz:p.nz,half:length/2,size})
  }
  function row(p,side,offset,y,length) {
    group(p,side*offset,y+1.5,length)
    spectators(p,side,offset,y,0,length,1)
  }
  function walk([x,baseY,z],[X,,Z]){
    const d=Math.hypot(X-x,Z-z)
    walkers.push({x,baseY,z,nx:(X-x)/d,nz:(Z-z)/d})
  }
  function marshal(p,side,offset) {
    person(p,side,offset,0,0,1,true)
  }
  function flag(p,x,y,z) {
    const post=p.craft?(...args)=>block({props:b.pier},...args):box
    post(p,x,y+1.7,z,.048,3.4,.048,0xe6e8e6)
    post(p,x,y+3.4,z,.09,.085,.09,0xe5b554)
    if(ultra) {
      post(p,x,y+.068,z,.18,.136,.18,steel)
      post(p,x-.06,y+1.91,z,.013,2.85,.013,white)
      for(const h of [.51,2.11,3.3])post(p,x-.02,y+h,z,.117,.043,.061,steel)
    }
    flags.add(point(p,x,y,z),p)
  }

  // A 0.9 m tread and 0.44 m rise per tier, plus 1 m total for the
  // walkway and rear structure. Covered stands have a raked white canopy.
  function stand(p,side,offset,length,rows,covered) {
    group(p,side*offset,2.8,length,rows)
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
            for(const h of [0,.5]){
              const cloth=b.fabric??b.props,uv=b.fabric?[t,h,u,h+.5]:undefined
              cloth.quad(fabric(t,h),fabric(u,h),fabric(u,h+.5),fabric(t,h+.5),
                b.fabric?white:h?red:white,uv,.84+.23*Math.cos(25*t))
            }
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

  // Index the camera positions from which a tile can be seen. Count
  // possible rows per detail level here so the four instance buffers
  // need only cover one neighbourhood, even on the longest courses.
  const stride=ultra?21:20,span=96,grid=new Map(),layers=[],active=[]
  const limits=ultra?[15,32,62,285]:[26,360]
  const capacity=limits.map(()=>0)
  const cell=x=>Math.floor(x/span)
  let size=0
  function index(tile){
    const {bounds:{center:{x,z},radius},start,end}=tile
    const reach=limits.at(-1)+radius
    for(let j=cell(z-reach);j<=cell(z+reach);j++){
      const dz=Math.max(0,Math.abs(z-(j+.5)*span)-span/2)
      for(let i=cell(x-reach);i<=cell(x+reach);i++){
        const dx=Math.max(0,Math.abs(x-(i+.5)*span)-span/2)
        const d=Math.sqrt(dx*dx+dz*dz)-radius
        if(d>limits.at(-1))continue
        const key=i+65536*j
        if(!grid.has(key))grid.set(key,{tiles:[],counts:limits.map(()=>0)})
        const {tiles,counts}=grid.get(key)
        tiles.push(tile)
        for(let k=0;k<limits.length;k++)if(d<=limits[k]){
          counts[k]+=(end-start)/stride
          capacity[k]=Math.max(capacity[k],counts[k])
        }
      }
    }
  }
  function layer(shape,range,count,far){
    const instances=new T.InstancedInterleavedBuffer(new Float32Array(count*stride),stride)
      .setUsage(T.DynamicDrawUsage)
    const geometry=geometryFor(shape,instances,new T.Sphere(new T.Vector3(),0))
    if(range)geometry.setDrawRange(range.start,range.count)
    geometry.instanceCount=0
    const mesh=new T.Mesh(geometry,material)
    mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=mesh.frustumCulled=mesh.visible=false
    mesh.name=title+(far?' distant crowd':' fans & marshals')
    scene.add(mesh)
    layers.push({mesh,instances,rows:new Int32Array(count).fill(-1),count:0,changed:false})
  }
  function finish() {
    // Add passers-by last so the seating and crowd colours remain stable.
    for(const p of walkers)person(p,-1,0,0,0,1,false,false,true)
    if(walkers.length){
      contacts=b.map.footShadows(clock,walkers,title)
      scene.add(contacts)
    }
    walkers.length=0
    let length=0
    for(const {data,box} of cells.values()){
      const bounds=box.getBoundingSphere(new T.Sphere())
      bounds.radius+=1.9
      const {x,z}=bounds.center, key=Math.floor(x/districtWidth)+4096*Math.floor(z/districtWidth)
      if(!districts.has(key))districts.set(key,{tiles:[],box:new T.Box3()})
      const district=districts.get(key)
      district.box.union(box)
      district.tiles.push({bounds,data})
      length+=data.length
    }
    cells.clear()
    cloth=flags.mesh()
    if(cloth)scene.add(cloth)
    if(!length)return
    const full=ultra?nearSpectators(b.map.spectator):figure('near'), simple=ultra?b.map.spectator(3):figure('flat')
    records=new Float32Array(length)
    roster=people(new T.InstancedInterleavedBuffer(records,stride))
    if(ultra){
      // Fixed, low resolution silhouettes share the remote geometry. Small
      // arm gestures don't need a redraw of the whole street shadow map.
      shadowShape=new T.BufferGeometry()
      shadowShape.setIndex(simple.index)
      shadowShape.setAttribute('position',simple.position)
    }
    const transform=new T.Matrix4()
    let cursor=0
    for(const district of districts.values()) {
      const first=cursor
      for(const {bounds,data} of district.tiles){
        records.set(data,cursor)
        index({bounds,start:cursor,end:cursor+data.length,level:0})
        cursor+=data.length
      }
      if(ultra){
        const mesh=new T.InstancedMesh(shadowShape,material,(cursor-first)/stride)
        mesh.boundingSphere=district.box.getBoundingSphere(new T.Sphere())
        mesh.boundingSphere.radius+=1.9
        for(let j=first;j<cursor;j+=stride){
          const u=records[j+4],v=records[j+5]
          const h=records[j+7]>=3?0:records[j+3],w=h*records[j+15]
          const height=records[j+7]>=2?.8*h:h
          transform.set(v*w,0,u*h,records[j],0,height,0,records[j+1],-u*w,0,v*h,records[j+2],0,0,0,1)
          mesh.setMatrixAt((j-first)/stride,transform)
        }
        shadows.push(mesh)
      }
    }
    districts.clear()
    const last=capacity.length-1
    for(let k=0;k<last;k++)layer(full,full.ranges?.[k],capacity[k],false)
    layer(simple,null,capacity[last],true)
  }
  function update(seconds,eye,graphics,scale=1) {
    clock.value=seconds
    maximum.value=+(ultra||graphics==='max')
    const close=ultra?62*scale:maximum.value?26:graphics==='performance'?10:17
    const reach=ultra?Math.min(285,154+157*scale):maximum.value?360:graphics==='performance'?165:235
    material.color.setHex(scene.fog?.density>(ultra?.002:.004)?0xacbed2:0xffffff)
    if(!eye)return
    banks?.update(eye)
    size=0
    const bin=grid.get(cell(eye.x)+65536*cell(eye.z))
    if(!bin)return
    for(const tile of bin.tiles){
      const {center,radius}=tile.bounds
      const d=center.distanceToSquared(eye)
      if(d>=(reach+radius)**2)continue
      tile.level=d>=(close+radius*.54)**2?layers.length-1:
        !ultra||d<(15*scale+radius*.48)**2?0:d<(32*scale+radius*.45)**2?1:2
      active[size++]=tile
    }
  }
  // A grandstand can straddle the side of the screen. Test individual
  // seats only along that boundary. Moving boats and pedestrians keep
  // their expanded whole-tile bounds. Mirrors select their own rows.
  const personBounds=new T.Sphere(new T.Vector3(),1.9)
  function select(frustum,{hiddenCrown}={}){
    for(const layer of layers)layer.count=0
    for(let i=0;i<size;i++){
      const {bounds,start,end,level}=active[i]
      if(!frustum.intersectsSphere(bounds)||hiddenCrown?.(bounds))continue
      const layer=layers[level],{rows,instances}=layer
      let edge=false
      for(const plane of frustum.planes)if(plane.distanceToPoint(bounds.center)<bounds.radius){
        edge=true
        break
      }
      if(!edge){
        // No rows from another tile can interleave this one. A complete
        // span is unchanged if its first and last seat are still in place.
        const count=(end-start)/stride,first=layer.count,last=first+count-1
        if(last<layer.mesh.geometry.instanceCount&&rows[first]===start&&rows[last]===end-stride){
          layer.count+=count
          continue
        }
      }
      for(let j=start;j<end;j+=stride){
        if(edge&&records[j+7]<3&&(!ultra||!records[j+20])){
          personBounds.center.set(records[j],records[j+1]+1,records[j+2])
          if(!frustum.intersectsSphere(personBounds))continue
        }
        const row=layer.count++
        if(row<layer.mesh.geometry.instanceCount&&rows[row]===j)continue
        rows[row]=j
        layer.changed=true
        for(let k=0,d=row*stride;k<stride;k++)instances.array[d+k]=records[j+k]
      }
    }
    for(const layer of layers){
      const {mesh,instances,count}=layer
      mesh.visible=count>0
      mesh.geometry.instanceCount=count
      if(layer.changed)replacePrefix(instances,count)
      layer.changed=false
    }
  }
  function listen(sound,root,speed,inside=false) {
    if(!sound?.driving||!sound.ctx||!sound.driveMix||!groups.length)return
    audio??=createCrowdAudio(sound,groups)
    audio.update(root,speed,inside)
  }
  function dispose() {
    audio?.dispose()
    for(const {mesh} of layers){
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    grid.clear()
    layers.length=active.length=size=0
    roster=records=null
    for(const mesh of shadows)mesh.dispose()
    shadowShape?.dispose()
    banks?.dispose()
    material.dispose()
    for(const mesh of [cloth,contacts])if(mesh) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  return {stand,row,walk,marshal,flag,finish,update,select,listen,dispose,material,shadows,get spectators(){return roster},get cloth(){return cloth}}
}
