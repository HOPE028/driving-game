import * as T from 'three'
import {waterVisibility,reflectEye} from './monaco-water.js'
import {copySceneLights} from './monaco-reflections.js'
import {clipDeck} from './wet-weather.js'
import {cullScenery} from './scenery-culling.js'

export function bankUniforms(clock,rough,level){
  return {clock,rough,tide:{value:level},bankProjection:{value:new T.Matrix4()},bankImage:{value:null},capture:{value:0}}
}

export const bankReflection=`
  #ifdef BANK_MIRROR
    uniform sampler2D bankImage;
    uniform mat4 bankProjection;
    uniform float capture;
    vec3 reflectedBank(vec3 sky,vec3 sea,vec3 n,vec2 heading,float dist,float rough,
      float offshore,float shelter,float ripple,float amount){
      if(capture<=0.)return sky;
      // Stretch windows along reflected wave crests and break
      // them up horizontally with the shorter wind ripples.
      vec4 q=bankProjection*vec4(sea,1.);
      vec2 uv=q.xy/(2.*max(.01,q.w))+.5;
      vec2 lateral=vec2(-heading.y,heading.x);
      float pitch=dot(n.xz,heading);
      float span=mix(1.,.35,smoothstep(19.,125.,dist))+.44*offshore;
      uv+=vec2(.142*dot(n.xz,lateral),pitch*.64+.008*ripple)*span*(1.-shelter*.39);
      float edge=max(abs(uv.x-.5),abs(uv.y-.5));
      float blur=.26+smoothstep(.04,.18,abs(pitch))+.84*rough+.49*smoothstep(58.,185.,dist);
      vec3 bank=textureLod(bankImage,clamp(uv,.001,.999),blur).rgb;
      #if BANK_TAPS > 1
        // A mix of unresolved ripples stretches the bright windows
        // along the water. Keep this lobe narrow on the sheltered lake.
        float streak=(.002+.013*rough+.19*abs(pitch))*span*(1.-.62*shelter);
        vec3 longImage=textureLod(bankImage,uv+vec2(0.,streak),blur+.57).rgb
          +textureLod(bankImage,uv-vec2(0.,streak),blur+.57).rgb;
        bank=mix(bank,.5*longImage,.29+.22*rough);
      #endif
      return mix(sky,bank,amount*step(.01,q.w)*(1.-smoothstep(.448,.499,edge)));
    }
  #endif
`

// The two water levels on the original map can share one list of tiles.
// Preserve the driver's distance cutoffs and test the tighter tile boxes
// against the reflected camera before adding anything to its scene.
export function shorelineTiles(meshes){
  const tiles=[]
  for(const key of ['city','metal','lights','foundation']){
    meshes[key].traverse(tile=>{
      // The first tile holds the others. Draw it without its children.
      const mesh=tile.children.length?tile.clone(false):tile
      mesh.layers=tile.layers
      tiles.push(mesh)
    })
  }
  return (frustum,add)=>{
    for(const mesh of tiles){
      if(mesh.layers.mask&&frustum.intersectsBox(mesh.geometry.boundingBox))add(mesh)
    }
  }
}

// Port Hercule's reflected camera with a much smaller set of objects than
// the street view. The sky, shoreline and bridge towers are permanent.
// Borrow just the window walls of streamed blocks for each capture.
export function riverMirror(scene,meshes,surface,reflectShore,full=true,uniforms=surface.material[0].uniforms){
  const tide=uniforms.tide.value
  const bank=new T.Scene(),eye=new T.PerspectiveCamera()
  const frustum=new T.Frustum(),projection=uniforms.bankProjection.value
  eye.matrixAutoUpdate=false
  const visibility=waterVisibility(surface)
  const patch=surface.frustumCulled&&surface.geometry.boundingBox
  const view=patch&&new T.Matrix4()
  const plane=patch&&new T.Plane(new T.Vector3(0,1,0),-tide),slice=new T.Vector4()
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
    // The inner channel can be completely outside the main view. In
    // that case its draw never runs an occlusion query.
    if(patch){
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      if(!surface.layers.test(camera.layers)||!frustum.intersectsBox(patch)){
        seen=false
        return
      }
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
    // Clip the underside of solid quays at the local water level.
    if(plane){
      clipDeck(eye,plane,slice)
      projection.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    }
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

// Keep the moving car out of the cached street image. Sample it at
// the current eye pose, with the same surface distortion as the signs.
const layer=`
  #define GOTHAM_PUDDLE
  uniform sampler2D carWater;
  uniform vec2 puddlePixel;
  uniform vec4 roadTangent;
  uniform vec3 carOrigin,puddleEye;
  vec3 vehicleInWater(vec3 streetImage,vec3 p,vec2 ripple,float rough){
    // The paint cube and rear camera also draw the road.
    if(puddlePixel.x<=0.||any(notEqual(cameraPosition,puddleEye)))return streetImage;
    vec3 delta=p-carOrigin;
    float r2=dot(delta,delta);
    if(r2>169.)return streetImage;
    float gap=abs(dot(roadTangent,vec4(delta,1.)));
    if(gap>.45)return streetImage;
    vec2 uv=gl_FragCoord.xy*puddlePixel+ripple*vec2(1.,-1.);
    vec4 image=textureLod(carWater,uv,.18+rough*4.5);
    // Mips carry premultiplied colour at the edge of the silhouette.
    float weight=(1.-smoothstep(.04,.45,gap))*(1.-smoothstep(64.,169.,r2));
    return streetImage*(1.-image.a*weight)+image.rgb*weight;
  }
`

export function puddleVehicle(){
  // The silhouette and paint are borrowed from the driver. Only one
  // small colour target and one unlit draw are needed when it rains.
  let image,mesh
  const paint={value:new T.Color()},roadTangent={value:new T.Vector4()}
  const carWater={value:null},puddlePixel={value:new T.Vector2()},puddleEye={value:new T.Vector3()}
  const carOrigin={value:new T.Vector3()}
  const clear=new T.Color()
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{paint,roadTangent},
    vertexShader:`
      attribute float enamel;
      uniform vec4 roadTangent;
      uniform vec3 paint;
      varying vec3 shade;
      varying float height;
      void main(){
        // Keep the plane relative to the axle midpoint, even
        // kilometres from the origin on an elevated section.
        vec4 eye=modelViewMatrix*vec4(position,1.);
        height=dot(roadTangent,vec4(mat3(modelMatrix)*position,1.));
        eye.xyz-=2.*height*(mat3(viewMatrix)*roadTangent.xyz);
        gl_Position=projectionMatrix*eye;
        float up=.5+.5*normal.y;
        shade=mix(vec3(.012,.014,.019),paint*.31+.017,enamel)*(.32+1.21*up);
      }
    `,
    fragmentShader:`
      varying vec3 shade;
      varying float height;
      void main(){
        if(height<-.02)discard;
        gl_FragColor=vec4(shade*(.29+.71*smoothstep(.06,.64,height)),1.);
      }
    `
  })
  return {
    bind(shader){
      Object.assign(shader.uniforms,{carWater,puddlePixel,roadTangent,carOrigin,puddleEye})
      shader.fragmentShader=layer+shader.fragmentShader
    },
    render(renderer,camera,plane,previous,body){
      if(!body){
        puddlePixel.value.set(0,0)
        return
      }
      const {geometry,frame,color}=body
      if(!image){
        image=new T.WebGLRenderTarget(384,216,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
        carWater.value=image.texture
        mesh=new T.Mesh(geometry,material)
        mesh.frustumCulled=mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false
      }
      mesh.geometry=geometry
      mesh.matrixWorld.copy(frame)
      paint.value.copy(color)
      carOrigin.value.setFromMatrixPosition(mesh.matrixWorld)
      roadTangent.value.set(...plane.normal,plane.distanceToPoint(carOrigin.value))
      puddleEye.value.setFromMatrixPosition(camera.matrixWorld)
      const {width,height}=previous??renderer.domElement
      puddlePixel.value.set(1/width,1/height)
      const alpha=renderer.getClearAlpha()
      renderer.getClearColor(clear)
      try{
        renderer.setRenderTarget(image)
        renderer.setClearColor(0,0)
        renderer.render(mesh,camera)
      }finally{
        renderer.setRenderTarget(previous)
        renderer.setClearColor(clear,alpha)
      }
    },
    dispose(){image?.dispose();material.dispose()}
  }
}
