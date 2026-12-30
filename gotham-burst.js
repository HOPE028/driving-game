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

function particles(){
  const geom=new T.BufferGeometry(),seed=[],uv=[],index=[],type=[]
  // Draw smoke first. Hot knots and trailing embers are in front of it.
  for(const [kind,count] of [13,11,92,1].entries()){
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
    if(age<0.){
      if(kind<2.5){gl_Position=vec4(2.,2.,2.,1.);return;}
      corner*=.67;
      energy=.84;
    }else if(kind<1.5){
      bool fire=kind>.5;
      float t=age-(fire?.29:.51)*r.y*r.y;
      phase=t/(fire?.69+.59*r.z:2.24+1.8*r.z);
      if(phase<0.||phase>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      float spread=1.-exp(-t*(fire?9.:3.3));
      p=dir*(.29+1.94*r.y)*spread;
      p.y+=t*(fire?2.35:1.74+1.31*r.x);
      p.xz+=t*vec2(.54+.22*sin(t+theta),-.24);
      float radius=fire?(.48+1.51*spread)*(1.-.55*phase):.3+spread*(1.24+.83*r.z)+.61*t;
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
    }else{
      if(age>.67){gl_Position=vec4(2.,2.,2.,1.);return;}
      p.y=.57+age;
      corner*=scale*(5.+age*8.);
      energy=exp(-age*6.7)*event.w;
    }
    vec4 eye=modelViewMatrix*vec4(p*scale,1.);
    // Passing directly through an event must not blind the driver.
    energy*=smoothstep(.42,kind>1.5?1.9:4.4,-eye.z);
    eye.xy+=corner;
    gl_Position=projectionMatrix*eye;
  }`
const fragmentShader=`
  uniform sampler2D plume;
  uniform vec4 event;
  varying vec2 local,flow;
  varying float phase,layer,energy;
  void main(){
    float d=dot(local,local);
    if(d>1.)discard;
    vec3 tint;
    float alpha=energy;
    if(layer<1.5){
      vec2 q=local*.36+flow;
      float n=texture2D(plume,q).r;
      float e=texture2D(plume,2.71*q-flow*.58+n*.29).r;
      float cloud=.78*n+.49*e-.44*d;
      alpha*=smoothstep(.19,.62,cloud)*(1.-smoothstep(.52,1.,d));
      if(layer<.5){
        tint=mix(vec3(.009,.008,.01),vec3(.118,.123,.143),n*n+phase*.3);
        tint+=vec3(.69,.124,.022)*exp(-event.x*2.9)*(1.-local.y)*e;
        alpha*=.76;
      }else{
        float heat=clamp(cloud*1.56+.19-phase*.92-local.y*.21,0.,1.);
        tint=mix(vec3(.037,.015,.009),vec3(2.2,.186,.005),smoothstep(.07,.48,heat));
        tint+=vec3(3.8,2.05,.19)*pow(heat,4.)+vec3(1.6,1.42,.87)*pow(heat,12.);
        alpha*=.94;
      }
    }else if(layer<2.5){
      tint=vec3(5.3,1.7,.27)*vec3(1.,1.-phase*.83,1.-phase);
      alpha*=1.-d*d;
    }else{
      tint=vec3(3.8,1.14,.25)+vec3(2.7,2.8,2.6)*exp(-d*115.);
      alpha*=exp(-d*5.)*.57+exp(-d*87.);
    }
    gl_FragColor=vec4(tint,min(1.,alpha));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

// The simulation limits ignitions to one per 1.35 seconds. Reuse a
// small pool, including the pre-ignition flare. No draw while idle.
export function explosionView(root,reflected,lighting,events,reduced){
  const glow=searchlight(lighting.map).blastLight.value
  const plume={value:turbulence()},geometry=particles()
  const pool=Array.from({length:5},()=>{
    const event={value:new T.Vector4()}
    const material=new T.ShaderMaterial({uniforms:{plume,event},vertexShader,fragmentShader,
      transparent:true,depthWrite:false})
    const mesh=new T.Mesh(geometry,material)
    mesh.name='Gotham · fire and smoke'
    mesh.visible=false
    root.add(mesh)
    const wet=reflected&&mesh.clone()
    if(wet)reflected.add(wet)
    return {mesh,wet,event}
  })
  return {
    update(time,car,rain){
      let i=0
      glow.w=0
      function draw(x,y,z,age,power,seed){
        if((car.x-x)**2+(car.z-z)**2>390**2)return
        const {mesh,wet,event}=pool[i++]
        mesh.position.set(x,y,z)
        mesh.visible=true
        event.value.set(age,power,seed%521,reduced?.19:1)
        if(wet){
          wet.position.copy(mesh.position)
          wet.visible=rain
        }
        const pulse=age<0?.16:power*(reduced?.71:1.56)*Math.exp(-2.53*age)
        if(pulse>glow.w)glow.set(x,y+.36,z,pulse)
      }
      for(const b of events.blasts)draw(b.x,b.y,b.z,time-b.time,b.power,b.id*.314)
      const f=events.flare
      if(f){
        const t=T.MathUtils.clamp((time-f.time)/(f.end-f.time),0,1)
        const {lerp}=T.MathUtils
        draw(lerp(f.from.x,f.x,t),lerp(f.from.y+.82,f.y,t)+2*t*(1-t),lerp(f.from.z,f.z,t),-1,1,0)
      }
      for(;i<pool.length;i++){
        const {mesh,wet}=pool[i]
        mesh.visible=false
        if(wet)wet.visible=false
      }
    },
    dispose(){
      glow.w=0
      plume.value.dispose()
      for(const {wet} of pool)wet?.removeFromParent()
    }
  }
}
