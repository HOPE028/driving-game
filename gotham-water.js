import * as T from 'three'
import {beaches,tide,sandStart} from './gotham-geography.js'

// A camera-centred, non-uniform grid gives the breakers actual height.
// Sampling in world space keeps the wave phase fixed during camera cuts.
export function harborWater(root,light,clock,max){
  const resolution=max?176:100
  const grid=new T.PlaneGeometry(2,2,resolution,resolution)
  const beach=new T.Vector4(),coast=new T.Vector4(),wake=new T.Vector4()
  const rough={value:0}
  const water=new T.ShaderMaterial({
    uniforms:{clock,lightPlan:{value:light},lightArea:{value:light.userData.lightArea},
      beach:{value:beach},coast:{value:coast},wake:{value:wake},rough,tide:{value:tide}},
    side:T.DoubleSide,
    vertexShader:`
      uniform float clock,tide,rough;
      uniform vec4 beach,coast;
      varying vec3 sea,normalWave;
      varying vec2 shore;
      void swell(vec2 p,vec2 dir,float k,float amplitude,inout float h,inout vec2 slope){
        float phase=dot(p,dir)*k-clock*sqrt(9.81*k);
        h+=amplitude*sin(phase);
        slope+=amplitude*k*cos(phase)*dir;
      }
      void main(){
        vec2 a=abs(position.xy);
        vec2 p=floor(cameraPosition.xz)+position.xy*(73.+2080.*pow(a,vec2(6.)));
        vec2 delta=p-beach.xy;
        float u=dot(delta,beach.zw);
        float d=dot(delta,coast.xy)-coast.w;
        float shoal=step(0.,u)*step(u,coast.z)*(1.-smoothstep(26.,60.,abs(d)));
        shore=vec2(d,shoal);
        float height=0.;
        vec2 slope=vec2(0.);
        float strength=mix(1.,.45,shoal)*(1.+rough*.28);
        float near=1.-smoothstep(90.,510.,length(p-cameraPosition.xz));
        swell(p,vec2(.8,.6),.31,.22*strength,height,slope);
        swell(p,vec2(-.96,.28),.74,.088*strength,height,slope);
        swell(p,vec2(.28,-.96),1.57,.037*near,height,slope);
        swell(p,vec2(.6,.8),2.65,.019*near,height,slope);
        height+=shoal*.095*sin(d*.58+clock*2.28+sin(u*.25));
        sea=vec3(p.x,tide+height,p.y);
        normalWave=vec3(-slope.x,1.,-slope.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(sea,1.);
      }`,
    fragmentShader:`
      uniform sampler2D lightPlan;
      uniform float clock,tide,rough;
      uniform vec4 lightArea,wake;
      varying vec3 sea,normalWave;
      varying vec2 shore;
      vec3 reflection(vec2 p){
        vec2 uv=(p+lightArea.xy)*lightArea.zw+vec2(0.,1.);
        return texture2D(lightPlan,uv).rgb;
      }
      void main(){
        vec3 view=cameraPosition-sea;
        float dist=length(view);
        view/=max(.001,dist);
        vec2 p=sea.xz;
        float near=1.-smoothstep(46.,264.,dist);
        vec2 ripples=sin(p.xy*vec2(3.7,5.2)+clock*vec2(-3.8,4.2)+sin(p.yx*1.4));
        ripples+=.42*cos(p.yx*vec2(8.2,9.6)+clock*vec2(6.9,-6.1)+sin(p*3.6));
        vec3 n=normalWave;
        n.xz+=ripples*(.025+.024*rough)*near;
        vec2 wakeDir=p-wake.xy;
        float r=length(wakeDir);
        float chop=wake.z*(1.-smoothstep(1.,7.,r));
        n.xz+=wakeDir/max(r,.001)*cos(4.*r-clock*12.)*chop*.23;
        n=normalize(n);
        vec3 ray=reflect(-view,n);
        float grazing=1.-clamp(dot(n,view),0.,1.);
        float fresnel=.038+.962*pow(grazing,4.);
        vec3 deep=vec3(.004,.026,.043);
        vec3 sky=mix(vec3(.025,.069,.13),vec3(.115,.169,.238),smoothstep(-.1,.55,ray.y));
        float crest=smoothstep(.04,.27,sea.y-tide);
        vec3 color=mix(deep+crest*vec3(.009,.034,.038),sky,fresnel);
        vec2 heading=normalize(ray.xz+vec2(.0001));
        vec2 scatter=n.xz*22.+ripples*.51;
        vec3 lamps=reflection(p+heading*13.+scatter*.33)*.76+
          reflection(p+heading*39.+scatter)*.56+reflection(p+heading*82.+scatter*1.5)*.38;
        float streak=clamp(.6+2.*n.y*dot(n.xz,heading)+.21*ripples.x,0.,1.);
        color+=lamps*(.09+.53*fresnel)*streak;
        vec3 moon=normalize(vec3(-.48,.34,-.89));
        float highlight=max(0.,dot(ray,moon));
        color+=vec3(.52,.73,.95)*(pow(highlight,196.)+.19*pow(highlight,23.));
        float roll=shore.x+sin(clock*2.1+p.x*.25)*1.3+1.2*ripples.y;
        float foam=shore.y*(1.-smoothstep(.5,3.9,abs(roll)));
        float lace=.55+.45*sin(p.x*5.+sin(p.y*8.)+clock);
        color=mix(color,vec3(.55,.79,.86),clamp((foam+chop*.85)*lace,0.,.88));
        color=mix(color,vec3(.051,.073,.112),smoothstep(120.,1240.,dist));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const ocean=new T.Mesh(grid,water)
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
  const drops=new T.Points(spray,new T.PointsMaterial({size:.127,color:0xaccfe3,
    opacity:.64,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  drops.name='Gotham · wheel spray'
  drops.frustumCulled=false
  drops.visible=false
  root.add(drops)
  let lastTime=0,lastSplash,cursor=0,emitted=0
  function burst(x,z,car,count,impact){
    const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
    const spread=impact?8:Math.min(6,1+car.speed*.13)
    for(let j=0;j<count;j++){
      const i=cursor,k=3*i,side=i%2?1:-1,along=i%4<2?1.33:-1.2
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
  return function update(time,car,wet,shore){
    ocean.visible=shore>0||car.groundY>1
    if(time<lastTime){
      ages.fill(0)
      emitted=cursor=0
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
    wake.set(car.x,car.z,splash?1:shallow?Math.min(1,car.speed*.16):0,0)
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
    if(alive)location.needsUpdate=true
  }
}
