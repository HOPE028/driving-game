import * as T from 'three'
import {frameVertex as vertexShader,frameSampling as common,motionBlur,shutter} from './motion-blur.js'

// Screen-space obscurance at half resolution. Estimate the view normal from
// the closer depth neighbour on each axis to avoid outlining the silhouette
// of the car against the road. Samples past a wall or outside the radius
// don't contribute.
const shade=common+`
  uniform int taps;
  vec3 tangentAt(vec3 centre,vec2 uv,vec2 delta){
    vec3 plus=eyePoint(uv+delta,metres(uv+delta))-centre;
    vec3 minus=centre-eyePoint(uv-delta,metres(uv-delta));
    return abs(plus.z)<abs(minus.z)?plus:minus;
  }
  void main(){
    vec2 uv=(floor(screenUV/pixel)+.5)*pixel;
    float z=metres(uv);
    float ao=0.;
    if(z<128.){
      vec3 p=eyePoint(uv,z);
      vec3 n=normalize(cross(tangentAt(p,uv,vec2(pixel.x,0.)),tangentAt(p,uv,vec2(0.,pixel.y))));
      float radius=clamp(z*.047+.14,.15,2.27);
      float pixels=clamp(radius/(z*lens.y*pixel.y*2.),4.,51.);
      float phase=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))*6.2832;
      vec2 dir=vec2(cos(phase),sin(phase));
      for(int j=0;j<16;j++){
        if(j>=taps)break;
        float f=(float(j)+1.)/float(taps);
        vec2 q=uv+floor(dir*(1.+pixels*f*f)+.5)*pixel;
        vec3 v=eyePoint(q,metres(q))-p;
        float square=dot(v,v);
        float h=dot(n,v)*inversesqrt(max(square,.000001));
        float range=clamp(1.-square/(radius*radius),0.,1.);
        ao+=max(h-.073,0.)*range;
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      }
      ao*=.155*(16./float(taps))*(1.-smoothstep(65.,128.,z));
    }
    gl_FragColor=vec4(min(ao,.72),clamp(log2(1.+z)*.116,0.,1.),0.,1.);
  }
`
const bright=common+`
  vec3 highlights(vec2 uv){
    vec3 c=texture2D(still,uv).rgb;
    float light=luma(c);
    float glow=smoothstep(.68,1.52,light);
    #ifdef GOTHAM_NIGHT
      // A smaller halo on lit windows and wet reflections, without
      // raising the black level or clipping bright signs.
      glow=mix(glow,smoothstep(.098,.42,light),.41);
    #endif
    return min(c,vec3(4.))*glow;
  }
  void main(){
    vec2 s=pixel;
    vec3 c=highlights(screenUV+s)+highlights(screenUV-s)+
      highlights(screenUV+vec2(s.x,-s.y))+highlights(screenUV+vec2(-s.x,s.y));
    gl_FragColor=vec4(c*.25,1.);
  }
`

const print=common+motionBlur+`
  uniform sampler2D contactMap,glowMap;
  uniform bool singleSample;
  vec2 obscurance(vec2 delta,float origin){
    vec2 s=texture2D(contactMap,screenUV+delta*pixel).rg;
    float slope=abs(s.y-origin);
    float w=1./(1.+slope*slope*24000.);
    return vec2(s.x*w,w);
  }
  void main(){
    vec3 base=texture2D(still,screenUV).rgb;
    float z=metres(screenUV);
    float blurred;
    vec3 c=exposeFrame(base,z,blurred);
    if(z<129.){
      float encoded=log2(1.+z)*.116;
      vec2 filterSum=obscurance(vec2(0.),encoded)*2.;
      filterSum+=obscurance(vec2(-1.3,1.3),encoded);
      filterSum+=obscurance(vec2(-1.3,-1.3),encoded);
      filterSum+=obscurance(vec2(1.3,1.3),encoded);
      filterSum+=obscurance(vec2(1.3,-1.3),encoded);
      float shadow=filterSum.x/max(.29,filterSum.y);
      c*=1.-shadow*vec3(.91,.93,.96);
    }
    // A fully exposed pixel has zero sharpening weight. Skip the
    // neighbouring samples, including the extra UHD edge filter.
    if(blurred<1.){
      // Restore subpixel contrast without outlining bright edges.
      vec3 e=texture2D(still,screenUV+vec2(pixel.x,0.)).rgb;
      vec3 w=texture2D(still,screenUV-vec2(pixel.x,0.)).rgb;
      vec3 n=texture2D(still,screenUV+vec2(0.,pixel.y)).rgb;
      vec3 s=texture2D(still,screenUV-vec2(0.,pixel.y)).rgb;
      vec3 detail=base-(e+w+n+s)*.25;
      vec3 limit=.008+c*.14;
      vec3 sharpen=clamp(detail*.51,-limit,limit);
      if(singleSample){
        // UHD keeps one full-size colour and depth attachment.
        // Reuse the sharpener's gradient to filter along sloping edges only.
        vec2 tangent=vec2(luma(n-s),luma(w-e));
        float contrast=max(abs(tangent.x),abs(tangent.y));
        float edge=smoothstep(.022,.083,contrast);
        if(edge>0.){
          vec2 delta=tangent*(.72/contrast)*pixel;
          vec3 along=(texture2D(still,screenUV+delta).rgb+texture2D(still,screenUV-delta).rgb)*.5;
          sharpen=mix(sharpen,(along-base)*.65,edge);
        }
      }
      c=max(vec3(0.),c+sharpen*(1.-blurred));
    }
    vec3 bloom=textureLod(glowMap,screenUV,1.67).rgb*.039+
      textureLod(glowMap,screenUV,3.5).rgb*.061+
      textureLod(glowMap,screenUV,5.6).rgb*.032;
    vec2 axis=screenUV-.5;
    c*=1.075-.34*dot(axis,axis);
    c+=bloom;
    // A soft shoulder preserves colour and texture in limestone, sunlight
    // on the boats and the white stripe beside the racing line.
    vec3 surplus=max(c-.605,vec3(0.));
    c=min(c,vec3(.605))+.395*(1.-exp(-surplus/.395));
    c=mix(vec3(luma(c)),c,1.06);
    c=pow(max(c,vec3(0.)),vec3(1.049,1.052,1.054));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`

// Keep a single full-size multisample surface. Secondary passes are one
// quarter and one sixteenth of that area. On memory-limited displays or
// GPUs without half-float buffers, use hardware sRGB colour storage.
export function cityCamera(scene,nightStreets=false){
  const motion=shutter()
  const uniforms={
    ...motion.uniforms,
    singleSample:{value:false},taps:{value:16},pixel:{value:new T.Vector2()},lens:{value:new T.Vector4()},
    still:{value:null},depthMap:{value:null},contactMap:{value:null},glowMap:{value:null}
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const pass=fragmentShader=>new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
    depthTest:false,depthWrite:false,toneMapped:false})
  const contact=pass(shade),glow=pass(bright),resolve=pass(print)
  if(nightStreets)glow.defines.GOTHAM_NIGHT=1
  const lens=new T.OrthographicCamera()
  const screen=new T.Mesh(geometry,contact)
  screen.frustumCulled=false
  const size=new T.Vector2()
  const taps=[16,16,12,8,6]
  let frame,ao,flare,halfFloat,compact
  let prepareReduced=nightStreets
  function release(keepMotion=false){
    if(!keepMotion)motion.reset()
    if(!frame)return
    frame.dispose();ao.dispose();flare.dispose()
    frame=ao=flare=null
    uniforms.still.value=uniforms.depthMap.value=uniforms.contactMap.value=uniforms.glowMap.value=null
  }
  function buffers(renderer,limited){
    const quality=scene.userData.quality
    const level=quality?.level??0
    const {x,y}=renderer.getDrawingBufferSize(size)
    const w=quality?.width??x,h=quality?.height??y
    uniforms.taps.value=taps[level]
    // Bound the peak when the showroom hands off to a Max drive. A
    // texture-heavy car uses the compact buffers even at fixed resolution.
    const single=scene.userData.gotham4K===true&&w*h>4608000
    const lowMemory=limited||!!quality||single
    if(frame&&frame.width===w&&frame.height===h&&compact===lowMemory&&uniforms.singleSample.value===single)return
    uniforms.singleSample.value=single
    // Motion uses the last camera transform, independent of buffer size.
    // Keep it through automatic resizes so a moving road stays in motion.
    release(nightStreets&&!!quality)
    compact=lowMemory
    const gl=renderer.getContext()
    halfFloat??=!!(renderer.extensions.has('EXT_color_buffer_float')&&
      gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)?.includes(4))
    // Stay in one colour space when changing tiers. Reserve expensive
    // multisample HDR for the manual preset.
    const hdr=!compact&&w*h<=4608000&&halfFloat
    const depthTexture=new T.DepthTexture(w,h)
    const samples=single?0:Math.min(compact?(level>=3?0:2):w*h>4800000?2:4,renderer.capabilities.maxSamples)
    frame=new T.WebGLRenderTarget(w,h,{depthTexture,samples,
      ...(hdr?{type:T.HalfFloatType}:{colorSpace:T.SRGBColorSpace})})
    frame.isCityView=true
    const divisor=level>=3||single?3:2
    ao=new T.WebGLRenderTarget(Math.ceil(w/divisor),Math.ceil(h/divisor),{depthBuffer:false,format:T.RGFormat})
    flare=new T.WebGLRenderTarget(Math.ceil(w/(2*divisor)),Math.ceil(h/(2*divisor)),{
      depthBuffer:false,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true
    })
    uniforms.pixel.value.set(1/w,1/h)
    uniforms.still.value=frame.texture
    uniforms.depthMap.value=frame.depthTexture
    uniforms.contactMap.value=ao.texture
    uniforms.glowMap.value=flare.texture
  }
  function render(renderer,camera,scatter,limited=false,shot){
    buffers(renderer,limited)
    motion.update(camera,shot,scene.userData.quality?.level)
    const p=camera.projectionMatrix.elements
    uniforms.lens.value.set(1/p[0],1/p[5],p[10],p[14])
    const saved=renderer.getRenderTarget()
    // Automatic drops MSAA at Reduced. Some drivers compile a second
    // pipeline for that first draw even with a linked WebGL program.
    // Use the loading frame's car and traffic, sharing this tiny sRGB
    // target with the county's off-camera material samples.
    if(prepareReduced&&scene.userData.quality&&frame.samples){
      frame.warmReduced=new T.WebGLRenderTarget(4,4,{
        colorSpace:frame.texture.colorSpace,depthTexture:new T.DepthTexture(4,4)
      })
    }
    try{
      renderer.setRenderTarget(frame)
      renderer.render(scene,camera)
      if(frame.warmReduced){
        renderer.setRenderTarget(frame.warmReduced)
        renderer.render(scene,camera)
        prepareReduced=false
      }
      screen.material=contact
      renderer.setRenderTarget(ao)
      renderer.render(screen,lens)
      screen.material=glow
      renderer.setRenderTarget(flare)
      renderer.render(screen,lens)
    }finally{
      renderer.setRenderTarget(saved)
      if(frame.warmReduced){
        frame.warmReduced.dispose()
        frame.warmReduced=null
      }
    }
    screen.material=resolve
    renderer.render(screen,lens)
    scatter(renderer,camera,frame)
  }
  return {
    render,release,
    dispose(){
      release()
      geometry.dispose();contact.dispose();glow.dispose();resolve.dispose()
    }
  }
}
