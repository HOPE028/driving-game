import {waterLight} from './wave-light.js'
import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping} from './vendor/three.core.min.js'
import {sunDirection,moonDirection} from './effects.js'
import {lampLimit,movingLamps,passingLamps} from './road-lamps.js'

// Storefront light on the pavement. Bake the actual tenant colours and
// locations into a two-metre grid once. No per-shop draw calls or lights.
const swatches=[
  [48,156,123],[225,65,22],[255,87,161],[220,118,44],
  [235,198,78],[64,191,224],[255,105,154],[67,136,255]
]
export function tenantLight(){
  const size=768,rgba=new Uint8Array(size*size*4)
  const map=new DataTexture(rgba,size,size)
  map.magFilter=map.minFilter=LinearFilter
  map.needsUpdate=true
  // The alpha channel holds the opposite roof line in metres. It is
  // independent of tenant RGB, so the windows need no extra sampler.
  return {map,roof({x,z,h,w,d}){
    const u=(size+x)*.5-.5,v=(size+z)*.5-.5
    for(let j=Math.max(0,Math.ceil(v-d*.5));j<=v+d*.5&&j<size;j++){
      for(let i=Math.max(0,Math.ceil(u-w*.5));i<=u+w*.5&&i<size;i++){
        const a=(j*size+i)*4+3
        rgba[a]=Math.max(rgba[a],Math.min(255,Math.round(h*2)))
      }
    }
  },add([x,,z],id){
    const u=(size+x)*.5-.5,v=(size+z)*.5-.5
    const tint=swatches[id]
    for(let j=Math.max(0,Math.ceil(v-6));j<=v+6&&j<size;j++){
      for(let i=Math.max(0,Math.ceil(u-6));i<=u+6&&i<size;i++){
        const gain=1-((i-u)**2+(j-v)**2)/36
        if(gain<=0)continue
        const index=(i+j*size)*4
        for(let k=0;k<3;k++)rgba[index+k]=Math.min(255,rgba[index+k]+tint[k]*gain*gain)
      }
    }
  }}
}

// Work on the closest vehicles only. The same interpolated axle centres
// drive the render instances, pools on the ground and wet light streaks.
export function trafficLamps(){
  const batch=movingLamps()
  const closest=new Array(lampLimit),ranges=new Float32Array(lampLimit)
  return {uniforms:batch.uniforms,update(traffic,x,z,alpha){
    let count=0
    for(const car of traffic.cars){
      const d=(car.x-x)**2+(car.z-z)**2
      if(d>84**2||car.overturned||car.lift>.28||count===lampLimit&&d>=ranges[lampLimit-1])continue
      let i=Math.min(count,lampLimit-1)
      while(i>0&&d<ranges[i-1]){
        closest[i]=closest[i-1]
        ranges[i]=ranges[i-1]
        i--
      }
      closest[i]=car
      ranges[i]=d
      if(count<lampLimit)count++
    }
    batch.reset()
    for(let i=0;i<count;i++){
      const car=closest[i]
      const sample=(last,now)=>last+(now-last)*alpha
      batch.add(car.spec,car.braking,sample(car.prevX,car.x),sample(car.prevGroundY,car.groundY),
        sample(car.prevZ,car.z),sample(car.prevYaw,car.yaw),Math.tan(car.groundPitch??0))
    }
  }}
}

const pools=`
  ${passingLamps}
  uniform sampler2D tenantPlan;
  vec3 pavementLight(vec3 p,vec3 albedo,float wet){
    vec3 colour=vec3(0.);
    if(max(abs(p.x),abs(p.z))<723.){
      vec3 tenant=texture2D(tenantPlan,.5+p.xz/1536.).rgb;
      colour+=tenant*(.035+.034*wet+albedo*.59);
    }
    return colour+passingLight(p,albedo,wet);
  }
`

// Reflect the facing block in glass office towers. Project through the
// street and the deeper row of towers, in the direction of the current
// eye. Keep the original frames, mullions and silhouettes on top.
const windows=`
  if(cityUltra&&!night){
    vec2 address=floor(vMapUv/32.);
    float style=address.x+4.*(3.-address.y);
    vec2 local=fract(vMapUv*4.);
    local.y=1.-local.y;
    vec2 span=max(fwidth(vMapUv)*2.,vec2(.008));
    vec2 mask=smoothstep(-span,span,min(local-vec2(.04,.05),vec2(.96,style==3.?.71:.93)-local));
    vec3 n=normalize(cross(dFdx(cityPoint),dFdy(cityPoint)));
    float pane=mask.x*mask.y;
    if(style>=3.&&style<6.&&pane>.001){
      vec3 view=normalize(cityPoint-cameraPosition);
      vec3 ray=reflect(view,n);
      float facing=max(.16,abs(dot(n,ray)));
      vec3 sky=mix(vec3(.94,.77,.59),vec3(.18,.42,.74),smoothstep(.04,.65,ray.y));
      sky=mix(sky,vec3(.35,.44,.53),wetSky*.85);
      for(int layer=0;layer<2;layer++){
        vec3 samplePoint=cityPoint+ray*(layer==0?68.:31.)/facing;
        float roof=textureLod(tenantPlan,.5+samplePoint.xz/1536.,0.).a*255.;
        float tower=smoothstep(-1.2,1.2,roof-samplePoint.y);
        float floorBand=smoothstep(.28,.49,abs(fract(samplePoint.y/3.3)-.5));
        vec3 block=mix(vec3(.13,.21,.27),vec3(.33,.39,.42),floorBand);
        sky=mix(sky,block,tower*(layer==0?.75:.94));
      }
      float shine=(.32+.4*pow(1.-min(1.,facing),3.))*pane;
      outgoingLight=mix(outgoingLight,sky*vec3(.75,.88,.96),shine);
    }
  }
  #include <opaque_fragment>
`

// Advect independent slope fields with the wind. Their mip levels smooth
// the grazing horizon without a repeating grid of analytic wave crests.
export function waveField(size=256){
  const data=new Uint8Array(size*size*4)
  let seed=31896
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    data[i]=seed>>>24
  }
  const noise=new DataTexture(data,size,size)
  noise.magFilter=LinearFilter
  noise.minFilter=LinearMipmapLinearFilter
  noise.wrapS=noise.wrapT=RepeatWrapping
  noise.generateMipmaps=noise.needsUpdate=true
  return noise
}

// Align highlights with the same sun and moon as the atmospheric sky.
// Far waves lose their short wavelengths as a pixel covers more water.
export function bayWater(material,cityClock,wet,cityUltra={value:false},waves=null){
  const uniforms={cityClock,cityUltra,seaSun:{value:sunDirection('city')},
    seaMoon:{value:moonDirection},seaRain:wet,seaNoise:{value:waves}}
  const base=material.onBeforeCompile
  material.userData.nightEmission='outgoingLight=daylightColor;'
  material.customProgramCacheKey=()=>'hikari-waves-v2'
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='varying vec3 seaPosition;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nseaPosition=position;')
    shader.fragmentShader=waterLight+`
      varying vec3 seaPosition;
      uniform vec3 seaSun,seaMoon;
      uniform sampler2D seaNoise;
      uniform float cityClock,seaRain;
      uniform bool cityUltra;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      {
        vec3 eyeRay=cameraPosition-seaPosition;
        float range=length(eyeRay);
        vec3 viewRay=normalize(eyeRay);
        vec2 p=seaPosition.xz;
        float t=cityClock;
        float footprint=length(fwidth(p));
        vec2 normals=windSlope(p,t,seaRain,footprint);
        if(cityUltra){
          vec2 wind=mat2(.81,.59,-.59,.81)*p;
          vec2 swell=texture2D(seaNoise,wind*vec2(.0006,.0018)+vec2(.00065,-.0011)*t).rg-.5;
          vec2 chop=texture2D(seaNoise,p*vec2(.002,.0077)+swell*.004+vec2(.0016,.0027)*t).ba-.5;
          vec2 ripple=texture2D(seaNoise,wind.yx*vec2(.033,.013)-vec2(.009,.004)*t).gb-.5;
          normals+=(.082*swell+.096*chop+.122*ripple)*(1.-.72*smoothstep(100.,570.,range));
        }
        vec3 n=normalize(vec3(normals.x,1.,normals.y));
        vec3 reflectedRay=reflect(-viewRay,n);
        float fresnel=filmFresnel(dot(n,viewRay),.0204);
        vec3 lightDir=night?seaMoon:seaSun;
        vec3 glint=(night?vec3(.19,.34,.52):vec3(1.,.81,.52))*
          seaGloss(n,viewRay,lightDir,seaRain,footprint);
        float sunward=pow(max(0.,dot(normalize(reflectedRay.xz),normalize(lightDir.xz))),4.);
        vec3 sunset=mix(vec3(.36,.54,.71),vec3(.99,.75,.49),sunward);
        vec3 horizon=night?vec3(.093,.145,.245):mix(sunset,vec3(.39,.47,.55),seaRain);
        vec3 sky=night?vec3(.015,.033,.097):mix(vec3(.13,.36,.68),vec3(.21,.29,.38),seaRain);
        vec3 deep=night?vec3(.003,.018,.032):vec3(.013,.145,.172);
        vec3 environment=mix(horizon,sky,smoothstep(-.02,.4,reflectedRay.y));
        deep=waterBody(deep,1.+3.*fresnel,0.);
        outgoingLight=mix(deep,environment,.13+.85*fresnel)+glint;
      }
      #include <opaque_fragment>
    `)
  }
}

export function cityOptics(meshes,tenants,wet){
  const lamps=trafficLamps(),waves=waveField()
  const cityClock={value:0},cityUltra={value:true},tenantPlan={value:tenants.map}
  bayWater(meshes.bay.material,cityClock,wet,cityUltra,waves)
  for(const key of ['road','paint','city']){
    const material=meshes[key].material,base=material.onBeforeCompile
    const cache=material.customProgramCacheKey()
    // Wet tar gets the light before the mirror mix. Pavement shares a
    // material with all the buildings, so test the ground height there.
    const condition=key==='city'?'cityPoint.y<.26':'true'
    material.userData.nightEmission+=`
      if(cityUltra&&${condition})outgoingLight+=pavementLight(cityPoint,diffuseColor.rgb,wetSky);
    `
    material.customProgramCacheKey=()=>cache+'-city-ultra'
    material.onBeforeCompile=(shader,renderer)=>{
      base.call(material,shader,renderer)
      Object.assign(shader.uniforms,{cityUltra,tenantPlan},lamps.uniforms)
      shader.fragmentShader='uniform bool cityUltra;\n'+pools+shader.fragmentShader
      if(key==='city')shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',windows)
    }
  }
  return {
    update(time,x,z,traffic,fraction,enabled,night){
      cityUltra.value=enabled
      cityClock.value=time
      if(enabled&&night)lamps.update(traffic,x,z,fraction)
    },
    dispose(){tenants.map.dispose();waves.dispose()}
  }
}
