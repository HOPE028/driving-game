import {AdditiveBlending,NormalBlending,Float32BufferAttribute,InstancedBufferAttribute,InstancedBufferGeometry,
  MathUtils,Mesh,ShaderMaterial} from './vendor/three.core.min.js'
import {lightStarts} from './light-sequence.js'

// The first relays close individually. Later ones bring up longer stretches
// of the lap at shorter intervals. The sound uses the same switching times.
const lamps=144, banks=lightStarts.length
const switches=lightStarts.map((start,i)=>({
  start,
  first:Math.round(i+(lamps-banks)*(i/banks)**2.4)
}))
export function lightBank(reveal){
  let count=0
  while(count<banks&&switches[count].start<=reveal)count++
  return count
}
function bankAt(lamp){
  let i=0
  while(i+1<banks&&switches[i+1].first<=lamp)i++
  return i
}

// The real bulb sprites fade out beyond 370 m, and some stages have no
// permanent fixtures. One aerial pass adds the distant cores and overlapping
// pools along the actual road, including the high ridges and covered sections.
export function raceIntroLights({scene,track}){
  const spacing=track.length/lamps,night=scene.userData.night
  const sequence=night&&track.lighting?.sequence?.(([x,,z])=>
    bankAt(Math.round(track.locate(x,z).s/spacing)%lamps))
  const geometry=new InstancedBufferGeometry()
  const sources=new InstancedBufferAttribute(new Float32Array(lamps*4),4)
  for(let i=0;i<lamps;i++){
    const p=track.sample(i*spacing),x=p.halfWidth*(i%2?.96:-.96)
    sources.setXYZW(i,p.x+x*p.nx,(p.baseY??0)+8,p.z+x*p.nz,switches[bankAt(i)].start)
  }
  geometry.setAttribute('source',sources)
  geometry.setAttribute('position',new Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  geometry.setIndex([0,1,2,0,2,3])
  const uniforms={time:{value:0},opacity:{value:1},radius:{value:spacing*1.52}}
  const material=new ShaderMaterial({
    uniforms,transparent:true,blending:night?AdditiveBlending:NormalBlending,depthWrite:false,depthTest:false,
    defines:night?{}:{DAWN:1},
    vertexShader:`
      attribute vec4 source;
      uniform float time,radius,opacity;
      varying vec2 uvLight;
      varying float flash,power;
      void main(){
        vec4 eye=modelViewMatrix*vec4(source.xyz,1.);
        flash=exp2(-43.*(time-source.w));
        power=opacity*smoothstep(60.,180.,-eye.z);
        uvLight=position.xy;
        eye.xy+=uvLight*min(radius,-eye.z*.065);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 uvLight;
      varying float flash,power;
      void main(){
        vec2 d=uvLight*uvLight;
        float r=d.x+d.y;
        float core=2.1*exp2(-264.*r)+.4*exp2(-46.*r);
        float halo=.13*exp2(-6.*r)*(1.-smoothstep(.7,1.,r));
        float streak=flash*exp2(-5.*d.x-930.*d.y);
        float surge=.76*streak+2.3*flash*halo;
        #ifdef DAWN
          // Keep amber contrast on sunlit snow and white rooftops.
          vec3 glow=mix(vec3(1.,.36,.045),vec3(1.,1.,.78),min(1.,core+surge));
          gl_FragColor=vec4(glow,power*min(1.,1.9*core+2.3*halo+surge));
        #else
          vec3 glow=vec3(1.,.83,.57)*core+vec3(1.75,.78,.19)*halo+vec3(1.,.91,.65)*surge;
          gl_FragColor=vec4(glow,power);
        #endif
        #include <colorspace_fragment>
      }`
  })
  const mesh=new Mesh(geometry,material)
  mesh.name='Aerial floodlights'
  mesh.frustumCulled=false
  mesh.renderOrder=12
  scene.add(mesh)
  let active=-1
  function update(reveal,dive=0){
    const count=lightBank(reveal)
    if(sequence&&active!==count)sequence(count)
    active=count
    geometry.instanceCount=switches[count]?.first??lamps
    uniforms.time.value=reveal+dive
    uniforms.opacity.value=1-MathUtils.smoothstep(dive,.10,.52)
    mesh.visible=uniforms.opacity.value>0
    return count
  }
  update(0)
  return {update,dispose(){
    if(sequence&&active!==banks)sequence()
    mesh.removeFromParent()
    geometry.dispose()
    material.dispose()
  }}
}
