import * as T from 'three'
import {lightShowroom} from './reflections.js'

// Keep MSAA for the parked car without retaining a second full-size
// buffer on the road. Resolve straight into the canvas so the showroom's
// original exposure, colour transform and reflection are used unchanged.
function showroomSamples(renderer){
  const gl=renderer.getContext()
  const available=format=>gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)??[]
  const depthSamples=available(gl.DEPTH_COMPONENT24)
  const samples=Math.max(0,...Array.from(available(gl.RGBA8)).filter(n=>n<=4&&depthSamples.includes(n)))
  let frame,color,depth,screen,w,h
  function release(){
    if(!frame)return
    gl.deleteRenderbuffer(color)
    gl.deleteRenderbuffer(depth)
    gl.deleteFramebuffer(frame)
    if(screen){
      renderer.properties.remove(screen)
      screen.dispose()
    }
    frame=color=depth=screen=null
  }
  function surface(format,attachment){
    const buffer=gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER,buffer)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,w,h)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,buffer)
    return buffer
  }
  function draw(scene,camera){
    if(!samples||gl.isContextLost())return renderer.render(scene,camera)
    if(w!==gl.drawingBufferWidth||h!==gl.drawingBufferHeight)release()
    if(!frame){
      w=gl.drawingBufferWidth
      h=gl.drawingBufferHeight
      frame=gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame)
      color=surface(gl.RGBA8,gl.COLOR_ATTACHMENT0)
      depth=surface(gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT)
      gl.bindRenderbuffer(gl.RENDERBUFFER,null)
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
        gl.bindFramebuffer(gl.FRAMEBUFFER,null)
        release()
        return renderer.render(scene,camera)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      // Give Three the external framebuffer so a nested refraction pass
      // returns to the multisampled scene instead of binding the canvas.
      // Its external display path retains the canvas output transform.
      screen=new T.WebGLRenderTarget(w,h,{colorSpace:renderer.outputColorSpace})
      screen.isXRRenderTarget=true
      renderer.setRenderTargetFramebuffer(screen,frame)
    }
    try{
      renderer.setRenderTarget(screen)
      renderer.render(scene,camera)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null)
      gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST)
    }finally{renderer.setRenderTarget(null)}
  }
  return {draw,release}
}

// Camera-relative cyclorama and rough polished floor. The reflection is
// drawn at half size and sampled at increasing mip levels toward the viewer.
export function showroom(renderer) {
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(28,1,.08,60)
  const mirror=camera.clone()
  const samples=showroomSamples(renderer)
  lightShowroom(scene,renderer)
  const reflected=new T.WebGLRenderTarget(960,540,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const backdrop=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{refl:{value:reflected.texture},aspect:{value:1},floorLine:{value:.55}},
    depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader:`
      uniform sampler2D refl;
      uniform float aspect, floorLine;
      varying vec2 v;
      float rand(vec2 c){vec3 q=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void main(){
        float x=(v.x-(aspect<1.1?.5:.635))*aspect;
        float y=v.y-floorLine;
        float grain=rand(gl_FragCoord.xy);
        float spot=exp(-1.68*x*x);
        vec3 col=(vec3(.01,.016,.025)+vec3(.14,.176,.22)*exp(-6.*y*y))*spot;
        float d=abs(y);
        col+=vec3(.048,.066,.094)*exp(-28.*d)*spot;
        vec3 wall=col;
        if(y<0.){
          float fade=min(1.,-y*2.9);
          col=(vec3(.063,.082,.106)+vec3(.104,.114,.125)*exp(-19.*abs(y+.09)))*spot;
          col*=1.-fade*.795;
          vec2 uv=vec2(v.x,1.-v.y);
          vec4 mirror=textureLod(refl,uv+vec2(grain-.5,rand(gl_FragCoord.yx)-.5)*vec2(.003,.008),1.2+min(1.,fade)*2.3);
          col=col*(1.-mirror.a*.49)+mirror.rgb*(.14-.096*fade);
          col*=.955+.09*grain;
          col=mix(wall,col,smoothstep(0.,.088,-y));
        }
        col*=1.-.76*smoothstep(.22,.79,abs(x)*.53+abs(y));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(grain-.5)*.013;
      }`
  }))
  backdrop.frustumCulled=false;backdrop.renderOrder=-20;scene.add(backdrop)
  let theta=-2.36, elev=.146, zoom=1, targetZoom=1
  return {scene,camera,
    // The next garage draw repopulates the mirror before the floor uses it.
    release(){reflected.dispose();samples.release()},
    pose(view){theta=view.yaw;elev=view.elevation;zoom=targetZoom=view.zoom},
    orbit(dx,dy){theta+=dx;elev=T.MathUtils.clamp(elev+dy,.051,.77)},
    zoom(d){targetZoom=T.MathUtils.clamp(targetZoom+d,.8,1.26)},
    draw(dt,instant,spec){
      // A wheel notch eases to its target. Dragging stays one-to-one and
      // the garage stops rendering as soon as the last notch settles.
      zoom=instant?targetZoom:T.MathUtils.damp(zoom,targetZoom,32,dt)
      if(Math.abs(targetZoom-zoom)<.0005)zoom=targetZoom
      const w=innerWidth,h=innerHeight,r=w/h,small=r<1.1
      const frame=Math.max(1,spec.length/4.95),center=.695*frame
      const dist=15.15*frame/Math.min(small?r*1.34:r,2.03)*zoom
      const fov=28
      camera.fov=fov;camera.aspect=r;camera.clearViewOffset()
      camera.position.set(Math.sin(theta)*dist*Math.cos(elev),center+dist*Math.sin(elev),Math.cos(theta)*dist*Math.cos(elev))
      camera.lookAt(0,center,0)
      camera.setViewOffset(w,h,small?0:-w*.121,small?h*.065:h*.038,w,h)
      mirror.copy(camera);mirror.position.y*=-1
      mirror.up.set(0,1,0);mirror.lookAt(0,-center,0)
      mirror.setViewOffset(w,h,small?0:-w*.121,small?-h*.065:-h*.038,w,h)
      backdrop.material.uniforms.aspect.value=r
      backdrop.material.uniforms.floorLine.value=small?.55:.528
      backdrop.visible=false
      renderer.setRenderTarget(reflected);renderer.setClearColor(0x000000,0)
      renderer.render(scene,mirror)
      backdrop.visible=true
      renderer.setRenderTarget(null);renderer.setClearColor(0x070c13,1)
      samples.draw(scene,camera)
      return zoom!==targetZoom
    }
  }
}
