import * as T from 'three'

// Detailed maps already have a resolve pass. For ordinary scenes this
// target owns the only multisampled surface, even in fixed mode. Resolve
// into the output canvas so its attachments never duplicate the samples.
export function sceneScaler(){
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({
    depthTest:false,depthWrite:false,toneMapped:false
  }))
  quad.frustumCulled=false
  const lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
  let target
  return {
    release(){
      target?.dispose()
      target=null
      quad.material.map=null
    },
    draw(renderer,scene,camera,scatter,quality){
      const {width,height}=quality??renderer.domElement
      if(!target){
        target=new T.WebGLRenderTarget(width,height,{
          // The presentation quad and the sun glints only sample colour.
          // Keep depth for the scene, skip the full-size depth copy.
          resolveDepthBuffer:false,colorSpace:T.SRGBColorSpace,samples:Math.min(4,renderer.capabilities.maxSamples)
        })
        target.isCityView=true
        quad.material.map=target.texture
      }else target.setSize(width,height)
      try{
        renderer.setRenderTarget(target)
        renderer.render(scene,camera)
      }finally{renderer.setRenderTarget(null)}
      renderer.render(quad,lens)
      scatter(renderer,camera,target)
    }
  }
}
