import * as T from 'three'
import {cullScenery} from './scenery-culling.js'
import {moonDirection} from './effects.js'

// Several families of waves share the prevailing wind direction. Add a
// shorter, crossing chop and advect both fields before evaluating the normal.
// Distant highlights broaden as the ripples become smaller than a pixel.
const waves=`
  varying vec3 world;
  uniform mat4 projection,cityProjection;
  uniform highp sampler2DShadow cityDepth;
  uniform float time,rain,hasMirror;
  uniform vec3 sun,hazeTint;
  uniform bool night;
  uniform sampler2D reflection,noiseMap,skyMap,shelter;
  vec3 seaNormal(vec2 p,float d){
    vec2 chop=texture2D(noiseMap,p*vec2(.071,.179)+time*vec2(.019,-.012)).rg;
    chop.y=texture2D(noiseMap,p.yx*vec2(.39,.17)+time*vec2(.073,.033)).b;
    vec2 w=p+2.5*chop;
    vec4 crest=sin(vec4(w.x*1.1+w.y*2.1,w.x*2.5-w.y*1.37,p.x*5.76+p.y*8.31,p.y*14.2-p.x*7.4)
      +time*vec4(-1.46,-1.81,-2.62,3.21)+vec4(chop.xy,chop.yx)*6.);
    // Filter the distant swells before their period is smaller than
    // a pixel. This prevents moving bands along the open tunnel windows.
    float footprint=length(fwidth(p));
    float attenuate=(1.-smoothstep(36.,214.,d))*(1.-smoothstep(.12,.49,footprint));
    vec2 slow=vec2(.47,.88)*crest.x+vec2(.89,-.46)*crest.y;
    vec2 fast=vec2(.6,.8)*crest.z+vec2(-.45,.9)*crest.w;
    slow*=1.-smoothstep(.34,1.38,footprint);
    vec2 slope=(.032*slow+attenuate*(.026*fast+(chop-.23)*.19))*(1.-smoothstep(155.,410.,d));
    slope*=mix(1.,1.7,rain);
    return normalize(vec3(slope.x,1.,slope.y));
  }
  void main(){
    vec3 ray=cameraPosition-world;
    float d=length(ray);
    vec3 eye=normalize(ray);
    vec3 n=seaNormal(world.xz,d);
    vec2 berthUV=(world.xz+vec2(48.,560.))/vec2(textureSize(shelter,0));
    float hull=texture2D(shelter,berthUV).r;
    n=normalize(mix(n,vec3(0.,1.,0.),hull*.39));
    vec3 q=(cityProjection*vec4(world,1.)).xyz*.5+.5;
    float light=texture(cityDepth,q-vec3(0.,0.,.00014));
    light=mix(1.,light,(1.-rain)*(1.-smoothstep(.45,.5,max(abs(q.x-.5),abs(q.y-.5)))));
    vec3 bounce=reflect(-eye,n);
    float cosine=clamp(dot(n,eye),0.,1.);
    float angle=.052+.89*pow(1.-cosine,4.6);
    vec3 image;
    if(night){
      image=mix(hazeTint,vec3(.002,.006,.017),smoothstep(.02,.46,bounce.y));
    }else{
      vec2 skyUV=vec2(.59985+(atan(bounce.x,-bounce.z)-atan(sun.x,-sun.z))*.15915494,
        max(.09,asin(clamp(bounce.y,0.,1.))*.628));
      vec3 blue=vec3(.066,.249,.385);
      vec3 overhead=textureLod(skyMap,skyUV,2.4).rgb;
      image=mix(mix(blue,overhead,smoothstep(.02,.46,bounce.y)),vec3(.18,.27,.34),rain);
    }
    if(hasMirror>.5){
      vec4 p=projection*vec4(world,1.);
      vec2 uv=p.xy/(2.*p.w)+.5;
      vec2 shift=(viewMatrix*vec4(n-vec3(0.,1.,0.),0.)).xy;
      uv+=vec2(shift.x*.34,(n.x+n.z)*.72)*mix(.87,.31,smoothstep(15.,155.,d));
      float border=max(abs(uv.x-.5),abs(uv.y-.5));
      float blur=.57+.76*smoothstep(.02,.09,abs(n.x))+1.1*smoothstep(35.,135.,d);
      vec3 reflected=textureLod(reflection,clamp(uv,.001,.999),blur).rgb;
      image=mix(image,reflected,step(.0,p.w)*(1.-smoothstep(.46,.5,border)));
    }
    vec3 shallow=mix(vec3(.004,.113,.136),vec3(.007,.2,.199),cosine);
    float current=texture2D(noiseMap,world.xz*.011+time*.003).g;
    shallow*=.62+1.26*current;
    shallow=mix(shallow,vec3(.018,.07,.096),rain);
    if(night)shallow*=vec3(.075,.095,.16);
    float glint=max(dot(sun,bounce),.0);
    vec3 color=mix(shallow*(.46+.54*light),image,.21+.73*angle);
    color*=1.-.57*hull;
    vec3 rayTint=night?vec3(.16,.23,.34):vec3(1.09,.98,.79);
    color+=rayTint*(pow(glint,225.)*.45+pow(glint,1970.)*3.)*(1.-rain)*light;
    float haze=smoothstep(148.,1020.,d);
    color=mix(color,night?hazeTint:mix(vec3(.53,.715,.83),vec3(.39,.48,.54),rain),haze);
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }
`

// Sample visibility on the water draw itself, after opaque buildings,
// Armco and the car have written depth. Never wait for a query to finish.
// A major camera change always gets a fresh reflection immediately.
export function waterVisibility(surface){
  let gl,query,pending=false,writing=false,visible=true,next=0,sample=false
  surface.onBeforeRender=renderer=>{
    if(!sample)return
    const target=renderer.getRenderTarget()
    if(target&&!target.isCityView)return
    gl.beginQuery(gl.ANY_SAMPLES_PASSED,query)
    writing=true
    sample=false
  }
  surface.onAfterRender=()=>{
    if(!writing)return
    gl.endQuery(gl.ANY_SAMPLES_PASSED)
    writing=false
    pending=true
  }
  return {
    check(renderer,time){
      gl??=renderer.getContext()
      if(pending&&gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
        visible=gl.getQueryParameter(query,gl.QUERY_RESULT)
        pending=false
      }
      if(!pending&&time>=next){
        query??=gl.createQuery()
        if(query){
          sample=true
          next=time+(visible?.24:.046)
        }
      }
      return visible
    },
    dispose(){if(query)gl.deleteQuery(query)}
  }
}

export function reflectEye(mirror,camera,level,projection){
  const e=mirror.matrix.copy(camera.matrixWorld).elements
  // Mirror the eye through sea level and invert the vertical camera axis
  // to restore handedness. Projecting world positions undoes that flip.
  e[1]*=-1;e[9]*=-1;e[13]=2*level-e[13]
  e[4]*=-1;e[6]*=-1
  mirror.projectionMatrix.copy(camera.projectionMatrix)
  mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
  mirror.updateMatrixWorld(true)
  projection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
}

export function harbourWater(scene,b,meshes,level){
  const sun=scene.userData.sunAtlas
  const uniforms={
    reflection:{value:null},projection:{value:new T.Matrix4()},hasMirror:{value:0},
    shelter:{value:b.berths.shelter()},cityProjection:sun.projection,cityDepth:sun.depth,
    time:{value:0},rain:{value:0},sun:{value:b.sun},night:{value:false},hazeTint:{value:new T.Color()},
    noiseMap:{value:b.textures.stucco},skyMap:{value:b.textures.sky}
  }
  const mat=new T.ShaderMaterial({
    uniforms,fragmentShader:waves,
    vertexShader:`
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `
  })
  const surface=new T.Mesh(new T.PlaneGeometry(3250,3250),mat)
  surface.name='Port Hercule · coastal water'
  surface.position.set(400,level,-130)
  surface.rotation.x=-Math.PI/2
  surface.renderOrder=6
  scene.add(surface)
  const visibility=waterVisibility(surface)

  const mirror=new T.PerspectiveCamera()
  mirror.matrixAutoUpdate=false
  const islands=new T.Scene()
  for(const key of ['quay','city','hills'])if(meshes[key])islands.add(meshes[key].clone())
  const removeCulling=cullScenery(islands,islands.children)
  const lastEye=new T.Vector3(Infinity,Infinity,Infinity),lastTurn=new T.Quaternion()
  let sky,target,active=false,lastWet,lastLens,captured=-Infinity
  const previous=scene.onBeforeRender
  scene.onBeforeRender=function(renderer,original,camera,...rest){
    previous.call(this,renderer,original,camera,...rest)
    const saved=renderer.getRenderTarget()
    if(saved&&!saved.isCityView)return
    uniforms.hasMirror.value=+active
    if(!active||camera.position.y<level)return
    if(!target){
      sky=scene.getObjectByName('Sky').clone()
      islands.add(sky)
      target=new T.WebGLRenderTarget(896,504,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
      uniforms.reflection.value=target.texture
    }
    // Each wave reprojects the last capture by world position. A small
    // change in viewpoint only affects the outer edge of the reflection.
    const seen=visibility.check(renderer,uniforms.time.value)
    const lens=camera.projectionMatrix.elements[0]
    if(lastEye.distanceToSquared(camera.position)<(seen?1.1**2:14**2)&&
        lastTurn.angleTo(camera.quaternion)<(seen?.029:.17)&&Math.abs(lens-lastLens)<.07&&
        lastWet===uniforms.rain.value&&uniforms.time.value-captured<(seen?.125:.48))return
    const quality=scene.userData.quality
    // Allow reprojection for one more frame when a mirror or paint face
    // was captured. Large camera jumps must still invalidate immediately.
    if(quality&&lastWet===uniforms.rain.value&&lastEye.distanceToSquared(camera.position)<36&&
      lastTurn.angleTo(camera.quaternion)<.09&&Math.abs(lens-lastLens)<.07&&
      uniforms.time.value-captured<(quality.level>=2?.09:quality.secondary?.05:0))return
    if(quality)quality.secondary=true
    captured=uniforms.time.value
    lastLens=lens
    lastEye.copy(camera.position)
    lastTurn.copy(camera.quaternion)
    lastWet=uniforms.rain.value
    reflectEye(mirror,camera,level,uniforms.projection.value)
    islands.fog=scene.fog
    try{
      renderer.setRenderTarget(target)
      renderer.render(islands,mirror)
    }finally{renderer.setRenderTarget(saved)}
  }
  return {
    update(time,graphics,wet,s){
      uniforms.time.value=time
      uniforms.rain.value=+!!wet
      const night=!!scene.userData.night
      if(night!==uniforms.night.value)captured=-Infinity
      uniforms.night.value=night
      uniforms.sun.value=night?moonDirection:b.sun
      if(night)uniforms.hazeTint.value=scene.fog.color
      active=graphics==='max'&&((s>1430&&s<3010)||(s>300&&s<650))
    },
    dispose(){
      scene.onBeforeRender=previous
      visibility.dispose()
      surface.removeFromParent()
      uniforms.shelter.value.dispose()
      removeCulling()
      islands.clear()
      surface.geometry.dispose();mat.dispose();target?.dispose()
    }
  }
}

// The marina's windows reflect in many directions at once. Capture all
// six faces from inside the basin when the weather changes. Leave out
// the vessels that read this texture, and share the city's GPU buffers.
export function harbourSkyline(scene,meshes){
  const cube=new T.WebGLCubeRenderTarget(512,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const camera=new T.CubeCamera(.15,3400,cube)
  camera.position.set(185,4,-39)
  const land=new T.Scene()
  for(const key of ['city','props','rampart','hills','signs','gallery','metal']){
    if(meshes[key])land.add(meshes[key].clone())
  }
  const removeCulling=cullScenery(land,land.children)
  let wet,night,sky
  return {
    texture:cube.texture,
    update(renderer,rain){
      if(!renderer||wet===rain&&night===scene.userData.night)return
      if(!sky){
        sky=scene.getObjectByName('Sky').clone()
        land.add(sky)
      }
      land.fog=scene.fog
      camera.update(renderer,land)
      wet=rain
      night=scene.userData.night
    },
    dispose(){removeCulling();land.clear();cube.dispose()}
  }
}
