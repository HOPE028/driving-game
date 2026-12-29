import * as T from 'three'
import {waterVisibility,reflectEye} from './monaco-water.js'
import {copySceneLights} from './monaco-reflections.js'
import {cullScenery} from './scenery-culling.js'
import {tide} from './gotham-geography.js'

// Port Hercule's reflected camera with a much smaller set of objects than
// the street view. The sky, shoreline and bridge towers are permanent.
// Borrow just the window walls of streamed blocks for each capture.
export function riverMirror(scene,meshes,surface,reflectShore,full=true){
  const {uniforms}=surface.material[0]
  const bank=new T.Scene(),eye=new T.PerspectiveCamera()
  const frustum=new T.Frustum(),projection=uniforms.bankProjection.value
  eye.matrixAutoUpdate=false
  const visibility=waterVisibility(surface)
  for(const name of ['props','metal','lights','city','hardware','quay']){
    const mesh=meshes[name]
    // Large static batches keep the remaining map tiles as children of
    // the first mesh. Include those tiles while sharing their buffers.
    if(mesh?.geometry.attributes.position)bank.add(mesh.clone())
  }
  const release=cullScenery(bank,bank.children)
  const last=new T.Vector3(Infinity,Infinity,Infinity),turn=new T.Quaternion()
  let target,stamp=-Infinity,lens,rain,seen=false
  const add=mesh=>bank.children.push(mesh)
  function reflect(renderer,camera){
    const saved=renderer.getRenderTarget()
    if(saved&&!saved.isCityView)return
    const time=uniforms.clock.value,rough=uniforms.rough.value
    uniforms.capture.value=0
    if(!surface.visible||camera.position.y<=tide+.02){
      seen=false
      return
    }
    const exposed=visibility.check(renderer,time)
    const travel=last.distanceToSquared(camera.position)
    const angle=turn.angleTo(camera.quaternion)
    const focal=camera.projectionMatrix.elements[0]
    const cut=travel>144||angle>.18||Math.abs(lens-focal)>.07||rain!==rough||time<stamp
    // Reproject by the wave's world position. Avoid refreshing a hidden
    // river under streets or a park, but always sample after a camera cut.
    if(!exposed&&!cut){
      // Track the last hidden eye as well. Driving 12 m overhead is
      // different from a single-frame cut to a new camera.
      last.copy(camera.position)
      turn.copy(camera.quaternion)
      seen=false
      return
    }
    uniforms.capture.value=1
    const quality=scene.userData.quality
    // The lower resolution reflection can move a few more metres
    // between captures. The waves reproject its image on every frame.
    if(seen&&!cut&&time-stamp<(full?.154:.21)&&travel<(full?5.76:12.25)&&angle<.042&&Math.abs(lens-focal)<.022)return
    if(seen&&!cut&&quality&&time-stamp<(quality.level>=2?.092:quality.secondary?.052:0))return
    if(!target){
      const sky=scene.getObjectByName('Sky')
      if(sky)bank.add(sky.clone(false))
      copySceneLights(scene,bank)
      target=new T.WebGLRenderTarget(full?832:448,full?468:252,{
        colorSpace:T.SRGBColorSpace,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
      })
      uniforms.bankImage.value=target.texture
    }
    seen=true
    if(quality)quality.secondary=true
    stamp=time
    lens=focal
    rain=rough
    last.copy(camera.position)
    turn.copy(camera.quaternion)
    reflectEye(eye,camera,tide,projection)
    frustum.setFromProjectionMatrix(projection)
    bank.fog=scene.fog
    bank.background=scene.fog?.color??null
    const count=bank.children.length
    try{
      reflectShore(frustum,add)
      renderer.setRenderTarget(target)
      renderer.render(bank,eye)
    }finally{
      renderer.setRenderTarget(saved)
      bank.children.length=count
    }
  }
  return {reflect,dispose(){
    visibility.dispose()
    release()
    bank.clear()
    target?.dispose()
    uniforms.bankImage.value=null
    uniforms.capture.value=0
  }}
}
