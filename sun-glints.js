import * as T from 'three'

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
  material.onBeforeRender=(renderer,scene)=>{
    // Skip the rear camera and the almost invisible cockpit windows.
    const target=renderer.getRenderTarget()
    sunStrength.value=(target&&!target.isCityView)||material.opacity<.1?0:scene.userData.sunStrength??0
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
  const material=new T.ShaderMaterial({
    uniforms:{frame,tint:{value:sun.color}},
    transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform sampler2D frame;
      varying float power,radius;
      void main(){
        vec2 size=vec2(textureSize(frame,0));
        int columns=int(ceil(size.x*.25));
        vec2 p=vec2(gl_VertexID%columns,gl_VertexID/columns)*4.+2.;
        float a=1.-textureLod(frame,(p+vec2(-1.,-1.))/size,0.).a;
        float b=1.-textureLod(frame,(p+vec2( 1.,-1.))/size,0.).a;
        float c=1.-textureLod(frame,(p+vec2(-1., 1.))/size,0.).a;
        float d=1.-textureLod(frame,(p+vec2( 1., 1.))/size,0.).a;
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
    const image=frame.value?.image
    if(image?.width!==width||image.height!==height){
      frame.value?.dispose()
      frame.value=new T.FramebufferTexture(width,height)
      frame.value.minFilter=frame.value.magFilter=T.LinearFilter
    }
    renderer.copyFramebufferToTexture(frame.value)
    geometry.setDrawRange(0,Math.ceil(width/4)*Math.ceil(height/4))
  }
  scene.add(points)
  // When Monaco resolves an offscreen frame, its original alpha mask
  // is already a texture. Scatter it on top of the resolved image without
  // copying the canvas or feeding the glow back into the bloom pass.
  const overlay=new T.Points(geometry,material)
  overlay.frustumCulled=false
  return {
    scatter(renderer,camera,source){
      if(!points.visible)return
      const saved=frame.value,clear=renderer.autoClear
      try{
        renderer.autoClear=false
        frame.value=source.texture
        geometry.setDrawRange(0,Math.ceil(source.width/4)*Math.ceil(source.height/4))
        renderer.render(overlay,camera)
      }finally{
        frame.value=saved
        renderer.autoClear=clear
      }
    },
    set(amount){
      scene.userData.sunStrength=amount
      points.visible=amount>0
    },
    dispose(){
      points.removeFromParent()
      frame.value?.dispose()
      material.dispose()
      geometry.dispose()
      delete scene.userData.sunStrength
    }
  }
}
