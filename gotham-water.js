import * as T from 'three'
import {moonDirection} from './effects.js'
import {waveGrid} from './gotham-water-grid.js'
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
    defines:ultra?{BANK_MIRROR:1}:{},
    uniforms:{shelter:{value:shelter},bankProjection:{value:new T.Matrix4()},bankImage:{value:null},capture:{value:0},
      moon:{value:moonDirection},mist:{value:scene.fog?.color??new T.Color(0x293957)},clock,beachSlope:{value:-(tide+.04)/sandStart},lightPlan:{value:light},lightArea:{value:light.userData.lightArea},
      beach:{value:beach},coast:{value:coast},wake:{value:wake},trail:{value:trail},rough,tide:{value:tide}},
    side:T.DoubleSide,
    vertexShader:`
      uniform float clock,tide,rough;
      uniform vec4 beach,coast,shelter[${shelter.length}];
      varying vec3 sea,normalWave;
      varying vec3 shore;
      void swell(vec2 p,vec2 dir,float k,float amplitude,inout float h,inout vec2 slope){
        float phase=dot(p,dir)*k-clock*sqrt(9.81*k);
        h+=amplitude*sin(phase);
        slope+=amplitude*k*cos(phase)*dir;
      }
      void main(){
        vec2 p=cameraPosition.xz+position.xy;
        vec2 delta=p-beach.xy;
        float u=dot(delta,beach.zw);
        float d=dot(delta,coast.xy)-coast.w;
        float shoal=step(0.,u)*step(u,coast.z)*(1.-smoothstep(26.,60.,abs(d)));
        float lake=0.;
        for(int i=0;i<${shelter.length};i++){
          vec2 edge=abs(p-shelter[i].xy)-shelter[i].zw;
          lake=max(lake,1.-smoothstep(29.,85.,max(edge.x,edge.y)));
        }
        shore=vec3(d,shoal,lake);
        float height=0.;
        vec2 slope=vec2(0.);
        float dist=length(p-cameraPosition.xz);
        float strength=mix(1.,.42,shoal)*(1.+rough*.28);
        float small=1.-smoothstep(32.,86.,dist);
        float medium=1.-smoothstep(65.,190.,dist);
        swell(p,vec2(.8,.6),.31,.22*strength*(.24+.76*medium),height,slope);
        swell(p,vec2(-.96,.28),.74,.088*strength*medium,height,slope);
        swell(p,vec2(.28,-.96),1.57,.037*small,height,slope);
        swell(p,vec2(.6,.8),2.65,.019*small,height,slope);
        // Incoming sets follow the bank, including beaches on the
        // opposite side of an island. Steepen the advancing lip.
        float breaker=d*.58+clock*2.28+sin(u*.25);
        float energy=shoal*medium*(.078+.023*sin(.36*clock+.016*u));
        height+=energy*(sin(breaker)+.22*sin(2.*breaker));
        slope+=coast.xy*(energy*.58*(cos(breaker)+.44*cos(2.*breaker)));
        float swellScale=1.-lake*(.86-.13*rough);
        height*=swellScale;
        slope*=swellScale;
        sea=vec3(p.x,tide+height,p.y);
        normalWave=vec3(-slope.x,1.,-slope.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(sea,1.);
      }`,
    fragmentShader:`
      uniform sampler2D lightPlan;
      uniform vec3 moon,mist;
      #ifdef BANK_MIRROR
        uniform sampler2D bankImage;
        uniform mat4 bankProjection;
        uniform float capture;
      #endif
      uniform float clock,tide,rough,beachSlope;
      uniform vec4 lightArea,wake,trail;
      varying vec3 sea,normalWave;
      varying vec3 shore;
      vec3 reflection(vec2 p){
        vec2 uv=(p+lightArea.xy)*lightArea.zw+vec2(0.,1.);
        return texture2D(lightPlan,uv).rgb;
      }
      void main(){
        vec3 view=cameraPosition-sea;
        float dist=length(view);
        view/=max(.001,dist);
        vec2 p=sea.xz;
        float footprint=length(fwidth(p));
        float closeUp=(1.-smoothstep(56.,245.,dist))*(1.-smoothstep(.12,.72,footprint));
        vec2 ripples=vec2(0.);
        // A wave may run through many pixels at the shore but only a
        // fraction of one at grazing angles. Fade slope, not geometry.
        vec3 n=mix(normalWave,vec3(0.,1.,0.),smoothstep(.67,5.1,footprint));
        float chop=0.;
        if(closeUp>0.){
          ripples=sin(p*vec2(3.7,5.2)+clock*vec2(-3.8,4.2)+sin(p.yx*1.4));
          ripples+=.42*cos(p.yx*vec2(8.2,9.6)+clock*vec2(6.9,-6.1)+sin(p*3.6));
          vec2 wind=vec2(.89,.46);
          vec2 streaks=vec2(dot(p,wind),dot(p,vec2(-wind.y,wind.x)));
          vec2 chopWave=sin(streaks*vec2(6.2,15.3)+vec2(5.6,-8.1)*clock+2.1*ripples);
          n.xz+=(ripples*(.023+.022*rough)+chopWave*(.011+.014*rough))*closeUp*(1.-shore.z*.44);
          if(wake.z>0.){
            vec2 wakeDir=p-wake.xy;
            float r=length(wakeDir);
            float body=1.-smoothstep(1.,3.5,r);
            if(wake.w>=0.){
              float ring=r-1.1-7.1*wake.w;
              chop=(body+1.-smoothstep(.22,1.51,abs(ring)))*(1.-smoothstep(.2,1.,wake.w));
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
        n=normalize(n);
        vec3 ray=reflect(-view,n);
        float grazing=1.-clamp(dot(n,view),0.,1.);
        float fresnel=.038+.962*pow(grazing,4.);
        vec3 deep=vec3(.002,.0105,.017);
        vec3 sky=mix(mist,vec3(.003,.007,.021),smoothstep(.018,.5,ray.y));
        vec2 heading=normalize(ray.xz+vec2(.0001));
        #ifdef BANK_MIRROR
          if(capture>0.){
            // Stretch windows along reflected wave crests and break
            // them up horizontally with the shorter wind ripples.
            vec4 q=bankProjection*vec4(sea,1.);
            vec2 uv=q.xy/(2.*max(.01,q.w))+.5;
            vec2 lateral=vec2(-heading.y,heading.x);
            float pitch=dot(n.xz,heading);
            float span=mix(1.,.35,smoothstep(19.,125.,dist));
            uv+=vec2(.142*dot(n.xz,lateral),pitch*.64+.008*ripples.x)*span*(1.-shore.z*.39);
            float edge=max(abs(uv.x-.5),abs(uv.y-.5));
            float blur=.26+smoothstep(.04,.18,abs(pitch))+.84*rough+.49*smoothstep(58.,185.,dist);
            vec3 bank=textureLod(bankImage,clamp(uv,.001,.999),blur).rgb;
            sky=mix(sky,bank,step(.01,q.w)*(1.-smoothstep(.448,.499,edge)));
          }
        #endif
        float crest=smoothstep(.04,.28,sea.y-tide);
        vec3 color=mix(deep+crest*vec3(.004,.016,.018),sky,.22+.73*fresnel);
        vec2 scatter=n.xz*22.+ripples*.51;
        if(dist<380.){
          vec3 lamps=reflection(p+heading*13.+scatter*.33)*.76+
            reflection(p+heading*39.+scatter)*.56+reflection(p+heading*82.+scatter*1.5)*.38;
          float streak=clamp(.6+2.*n.y*dot(n.xz,heading)+.21*ripples.x,0.,1.);
          color+=lamps*(.09+.53*fresnel)*streak*(1.-smoothstep(255.,380.,dist));
        }
        float highlight=max(0.,dot(ray,moon));
        color+=vec3(.36,.59,.87)*(pow(highlight,1510.)+.22*pow(highlight,177.))*(1.-rough);
        if(shore.y>0.||chop>0.){
          // Follow the displaced surface where it meets the actual
          // slope of the sand, including during the receding phase.
          float depth=(sea.y-tide)+shore.x*beachSlope;
          float wash=shore.y*closeUp*(1.-smoothstep(.02,.25,depth+.043*ripples.x));
          float lace=.56+.35*sin(p.x*5.+sin(p.y*8.)+clock)+.19*ripples.y;
          color+=vec3(.023,.064,.042)*shore.y*(1.-smoothstep(0.,.47,depth));
          color=mix(color,vec3(.55,.79,.86),clamp((wash+chop*.85)*lace,0.,.88));
        }
        color=mix(color,mist,smoothstep(150.,mix(1340.,870.,rough),dist));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const ocean=new T.Mesh(grid,[water])
  ocean.frustumCulled=false
  ocean.name='Gotham River · tidal swell'
  ocean.renderOrder=2
  root.add(ocean)

  // A fixed ring buffer handles both tyre spray and the last plunge.
  const capacity=max?230:112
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
      '#include <begin_vertex>','#include <begin_vertex>\ndroplet=smoothstep(0.,.19,dropLife);')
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
    expire=lastTime+.8
    const spread=impact?8:Math.min(6,1+car.speed*.13)
    for(let j=0;j<count;j++){
      const i=cursor,k=3*i,side=i%2?1:-1,along=(i%4<2?.5:-.5)*car.spec.wheelbase
      cursor=(cursor+1)%capacity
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
    if(splash&&splash!==lastSplash)burst(splash.x,splash.z,car,capacity,true)
    lastSplash=splash
    if(shallow&&car.speed>.55){
      emitted+=dt*Math.min(230,40+car.speed*13)
      const count=Math.floor(emitted)
      burst(car.x,car.z,car,count,false)
      emitted-=count
    }
    const speed=Math.max(.01,car.speed)
    trail.set(car.vx/speed,car.vz/speed,car.spec.width*.45,Math.min(16,5+speed*.5))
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
