import assert from 'node:assert/strict'

// Check both comparison samplers and raw city depth, including a
// renderer without external framebuffers and a driver rejecting the format.
export async function shadowTest(page){
  const rows=await page.evaluate(async()=>{
    const T=await import('three')
    const {shadowMap}=await import('./shadow-target.js')
    const renderer=new T.WebGLRenderer(),gl=renderer.getContext()
    const light=new T.OrthographicCamera(-1,1,1,-1,.1,10)
    light.position.z=4
    const scene=new T.Scene(),size=192
    const box=new T.Mesh(new T.BoxGeometry(1.1,1.35,.8),new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide}))
    box.rotation.set(-.42,.72,.18)
    scene.add(box)
    const shadow={value:null}
    const screen=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:{shadow},
      vertexShader:`
        varying vec2 st;
        void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
      `,
      fragmentShader:`
        #ifdef FILTERED
          uniform highp sampler2DShadow shadow;
        #else
          uniform highp sampler2D shadow;
        #endif
        varying vec2 st;
        void main(){
          #ifdef FILTERED
            gl_FragColor=vec4(texture(shadow,vec3(st,.4)),texture(shadow,vec3(st,.35)),
              texture(shadow,vec3(st,.95)),1.);
          #else
            gl_FragColor=vec4(vec3(texture(shadow,st).r),1.);
          #endif
        }
      `
    }))
    const output=new T.WebGLRenderTarget(size,size)
    renderer.setRenderTarget(output)
    const baseline=renderer.info.memory.textures,results=[]
    const bind=renderer.setRenderTargetFramebuffer,check=gl.checkFramebufferStatus.bind(gl)
    const create=gl.createFramebuffer.bind(gl),remove=gl.deleteFramebuffer.bind(gl),live=new Set()
    gl.createFramebuffer=()=>{const f=create();live.add(f);return f}
    gl.deleteFramebuffer=f=>{live.delete(f);remove(f)}
    for(const compare of [true,false]){
      const reference=[]
      screen.material.defines=compare?{FILTERED:1}:{}
      screen.material.needsUpdate=true
      for(const mode of ['standard','depth','incomplete','depth']){
        const target=shadowMap(127,{compare})
        renderer.setRenderTargetFramebuffer=mode==='standard'?undefined:bind
        gl.checkFramebufferStatus=mode==='incomplete'?()=>gl.FRAMEBUFFER_INCOMPLETE_ATTACHMENT:check
        for(let i=0;i<3;i++){
          box.position.x=-.25+i*.2
          target.render(renderer,scene,light)
          if(renderer.getRenderTarget()!==output)throw Error('Shadow pass lost the main render target')
          shadow.value=target.depthTexture
          renderer.render(screen,light)
          const pixels=new Uint8Array(size*size*4)
          renderer.readRenderTargetPixels(output,0,0,size,size,pixels)
          if(gl.getError()!==gl.NO_ERROR||new Set(pixels).size<20)throw Error('Missing shadow detail')
          if(mode==='standard')reference.push(pixels)
          else if(!pixels.every((v,k)=>reference[i][k]===v))throw Error('Shadow changed in '+mode)
        }
        const textures=renderer.info.memory.textures-baseline
        target.dispose()
        results.push({mode,textures,leaks:live.size,retained:renderer.info.memory.textures-baseline})
      }
    }
    renderer.setRenderTargetFramebuffer=bind
    gl.checkFramebufferStatus=check
    renderer.setRenderTarget(null)
    for(const mesh of [box,screen]){mesh.geometry.dispose();mesh.material.dispose()}
    output.dispose()
    renderer.dispose()
    return results
  })
  for(const {mode,textures,leaks,retained} of rows){
    assert.equal(textures,mode==='depth'?1:2,mode)
    assert.equal(leaks,0,mode)
    assert.equal(retained,0,mode)
  }
}
