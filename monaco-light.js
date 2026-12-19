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
    sunAxis:{value:b.sun},dryCity:{value:1},
    cityDepth:{value:null},cityProjection:{value:new T.Matrix4()},
    streetDepth:{value:null},streetProjection:{value:new T.Matrix4()}
  }
  const casters=new T.Scene()
  const matte=casters.overrideMaterial=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  for(const key of ['city','props','relief','quay','pier','metal','rampart','gallery']){
    if(meshes[key])casters.add(meshes[key].clone())
  }
  const removeCulling=cullScenery(casters,casters.children)
  for(const tree of trees)casters.add(tree)
  const center=new T.Vector3(250,20,-100),last=new T.Vector3(Infinity,Infinity,Infinity)
  const city=new T.OrthographicCamera(-1,1,1,-1,5,2400)
  city.position.copy(center).addScaledVector(b.sun,1250)
  city.lookAt(center)
  city.updateMatrixWorld()
  const box=new T.Box3(),v=new T.Vector3()
  for(const p of b.track.centerline){
    box.expandByPoint(v.set(p.x,p.baseY,p.z).applyMatrix4(city.matrixWorldInverse))
  }
  box.expandByScalar(75)
  city.left=box.min.x;city.right=box.max.x
  city.bottom=box.min.y;city.top=box.max.y
  city.updateProjectionMatrix()
  const street=new T.OrthographicCamera(-52,52,52,-52,1,390)
  street.quaternion.copy(city.quaternion)
  let atlas,local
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
    update(renderer,eye,wet){
      uniforms.dryCity.value=wet?0:1
      if(!renderer)return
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
      if(!wet&&last.distanceToSquared(eye)>16**2){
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
      atlas?.dispose();local?.dispose()
      removeCulling()
      matte.dispose();casters.clear()
    }
  }
}

export const sunShader=`
  uniform mat4 cityProjection,streetProjection;
  uniform highp sampler2DShadow cityDepth,streetDepth;
  uniform vec3 sunAxis;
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
    return mix(vec3(.84,.9,.99),mix(vec3(.34,.435,.59),vec3(1.37,1.23,1.06),visible),dryCity);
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
  const skyline=harbourSkyline(scene,meshes)
  meshes.road.material.defines={...meshes.road.material.defines,MONACO_PUDDLES:1}
  const textures={bayProbe:{value:skyline.texture}}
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
  for(const key of ['road','paint','props','city','relief','metal','signs','fence','pier','quay','rampart','gallery','fabric','club']){
    const mat=meshes[key]?.material
    if(!mat)continue
    const base=mat.onBeforeCompile,programKey=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>programKey+'-riviera-'+key
    mat.onBeforeCompile=(shader,renderer)=>{
      base.call(mat,shader,renderer)
      Object.assign(shader.uniforms,sun.uniforms,textures,car.uniforms)
      surfaceFinish(shader,key,sunShader+carShadowShader)
    }
  }
  // Clones have independent layer masks. Tiny fittings need not be
  // submitted hundreds of metres away in a blurred puddle reflection.
  const nearby=[],mirrored=[]
  function limit(tiles,mesh,reach){
    const {center,radius}=mesh.geometry.boundingSphere
    tiles.push({mesh,center,limit:(reach+radius)**2})
  }
  for(const [key,reach,reflection] of [['relief',227,65],['pier',122,48],['metal',226,93],['props',371,145]]){
    const original=meshes[key]
    if(!original)continue
    original.traverse(mesh=>limit(nearby,mesh,reach))
    const clone=reflected.children.find(mesh=>mesh.geometry===original.geometry)
    clone?.traverse(mesh=>limit(mirrored,mesh,reflection))
  }
  function cull(tiles,eye){
    for(const {mesh,center,limit} of tiles)mesh.layers.mask=center.distanceToSquared(eye)<limit?1:0
  }
  return {
    projection:sun.uniforms.cityProjection,depth:sun.uniforms.cityDepth,
    park:car.park,lightRival:car.lightRival,
    update(renderer,eye,wet,view,graphics,s){
      sun.update(renderer,eye,wet)
      skyline.update(renderer,wet)
      car.update(renderer,view,wet,graphics,s)
      cull(nearby,eye)
      if(wet)cull(mirrored,eye)
    },
    dispose(){skyline.dispose();car.dispose();sun.dispose()}
  }
}
