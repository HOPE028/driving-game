import * as T from 'three'

// Bound the scattered light by its sources, never by the glow radius.
// A ray can extend well outside a vehicle. Only its originating samples
// have to be inside a projected paint or glass surface.
const regions=new WeakMap(),boxes=new WeakMap()
const projected=new T.Box3()
function include(bounds,camera,geometry,mesh){
  if(!bounds)return
  const position=geometry.attributes.position
  const version=position.isInterleavedBufferAttribute?position.data.version:position.version
  let cached=boxes.get(position)
  if(!cached)boxes.set(position,cached={box:new T.Box3(),version:-1})
  if(cached.version!==version){
    cached.box.setFromBufferAttribute(position)
    cached.version=version
  }
  projected.copy(cached.box).applyMatrix4(mesh.modelViewMatrix)
  // From inside the car the box may straddle the eye. Keep the whole
  // view in that case, and for meshes with GPU-side transforms.
  if(projected.max.z>=-camera.near||mesh.isInstancedMesh||mesh.isSkinnedMesh){
    bounds.min.set(-1,-1,-1)
    bounds.max.set(1,1,1)
  }else bounds.union(projected.applyMatrix4(camera.projectionMatrix))
}

// The on-track canvas is opaque. Carry the reflected sun's energy in
// 1 - alpha until the last draw, so occluders erase it and smoke attenuates
// it. White paint, sky and lamps don't bloom just because they're bright.
export function glossyFinish(material,wear=false){
  const base=material.onBeforeCompile,key=material.customProgramCacheKey()
  // Three reuses the last compiled uniforms when returning from the
  // garage to a cached track program. Keep them stable across both.
  const sunStrength={value:0},sunDepth={value:null},sunProjection={value:null}
  if(material.transparent){
    // Keep the window's usual opacity for blending, freeing the output
    // alpha for the same reflection mask as the opaque clear coat.
    material.blending=T.CustomBlending
    material.blendSrc=T.ConstantAlphaFactor
    material.blendDst=T.OneMinusConstantAlphaFactor
  }
  material.onBeforeRender=(renderer,scene,camera,geometry,mesh)=>{
    // Skip the rear camera and the almost invisible cockpit windows.
    const target=renderer.getRenderTarget()
    sunStrength.value=(target&&!target.isCityView)||material.opacity<.1?0:scene.userData.sunStrength??0
    if(sunStrength.value>0)include(regions.get(scene),camera,geometry,mesh)
    const atlas=scene.userData.sunAtlas
    const depth=atlas?.depth.value??null
    if(!!depth!==!!sunDepth.value)material.needsUpdate=true
    sunDepth.value=depth
    sunProjection.value=atlas?.projection.value
    if(material.transparent)material.blendAlpha=material.opacity
  }
  material.customProgramCacheKey=()=>key+(sunDepth.value?'-sun-glint-city':'-sun-glint')
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    Object.assign(shader.uniforms,{sunStrength,sunProjection,sunDepth})
    shader.fragmentShader=`
      ${sunDepth.value?'#define SUN_ATLAS':''}
      uniform float sunStrength;
      #ifdef SUN_ATLAS
        uniform mat4 sunProjection;
        uniform highp sampler2DShadow sunDepth;
      #endif
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      #include <opaque_fragment>
      gl_FragColor.a=1.;
      #if NUM_DIR_LIGHTS == 1
        if(sunStrength>0.){
          vec3 sun=directionalLights[0].direction;
          vec3 miss=reflect(-geometryViewDir,normal)-sun;
          // Widen subpixel reflections on curved edges without increasing
          // their energy. Both the sun and the reflection are in view space.
          vec3 footprint=fwidth(miss);
          const float disk=.00038;
          float width=disk+min(.006,.08*dot(footprint,footprint));
          float energy=exp(-dot(miss,miss)/width)*(disk/width);
          energy*=sunStrength*smoothstep(.0,.18,dot(normal,sun));
          // Close panels can fill the hood camera. Keep the bright spot
          // while limiting the amount of light scattered over the road.
          energy*=mix(.22,1.,smoothstep(.5,3.,length(vViewPosition)));
          ${wear?'energy*=1.-smoothstep(.07,.55,abrasion);':''}
          // Reuse Monaco Max's sun map for building and tree shadows.
          #ifdef SUN_ATLAS
            if(energy>.001){
              vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
              vec3 q=(sunProjection*vec4(world,1.)).xyz*.5+.5;
              energy*=texture(sunDepth,q-vec3(0.,0.,.00023));
            }
          #endif
          gl_FragColor.a-=energy;
        }
      #endif
    `)
  }
}

// Scatter only luminous samples. Four bilinear taps cover a 4x4 block,
// including thin highlights between samples. Their centroid keeps the
// glow moving smoothly across block boundaries as the car turns.
export function sunGlints(scene,sun){
  const frame={value:null}
  const geometry=new T.BufferGeometry()
  const bounds=new T.Box3(),scan=new T.Vector3(),capture=new T.Vector4()
  let canvasWidth=0,canvasHeight=0
  regions.set(scene,bounds)
  // Snap outward to the shader's original 4×4 grid. Include a block
  // of slack for rasterization at the silhouette and edge of the view.
  function select(width,height){
    const x=Math.max(0,Math.floor((bounds.min.x+1)*width/8)-1)
    const y=Math.max(0,Math.floor((bounds.min.y+1)*height/8)-1)
    const w=Math.min(Math.ceil(width/4),Math.ceil((bounds.max.x+1)*width/8)+1)-x
    const h=Math.min(Math.ceil(height/4),Math.ceil((bounds.max.y+1)*height/8)+1)-y
    bounds.makeEmpty()
    if(w<=0||h<=0){geometry.setDrawRange(0,0);return false}
    scan.set(x,y,w)
    geometry.setDrawRange(0,w*h)
    return true
  }
  const material=new T.ShaderMaterial({
    uniforms:{frame,scan:{value:scan},capture:{value:capture},tint:{value:sun.color}},
    transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform sampler2D frame;
      uniform vec3 scan;
      uniform vec4 capture;
      varying float power,radius;
      void main(){
        vec2 size=capture.zw,texSize=vec2(textureSize(frame,0));
        int columns=int(scan.z);
        vec2 p=(scan.xy+vec2(gl_VertexID%columns,gl_VertexID/columns))*4.+2.;
        vec2 source=p-capture.xy;
        float a=1.-textureLod(frame,(source+vec2(-1.,-1.))/texSize,0.).a;
        float b=1.-textureLod(frame,(source+vec2( 1.,-1.))/texSize,0.).a;
        float c=1.-textureLod(frame,(source+vec2(-1., 1.))/texSize,0.).a;
        float d=1.-textureLod(frame,(source+vec2( 1., 1.))/texSize,0.).a;
        float total=a+b+c+d;
        if(total==0.){
          gl_Position=vec4(2.,2.,0.,1.);
          gl_PointSize=1.;
          return;
        }
        p+=vec2(b+d-a-c,c+d-a-b)/total;
        float scale=clamp(size.y/720.,.6,2.);
        power=total/(scale*scale);
        // Faint blocks need just a few pixels to resolve their core and
        // restore opaque alpha. Reserve the long rays for bright points.
        radius=mix(7.,82.,smoothstep(.0,.35,total));
        gl_Position=vec4(clamp(p/size,0.,1.)*2.-1.,0.,1.);
        gl_PointSize=2.*radius*scale;
      }`,
    fragmentShader:`
      uniform vec3 tint;
      varying float power,radius;
      void main(){
        vec2 p=(gl_PointCoord*2.-1.)*radius;
        float r=length(p);
        float core=.72*exp(-r*.39);
        float halo=.11*exp(-r*.051);
        float streak=.24*exp(-abs(p.y)*.6-r*.029);
        float blades=.11*exp(-abs(abs(p.x)*.866-abs(p.y)*.5)*.78-r*.048);
        float energy=power*(1.-smoothstep(radius*.72,radius,r));
        vec3 light=mix(tint,vec3(1.),.42);
        gl_FragColor=vec4(light*energy*(core+halo+streak+blades),1.);
      }`
  })
  const points=new T.Points(geometry,material)
  points.name='Reflected sunlight'
  points.frustumCulled=false
  points.renderOrder=1000
  points.onBeforeRender=renderer=>{
    if(renderer.getRenderTarget())return geometry.setDrawRange(0,0)
    const {width,height}=renderer.domElement
    if(!select(width,height))return
    // Copy a rectangle at 1:1, keeping the original canvas coordinates
    // for the glow. Each axis can grow once during a drive. A passing
    // rival or bouncing camera must not trigger continuous reallocations.
    const image=frame.value?.image
    const reuse=canvasWidth===width&&canvasHeight===height
    const w=scan.z*4,h=geometry.drawRange.count/scan.z*4
    const nx=w>width/2||reuse&&image.width===width?width:Math.ceil(width/2)
    const ny=h>height/2||reuse&&image.height===height?height:Math.ceil(height/2)
    if(image?.width!==nx||image.height!==ny){
      frame.value?.dispose()
      frame.value=new T.FramebufferTexture(nx,ny)
      frame.value.minFilter=frame.value.magFilter=T.LinearFilter
    }
    canvasWidth=width;canvasHeight=height
    capture.set(Math.min(width-nx,scan.x*4),Math.min(height-ny,scan.y*4),width,height)
    renderer.copyFramebufferToTexture(frame.value,capture)
  }
  scene.add(points)
  // When Monaco resolves an offscreen frame, its original alpha mask
  // is already a texture. Scatter it on top of the resolved image without
  // copying the canvas or feeding the glow back into the bloom pass.
  const overlay=new T.Points(geometry,material)
  overlay.frustumCulled=false
  return {
    scatter(renderer,camera,source){
      if(!points.visible||!select(source.width,source.height))return
      const saved=frame.value,clear=renderer.autoClear
      try{
        renderer.autoClear=false
        frame.value=source.texture
        capture.set(0,0,source.width,source.height)
        renderer.render(overlay,camera)
      }finally{
        frame.value=saved
        renderer.autoClear=clear
      }
    },
    set(amount,restart=false){
      if(restart)canvasWidth=canvasHeight=0
      if(!amount)bounds.makeEmpty()
      scene.userData.sunStrength=amount
      points.visible=amount>0
    },
    dispose(){
      points.removeFromParent()
      frame.value?.dispose()
      material.dispose()
      geometry.dispose()
      regions.delete(scene)
      delete scene.userData.sunStrength
    }
  }
}
