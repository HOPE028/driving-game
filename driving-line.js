import * as T from './vendor/three.core.min.js'
import {planLine, projectedSpeed, urgency} from './driving-line-plan.js'
import {replacePrefix} from './buffer-updates.js'

// One strip for the road ahead. Reuse the same buffers across lap boundaries,
// resets and camera changes. Only the upcoming section is sent to the GPU.
const rows = 224
const halfWidth = .58

function ribbon() {
  const geometry = new T.BufferGeometry(), indices = []
  for (let i=0; i<2*(rows-1); i+=2) indices.push(i,i+1,i+2, i+2,i+1,i+3)
  geometry.setIndex(indices)
  for (const [name, size] of [['position',3],['guidance',4]]) {
    geometry.setAttribute(name, new T.BufferAttribute(new Float32Array(rows*2*size),size).setUsage(T.DynamicDrawUsage))
  }
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-3,
    vertexShader:`
      attribute vec4 guidance;
      varying vec4 cue;
      void main(){
        cue = guidance;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader:`
      varying vec4 cue;
      void main(){
        // Screen colors for the live view. Flatten the arrow into a braking
        // bar and filter out subpixel repeats near the horizon.
        float x = abs(cue.x), demand = cue.z;
        vec3 ink = mix(vec3(.04,1.,.49), vec3(1.,.91,.12), smoothstep(.0,.40,demand));
        ink = mix(ink, vec3(1.,.47,.055), smoothstep(.40,.68,demand));
        ink = mix(ink, vec3(1.,.08,.16), smoothstep(.68,1.,demand));
        float phase = cue.y + x*.26*(1.-smoothstep(.5,.95,demand));
        float aa = clamp(fwidth(phase)*.5, .001, .21);
        float arrow = 1.-smoothstep(.22-aa,.22+aa,abs(fract(phase)-.5));
        arrow = mix(arrow, .5, smoothstep(.2,.65,fwidth(phase)));
        float edge = smoothstep(.82,.98,x);
        vec3 color = mix(ink, vec3(.04,.075,.09), edge);
        gl_FragColor = vec4(color, mix(.29,.94,arrow)*cue.w);
      }`
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Suggested driving line'
  mesh.renderOrder = 2
  mesh.frustumCulled = mesh.visible = false
  return mesh
}

export class DrivingLine {
  constructor({world, car, trial}) {
    this.track = world.track
    this.spec = car.spec
    this.wetness = car.wetness
    this.plan = trial?.practice?.lesson.plan ?? planLine(world.track, car.spec, car.wetness)
    this.mesh = ribbon()
    world.scene.add(this.mesh)
  }

  matches({world, car}) {
    return this.track===world.track && this.spec===car.spec && this.wetness===car.wetness
  }

  update({car, road, track, wrong, raceFinished}, economy) {
    const {mesh, plan} = this
    const facing = road.nx*Math.cos(car.yaw)-road.nz*Math.sin(car.yaw)
    mesh.visible = !wrong && !raceFinished && car.gear>0 && facing>0 &&
      car.forwardSpeed>=-1 && Math.abs(road.lateral)<=(road.soil ? road.barrier : road.halfWidth)
    if (!mesh.visible) return
    const {position, guidance} = mesh.geometry.attributes
    // Several frames typically share the same starting cross-section.
    // The colors move with the car, but those road vertices stay fixed.
    const ready = this.startIndex===road.index ? this.filledRows : 0
    const reach = Math.min(economy ? 130 : 195, 85+2*car.speed)
    const repeats = Math.round(track.length/5)
    let i = road.index, speed = car.speed, count = 0
    let s = track.centerline[i].s
    if (s>road.s) s -= track.length
    while (count < rows) {
      const p = plan.path[i], r = track.centerline[i]
      const distance = s-road.s, demand = urgency(p, speed)
      // Match each cross-section of the road including its height and width.
      const fade = T.MathUtils.smoothstep(distance, 0, 4)*(1-T.MathUtils.smoothstep(distance, reach*.72, reach))
      for (let side=-1; side<=1; side+=2) {
        const k = count*2+(side+1)/2
        if (count>=ready) position.setXYZ(k, p.x+side*halfWidth*r.nx, (r.baseY??0)+.022, p.z+side*halfWidth*r.nz)
        guidance.setXYZW(k, side, s*repeats/track.length, demand, fade)
      }
      count++
      if (distance >= reach) break
      i = (i+1)%plan.path.length
      const span = (track.centerline[i].s || track.length)-r.s
      const remaining = 1+Math.min(0,distance)/span
      speed = projectedSpeed(plan, p, plan.path[i], speed, p.distance*remaining)
      s += span
    }
    if (count>ready) {
      replacePrefix(position, count*2)
      this.startIndex = road.index
      this.filledRows = count
    }
    replacePrefix(guidance, count*2)
    mesh.geometry.setDrawRange(0, (count-1)*6)
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
