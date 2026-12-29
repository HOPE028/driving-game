import {Matrix4, Quaternion, Vector3, Vector4} from './vendor/three.core.min.js'

// One exposure history per presentation path. Secondary cameras never
// contribute. Using the ride object as the continuity key also catches
// resets and seeks, even if they end a few centimetres from the old pose.
export function shutter() {
  const lastClip = new Matrix4()
  const position = new Vector3()
  const rotation = new Quaternion()
  const hubView = new Matrix4()
  const lastSpin = new Float64Array(4)
  const hubs = Array.from(lastSpin, () => new Vector4(0, 0, 0, 0))
  const axles = Array.from(lastSpin, () => new Vector4(0, 0, 0, 0))
  let ride, lensCamera, fov, aspect
  const uniforms = {
    toPrevious: {value: new Matrix4()},
    toVehicle: {value: new Matrix4()},
    vehicleExtent: {value: new Vector3()},
    hubs: {value: hubs}, axles: {value: axles},
    exposure: {value: new Vector4()}
  }
  function reset() {
    ride = lensCamera = null
    uniforms.exposure.value.set(0, 0, 0, 0)
  }
  function update(camera, frame, level = 0) {
    if (!frame?.enabled || !frame.ride || !frame.root) return reset()
    const {dt, car, root, strong} = frame
    if (frame.lightweight) level = Math.max(2, level)
    const {spec, speed} = car
    const continuous = ride === frame.ride && lensCamera === camera &&
      dt > 0 && dt < .1 && Math.abs(fov - camera.fov) < 3 &&
      Math.abs(aspect - camera.aspect) < .001 &&
      rotation.angleTo(camera.quaternion) < .19 &&
      position.distanceToSquared(camera.position) < (1 + dt * (speed + 12)) ** 2

    // Matrices are multiplied in double precision before uploading, so a
    // subpixel pan still works several kilometres from the scene origin.
    camera.updateMatrixWorld()
    uniforms.toPrevious.value.multiplyMatrices(lastClip, camera.matrixWorld)
    root.updateWorldMatrix(true, false)
    uniforms.toVehicle.value.copy(root.matrixWorld).invert().multiply(camera.matrixWorld)
    uniforms.vehicleExtent.value.set(spec.width * .5 + .13, spec.height * .5 + .11, spec.length * .5 + .13)
    // A longer night exposure makes passing lamps register on city
    // streets. Ease in after crawling and shorten it on the expressway.
    const moving = Math.max(0, Math.min(1, (speed - 3) / (frame.gotham ? 8 : 12)))
    const city = frame.gotham ? Math.max(0, Math.min(1, (31-speed)/18)) : 0
    const seconds = strong ? 1/(88-11*city) : 1/(160-35*city)
    const fade = frame.gotham ? moving*moving*(3-2*moving) : moving
    const fraction = continuous ? Math.min(1, seconds / dt) * fade : 0
    // Sample the actual spinning groups so steering, suspension travel,
    // separate front and rear wheel speeds and locked brakes all agree.
    for (let i = 0; i < 4; i++) {
      const wheel = frame.wheels?.[i]
      axles[i].w = 0
      if (!wheel) continue
      const angle = wheel.rim.rotation.x
      const turn = Math.min(.72, Math.abs(angle - lastSpin[i]) * fraction)
      lastSpin[i] = angle
      if (!wheel.hub.visible || !(turn >= .001) || level >= 2) continue
      wheel.hub.updateWorldMatrix(true, false)
      const m = hubView.multiplyMatrices(camera.matrixWorldInverse, wheel.hub.matrixWorld).elements
      const radius = i < 2 ? spec.frontWheelRadius ?? spec.wheelRadius : spec.wheelRadius
      const length = Math.hypot(m[0], m[1], m[2])
      if (!(radius > 0 && length > 0)) continue
      hubs[i].set(m[12], m[13], m[14], radius)
      axles[i].set(m[0]/length, m[1]/length, m[2]/length, turn)
    }
    // Clamp travel as a fraction of frame height, independent of DPR.
    // In Gotham's Recovery tier, keep a single depth-tested pair. Limit
    // its spread so high-contrast stripes still read as one moving line.
    const recovery = frame.gotham && level >= 4
    const pairs = recovery ? 1 : level >= 2 ? 2 : strong ? 5 : 3
    const limit = recovery ? (strong ? .011 : .0085) : strong ? .025 : .015
    uniforms.exposure.value.set(fraction, limit, pairs, spec.height * .5)
    lastClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    position.copy(camera.position)
    rotation.copy(camera.quaternion)
    ride = frame.ride
    lensCamera = camera
    fov = camera.fov
    aspect = camera.aspect
  }
  return {uniforms, update, reset}
}

// All the following passes use the main camera's resolved depth. No second
// draw of the crowd, foliage, car or track. The camera axes are reconstructed
// from its current projection, including the cockpit and the replay lenses.
export const frameVertex = `
  varying vec2 screenUV;
  void main(){
    screenUV=position.xy*.5+.5;
    gl_Position=vec4(position.xy,0.,1.);
  }
`
export const frameSampling = `
  varying vec2 screenUV;
  uniform sampler2D still,depthMap;
  uniform vec2 pixel;
  uniform vec4 lens;
  float metres(vec2 uv){
    return lens.w/(texture2D(depthMap,uv).r*2.-1.+lens.z);
  }
  vec3 eyePoint(vec2 uv,float z){
    return vec3((uv*2.-1.)*lens.xy,-1.)*z;
  }
  float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
`

// Reproject the visible surface into the previous camera. Gather from
// this frame only, in linear light, so disocclusion never leaves a ghost.
// The fitted local-space volume keeps the player's body and instruments
// sharp as the chase arm swings or the suspension compresses.
export const motionBlur = `
  uniform mat4 toPrevious, toVehicle;
  uniform vec3 vehicleExtent;
  uniform vec4 exposure;
  uniform vec4 hubs[4], axles[4];
  // Project tangential velocity only inside the rim. Roll off before
  // the tyre shoulder, and leave the door and wheel arch untouched.
  vec2 wheelTravel(vec3 p, float z) {
    for (int i = 0; i < 4; ++i) {
      if (axles[i].w == 0.) continue;
      vec3 axis = axles[i].xyz;
      vec3 arm = p - hubs[i].xyz;
      float offset = dot(arm, axis);
      vec3 spoke = arm - axis * offset;
      float radius = hubs[i].w;
      float mask = 1. - smoothstep(.7, .9, length(spoke) / radius);
      mask *= 1. - smoothstep(.4, .61, abs(offset) / radius);
      if (mask == 0.) continue;
      mask *= smoothstep(.15,.42,abs(dot(axis,normalize(p))));
      vec3 v = cross(axis, spoke) * (axles[i].w * mask);
      return (v.xy * (.5 / lens.xy) + v.z * (screenUV-.5)) / z;
    }
    return vec2(0.);
  }
  vec3 exposeFrame(vec3 base, float z, out float blend) {
    blend = 0.;
    if (exposure.x <= 0.) return base;
    vec3 p = eyePoint(screenUV, z);
    vec3 local = (toVehicle * vec4(p,1.)).xyz;
    // The road and its shadow move beneath the rear overhang.
    float ground = 1. - smoothstep(.012, .073, local.y);
    local.y -= exposure.w;
    vec3 edge = abs(local) - vehicleExtent;
    float outside = smoothstep(0., .16, max(edge.x,max(edge.y,edge.z)));
    outside = max(outside, ground);
    vec2 delta;
    if (outside == 0.) {
      delta = wheelTravel(p, z);
    } else {
      vec4 clip = toPrevious * vec4(p,1.);
      if (clip.w < .01) return base;
      delta = (clip.xy * (.5/clip.w) + .5 - screenUV) * (exposure.x * outside);
    }
    float travel = length(delta / pixel);
    blend = smoothstep(.65, 2.6, travel);
    if (blend == 0.) return base;
    delta *= min(1., exposure.y / (pixel.y * travel));
    vec3 sum = base;
    float weight = 1.;
    // Filter on a short, centred segment. Depth rejection stops a nearby
    // barrier bleeding through the windscreen or across the horizon.
    for (int i = 1; i <= 5; ++i) {
      if (float(i) > exposure.z) break;
      float t = float(i) / (exposure.z + .5);
      vec2 offset = delta * (.5 * t);
      for (int j = 0; j < 2; ++j) {
        vec2 uv = screenUV + (j == 0 ? offset : -offset);
        float mismatch = abs(metres(uv) - z) / max(z,.1);
        float w = (1. - .47*t*t) * (1. - smoothstep(.045,.16,mismatch));
        sum += texture2D(still, uv).rgb * w;
        weight += w;
      }
    }
    return mix(base, sum / weight, blend);
  }
`
