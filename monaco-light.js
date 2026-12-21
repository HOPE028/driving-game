import * as T from 'three'
import {cullScenery} from './scenery-culling.js'
import {harbourSkyline} from './monaco-water.js'
import {fanFinish} from './monaco-spectators.js'
import {surfaceFinish} from './monaco-surfaces.js'
import {carLighting,carShadowShader} from './monaco-reflections.js'

// A large fixed depth map holds the skyline. A second, much finer one
// resolves the shutters, rail posts and tree shadows around the camera.
// Refresh only after the camera has crossed a cell, never on every frame.
function sunlight(b,meshes,trees,people){
  const uniforms={
    sunAxis:{value:b.sun},dryCity:{value:1},sunWash:{value:new T.Vector3(...(b.map.sunWash??[1,1,1]))},
    cityDepth:{value:null},cityProjection:{value:new T.Matrix4()},
    streetDepth:{value:null},streetProjection:{value:new T.Matrix4()}
  }
  const casters=new T.Scene()
  const matte=casters.overrideMaterial=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  for(const key of ['city','props','relief','quay','pier','metal','rampart','gallery','paddock','wall','timber','masonry','rock','glass','wheel']){
    if(meshes[key])casters.add(meshes[key].clone())
  }
  const removeCulling=cullScenery(casters,casters.children)
  // Resolve the actual gaps between twigs even in the coarse sun pass.
  // Use separate instances so the colour probes retain the foliage shader.
  const canopy=b.textures.shoot?new T.ShaderMaterial({
    colorWrite:false,side:T.DoubleSide,allowOverride:false,
    uniforms:{leaves:{value:b.textures.shoot}},
    vertexShader:`
      attribute vec3 botany;
      varying vec3 mask;
      void main(){
        mask=botany;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 mask;
      uniform sampler2D leaves;
      void main(){
        if(mask.z>3.5&&texture2D(leaves,mask.xy).a<.35)discard;
        gl_FragColor=vec4(1.);
      }
    `
  }):null
  const shadows=[]
  for(const tree of trees){
    if(!canopy){casters.add(tree);continue}
    const shadow=tree.clone()
    shadow.material=canopy
    shadows.push(shadow)
    casters.add(shadow)
  }
  const center=new T.Vector3(250,20,-100),last=new T.Vector3(Infinity,Infinity,Infinity)
  let reach=1250
  if(b.track.id!=='monaco'){
    const bounds=new T.Box3(),p=new T.Vector3()
    for(const {x,baseY,z} of b.track.centerline)bounds.expandByPoint(p.set(x,baseY??0,z))
    bounds.getCenter(center)
    reach=bounds.getSize(p).length()*.5+285
  }
  const city=new T.OrthographicCamera(-1,1,1,-1,5,reach*2-100)
  city.position.copy(center).addScaledVector(b.sun,reach)
  city.lookAt(center)
  city.updateMatrixWorld()
  const box=new T.Box3(),v=new T.Vector3()
  for(const p of b.track.centerline){
    box.expandByPoint(v.set(p.x,p.baseY??0,p.z).applyMatrix4(city.matrixWorldInverse))
  }
  box.expandByScalar(75)
  city.left=box.min.x;city.right=box.max.x
  city.bottom=box.min.y;city.top=box.max.y
  city.updateProjectionMatrix()
  const street=new T.OrthographicCamera(-52,52,52,-52,1,390)
  street.quaternion.copy(city.quaternion)
  let atlas,local
  function releaseStreet(){
    local?.dispose()
    local=null
    last.set(Infinity,Infinity,Infinity)
  }
  function release(){
    releaseStreet()
    atlas?.dispose()
    atlas=null
    // Only the close shadow pass includes people. Remove them before
    // baking the distant atlas again when the weather clears.
    for(const mesh of people)mesh.removeFromParent()
  }
  function target(size,sampler){
    const rt=new T.WebGLRenderTarget(size,size,{
      format:T.RedFormat,depthTexture:new T.DepthTexture(size,size)
    })
    const depth=sampler.value=rt.depthTexture
    depth.compareFunction=T.LessEqualCompare
    depth.minFilter=depth.magFilter=T.LinearFilter
    return rt
  }
  function bake(renderer,light,map,projection){
    light.updateMatrixWorld()
    projection.value.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
    const previous=renderer.getRenderTarget()
    try{
      renderer.setRenderTarget(map)
      renderer.render(casters,light)
    }finally{renderer.setRenderTarget(previous)}
  }
  return {
    uniforms,
    update(renderer,eye,wet,carDepth,quality){
      uniforms.dryCity.value=wet?0:1
      if(!renderer)return
      // Overcast surfaces skip both shadow lookups, but WebGL still
      // requires valid shadow samplers. Share the car's comparison texture.
      // Monaco's harbour samples the skyline even in the rain.
      if(wet&&b.track.id!=='monaco'){
        if(atlas)release()
        uniforms.cityDepth.value=uniforms.streetDepth.value=carDepth
        return
      }
      if(!atlas){
        const limit=renderer.capabilities.maxTextureSize
        atlas=target(Math.min(4096,limit),uniforms.cityDepth)
        bake(renderer,city,atlas,uniforms.cityProjection)
        // WebGL validates both shadow samplers even when rain skips the
        // shadow lookup. Use the initialized city depth until the first
        // sunny frame, when the street target gets its own texture.
        uniforms.streetDepth.value=atlas.depthTexture
        for(const mesh of people)casters.add(mesh)
      }
      if(wet&&local){
        releaseStreet()
        uniforms.streetDepth.value=atlas.depthTexture
      }
      // The distant atlas is static. Space out local rebakes while
      // keeping the driver inside the high-resolution central region.
      if(!wet&&last.distanceToSquared(eye)>(quality?.level>=2?22:16)**2){
        if(quality)quality.secondary=true
        local??=target(Math.min(2048,renderer.capabilities.maxTextureSize),uniforms.streetDepth)
        last.copy(eye)
        // Snap both axes to whole texels so a cache refresh never shifts
        // the shadow of a stationary object on the road.
        const units=local.width/104
        v.copy(eye).applyMatrix4(city.matrixWorldInverse)
        v.x=Math.round(v.x*units)/units
        v.y=Math.round(v.y*units)/units
        street.position.copy(v.applyMatrix4(city.matrixWorld)).addScaledVector(b.sun,220)
        bake(renderer,street,local,uniforms.streetProjection)
      }
    },
    dispose(){
      release()
      removeCulling()
      for(const shadow of shadows)shadow.dispose()
      canopy?.dispose()
      matte.dispose();casters.clear()
    }
  }
}

export const sunShader=`
  uniform mat4 cityProjection,streetProjection;
  uniform highp sampler2DShadow cityDepth,streetDepth;
  uniform vec3 sunAxis,sunWash;
  uniform float dryCity;
  float daylight(vec3 p){
    // Overcast skies wrap around the car. Avoid filtering two shadow
    // cascades again in every wet surface and in the puddles themselves.
    if(dryCity<.5)return .48;
    vec3 q=(streetProjection*vec4(p,1.)).xyz*.5+.5;
    float border=max(abs(q.x-.5),abs(q.y-.5));
    float sharp=0.,wide=0.;
    if(border<.49){
      vec2 tap=vec2(.72,.32)/vec2(textureSize(streetDepth,0));
      q.z-=.000157;
      sharp=.25*(texture(streetDepth,q+vec3(tap,0.))+
        texture(streetDepth,q-vec3(tap,0.))+
        texture(streetDepth,q+vec3(-tap.y,tap.x,0.))+
        texture(streetDepth,q+vec3(tap.y,-tap.x,0.)));
    }
    if(border>.375){
      vec3 r=(cityProjection*vec4(p,1.)).xyz*.5+.5;
      r.z-=.000185;
      wide=mix(texture(cityDepth,r),1.,smoothstep(.46,.5,max(abs(r.x-.5),abs(r.y-.5))));
    }
    return mix(sharp,wide,smoothstep(.375,.49,border));
  }
  vec3 irradiance(float visible){
    return mix(vec3(.84,.9,.99),mix(vec3(.34,.435,.59),vec3(1.37,1.23,1.06)*sunWash,visible),dryCity);
  }
`

// Preserve the asphalt, rain, façade and livery shader hooks. Materials
// sharing the same Three.js flags still need distinct surface programs.
export function lighting(scene,b,meshes,gardens,crowd,reflected){
  const sun=sunlight(b,meshes,gardens.sunTrees,crowd.shadows)
  const car=carLighting(scene,b,meshes,gardens.sunTrees,sun,sunShader,reflected)
  const garden=gardens.material.onBeforeCompile
  gardens.material.onBeforeCompile=shader=>{
    garden(shader)
    Object.assign(shader.uniforms,sun.uniforms)
    shader.fragmentShader=sunShader+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float sunlit=daylight(plantWorld);
      outgoingLight*=mix(irradiance(sunlit),vec3(.94),.23);
      #include <opaque_fragment>
    `)
  }
  const monaco=b.track.id==='monaco'
  const skyline=monaco?harbourSkyline(scene,meshes):null
  const road=meshes.road.material
  road.defines={...road.defines,DETAILED_PUDDLES:1}
  if(monaco)road.defines.MONACO_GALLERY=1
  const textures=skyline?{bayProbe:{value:skyline.texture}}:{}
  for(const [name,texture] of Object.entries(b.textures))textures[name+'Map']={value:texture}
  const people=crowd.material.onBeforeCompile
  crowd.material.onBeforeCompile=shader=>{
    people(shader)
    Object.assign(shader.uniforms,sun.uniforms,{clothMap:textures.stuccoMap})
    shader.fragmentShader=sunShader+`
      varying vec3 fanWorld,fanLocal,fanNormal;
      varying vec4 fanStyle;
      uniform float crowdTime;
      uniform sampler2D clothMap;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      {
        ${fanFinish}
      }
      #include <opaque_fragment>
    `)
  }
  const finishes=b.map.finishes??{}
  const surfaces=new Set(['road','paint','props','city','relief','metal','signs','fence','pier','quay','rampart','gallery','fabric','club',...Object.keys(finishes)])
  for(const key of surfaces){
    const mat=meshes[key]?.material
    if(!mat)continue
    const base=mat.onBeforeCompile,programKey=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>programKey+'-'+b.track.id+'-'+key
    mat.onBeforeCompile=(shader,renderer)=>{
      base.call(mat,shader,renderer)
      Object.assign(shader.uniforms,sun.uniforms,textures,car.uniforms)
      surfaceFinish(shader,key,sunShader+carShadowShader,finishes[key])
    }
  }
  // Clones have independent layer masks. Tiny fittings need not be
  // submitted hundreds of metres away in a blurred puddle reflection.
  const nearby=[],mirrored=[]
  function limit(tiles,mesh,reach){
    const {center,radius}=mesh.geometry.boundingSphere
    tiles.push({mesh,center,limit:(reach+radius)**2})
  }
  for(const [key,reach,reflection] of [['relief',227,65],['pier',122,48],['metal',226,93],['props',371,145],['timber',380,130],['masonry',620,180],['fence',308,96]]){
    const original=meshes[key]
    if(!original)continue
    original.traverse(mesh=>limit(nearby,mesh,reach))
    const clone=reflected?.children.find(mesh=>mesh.geometry===original.geometry)
    clone?.traverse(mesh=>limit(mirrored,mesh,reflection))
  }
  function cull(tiles,eye,scale=1){
    for(const {mesh,center,limit} of tiles)mesh.layers.mask=center.distanceToSquared(eye)<limit*scale?1:0
  }
  return {
    sun:sun.uniforms,projection:sun.uniforms.cityProjection,depth:sun.uniforms.cityDepth,
    park:car.park,lightRival:car.lightRival,
    update(renderer,eye,wet,view,graphics,s){
      sun.update(renderer,eye,wet||scene.userData.night,car.uniforms.carDepth.value,scene.userData.quality)
      skyline?.update(renderer,wet)
      car.update(renderer,view,wet,graphics,s)
      cull(nearby,eye)
      if(wet)cull(mirrored,eye,scene.userData.quality?.level>=3?.72:1)
    },
    dispose(){skyline?.dispose();car.dispose();sun.dispose()}
  }
}
