import * as T from 'three'

// Detailed maps already have a resolve pass. For ordinary scenes this
// lightweight blit keeps cockpit UI and the canvas at a stable size.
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
      const {width,height}=quality
      if(!target){
        target=new T.WebGLRenderTarget(width,height,{
          colorSpace:T.SRGBColorSpace,samples:Math.min(4,renderer.capabilities.maxSamples)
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
