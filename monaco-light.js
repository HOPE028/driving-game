import * as T from 'three'

// Bake the city's actual silhouette once. Only the sun and static city
// geometry participate. Moving cars retain their contact and cast shadows.
function sunAtlas(renderer,b,meshes,trees,projection){
  const size=Math.min(4096,renderer.capabilities.maxTextureSize)
  const target=new T.WebGLRenderTarget(size,size,{
    format:T.RedFormat,depthTexture:new T.DepthTexture(size,size)
  })
  const depth=target.depthTexture
  depth.compareFunction=T.LessEqualCompare
  depth.minFilter=depth.magFilter=T.LinearFilter
  const casters=new T.Scene()
  const matte=casters.overrideMaterial=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  for(const name of ['city','props','relief','quay','pier','metal']){
    if(meshes[name])casters.add(meshes[name].clone())
  }
  for(const tree of trees){
    const instance=tree.clone()
    instance.visible=true
    casters.add(instance)
  }
  const center=new T.Vector3(250,20,-100)
  const light=new T.OrthographicCamera(-1,1,1,-1,5,2400)
  light.position.copy(center).addScaledVector(b.sun,1250)
  light.lookAt(center)
  light.updateMatrixWorld()
  const box=new T.Box3(),v=new T.Vector3()
  for(const p of b.track.centerline){
    box.expandByPoint(v.set(p.x,p.baseY,p.z).applyMatrix4(light.matrixWorldInverse))
  }
  // Fit the entire course, with a border around the visible buildings.
  box.expandByScalar(75)
  light.left=box.min.x;light.right=box.max.x
  light.bottom=box.min.y;light.top=box.max.y
  light.updateProjectionMatrix()
  projection.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
  const previous=renderer.getRenderTarget()
  try{
    renderer.setRenderTarget(target)
    renderer.render(casters,light)
  }finally{
    renderer.setRenderTarget(previous)
    matte.dispose()
    for(const mesh of casters.children)if(mesh.isInstancedMesh)mesh.dispose()
    casters.clear()
  }
  return target
}

// Combine a filtered sun mask with the baked per-face lighting. Preserve
// the underlying asphalt, rain, façade-atlas and paint shader hooks.
export function lighting(b,meshes,gardens){
  const projection={value:new T.Matrix4()},depth={value:null},sun={value:1}
  let atlas
  for(const key of ['road','paint','props','city','relief','metal','signs','pier','quay']){
    const mat=meshes[key]?.material
    if(!mat)continue
    const base=mat.onBeforeCompile,programKey=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>programKey+'-monaco-sun'
    mat.onBeforeCompile=(shader,renderer)=>{
      base.call(mat,shader,renderer)
      Object.assign(shader.uniforms,{cityProjection:projection,cityDepth:depth,citySun:sun})
      shader.vertexShader='varying vec3 sunPoint; uniform mat4 cityProjection;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
          #include <project_vertex>
          sunPoint=(cityProjection*vec4(position,1.)).xyz*.5+.5;
        `)
      shader.fragmentShader=`
        varying vec3 sunPoint;
        uniform highp sampler2DShadow cityDepth;
        uniform float citySun;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 edge=abs(sunPoint.xy*2.-1.);
        float influence=1.-smoothstep(.89,.995,max(edge.x,edge.y));
        vec3 q=sunPoint-vec3(0.,0.,.00023);
        vec2 tap=vec2(.74,.32)/vec2(textureSize(cityDepth,0));
        float lit=.25*(
          texture(cityDepth,q+vec3(tap,0.))+
          texture(cityDepth,q-vec3(tap,0.))+
          texture(cityDepth,q+vec3(-tap.y,tap.x,0.))+
          texture(cityDepth,q-vec3(-tap.y,tap.x,0.)));
        vec3 ambient=vec3(.51,.63,.81);
        outgoingLight*=mix(vec3(1.),mix(ambient,vec3(1.12,1.06,.98),lit),citySun*influence);
        #include <opaque_fragment>
      `)
    }
  }
  // Batched tiles share a parent mesh. Culling a parent via .visible
  // would hide its children, so use camera layers only for its own draw.
  const nearby=[]
  for(const key of ['relief','pier','metal']){
    meshes[key]?.traverse(mesh=>nearby.push(mesh))
  }
  return {
    projection,depth,
    update(renderer,eye,wet){
      if(!atlas&&renderer){
        atlas=sunAtlas(renderer,b,meshes,gardens.sunTrees,projection.value)
        depth.value=atlas.depthTexture
      }
      sun.value=wet?.22:1
      for(const mesh of nearby){
        const {center,radius}=mesh.geometry.boundingSphere
        mesh.layers.mask=center.distanceToSquared(eye)<(245+radius)**2?1:0
      }
    },
    dispose(){atlas?.dispose()}
  }
}
