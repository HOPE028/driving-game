import {airFunctions,aerialFog} from './atmospheric-light.js'
import {headlampPosition,tailLampPosition,reverseLampPosition} from './headlights.js'
import {Matrix4,Vector3,Vector4,Color} from './vendor/three.core.min.js'

// Most scenery is unlit geometry with the daylight baked into vertex
// colours. Project both lamps in the same pass as the surface texture,
// including in the mirror, puddles and the Max paint probe.
const beamShader=`
  uniform bool night,headlights;
  uniform mat4 worldToCar;
  uniform vec3 lampMount;
  float beam(vec3 p){
    // Dip the top of the beam, allowing a little more light on the
    // right shoulder (-X). Lower mounts need a shallower dip for reach.
    float depth=p.z;
    if(depth<=0. || depth>=105.)return 0.;
    float dip=min(.011,.016*lampMount.y);
    float edge=-depth*dip*(1.-.46*smoothstep(.0,.21*depth,-p.x));
    float feather=.075+.006*depth;
    float cutoff=1.-smoothstep(edge-feather,edge+feather,p.y);
    float down=smoothstep(-.18-.38*depth,-.035-.078*depth,p.y);
    // Broad near field from both reflectors, then two longer, narrower
    // projector lobes. The brightest patch is well beyond the bumper.
    vec2 side=p.x+vec2(-lampMount.x,lampMount.x);
    vec2 hot=side/(.30+.115*depth);
    vec2 spill=side/(.50+.34*depth);
    vec2 lamps=.67*exp2(-hot*hot)*smoothstep(1.,10.,depth)+.25*exp2(-spill*spill);
    float range=(1.-smoothstep(48.,105.,depth))/(1.+depth*depth*.00068);
    return (lamps.x+lamps.y)*cutoff*down*range*smoothstep(.12,1.9,depth);
  }
`

// Both lenses point back along the chassis, including on grades.
// Fade the pair at grazing angles and bound the spill to a few metres.
const rearLamps=`
  uniform vec4 tailLamp,reverseLamp;
  float rearPool(vec3 body,vec4 lamp){
    vec2 side=body.x+vec2(-lamp.x,lamp.x);
    vec2 offset=body.yz-lamp.yz;
    vec2 dist2=side*side+dot(offset,offset);
    vec2 fade=max(vec2(0.),1.-dist2/30.25);
    float facing=smoothstep(.01,.92,-offset.y);
    return lamp.w*facing*dot(fade,fade/(.52+dist2));
  }
`
const rearSpill=`
  if(body.z< -1.8&&body.z> -8.5&&abs(body.x)<6.5){
    vec3 spill=vec3(1.,.016,.004)*rearPool(body,tailLamp);
    if(reverseLamp.w>0.)spill+=vec3(1.,.96,.88)*rearPool(body,reverseLamp);
    outgoingLight+=spill*(.024+daylightColor/(1.+2.*daylightColor))*(night?1.:.18);
  }
`

function finish(material,uniforms,floodlit,rear){
  const base=material.onBeforeCompile,key=material.customProgramCacheKey()
  const {nightEmission='',nightPosition}=material.userData
  // Custom animated geometry can supply its own world-space varying.
  const varying=nightPosition?'':'varying vec3 nightPosition;\n'
  material.customProgramCacheKey=()=>key+'-night-'+(nightPosition??'')+nightEmission+(floodlit?'-lit':'')+(rear?'-rear':'')
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    if(rear)Object.assign(shader.uniforms,rear)
    if(!nightPosition){
      shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        nightPosition=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
      `)
    }
    const local=`(worldToCar*vec4(${nightPosition??'nightPosition'},1.)).xyz`
    const light=`
      {
        vec3 daylightColor=outgoingLight;
        ${rear?`vec3 body=${local};`:''}
        if(night){
          outgoingLight*=vec3(.057,.094,.172);
          ${nightEmission}
          ${floodlit?`
            vec2 poolUV=vec2(.5)+nightPosition.xz*vec2(1.,-1.)/1600.;
            outgoingLight+=daylightColor*vec3(.52,.37,.23)*texture2D(lampPlan,poolUV).r;
          `:''}
        }
        ${rear?rearSpill:''}
        if(headlights){
          float lux=beam(${rear?'body':local}-vec3(0.,lampMount.yz));
          // Preserve detail on snow and bright painted lines.
          vec3 albedo=daylightColor/(1.+1.85*max(daylightColor,vec3(0.)));
          outgoingLight+=lux*vec3(.90,.97,1.03)*(albedo+.009)*(night?1.23:.46);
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
    shader.fragmentShader=varying+(floodlit?'uniform sampler2D lampPlan;\n':'')+beamShader+(rear?rearLamps:'')+fragment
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
  const rear={tailLamp:{value:new Vector4(0,0,0,0)},reverseLamp:{value:new Vector4(0,0,0,0)}}
  const rig={head:new Vector4(),tail:rear.tailLamp.value,reverse:rear.reverseLamp.value,frame:null}
  let vehicle
  const receivers=new Set()
  for(const key of ['road','paint','walk','metal','props','hardware'])
    if(meshes[key])receivers.add(meshes[key].material)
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
    finish(material,uniforms,lit.has(material),receivers.has(material)?rear:null)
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
    },
    // Use the same fitted sources for diffuse spill and wet reflections.
    rear(car,enabled,chassis){
      rig.frame=chassis.matrixWorld
      if(car.spec!==vehicle){
        vehicle=car.spec
        rig.head.set(...headlampPosition(vehicle),0)
        rig.tail.set(...tailLampPosition(vehicle),0)
        rig.reverse.set(...reverseLampPosition(vehicle),0)
      }
      rig.head.w=enabled?.95:0
      rig.tail.w=car.braking?2.05:enabled?.215:0
      const reversing=car.reversing??car.gear<0
      // A central reverse light contributes once to the symmetric pair.
      rig.reverse.w=reversing?(rig.reverse.x===0?.9:1.8):0
      return rig
    }
  }
}
