import * as T from 'three'
import {searchlight} from './gotham-searchlight.js'

// One small seamless noise field shared by all of the rising plumes.
// The shader advects two scales at different rates as the fuel burns.
function turbulence(){
  const n=128,field=new Float32Array(n*n)
  let seed=4297
  for(let size=4;size<=n;size*=2){
    const grid=Float32Array.from({length:size*size},()=>((seed=Math.imul(seed,16807)>>>0)/4294967296-.5))
    const sample=(u,v)=>grid[(u%size)+(v%size)*size]
    for(let i=0;i<field.length;i++){
      const x=i%n*size/n,z=Math.floor(i/n)*size/n
      const u=Math.floor(x),v=Math.floor(z)
      const a=T.MathUtils.smoothstep(x-u,0,1),b=T.MathUtils.smoothstep(z-v,0,1)
      const line=row=>T.MathUtils.lerp(sample(u,row),sample(u+1,row),a)
      field[i]+=T.MathUtils.lerp(line(v),line(v+1),b)*1.44/Math.sqrt(size)
    }
  }
  const tex=new T.DataTexture(Uint8Array.from(field,v=>T.MathUtils.clamp(128+v*240,0,255)),n,n,T.RedFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=tex.needsUpdate=true
  return tex
}

function particles(counts){
  const geom=new T.BufferGeometry(),seed=[],uv=[],index=[],type=[]
  // Draw smoke first. Hot knots and trailing embers are in front of it.
  for(const [kind,count] of counts.entries()){
    for(let i=0;i<count;i++){
      const n=seed.length/3
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        seed.push(i*.618034%1,(i*.27183+.33)%1,(i*.41421+.7)%1)
        uv.push(u,v)
        type.push(kind)
      }
      index.push(n,n+1,n+2,n,n+2,n+3)
    }
  }
  geom.setIndex(index)
  geom.setAttribute('position',new T.Float32BufferAttribute(seed,3))
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geom.setAttribute('kind',new T.Float32BufferAttribute(type,1))
  geom.boundingSphere=new T.Sphere(new T.Vector3(0,6,0),30)
  return geom
}

const vertexShader=`
  attribute float kind;
  uniform vec4 event;
  // Impact velocity and slip, or the tank axis and ignition station.
  uniform vec4 source;
  uniform vec3 trail[16];
  varying vec2 local,flow;
  varying float phase,layer,energy;
  void main(){
    float age=event.x, scale=event.y, seed=event.z;
    vec3 r=fract(position+vec3(seed,.71*seed,.54*seed));
    float theta=r.x*6.2831853;
    vec3 dir=vec3(cos(theta),r.z,sin(theta));
    vec3 p=vec3(0.);
    vec2 corner=uv;
    layer=kind;
    local=uv;
    flow=r.yz;
    phase=0.;
    energy=1.;
    if(source.x>2.5){
      // Metal, tempered glass and radiator mist. These do not use
      // the hot smoke, flash or scene lighting of an ignition.
      float power=scale,slide=min(1.,source.w*.065);
      vec2 drift=source.yz/(1.+.067*length(source.yz));
      float t=age-r.y*.057;
      if(kind<.5){
        phase=t/(.59+power*(.43+.72*r.z));
        if(phase<0.||phase>1.||power<.13){gl_Position=vec4(2.,2.,2.,1.);return;}
        float spread=1.-exp(-4.*t);
        p.xz=(dir.xz*(.28+r.y*power*1.35)+drift*.34)*spread;
        p.y=t*(.39+.81*r.z)+spread*r.y*.42;
        corner*=(.12+spread*(.55+.76*power))*(.52+.63*r.z);
        flow+=vec2(.09*t,-.14*t);
        energy=.46*power*smoothstep(0.,.045,phase)*(1.-phase);
      }else{
        bool shard=kind<1.5;
        float show=shard?smoothstep(.18,.96,power):.05+power*.69+slide*.42;
        phase=t/(shard?.53+.45*r.z:.12+.37*r.z);
        if(phase<0.||phase>1.||r.y>show){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 velocity=dir*(1.5+power*(3.4+4.1*r.y)+slide*4.6);
        velocity.y=1.1+r.z*(shard?4.8:3.5)*power;
        velocity.xz+=drift*(.67+.7*r.y);
        p=velocity*((1.-exp(-t*1.8))/1.8);
        p.y-=4.9*t*t;
        if(p.y<-.46){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec2 tangent=(mat3(viewMatrix)*(velocity*exp(-t*1.8)-vec3(0.,9.8*t,0.))).xy;
        float angle=theta+age*(13.+24.*r.y);
        vec2 axis=shard?vec2(cos(angle),sin(angle)):normalize(tangent+vec2(.0001));
        vec2 size=shard?vec2(.03+.077*r.z,.012+.05*abs(sin(angle*1.37))):
          vec2(.018+.024*length(tangent),.009+.012*r.z);
        corner=axis*uv.x*size.x+vec2(-axis.y,axis.x)*uv.y*size.y;
        energy=(1.-phase*phase)*(shard?.46+.54*abs(cos(angle)):.68+.28*event.w);
      }
      scale=1.;
    }else if(source.x>1.5){
      // Small jets venting from the torn tank, with a trailing plume.
      bool fire=kind>.5;
      float life=fire?.42+.53*r.z:1.52+1.36*r.z;
      float t=mod(age+life*r.y,life);
      float born=age-t;
      if(born<.19||born>(fire?8.8:11.)){gl_Position=vec4(2.,2.,2.,1.);return;}
      phase=t/life;
      // Interpolate previously recorded emission points. The first
      // sample is only a fraction of a step behind the moving chassis.
      float first=fract(age*5.);
      float index=clamp(t*5.-first,0.,14.99);
      int i=int(index);
      p=mix(trail[i],trail[i+1],fract(index));
      p*=smoothstep(0.,max(.0001,first),t*5.);
      // Separate vents at the two ends of the breach. Advect the
      // column as it rises rather than moving old smoke with the cab.
      float vent=r.x<.47?-1.:1.;
      p.xz+=source.yz*vent*(.69+.34*r.z)*(1.-.46*phase);
      p.xz+=dir.xz*(.18+r.y*.64+t*.24)+t*vec2(.76,-.31);
      p.y+=t*(fire?1.78+r.y:2.1+r.x)+.16;
      float radius=fire?.35+.68*(1.-phase):.48+t*(.89+.48*r.y);
      corner*=radius*vec2(1.,fire?1.54:1.1);
      flow+=vec2(.113*sin(theta+age),-t*(fire?.83:.24));
      energy=smoothstep(0.,.12,phase)*(1.-smoothstep(.37,1.,phase));
      energy*=1.-smoothstep(fire?3.8:6.,fire?8.8:11.,born);
    }else if(age<0.){
      if(kind<2.5||kind>3.5){gl_Position=vec4(2.,2.,2.,1.);return;}
      corner*=.67;
      energy=.84;
    }else if(kind<1.5){
      bool fire=kind>.5;
      float t=age-(fire?.29:.51)*r.y*r.y;
      // A few burning pockets break through the soot after the first
      // pressure front, with smaller tongues peeling off the core.
      bool fuel=source.x>.5;
      float station=fract(r.y+.81*r.z)*2.-1.;
      float front=fuel?abs(station-source.w):0.;
      t-=front*.085;
      bool pocket=fuel&&fire&&r.x<.36;
      if(pocket)t-=.29;
      phase=t/(fire?.69+.59*r.z:2.24+1.8*r.z);
      if(phase<0.||phase>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      float spread=1.-exp(-t*(fire?9.:3.3));
      p=dir*(.29+1.94*r.y)*spread;
      p.y+=t*(fire?2.35:1.74+1.31*r.x);
      p.xz+=t*vec2(.54+.22*sin(t+theta),-.24);
      float radius=fire?(.48+1.51*spread)*(1.-.55*phase):.3+spread*(1.24+.83*r.z)+.61*t;
      if(fuel){
        // A travelling flash along the barrel, then a rolling cap of
        // smoke. The second pocket escapes from the opposite seam.
        vec2 axis=source.yz,side=vec2(axis.y,-axis.x);
        p.xz+=axis*station*(1.49-.51*phase);
        p.xz+=side*dot(side,dir.xz)*(.42+.49*r.z)*spread;
        float roll=phase*4.9+theta;
        p.y+=spread*(.43*sin(roll)+phase*.68);
        p.xz+=dir.xz*.43*cos(roll)*spread;
        radius*=fire?.83:.95;
        if(pocket){
          p.xz+=side*sign(r.z-.49)*(.48+spread*.54);
          p.y*=.59;
          radius*=.72;
        }
      }
      corner*=scale*radius*vec2(1.,1.17);
      flow+=vec2(.083*sin(theta+t),-t*(fire?.52:.17));
      energy=smoothstep(0.,fire?.045:.12,phase)*(1.-smoothstep(fire?.46:.32,1.,phase));
    }else if(kind<2.5){
      float t=age-r.y*.087;
      phase=t/(.48+r.z*1.25);
      if(phase<0.||phase>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 velocity=dir*(3.+r.y*15.);
      velocity.y+=1.;
      p=velocity*((1.-exp(-t*1.56))/1.56);
      p.y-=4.9*t*t;
      if(p.y<-.24){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec2 tangent=(mat3(viewMatrix)*(velocity*exp(-1.56*t)-vec3(0.,9.8*t,0.))).xy;
      vec2 axis=normalize(tangent+vec2(.0001));
      corner=axis*uv.x*(.036+.023*length(tangent))+vec2(-axis.y,axis.x)*uv.y*(.011+.017*r.z);
      energy=1.-phase*phase;
    }else if(kind>3.5){
      // A limited shower of glowing fragments moving ballistically
      // behind the short initial spark streaks. Only a torn tank vents.
      float t=age-.074-.47*r.z;
      phase=t/(.82+.93*r.y);
      if(source.x<.5||phase<0.||phase>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 velocity=dir*(4.8+r.y*5.6);
      velocity.y=3.2+7.3*r.z;
      p=velocity*((1.-exp(-t*.67))/.67);
      p.xz+=source.yz*(r.z-.5)*5.9;
      p.y-=4.9*t*t;
      if(p.y< -2.1){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec2 tangent=(mat3(viewMatrix)*(velocity*exp(-.67*t)-vec3(0.,9.8*t,0.))).xy;
      vec2 axis=normalize(tangent+vec2(.0001));
      corner=(axis*uv.x*(.042+.009*length(tangent))+vec2(-axis.y,axis.x)*uv.y*.047)*(1.3-.68*phase);
      scale=1.;
      energy=(1.-phase)*(.47+.51*event.w)*(.68+.32*sin(t*27.+theta));
    }else{
      if(age>.67){gl_Position=vec4(2.,2.,2.,1.);return;}
      p.y=.57+age;
      corner*=scale*(5.+age*8.);
      energy=exp(-age*8.4)*event.w*(source.x>.5?.65:1.);
    }
    vec4 eye=modelViewMatrix*vec4(p*scale,1.);
    // Passing directly through an event must not blind the driver.
    energy*=smoothstep(.42,kind>1.5?1.9:4.4,-eye.z);
    eye.xy+=corner;
    gl_Position=projectionMatrix*eye;
  }`
const fragmentShader=`
  uniform sampler2D plume;
  uniform vec4 source;
  uniform vec4 event;
  varying vec2 local,flow;
  varying float phase,layer,energy;
  void main(){
    float d=dot(local,local);
    if(d>1.)discard;
    vec3 tint;
    float alpha=energy;
    if(source.x>2.5){
      if(layer<.5){
        vec2 q=local*.34+flow;
        float n=texture2D(plume,q).r;
        float detail=texture2D(plume,q*2.9+flow).r;
        tint=mix(vec3(.09,.106,.118),vec3(.49,.55,.61),n);
        alpha*=smoothstep(.15,.66,n+.36*detail-.52*d)*(1.-d);
      }else if(layer<1.5){
        if(local.y>local.x*.46+.25||local.y<-.65-local.x*.31)discard;
        float glint=pow(abs(sin(21.*phase+flow.y*8.)),8.);
        tint=mix(vec3(.093,.141,.17),vec3(1.9,2.15,2.44),glint);
      }else{
        tint=mix(vec3(3.1,.83,.17),vec3(2.7,2.5,2.16),flow.y*flow.y);
        alpha*=(1.-d*d)*(1.-phase);
      }
    }else if(layer<1.5){
      vec2 q=local*.36+flow;
      float n=texture2D(plume,q).r;
      float e=texture2D(plume,2.71*q-flow*.58+n*.29).r;
      float curl=texture2D(plume,q*6.8+e*.24-flow*.67).r;
      float cloud=.72*n+.44*e+.19*curl-.44*d-.041;
      alpha*=smoothstep(.19,.62,cloud)*(1.-smoothstep(.52,1.,d));
      if(layer<.5){
        tint=mix(vec3(.009,.008,.01),vec3(.118,.123,.143),n*n+phase*.3);
        if(source.x>.5)tint*=.58+.36*phase;
        float lit=source.x>1.5?.46*exp(-phase*4.):exp(-event.x*2.9);
        tint+=vec3(.69,.124,.022)*lit*(1.-local.y)*e;
        alpha*=source.x>1.5?.57:.76;
      }else{
        float heat=clamp(cloud*1.51+.13-phase*.94-local.y*.21,0.,1.);
        if(source.x>1.5)heat*=.89+.09*sin(17.*event.x+flow.y);
        tint=mix(vec3(.037,.015,.009),vec3(2.2,.186,.005),smoothstep(.07,.48,heat));
        tint+=vec3(3.8,2.05,.19)*pow(heat,4.)+vec3(1.6,1.42,.87)*pow(heat,12.);
        if(source.x>.5){
          float soot=smoothstep(.26,.91,phase+.32*local.y+.55*(.49-e));
          tint=mix(tint,vec3(.049,.032,.024)*(.53+n),soot*.84);
        }
        alpha*=.94;
      }
    }else if(layer<2.5){
      tint=vec3(5.3,1.7,.27)*vec3(1.,1.-phase*.83,1.-phase);
      alpha*=1.-d*d;
    }else{
      if(layer>3.5){
        tint=mix(vec3(5.2,1.96,.21),vec3(1.6,.073,.008),phase);
        alpha*=1.-d;
      }else{
        tint=vec3(3.8,1.14,.25)+vec3(2.7,2.8,2.6)*exp(-d*115.);
        alpha*=exp(-d*5.)*.57+exp(-d*87.);
      }
    }
    gl_FragColor=vec4(tint,min(1.,alpha));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

// One draw per visible event. Pool sizes match the simulation limits.
// All three effects share the same shader and turbulence map.
export function explosionView(root,reflected,lighting,events,reduced){
  const glow=searchlight(lighting.map).blastLight.value
  const plume={value:turbulence()}
  const pool=[]
  function allocate(count,counts,name){
    const geometry=particles(counts)
    for(let i=0;i<count;i++){
      const event={value:new T.Vector4()},source={value:new T.Vector4()}
      const trail={value:Array.from({length:16},()=>new T.Vector3())}
      const material=new T.ShaderMaterial({uniforms:{plume,event,source,trail},vertexShader,fragmentShader,
        transparent:true,depthWrite:false})
      const mesh=new T.Mesh(geometry,material)
      mesh.name='Gotham · '+name
      mesh.visible=false
      root.add(mesh)
      const wet=reflected&&mesh.clone()
      if(wet)reflected.add(wet)
      pool.push({mesh,wet,event,source,trail})
    }
  }
  allocate(5,[16,16,92,1,42],'ignition')
  allocate(3,[22,16],'residual fire')
  allocate(6,[8,37,42],'impact spray')
  return {
    // Compile the shared program and upload the three vertex layouts
    // before the first collision, without drawing a live effect.
    warm(active){
      for(const index of events.full?[0,5,8]:[8]){
        const {mesh}=pool[index]
        mesh.visible=active
        mesh.frustumCulled=!active
        mesh.geometry.setDrawRange(0,active?0:Infinity)
      }
    },
    update(time,car,rain){
      glow.w=0
      let i=0
      function draw(x,y,z,age,power,seed,kind,data,yaw=data?.yaw??0){
        if((car.x-x)**2+(car.z-z)**2>390**2)return
        const {mesh,wet,event,source,trail}=pool[i++]
        mesh.position.set(x,y,z)
        mesh.visible=true
        event.value.set(age,power,seed%521,reduced?.19:1)
        if(kind===3)source.value.set(kind,data.vx,data.vz,data.slide)
        else if(kind===1||kind===2){
          source.value.set(kind,Math.sin(yaw),Math.cos(yaw),data.origin??0)
        }else source.value.set(kind,0,0,0)
        if(wet){
          wet.position.copy(mesh.position)
          wet.visible=rain
        }
        if(kind===3)return
        let pulse=age<0?.16:power*(reduced?.71:1.56)*Math.exp(-2.53*age)
        if(kind===1){
          const second=(age-.466)*6.2
          pulse+=Math.exp(-second*second)*power*(reduced?.13:.46)
        }
        if(kind===2){
          for(let j=0;j<16;j++)trail.value[j].subVectors(data.trail[j],mesh.position)
          const flicker=reduced?.37:.47+.073*Math.sin(15*age)+.055*Math.sin(24*age+seed)
          pulse=flicker*(1-T.MathUtils.smoothstep(age,4,9))
        }
        if(pulse>glow.w)glow.set(x,y+.36,z,pulse)
      }
      function hideTo(end){
        while(i<end){
          const {mesh,wet}=pool[i++]
          mesh.visible=false
          if(wet)wet.visible=false
        }
      }
      for(const b of events.blasts)draw(b.x,b.y,b.z,time-b.time,b.power,b.id*.314,b.fuel?1:0,b)
      const f=events.flare
      if(f){
        const t=T.MathUtils.clamp((time-f.time)/(f.end-f.time),0,1)
        const {lerp}=T.MathUtils
        draw(lerp(f.from.x,f.x,t),lerp(f.from.y+.82,f.y,t)+2*t*(1-t),lerp(f.from.z,f.z,t),-1,1,0,0)
      }
      hideTo(5)
      if(events.full)for(const unit of events.traffic.loose){
        const w=unit.wreck
        if(!w||w.age>=14||w.age<.19)continue
        const {x,y,z}=w.source
        draw(x,y,z,w.age,1,w.time*.391,2,w,unit.yaw)
        if(i>=8)break
      }
      hideTo(8)
      for(const c of events.contacts)draw(c.x,c.y,c.z,time-c.time,c.power,c.time*.763,3,c)
      hideTo(pool.length)
    },
    dispose(){
      glow.w=0
      plume.value.dispose()
      for(const {wet} of pool)wet?.removeFromParent()
    }
  }
}
