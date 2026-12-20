import * as T from 'three'

// Integrate light through a small volume at each pipe. Work in metres in
// the chassis frame, with positive travel pointing out of the exhaust.
const jetVertex = `
  varying vec3 start, ray;
  varying float seed, reach;
  uniform float energy, shot, age, velocity;
  void main() {
    vec3 tip = instanceMatrix[3].xyz;
    seed = float(gl_InstanceID) * 13.61 + shot * 5.37;
    #ifdef TURBINE
    // The first pressure front travels down the plume on ignition.
    float lengthScale = 1.29 + .39*velocity + .044*sin(39.*age) + .027*sin(87.*age);
    reach = lengthScale*max(.025,energy);
    #else
    float flicker = .81 + .16*sin(seed*2.58 + age*76.) + .09*cos(seed + age*133.);
    reach = (.105 + .73*energy)*flicker;
    #endif
    vec3 local = vec3(position.xy, (.5-position.z)*reach);
    vec3 point = tip + local*vec3(1.,1.,-1.);
    vec3 eye = -modelViewMatrix[3].xyz * mat3(modelViewMatrix);
    start = local;
    ray = (point-eye)*vec3(1.,1.,-1.);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point,1.);
  }
`
const jetFragment = `
  varying vec3 start, ray;
  varying float seed, reach;
  uniform float age, energy, drift, velocity;
  uniform sampler2D noiseMap;
  float noiseAt(vec2 uv) { return texture2D(noiseMap,uv/128.).r - .5; }
  void main() {
    // The front faces of the instanced boxes give the ray entry point.
    vec3 dir = normalize(ray);
    vec3 farEdge = mix(vec3(-.22,-.22,0.),vec3(.22,.22,reach),step(vec3(0.),dir));
    vec3 d = abs(farEdge-start)/max(abs(dir),vec3(.00001));
    float stride = min(d.x,min(d.y,d.z))/14.;
    vec3 color = vec3(0.);
    for(int i=0; i<14; i++){
      vec3 p = start + (float(i)+.5)*stride*dir;
      float u = p.z/reach;
      #ifdef TURBINE
      // Advect long, fine streaks through a slower, rolling shear layer.
      float travel = p.z - age*(4.5+velocity);
      float roll = noiseAt(vec2(p.z*3.2-age*10.,age*2.));
      vec2 axis = p.xy - vec2(drift,.027+.036*roll)*u*u;
      vec2 flow = vec2(dot(axis,vec2(28.,-23.)),travel*5.);
      float grain = noiseAt(flow) + .45*noiseAt(flow*vec2(2.4,1.6)+axis*15.);
      float r = length(axis);
      // Alternate compression and expansion along the jet. Keep the
      // pressure nodes anchored to the nozzle while turbulence passes.
      float wave = 16.*p.z + .22*sin(age*21.) + .72*u*roll;
      float cell = .5+.5*cos(wave);
      float radius = (.092 + .032*cell + .02*u)*(1.-.62*u*u);
      float radial = r/radius;
      float field = radial - (.08+.56*u)*grain - .17*u*roll;
      float fade = 1.-smoothstep(.33,1.,u-.24*grain);
      float sheet = 1.-smoothstep(.62,1.06,field);
      float shock = 1.-smoothstep(.08,.63,field+1.45*cell);
      float core = (1.-smoothstep(.08,.93,field))*(1.-smoothstep(.02,.51,p.z));
      float rim = exp(-68.*(field-.86)*(field-.86));
      float ripple = noiseAt(vec2(90.*axis.x+24.*axis.y,travel*3.6));
      float streak = smoothstep(.06,.49,ripple)*sheet;
      vec3 light = vec3(.014,.073,.46)*sheet + vec3(.065,.14,.85)*rim;
      light += vec3(.009,.32,.79)*streak;
      light += vec3(.54,1.67,2.13)*shock + vec3(1.98,2.9,3.38)*core;
      light += vec3(.003,.016,.09)*exp(-64.*r*r);
      color += light*fade*(.94 + .7*grain);
      #else
      vec2 flow = vec2(seed + p.x*10. + p.y*6., p.z*10.-age*73.);
      float curl = noiseAt(flow);
      float grain = noiseAt(flow*vec2(4.6,2.3) + vec2(2.,age*27.));
      vec2 center = u*vec2(drift + .085*curl, .042*u + .058*grain);
      float r = length(p.xy-center);
      float radius = (.041 + .041*smoothstep(0.,.18,p.z))*(1.-.76*u*u);
      float heat = 1.-r/radius + (.25+u)*(.88*curl + 1.06*grain) - .42*u;
      float hot = smoothstep(.25,.91,heat);
      float edge = smoothstep(-.27,.4,heat);
      float tip = 1.-smoothstep(.68,1.,u);
      vec3 flame = mix(vec3(.12,.25,1.),vec3(1.,.27,.04),smoothstep(.06,.34,u));
      flame += hot*vec3(.48,.7,.5);
      color += flame*edge*tip + vec3(.12,.036,.012)*exp(-90.*r*r)*(1.-u);
      #endif
    }
    #ifdef TURBINE
    // Soft saturation preserves the blue rim from the chase view, where
    // the line of sight can pass through several pressure cells at once.
    gl_FragColor = vec4(1.-exp(-color*stride*6.5*energy),1.);
    #else
    gl_FragColor = vec4(color*stride*(5.+6.7*energy)*smoothstep(0.,.24,energy), 1.);
    #endif
  }
`

// A pair of soft pools under the bumper, with longer highlights on wet tar.
const spillVertex = `
  varying vec2 offset;
  void main(){
    offset = position.xz;
    gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  }
`
const spillFragment = `
  varying vec2 offset;
  uniform float energy, wet, age;
  void main(){
    vec2 p = offset*vec2(3.4,2.55);
    float spill = exp(-dot(p,p))*.12;
    vec2 reflection = vec2(p.x*1.9, (p.y-1.05)*.84);
    spill += wet*.22*exp(-dot(reflection,reflection));
    #ifdef TURBINE
    vec2 footprint = (offset-vec2(0.,.44))*vec2(2.75,1.45);
    float pool = exp(-dot(footprint,footprint))*(.32+.027*sin(45.*age));
    gl_FragColor = vec4(vec3(.06,.39,1.)*energy*(pool+2.5*spill),1.);
    #else
    gl_FragColor = vec4(vec3(1.,.36,.085)*energy*spill,1.);
    #endif
  }
`

export function exhaustEffects(chassis, root, outlets, turbine = false) {
  const tips = new T.Float32BufferAttribute(outlets.flat(), 3)
  const pixels = new Uint8Array(128*128)
  for(let i=0; i<pixels.length; i++) pixels[i] = Math.random()*256
  const noise = new T.DataTexture(pixels,128,128,T.RedFormat)
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.minFilter = noise.magFilter = T.LinearFilter
  noise.needsUpdate = true
  const uniforms = {
    noiseMap:{value:noise}, shot:{value:0}, energy:{value:0},
    age:{value:0}, velocity:{value:0}, drift:{value:0}, wet:{value:0}
  }
  function batch(parent, geometry, vertexShader, fragmentShader) {
    const material = new T.ShaderMaterial({
      vertexShader, fragmentShader, uniforms, transparent:true,
      defines:turbine?{TURBINE:1}:{},
      blending:T.AdditiveBlending, depthWrite:false
    })
    const mesh = new T.InstancedMesh(geometry,material,tips.count)
    mesh.renderOrder = 4
    mesh.visible = false
    parent.add(mesh)
    return mesh
  }
  const jets = batch(chassis,new T.BoxGeometry(.44,.44,1),jetVertex,jetFragment)
  const spill = batch(root,new T.PlaneGeometry(1.6,2.6).rotateX(-Math.PI/2),spillVertex,spillFragment)
  const matrix = new T.Matrix4()
  function align() {
    for(let i=0; i<tips.count; i++) {
      const x=tips.getX(i), y=tips.getY(i), z=tips.getZ(i)
      jets.setMatrixAt(i,matrix.makeTranslation(x,y,z+.008))
      // The model faces +Z before its half-turn in the vehicle root.
      spill.setMatrixAt(i,matrix.makeTranslation(-x,.022,-z+.26))
    }
    jets.instanceMatrix.needsUpdate = spill.instanceMatrix.needsUpdate = true
    jets.computeBoundingSphere()
    spill.computeBoundingSphere()
  }
  function visible(active) { jets.visible = spill.visible = active }
  align()
  return {
    tips, align,
    // The rear camera hides the body to avoid reflecting the mirrors
    // into themselves. Borrow just the live jet for that render pass.
    rear(scene,active){
      if(!turbine)return
      if(active){
        scene.attach(jets)
        scene.attach(spill)
      }else{
        chassis.attach(jets)
        root.attach(spill)
      }
      visible(active)
    },
    prepare(){ visible(true) },
    reset(){ align(); visible(false) },
    update(fire,car,cockpit) {
      // The central nozzle is dedicated to the turbine.
      if(turbine){
        if(!car.rocketBurn)return visible(false)
        visible(!cockpit)
        uniforms.age.value=car.rocketDuration-car.rocketBurn
        const rise=T.MathUtils.smoothstep(uniforms.age.value,0,.115)
        uniforms.energy.value=rise*T.MathUtils.smoothstep(car.rocketBurn,0,car.spec.rocket.fade)
        uniforms.velocity.value=T.MathUtils.clamp(car.speed/112,0,1)
        uniforms.drift.value=T.MathUtils.clamp(car.driftAngle*.16,-.07,.07)
        uniforms.wet.value=car.wetness
        return
      }
      const phase = fire.age / (.07 + .09*fire.power)
      visible(!cockpit && phase < 1 && fire.power > 0)
      if(!jets.visible) return
      uniforms.age.value = fire.age
      uniforms.shot.value = fire.sequence
      uniforms.energy.value = fire.power * (.63+.37*T.MathUtils.smoothstep(phase,0,.16))
        * (1-T.MathUtils.smoothstep(phase,.2,1))
      uniforms.drift.value = T.MathUtils.clamp(car.driftAngle*.16,-.07,.07)
      uniforms.wet.value = car.wetness
    }
  }
}
