import {gothamAir} from './atmospheric-light.js'

// The camera sees 3.4 km. Let illuminated crowns clear the denser air
// on the ground without extending the entire city stream that far.
export const skylineReach=3072
export const tallLandmark=site=>site.height>=200

// The skyline batches carry world coordinates. Keep the normal
// street fog at low elevation, including in the river reflection camera.
export function highMist(shader,horizon,key){
  const lamp=key==='lights',wall=key==='city'
  if(lamp){
    const ray='varying vec3 towerRay;\n'
    shader.vertexShader=ray+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntowerRay=cameraPosition-position;')
    shader.fragmentShader=ray+shader.fragmentShader
  }
  shader.uniforms.horizon=horizon
  const eye=lamp?'towerRay':wall?'toEye':'localSurface'
  shader.fragmentShader='uniform float horizon;\n'+gothamAir+shader.fragmentShader.replace('#include <fog_fragment>',`
    #if defined(USE_FOG) && defined(FOG_EXP2)
      {
        float y=cameraPosition.y-${eye}.y;
        float d=${wall?'sqrt(range2)':'length('+eye+')'};
        vec3 ray=-${eye}/max(.01,d);
        float head=smoothstep(5.,98.,y);
        float source=${lamp?'1.':'smoothstep(.034,.195,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)))'};
        float peak=smoothstep(125.,218.,y);
        // Rooftops clear the street mist. The smaller scattered fraction
        // of an illuminated window remains readable behind that mist.
        float air=fogDensity*d*(1.-.32*head)*(1.-.36*peak);
        float mist=exp(-air*(.33+.68*air));
        float emission=exp(-air*(.25+.18*air));
        mist=mix(mist,emission,source);
        float edge=1.-smoothstep(.68,.946,d/max(1.,horizon));
        ${horizon.whole?'':`
        // Blend the two contributions after the fade. A steep change
        // of range halfway up a tower cuts its top away from the shaft.
        // Only permanent towers can keep their light above the street.
        float crown=1.-smoothstep(.68,.946,d/${skylineReach}.);
        edge=mix(edge,crown,smoothstep(184.,304.,y));`}
        vec3 veil=cityAir(ray,fogColor);
        ${wall?'gl_FragColor.rgb=mix(veil,gl_FragColor.rgb,mist*edge);':`
        float ordinary=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
        float lift=smoothstep(10.,54.,y);
        gl_FragColor.rgb=mix(veil,gl_FragColor.rgb,mix(ordinary,mist*edge,lift));`}
      }
    #else
      #include <fog_fragment>
    #endif
  `)
}

export function crownMist(material,horizon,key){
  const base=material.onBeforeCompile
  // Both maps replace the street fog. Distinguish the two skyline
  // shaders when switching maps in an existing renderer.
  material.defines={...material.defines,COUNTY_MIST:1}
  if(horizon.whole)material.defines.FIXED_SKYLINE=1
  material.onBeforeCompile=function(shader,renderer){
    base.call(this,shader,renderer)
    highMist(shader,horizon,key)
  }
}
