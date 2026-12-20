import * as T from 'three'

// Integrate light through a small volume at each pipe. Work in metres in
// the chassis frame, with positive travel pointing out of the exhaust.
const jetVertex = `
  varying vec3 start, ray;
  varying float seed, reach;
  uniform float energy, shot, age;
  void main() {
    vec3 tip = instanceMatrix[3].xyz;
    seed = float(gl_InstanceID) * 13.61 + shot * 5.37;
    float flicker = .81 + .16*sin(seed*2.58 + age*76.) + .09*cos(seed + age*133.);
    reach = (.105 + .73*energy)*flicker;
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
  uniform float age, energy, drift, rocket;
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
      vec2 flow = vec2(seed + p.x*10. + p.y*6., p.z*10.-age*73.);
      float curl = noiseAt(flow);
      float grain = noiseAt(flow*vec2(4.6,2.3) + vec2(2.,age*27.));
      vec2 center = u*vec2(drift + .085*curl, .042*u + .058*grain);
      float r = length(p.xy-center);
      float radius = (1.+rocket)*(.041 + .041*smoothstep(0.,.18,p.z))*(1.-.76*u*u);
      float heat = 1.-r/radius + (.25+u)*(.88*curl + 1.06*grain) - .42*u;
      float hot = smoothstep(.25,.91,heat);
      float edge = smoothstep(-.27,.4,heat);
      float tip = 1.-smoothstep(.68,1.,u);
      vec3 flame = mix(vec3(.12,.25,1.),vec3(1.,.27,.04),smoothstep(.06,.34,u));
      flame += hot*vec3(.48,.7,.5);
      vec3 glow = vec3(.12,.036,.012);
      if (rocket > .5) {
        // Cobalt plume, cyan shock cells and a white-hot throat.
        float cell = .55 + .45*cos(31.*u - .7*curl);
        flame = vec3(.004,.055,.64) + hot*vec3(.014,.30,.58)*cell;
        flame += vec3(.54,.75,1.)*hot*hot*(1.-smoothstep(.04,.42,u));
        glow = vec3(.001,.012,.10);
      }
      color += flame*edge*tip + glow*exp(-90.*r*r)*(1.-u);
    }
    gl_FragColor = vec4(color*stride*(5.+6.7*energy)*smoothstep(0.,.24,energy), 1.);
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
  uniform float energy, wet, rocket;
  void main(){
    vec2 p = offset*vec2(3.4,2.55);
    float spill = exp(-dot(p,p))*.12;
    vec2 reflection = vec2(p.x*1.9, (p.y-1.05)*.84);
    spill += wet*.22*exp(-dot(reflection,reflection));
    gl_FragColor = vec4(mix(vec3(1.,.36,.085),vec3(.04,.36,1.),rocket)*energy*spill,1.);
  }
`

export function exhaustEffects(chassis, root, outlets) {
  const tips = new T.Float32BufferAttribute(outlets.flat(), 3)
  const pixels = new Uint8Array(128*128)
  for(let i=0; i<pixels.length; i++) pixels[i] = Math.random()*256
  const noise = new T.DataTexture(pixels,128,128,T.RedFormat)
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.minFilter = noise.magFilter = T.LinearFilter
  noise.needsUpdate = true
  const uniforms = {
    noiseMap:{value:noise}, shot:{value:0}, energy:{value:0},
    age:{value:0}, rocket:{value:0}, drift:{value:0}, wet:{value:0}
  }
  function batch(parent, geometry, vertexShader, fragmentShader) {
    const material = new T.ShaderMaterial({
      vertexShader, fragmentShader, uniforms, transparent:true,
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
    prepare(){ visible(true) },
    reset(){ align(); visible(false) },
    update(fire,car,cockpit) {
      // The central nozzle is dedicated to the turbine.
      if(car.spec.rocket){
        if(!car.rocketBurn)return visible(false)
        uniforms.rocket.value=1
        visible(!cockpit)
        uniforms.age.value=car.spec.rocket.seconds-car.rocketBurn
        uniforms.energy.value=3.2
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
