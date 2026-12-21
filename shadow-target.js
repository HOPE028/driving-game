import * as T from 'three'

// Three normally allocates a colour texture even for a depth pass. Keep
// Three's depth texture and sampler, but attach only that texture to WebGL.
// Fall back to a normal target if the renderer or driver can't do this.
function depthOnly(renderer,target){
  if(!renderer.setRenderTargetFramebuffer||!renderer.initTexture||!renderer.properties)return
  const depth=target.depthTexture
  depth.needsUpdate=true
  renderer.initTexture(depth)
  // The bundled renderer stores the WebGL handle on the texture's properties.
  const texture=renderer.properties.get(depth).__webglTexture
  if(!texture)return
  const gl=renderer.getContext(),buffer=gl.createFramebuffer()
  if(!buffer)return
  renderer.setRenderTargetFramebuffer(target,buffer)
  renderer.setRenderTarget(target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,texture,0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
    renderer.properties.remove(target)
    gl.deleteFramebuffer(buffer)
    return
  }
  // External framebuffers bypass Three's render-target disposal listener.
  target.addEventListener('dispose',()=>{
    renderer.properties.remove(target)
    gl.deleteFramebuffer(buffer)
    depth.dispose()
  })
}

// Circuit shaders use filtered comparisons. Hikari reads the raw depth
// and filters it in its own shader. Preserve both sampling modes.
export function shadowMap(size,{compare=true}={}){
  const depthTexture=new T.DepthTexture(size,size)
  if(compare){
    depthTexture.compareFunction=T.LessEqualCompare
    depthTexture.minFilter=depthTexture.magFilter=T.LinearFilter
  }
  const target=new T.WebGLRenderTarget(size,size,{format:T.RedFormat,depthTexture})
  let first=true
  return {
    width:size,depthTexture,
    render(renderer,casters,light){
      const saved=renderer.getRenderTarget()
      try{
        if(first){
          depthOnly(renderer,target)
          first=false
        }
        renderer.setRenderTarget(target)
        renderer.render(casters,light)
      }finally{renderer.setRenderTarget(saved)}
    },
    dispose(){target.dispose()}
  }
}
