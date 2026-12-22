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
  shader.fragmentShader='uniform float horizon;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
    #if defined(USE_FOG) && defined(FOG_EXP2)
      {
        float y=cameraPosition.y-${eye}.y;
        float d=${wall?'sqrt(range2)':'length('+eye+')'};
        float head=smoothstep(8.,145.,y);
        float source=${lamp?'1.':'smoothstep(.058,.29,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)))'};
        float peak=smoothstep(125.,218.,y);
        float reach=mix(horizon,${skylineReach}.,peak);
        float air=fogDensity*d*(1.-.24*head-.31*source)*(1.-.56*peak);
        // Street haze lifts over open ground. Retain the short range
        // in narrow streets and the extra attenuation on rainy nights.
        float openAir=smoothstep(12.,79.,y)*smoothstep(1290.,2380.,horizon);
        float highAir=d*(.00062+.24*fogDensity-.00051*source)*(1.-.38*peak);
        air=mix(air,min(air,highAir),openAir);
        float mist=exp(-air*air);
        float edge=1.-smoothstep(.74,.977,d/max(1.,reach));
        // A roof seen high above the horizon disappears into the darker
        // zenith, not into a flat rectangle the colour of low-lying haze.
        float up=max(0.,-${eye}.y/max(1.,d));
        float deep=(1.-exp(-5.8*up))*head*smoothstep(320.,1020.,d);
        vec3 veil=mix(fogColor,vec3(.028,.05,.118),deep);
        ${wall?'gl_FragColor.rgb=mix(veil,gl_FragColor.rgb,mist*edge);':`
        float ordinary=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
        float lift=smoothstep(44.,131.,y);
        gl_FragColor.rgb=mix(mix(fogColor,gl_FragColor.rgb,ordinary),
          mix(veil,gl_FragColor.rgb,mist*edge),lift);`}
      }
    #else
      #include <fog_fragment>
    #endif
  `)
}

export function crownMist(material,horizon,key){
  const base=material.onBeforeCompile
  material.defines={...material.defines,COUNTY_MIST:1}
  material.onBeforeCompile=function(shader,renderer){
    base.call(this,shader,renderer)
    highMist(shader,horizon,key)
  }
}
