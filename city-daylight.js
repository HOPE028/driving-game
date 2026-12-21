import * as T from 'three'
import {shadowMap} from './shadow-target.js'
import {sunDirection} from './effects.js'
import {cullScenery} from './scenery-culling.js'

// A fine, local depth map for sunny drives. Use the existing building
// mask outside its footprint. Only one of them shades a given surface.
const filter=String.raw`
  uniform sampler2D streetDepth;
  uniform mat4 streetProjection;
  uniform bool streetSun;
  uniform vec3 streetAxis;
  uniform float streetTexel;
  float streetShade(vec3 p,float baked){
    if(!streetSun)return baked;
    vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
    vec3 coord=(streetProjection*vec4(p,1.)).xyz*.5+.5;
    vec3 edge=abs(coord-.5);
    float blend=1.-smoothstep(.36,.49,max(max(edge.x,edge.y),edge.z));
    if(blend<=0.)return baked;
    // Bias away from the occluder plane. A larger bias along a grazing
    // face prevents stripes on the tall walls and mountain cuttings.
    float slope=abs(dot(normal,streetAxis));
    float reference=coord.z-(.00021+.0003/max(slope,.1));
    vec2 uv=coord.xy;
    vec2 d=vec2(.71*streetTexel,0.);
    float blocked=2.*step(texture2D(streetDepth,uv).r,reference)
        +step(texture2D(streetDepth,uv+d.xy).r,reference)
        +step(texture2D(streetDepth,uv-d.xy).r,reference)
        +step(texture2D(streetDepth,uv+d.yx).r,reference)
        +step(texture2D(streetDepth,uv-d.yx).r,reference);
    return mix(baked,blocked/6.,blend);
  }
`

export function localSun(meshes,props){
  const axis=sunDirection('city')
  const uniforms={streetDepth:{value:null},streetProjection:{value:new T.Matrix4()},
    streetSun:{value:false},streetAxis:{value:axis},streetTexel:{value:0}}
  const casters=new T.Scene()
  const material=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  const foliage=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false,
    map:meshes.trees.material.map,alphaTest:.34})
  const crowns=foliage.clone()
  crowns.map=meshes.crowns?.material.map
  // Tiles share the original position attributes, including bent poles.
  // Keep the motion allowance used by the main view's culling partitions.
  material.userData.motionMargin=0
  foliage.userData.motionMargin=crowns.userData.motionMargin=16
  for(const key of ['city','props','metal','fence','shrines','foundation','hills','terrain','trees','crowns','signs','relief','pier','timber']){
    if(!meshes[key])continue
    material.userData.motionMargin=Math.max(material.userData.motionMargin,meshes[key].material.userData.motionMargin??0)
    const copy=meshes[key].clone()
    copy.traverse(node=>node.material=key==='trees'?foliage:key==='crowns'?crowns:material)
    casters.add(copy)
  }
  const uncull=cullScenery(casters,casters.children)
  const light=new T.OrthographicCamera(-90,90,90,-90,1,620)
  light.position.copy(axis)
  light.lookAt(0,0,0)
  const inverse=light.quaternion.clone().invert()
  const last=new T.Vector3(Infinity,Infinity,Infinity)
  let target,broken=0,moving=0,stamp=-Infinity
  function render(renderer,camera,quality,enabled,time){
    uniforms.streetSun.value=!!(target&&enabled)
    if(!enabled)return
    const previous=renderer.getRenderTarget()
    if(previous&&!previous.isCityView)return
    const eye=camera.position
    const changed=broken!==props.broken.length||moving!==props.moving.size
    if(!changed&&(!moving||time-stamp<.09)&&last.distanceToSquared(eye)<(quality?.level>=2?26:17)**2)return
    if(!target){
      const size=Math.min(2048,renderer.capabilities.maxTextureSize)
      target=shadowMap(size,{compare:false})
      uniforms.streetDepth.value=target.depthTexture
      uniforms.streetTexel.value=1/size
    }
    // Quantize in light space, so an update does not shimmer as you drive.
    const scale=target.width/180,v=light.position.copy(eye).applyQuaternion(inverse)
    v.x=Math.round(v.x*scale)/scale
    v.y=Math.round(v.y*scale)/scale
    v.applyQuaternion(light.quaternion).addScaledVector(axis,330)
    light.updateMatrixWorld()
    uniforms.streetProjection.value.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
    if(quality)quality.secondary=true
    target.render(renderer,casters,light)
    uniforms.streetSun.value=true
    last.copy(eye)
    broken=props.broken.length
    moving=props.moving.size
    stamp=time
  }
  function receive(mat,street=false){
    const base=mat.onBeforeCompile,key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>key+'-hikari-sun'
    mat.onBeforeCompile=(shader,renderer)=>{
      base.call(mat,shader,renderer)
      Object.assign(shader.uniforms,uniforms)
      shader.fragmentShader=filter+shader.fragmentShader
      if(street)return
      const varying='varying vec3 sunPoint;\n'
      shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nsunPoint=position;')
      shader.fragmentShader=varying+shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight*=mix(vec3(1.),vec3(.47,.61,.79),streetShade(sunPoint,0.));
        #include <opaque_fragment>
      `)
    }
  }
  for(const key of ['metal','fence','shrines','foundation','terrain','hills','trees','crowns','relief','signs','pier']){
    if(meshes[key])receive(meshes[key].material)
  }
  return {receive,render,dispose(){
    uncull()
    casters.clear()
    material.dispose()
    foliage.dispose()
    crowns.dispose()
    target?.dispose()
  }}
}
