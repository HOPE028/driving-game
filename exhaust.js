import * as T from 'three'
import { jetFlutter } from './afterfire.js'

// Integrate light through a small volume at each pipe. Work in metres in
// the chassis frame, with positive travel pointing out of the exhaust.
const jetVertex = `
  varying vec3 start, ray;
  varying float seed, reach;
  uniform float energy, shot, age, jetLength;
  void main() {
    vec3 tip = instanceMatrix[3].xyz;
    seed = float(gl_InstanceID) * 13.61 + shot * 5.37;
    #ifdef TURBINE
    reach = jetLength;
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
  uniform float age, energy, drift, velocity, flare, extent;
  uniform sampler2D noiseMap;
  float noiseAt(vec2 uv) { return texture2D(noiseMap,uv/128.).r - .5; }
  void main() {
    // The front faces of the instanced boxes give the ray entry point.
    vec3 dir = normalize(ray);
    vec3 farEdge = mix(vec3(-extent,-extent,0.),vec3(extent,extent,reach),step(vec3(0.),dir));
    vec3 d = abs(farEdge-start)/max(abs(dir),vec3(.00001));
    float stride = min(d.x,min(d.y,d.z))/14.;
    vec3 color = vec3(0.);
    for(int i=0; i<14; i++){
      vec3 p = start + (float(i)+.5)*stride*dir;
      float u = p.z/reach;
      #ifdef TURBINE
      // Roll the outside of the burn into the wake while the hot centre
      // stays pinned to the nozzle. Two cross flows tear off separate tongues.
      float travel = p.z - age*(3.6+1.8*velocity);
      float open = smoothstep(0.,.35,p.z);
      vec2 eddy = texture2D(noiseMap,vec2(travel*2.7,age*3.)/128.).rg - .5;
      vec2 axis = p.xy - vec2(drift,.095)*u*u - eddy*(.055*open+.19*u*u);
      vec2 flow = axis*mat2(21.,-14.,13.,24.) + eddy*1.5;
      float gust = noiseAt(vec2(flow.x,travel*3.6+flow.y*.19));
      float curl = noiseAt(vec2(flow.y+gust*2.,travel*4.8-flow.x*.14));
      float grain = noiseAt(vec2(flow.x*2.7+curl*3.,travel*9.+flow.y));
      float tear = gust + .8*curl + .45*grain;
      float radius = .096 + open*(.074+.055*flare+.06*eddy.x) - .089*u*u;
      float r = length(axis);
      float field = r/radius - (.08+open*.63+u*.62)*tear;
      float fade = (1.-smoothstep(.32,1.02,u-.34*tear))*(1.-smoothstep(.86,1.,u));
      fade *= 1.-smoothstep(.25,.35,max(abs(p.x),abs(p.y)));
      float flame = 1.-smoothstep(.49,1.04,field);
      float core = (1.-smoothstep(.09,.94,field))*(1.-smoothstep(.07,.57,p.z));
      float lick = smoothstep(.13,.62,tear)*flame*open;
      vec3 light = vec3(.007,.081,.89)*flame + vec3(.003,.013,.07)*exp(-43.*r*r);
      light += vec3(.11,.74,1.38)*lick + vec3(2.38,3.01,3.43)*core;
      color += light*fade*(.96 + .83*tear);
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
    // Keep a blue rim even when looking straight through the core.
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
  uniform float energy, wet, flare;
  void main(){
    vec2 p = offset*vec2(3.4,2.55);
    float spill = exp(-dot(p,p))*.12;
    vec2 reflection = vec2(p.x*1.9, (p.y-1.05)*.84);
    spill += wet*.22*exp(-dot(reflection,reflection));
    #ifdef TURBINE
    vec2 footprint = (offset-vec2(0.,.44+.22*flare))*vec2(2.25,1.45);
    float pool = exp(-dot(footprint,footprint))*(.37+.32*flare);
    gl_FragColor = vec4(vec3(.06,.39,1.)*energy*(pool+2.5*spill),1.);
    #else
    gl_FragColor = vec4(vec3(1.,.36,.085)*energy*spill,1.);
    #endif
  }
`

export function exhaustEffects(chassis, root, outlets, turbine = false) {
  const tips = new T.Float32BufferAttribute(outlets.flat(), 3)
  const pixels = new Uint8Array(128*128*(turbine?2:1))
  for(let i=0; i<pixels.length; i++) pixels[i] = Math.random()*256
  const noise = new T.DataTexture(pixels,128,128,turbine?T.RGFormat:T.RedFormat)
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.minFilter = noise.magFilter = T.LinearFilter
  noise.needsUpdate = true
  const uniforms = {
    noiseMap:{value:noise}, shot:{value:0}, energy:{value:0},
    age:{value:0}, velocity:{value:0}, drift:{value:0}, wet:{value:0},
    flare:{value:0}, jetLength:{value:.05}, extent:{value:turbine ? .36 : .22}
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
  const width = 2 * uniforms.extent.value
  const jets = batch(chassis,new T.BoxGeometry(width,width,1),jetVertex,jetFragment)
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
  let projected=false
  function visible(active) {
    jets.visible = active
    spill.visible = active&&!projected
  }
  align()
  return {
    tips, align,
    // A street with its own lighting shader takes the nozzle and plume
    // in chassis coordinates. Keep the fallback off in the mirror too.
    projectJet(origin,axis){
      projected=true
      spill.visible=false
      origin.set(tips.getX(0),tips.getY(0),tips.getZ(0)+.008,uniforms.energy.value)
      axis.set(uniforms.drift.value,.095,-uniforms.jetLength.value)
    },
    // The rear camera hides the body to avoid reflecting the mirrors
    // into themselves. Borrow just the live jet for that render pass.
    rear(scene,active){
      if(!turbine)return
      if(active){
        scene.attach(jets)
        if(!projected)scene.attach(spill)
      }else{
        chassis.attach(jets)
        if(!projected)root.attach(spill)
      }
      visible(active)
    },
    prepare(){ visible(true) },
    reset(){ align(); visible(false) },
    update(fire,car,cockpit) {
      // The central nozzle is dedicated to the turbine.
      if(turbine){
        projected=false
        if(!car.rocketBurn)return visible(false)
        visible(!cockpit)
        const age=uniforms.age.value=car.spec.rocket.seconds-car.rocketBurn
        uniforms.flare.value=jetFlutter(age)+.55*Math.exp(-age*10)
        const rise=T.MathUtils.smoothstep(age,0,.115)
        uniforms.energy.value=rise*T.MathUtils.smoothstep(car.rocketBurn,0,car.spec.rocket.fade)
        uniforms.velocity.value=T.MathUtils.clamp(car.speed*3.6/car.spec.rocket.limitKph,0,1)
        const scale=1.36+.58*uniforms.velocity.value+.56*uniforms.flare.value
        uniforms.jetLength.value=scale*Math.max(.025,uniforms.energy.value)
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
