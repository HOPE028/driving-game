import {waterLight,rainRings} from './wave-light.js'
import {bankUniforms,bankReflection} from './gotham-reflections.js'
import {gothamAir} from './atmospheric-light.js'
import * as T from 'three'
import {moonDirection} from './effects.js'
import {waveGrid} from './gotham-water-grid.js'
import {erosionMap} from './erosion.js'
import {beaches,lakes,tide,sandStart} from './gotham-geography.js'

// The reservoirs are well inland. Taper the wind shelter on the dry
// side of each lake so drifting the wave grid across its edge is smooth.
const shelter=lakes.map(({points})=>{
  const x=points.map(p=>p.x),z=points.map(p=>p.z)
  const l=Math.min(...x),r=Math.max(...x),t=Math.min(...z),b=Math.max(...z)
  return new T.Vector4((r+l)*.5,(t+b)*.5,(r-l)*.5,(b-t)*.5)
})

// A camera-centred, non-uniform grid gives the breakers actual height.
// Sampling in world space keeps the wave phase fixed during camera cuts.
export function harborWater(root,light,clock,max,scene,ultra){
  const patches=waveGrid(max)
  const grid=new T.BufferGeometry()
  grid.setAttribute('position',new T.BufferAttribute(patches.positions,3))
  grid.setIndex(new T.BufferAttribute(patches.indices,1))
  grid.groups=patches.groups
  const beach=new T.Vector4(),coast=new T.Vector4(),wake=new T.Vector4()
  const trail=new T.Vector4()
  const rough={value:0}
  const water=new T.ShaderMaterial({
    defines:max?{BANK_MIRROR:1,BANK_TAPS:ultra?3:1}:{},
    uniforms:{shelter:{value:shelter},...bankUniforms(clock,rough,tide),
      moon:{value:moonDirection},mist:{value:scene.fog?.color??new T.Color(0x293957)},
      foamMap:{value:erosionMap()},beachSlope:{value:-(tide+.04)/sandStart},lightPlan:{value:light},lightArea:{value:light.userData.lightArea},
      beach:{value:beach},coast:{value:coast},wake:{value:wake},trail:{value:trail},
      vesselA:{value:new T.Vector4()},vesselB:{value:new T.Vector4()}},
    side:T.DoubleSide,
    vertexShader:`
      uniform float clock,tide,rough;
      uniform vec4 beach,coast,wake,trail,shelter[${shelter.length}];
      varying vec3 sea,normalWave;
      varying vec3 shore;
      varying vec2 surf;
      // Displace each water particle in an orbit. The two tangents
      // follow that displacement, steepening highlights on the crest.
      void swell(vec2 p,vec2 dir,float k,float amplitude,inout vec3 lift,inout vec3 dx,inout vec3 dz){
        float phase=dot(p,dir)*k-clock*sqrt(9.81*k);
        float s=sin(phase),c=cos(phase);
        vec2 drift=.76*dir;
        lift+=amplitude*vec3(drift.x*c,s,drift.y*c);
        vec3 tangent=amplitude*k*vec3(-drift.x*s,c,-drift.y*s);
        dx+=dir.x*tangent;
        dz+=dir.y*tangent;
      }
      void main(){
        vec2 p=cameraPosition.xz+position.xy;
        vec2 delta=p-beach.xy;
        float u=dot(delta,beach.zw);
        // Same beachScale curve as the drivable tidal flats. Ease the
        // breaker out before the headland instead of foaming at a seam.
        float edgeDist=min(u,coast.z-u);
        float margin=1.-clamp(edgeDist/54.,0.,1.);
        float span=.026+.974*(1.-pow(margin,2.2))*(1.+.087*sin(.052*u)+.036*sin(.156*u+1.));
        float d=dot(delta,coast.xy)-coast.w*span;
        float shoal=smoothstep(.5,12.,edgeDist)*(1.-smoothstep(21.,51.,abs(d)));
        float lake=0.;
        for(int i=0;i<${shelter.length};i++){
          vec2 edge=abs(p-shelter[i].xy)-shelter[i].zw;
          lake=max(lake,1.-smoothstep(29.,85.,max(edge.x,edge.y)));
        }
        vec3 lift=vec3(0.),dx=vec3(1.,0.,0.),dz=vec3(0.,0.,1.);
        float dist=length(p-cameraPosition.xz);
        float shelterScale=1.-lake*(.86-.13*rough);
        float sets=.89+.17*cos(.023*p.x+.058*p.y-clock*.57)+.09*sin(.087*p.x-.22*clock);
        float strength=mix(sets,.43,shoal)*(1.+rough*.41)*shelterScale;
        float small=1.-smoothstep(32.,86.,dist);
        float medium=1.-smoothstep(65.,190.,dist);
        // Spread the energy over a fan of wavelengths. Crests meet and
        // separate as the trains travel at their own dispersion speeds.
        swell(p,vec2(.8,.6),.31,.158*strength*(.46+.54*medium),lift,dx,dz);
        swell(p,vec2(.988,.154),.239,.121*strength*medium,lift,dx,dz);
        swell(p,vec2(.414,.91),.416,.097*strength*medium,lift,dx,dz);
        swell(p,vec2(-.33,.944),.18,.116*strength*medium,lift,dx,dz);
        swell(p,vec2(-.967,.255),.74,.084*strength*medium,lift,dx,dz);
        swell(p,vec2(.28,-.96),1.57,.037*small*shelterScale,lift,dx,dz);
        swell(p,vec2(.6,.8),2.65,.019*small*shelterScale,lift,dx,dz);
        // Incoming sets follow the bank, including beaches on the
        // opposite side of an island. Steepen the advancing lip.
        float breaker=d*.58+clock*2.28+sin(u*.23)+.61*sin(.7*clock-u*.084);
        float energy=shoal*medium*(.106+.038*sin(.36*clock+.016*u));
        lift.y+=energy*(sin(breaker)+.22*sin(2.*breaker));
        lift.xz-=energy*coast.xy*cos(breaker)*.63;
        vec2 rise=.58*coast.xy+(.23*cos(u*.23)-.051*cos(.7*clock-u*.084))*beach.zw;
        vec2 slope=rise*energy*(cos(breaker)+.44*cos(2.*breaker));
        dx.y+=slope.x;
        dz.y+=slope.y;
        if(wake.z>0.&&wake.w>=0.){
          // Carry the crest forward with the car. Displace the water
          // and tilt its normal as the impact cavity spreads and closes.
          vec2 delta=p-wake.xy;
          vec2 q=delta-trail.xy*(.26*dot(delta,trail.xy)+1.76*wake.w);
          float r=length(q);
          if(r<12.){
            float ring=r-1.02-6.73*wake.w;
            float push=trail.w*(1.-smoothstep(.06,.94,wake.w));
            float lip=exp(-ring*ring*1.48)*push;
            float cavity=exp(-.48*r*r)*push;
            lift.y+=.63*lip-.34*cavity;
            vec2 radial=q/max(r,.001)*(-1.86*ring*lip+.33*r*cavity);
            dx.y+=radial.x;
            dz.y+=radial.y;
          }
        }
        shore=vec3((d+dot(lift.xz,coast.xy))/max(.17,span),shoal,lake);
        surf=vec2(sin(breaker)+.22*sin(2.*breaker),energy);
        sea=vec3(p.x,tide,p.y)+lift;
        normalWave=normalize(cross(dz,dx));
        gl_Position=projectionMatrix*viewMatrix*vec4(sea,1.);
      }`,
    fragmentShader:waterLight+rainRings+gothamAir+bankReflection+`
      uniform sampler2D lightPlan,foamMap;
      uniform vec3 moon,mist;
      uniform float clock,tide,rough,beachSlope;
      uniform vec4 lightArea,wake,trail,vesselA,vesselB;
      varying vec3 sea,normalWave;
      varying vec3 shore;
      varying vec2 surf;
      // The bow wave splits into two diverging trains. The narrower
      // propeller wash starts at the transom, a hull length behind it.
      float shipWake(vec4 ship,vec2 p,float footprint,inout vec3 normal){
        vec2 q=p-ship.xy;
        if(dot(q,q)>22500.)return 0.;
        float size=length(ship.zw);
        vec2 axis=ship.zw/size,side=vec2(axis.y,-axis.x);
        float run=size-dot(q,axis),v=dot(q,side);
        float span=size*.21;
        float edge=abs(v)-run*.304-span*smoothstep(0.,size,run);
        float fade=smoothstep(0.,4.,run)*(1.-smoothstep(1.7*size,3.6*size,run));
        float phase=edge*2.76-clock*1.2+sin(v*.9+clock*.69);
        float band=fade*exp(-.13*abs(edge))*smoothstep(-7.,-.74,edge);
        float wash=smoothstep(1.74,2.02,run/size)*(1.-smoothstep(2.2,4.3,run/size))*
          (1.-smoothstep(span*.52,span*1.7,abs(v)));
        normal.xz+=side*sign(v)*.097*band*cos(phase)*(1.-smoothstep(.72,2.6,footprint));
        float irregular=.72+.21*sin(.23*run-clock*.81)+.13*cos(1.67*v-.7*clock);
        return irregular*(wash*.81+band*(.39+.51*sin(phase))+.73*fade*(1.-smoothstep(.3,2.,abs(edge))));
      }
      vec3 reflection(vec2 p){
        vec2 uv=(p+lightArea.xy)*lightArea.zw+vec2(0.,1.);
        vec2 offset=p-cameraPosition.xz;
        float edge=1.-smoothstep(332.*332.,421.*421.,dot(offset,offset));
        return edge*texture2D(lightPlan,uv).rgb;
      }
      void main(){
        vec3 view=cameraPosition-sea;
        float dist=length(view);
        view/=max(.001,dist);
        vec2 p=sea.xz;
        float footprint=length(fwidth(p));
        float closeUp=(1.-smoothstep(56.,245.,dist))*(1.-smoothstep(.12,.72,footprint));
        vec2 ripples=vec2(0.);
        // A bridge view can put many metres of river into the depth
        // of a single pixel, while still resolving crests across it.
        // Filter each train along its own direction of propagation.
        vec3 waveX=vec3(.104,-.071,.29),waveZ=vec3(.067,.161,-.098);
        vec3 phase=p.x*waveX+p.y*waveZ;
        vec3 bands=1.-smoothstep(vec3(.69),vec3(3.13),fwidth(phase));
        float offshore=smoothstep(.48,3.2,footprint)*(1.-.83*shore.z)*(1.+.41*rough);
        vec3 n=mix(normalWave,vec3(0.,1.,0.),smoothstep(.67,5.1,footprint));
        if(offshore>0.){
          vec3 slope=cos(phase-clock*vec3(1.102,1.314,1.733))*bands*vec3(.189,.103,.046);
          n.xz-=offshore*vec2(dot(waveX,slope),dot(waveZ,slope));
        }
        float chop=0.;
        if(closeUp>0.){
          ripples=sin(p*vec2(3.7,5.2)+clock*vec2(-3.8,4.2)+sin(p.yx*1.4));
          ripples+=.42*cos(p.yx*vec2(8.2,9.6)+clock*vec2(6.9,-6.1)+sin(p*3.6));
          n.xz+=ripples*(.012+.01*rough)*closeUp*(1.-shore.z*.44);
          if(wake.z>0.){
            vec2 wakeDir=p-wake.xy;
            float r=length(wakeDir);
            float body=1.-smoothstep(1.,3.5,r);
            if(wake.w>=0.){
              vec2 q=wakeDir-trail.xy*(.26*dot(wakeDir,trail.xy)+1.76*wake.w);
              vec2 debris=texture2D(foamMap,p*.207+.013*ripples+clock*.021).ag-.5;
              float ring=length(q)-1.02-6.73*wake.w+debris.x*1.12+debris.y*.77;
              float lip=1.-smoothstep(.1,1.53,abs(ring));
              float wash=(1.-smoothstep(-3.,.46,ring))*(.38+.32*debris.y);
              chop=(body*.37+lip+wash)*(1.-smoothstep(.17,1.06,wake.w))*trail.w;
            }else{
              float behind=-dot(wakeDir,trail.xy);
              float across=abs(dot(wakeDir,vec2(-trail.y,trail.x)));
              float rim=across-trail.z-behind*.26-.11*ripples.y;
              float fan=smoothstep(-2.,1.2,behind)*(1.-smoothstep(2.,trail.w,behind));
              chop=wake.z*(body*.56+fan*(1.-smoothstep(.1,1.4,abs(rim))));
            }
            n.xz+=wakeDir/max(r,.001)*cos(4.*r-clock*12.)*chop*.23;
          }
        }
        n.xz+=windSlope(p,clock,rough,footprint)*(1.-.62*shore.z);
        float wakeView=(1.-smoothstep(265.,416.,dist))*(1.-smoothstep(2.,8.,footprint));
        float foamView=closeUp;
        if(wakeView>0.&&dot(vesselA.zw,vesselA.zw)>0.){
          float wash=shipWake(vesselA,p,footprint,n);
          if(dot(vesselB.zw,vesselB.zw)>0.)wash+=shipWake(vesselB,p,footprint,n);
          if(wash>.01){chop+=wash;foamView=max(wakeView,closeUp);}
        }
        if(rough>.5)n.xz+=rainSlope(p,clock,footprint);
        n=normalize(n);
        vec3 ray=reflect(-view,n);
        float fresnel=filmFresnel(dot(n,view),.0204);
        vec3 deep=vec3(.002,.013,.021);
        vec3 sky=cityAir(ray,mist);
        vec2 heading=normalize(ray.xz+vec2(.0001));
        #ifdef BANK_MIRROR
          sky=reflectedBank(sky,sea,n,heading,dist,rough,offshore,shore.z,ripples.x,1.);
        #endif
        float crest=smoothstep(.03,.32,sea.y-tide);
        vec3 color=mix(deep+crest*vec3(.003,.013,.014),sky,.19+.77*fresnel);
        vec2 scatter=n.xz*22.+ripples*.51;
        if(dist<380.){
          vec3 lamps=reflection(p+heading*13.+scatter*.33)*.76+
            reflection(p+heading*39.+scatter)*.56+reflection(p+heading*82.+scatter*1.5)*.38;
          float streak=clamp(.6+2.*n.y*dot(n.xz,heading)+.21*ripples.x,0.,1.);
          color+=lamps*(.09+.53*fresnel)*streak*(1.-smoothstep(255.,380.,dist));
        }
        color+=vec3(.21,.35,.61)*seaGloss(n,view,moon,rough,footprint);
        // Whitecaps travel with the steepest swells, then fray into
        // thin backwash on the retreating side of each breaker.
        if(foamView>0.&&(shore.y>0.||chop>0.||crest>.69)){
          // Follow the displaced surface where it meets the actual
          // slope of the sand, including during the receding phase.
          float depth=(sea.y-tide)+shore.x*beachSlope;
          vec2 drift=p*.148+vec2(.13,-.08)*clock;
          vec4 surge=texture2D(foamMap,drift+.023*ripples);
          vec4 froth=texture2D(foamMap,drift.yx*2.56+.092*surge.rg+clock*.19);
          float grains=1.08*(surge.a-.5)+.69*(froth.a-.5)+.53*(froth.g-.5);
          float wash=shore.y*(1.-smoothstep(.014,.235,depth+.087*grains))*smoothstep(-.19,-.03,depth);
          float lip=smoothstep(.65,1.05,surf.x+grains*.52)*surf.y*6.*smoothstep(.07,.32,depth);
          // Roughness can break a line of foam apart, but should never
          // paint a repeating pattern on an unbroken or sheltered wave.
          float cap=smoothstep(.69,.98,crest)*smoothstep(.082,.225,length(n.xz)+.086*grains);
          float bubbles=clamp(1.23*surge.b+2.78*froth.b+.44*(froth.g-.5),0.,1.);
          float line=clamp(wash+lip+chop,0.,1.);
          float coverage=line+grains*.6*smoothstep(0.,.14,line)+cap*(.51+.16*rough+.38*grains);
          float foam=smoothstep(.03,.94,coverage)*(.33+.67*bubbles)*foamView;
          vec3 sand=waterBody(vec3(.063,.082,.061),max(0.,depth)*4.,crest);
          color+=sand*shore.y*(1.-smoothstep(.0,.68,depth))*(1.-fresnel);
          color=mix(color,vec3(.27,.38,.44),foam);
        }
        color=mix(color,cityAir(-view,mist),smoothstep(150.,mix(1340.,870.,rough),dist));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  water.addEventListener('dispose',()=>water.uniforms.foamMap.value.dispose())
  const ocean=new T.Mesh(grid,[water])
  ocean.frustumCulled=false
  ocean.name='Gotham River · tidal swell'
  ocean.renderOrder=2
  root.add(ocean)

  // A fixed ring buffer handles both tyre spray and the last plunge.
  const capacity=max?520:220
  const vertices=new Float32Array(capacity*3),speeds=new Float32Array(capacity*3)
  const ages=new Float32Array(capacity)
  const spray=new T.BufferGeometry()
  const location=new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage)
  spray.setAttribute('position',location)
  const life=new T.BufferAttribute(ages,1).setUsage(T.DynamicDrawUsage)
  spray.setAttribute('dropLife',life)
  const mist=new T.PointsMaterial({size:.188,color:0xbbe3fa,
    opacity:.78,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  mist.onBeforeCompile=shader=>{
    const varying='varying float droplet;\n'
    shader.vertexShader=varying+'attribute float dropLife;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ndroplet=smoothstep(0.,.24,dropLife);')
      .replace('gl_PointSize = size;','gl_PointSize = size * (.34+.84*fract(float(gl_VertexID)*.61803));')
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_particle_fragment>',`
      vec2 drop=gl_PointCoord*2.-1.;
      float radius2=dot(drop,drop);
      diffuseColor.a*=droplet*(1.-smoothstep(.01,1.,radius2));
    `)
  }
  const drops=new T.Points(spray,mist)
  drops.name='Gotham · wheel spray'
  drops.frustumCulled=false
  drops.visible=false
  root.add(drops)
  let lastTime=0,lastSplash,cursor=0,emitted=0,expire=0
  function burst(x,z,car,count,impact){
    const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
    if(!count)return
    expire=lastTime+(impact?.94:.8)
    const spread=impact?4+5*impact:Math.min(6,1+car.speed*.13)
    mist.size=impact?.12+.07*impact:.188
    mist.opacity=impact?.53:.78
    for(let j=0;j<count;j++){
      const i=cursor,k=3*i,side=i%2?1:-1,along=(i%4<2?.5:-.5)*car.spec.wheelbase
      cursor=(cursor+1)%capacity
      if(impact){
        // High-speed plunges shed a fine outward sheet around the
        // entire hull, with larger clumps drifting downrange.
        const angle=Math.random()*2*Math.PI,u=Math.cos(angle),v=Math.sin(angle)
        const distance=.81+.35*Math.random()
        const drift=spread*(.25+Math.random()*.49)
        const bias=.05+.24*Math.random()
        vertices[k]=x+(.91*u*c+1.83*v*s)*distance
        vertices[k+1]=tide+.23+Math.random()*.18
        vertices[k+2]=z+(-.91*u*s+1.83*v*c)*distance
        speeds[k]=drift*(u*c+v*s)+car.vx*bias
        speeds[k+1]=spread*(.25+.71*Math.random())
        speeds[k+2]=drift*(-u*s+v*c)+car.vz*bias
        ages[i]=.44+Math.random()*.48
        continue
      }
      const across=side*(car.spec.width*.42+.18*Math.random())
      vertices[k]=x+c*across+s*along
      vertices[k+1]=tide+.085
      vertices[k+2]=z-s*across+c*along
      const drift=(.2+Math.random())*spread*side
      speeds[k]=drift*c+car.vx*.17
      speeds[k+1]=(.25+Math.random())*spread
      speeds[k+2]=-drift*s+car.vz*.17
      ages[i]=.25+Math.random()*.53
    }
  }
  function update(time,car,wet,shore){
    ocean.visible=shore>0||car.groundY>1
    if(scene.fog)water.uniforms.mist.value=scene.fog.color
    if(time<lastTime){
      ages.fill(0)
      emitted=cursor=expire=0
      lastSplash=null
    }
    const dt=Math.min(.09,Math.max(0,time-lastTime))
    lastTime=time
    rough.value=wet?1:0
    let closest=Infinity
    for(const strip of beaches){
      const {a,nx,nz,dx,dz,length}=strip
      const u=(car.x-a.x)*dx+(car.z-a.z)*dz
      const dist=(car.x-a.x)*nx+(car.z-a.z)*nz
      const error=dist*dist+Math.max(0,-u,u-length)**2
      if(error<closest){
        closest=error
        beach.set(a.x,a.z,dx,dz)
        coast.set(nx,nz,length,sandStart)
      }
    }
    const road=car.suspension?.road
    const splash=road?.splash
    const shallow=!!road?.shallow
    const force=splash?Math.min(1.18,.48+splash.speed*.019):0
    if(splash&&splash!==lastSplash)burst(splash.x,splash.z,car,capacity,force)
    lastSplash=splash
    if(shallow&&car.speed>.55){
      emitted+=dt*Math.min(230,40+car.speed*13)
      const count=Math.floor(emitted)
      burst(car.x,car.z,car,count,false)
      emitted-=count
    }
    const speed=Math.max(.01,splash?Math.hypot(splash.vx,splash.vz):car.speed)
    trail.set((splash??car).vx/speed,(splash??car).vz/speed,car.spec.width*.45,force||Math.min(16,5+speed*.5))
    wake.set(splash?.x??car.x,splash?.z??car.z,splash?1:shallow?Math.min(1,car.speed*.16):0,road?.wet??-1)
    if(time>=expire){
      if(drops.visible)ages.fill(0)
      drops.visible=false
      return
    }
    let alive=false
    for(let i=0;i<capacity;i++){
      const k=i*3
      if(ages[i]<=0){vertices[k+1]=-1000;continue}
      ages[i]-=dt
      alive=true
      speeds[k+1]-=dt*13.2
      for(let j=k;j<k+3;j++)vertices[j]+=dt*speeds[j]
      if(vertices[k+1]<tide-.25)ages[i]=0
    }
    drops.visible=alive
    if(alive)location.needsUpdate=life.needsUpdate=true
  }
  update.surface=ocean
  update.select=(frustum,eye,view,dryRadius)=>{
    if(ocean.visible)patches.select(frustum,eye,view,dryRadius)
  }
  return update
}
