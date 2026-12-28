import {airFunctions,aerialFog} from './atmospheric-light.js'
import {Matrix4,Vector3,Vector4,Color} from './vendor/three.core.min.js'

// Most scenery is unlit geometry with the daylight baked into vertex
// colours. Project both lamps in the same pass as the surface texture,
// including in the mirror, puddles and the Max paint probe.
const beamShader=`
  uniform bool night,headlights;
  uniform mat4 worldToCar;
  uniform vec3 lampMount;
  float beam(vec3 p){
    // The cones overlap down the road, with a broad, softer shoulder
    // and a vertical cutoff above the lamp housings.
    float depth=p.z;
    if(depth<=0. || depth>=105.)return 0.;
    vec2 side=(p.x+vec2(-1.,1.)*(lampMount.x+.036*depth))/(.31+.19*depth);
    vec2 hot=exp2(-side*side*1.55);
    vec2 spill=exp2(-side*side*.26);
    float across=dot(hot,vec2(.59))+dot(spill,vec2(.23));
    float cutoff=1.-smoothstep(.022*depth,.18+.093*depth,p.y);
    float down=smoothstep(-.32-.42*depth,-.06-.13*depth,p.y);
    float range=(1.-smoothstep(46.,105.,depth))/(1.+depth*depth*.00053);
    return across*cutoff*down*range*smoothstep(0.,1.6,depth);
  }
`

function finish(material,uniforms,floodlit=false){
  const base=material.onBeforeCompile,key=material.customProgramCacheKey()
  const {nightEmission='',nightPosition}=material.userData
  // Custom animated geometry can supply its own world-space varying.
  const varying=nightPosition?'':'varying vec3 nightPosition;\n'
  material.customProgramCacheKey=()=>key+'-night-'+(nightPosition??'')+nightEmission+(floodlit?'-lit':'')
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    if(!nightPosition){
      shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        nightPosition=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
      `)
    }
    const light=`
      {
        vec3 daylightColor=outgoingLight;
        if(night){
          outgoingLight*=vec3(.057,.094,.172);
          ${nightEmission}
          ${floodlit?`
            vec2 poolUV=vec2(.5)+nightPosition.xz*vec2(1.,-1.)/1600.;
            outgoingLight+=daylightColor*vec3(.52,.37,.23)*texture2D(lampPlan,poolUV).r;
          `:''}
        }
        if(headlights){
          vec3 local=(worldToCar*vec4(${nightPosition??'nightPosition'},1.)).xyz;
          float lux=beam(local-vec3(0.,lampMount.yz));
          // Preserve detail on snow and bright painted lines.
          vec3 albedo=daylightColor/(1.+1.85*max(daylightColor,vec3(0.)));
          outgoingLight+=lux*vec3(.97,1.,1.03)*(albedo+.015)*(night?1.28:.46);
        }
      }
    `
    // Wet tar receives the beams before the reflected sky and tail lamps.
    let fragment=shader.fragmentShader
    if(nightPosition)fragment=fragment.replace('#include <colorspace_fragment>',`
      vec3 outgoingLight=gl_FragColor.rgb;
      ${light}
      gl_FragColor.rgb=outgoingLight;
      #include <colorspace_fragment>
    `)
    else if(fragment.includes('// road lighting'))fragment=fragment.replace('// road lighting',light)
    else fragment=fragment.replace('#include <opaque_fragment>',light+'\n#include <opaque_fragment>')
    if(!nightPosition&&material.fog){
      fragment=airFunctions+fragment.replace('#include <fog_fragment>',aerialFog)
    }
    shader.fragmentShader=varying+(floodlit?'uniform sampler2D lampPlan;\n':'')+beamShader+fragment
  }
}

export function mapLighting(meshes,roots,lamps=null){
  const uniforms={
    night:{value:false},headlights:{value:false},
    airLight:{value:new Vector4(0,1,0,0)},airTint:{value:new Color()},
    worldToCar:{value:new Matrix4()},lampMount:{value:new Vector3()}
  }
  // Streamed material bindings should leave with their city block.
  const seen=new WeakSet(),lit=new Set()
  if(lamps){
    uniforms.lampPlan={value:lamps.map}
    for(const key of ['road','paint','metal','grass','paddock','props','signs'])
      if(meshes[key])lit.add(meshes[key].material)
  }
  if(meshes.gallery)meshes.gallery.material.userData.nightEmission=`
    // Under the hotel, the ceiling tubes and amber marker strips stay on.
    outgoingLight+=daylightColor*(streetUV.y>5.5?.81:.24);
  `
  // Leave light sources and traffic signals self-illuminated.
  for(const key of ['lights','signals'])if(meshes[key])seen.add(meshes[key].material)
  function bind(material){
    if(!material||seen.has(material))return
    if(!material.isMeshBasicMaterial&&!material.userData?.nightPosition)return
    seen.add(material)
    finish(material,uniforms,lit.has(material))
  }
  for(const root of roots)root.traverse(node=>bind(node.material))
  return {
    bind,sequence:lamps?.sequence,
    set(night,enabled,position,light,wet=false){
      if(light){
        const {x,y,z}=light.position
        uniforms.airLight.value.set(x,y,z,+!!wet)
        uniforms.airTint.value.copy(light.color).multiplyScalar(night?.115:1)
      }
      uniforms.night.value=night
      uniforms.headlights.value=enabled
      uniforms.lampMount.value.fromArray(position)
      lamps?.setNight(night)
      for(const key of ['shade','shadows'])if(meshes[key])meshes[key].visible=!night
    },
    aim(chassis){
      chassis.updateWorldMatrix(true,false)
      uniforms.worldToCar.value.copy(chassis.matrixWorld).invert()
    }
  }
}
