import {DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping} from './vendor/three.core.min.js'

// Bake a periodic height field shared by all landscapes. Uphill cells feed
// lower ones, so the same channels can collect water on asphalt, cut into
// sandstone and shelter dirt on a verge. No updates during a drive.
const size = 256
const mask = size - 1
const at = (x, y) => (y & mask) * size + (x & mask)
const smooth = t => t * t * (3 - 2 * t)
const byte = x => Math.max(0, Math.min(255, Math.round(x * 255)))

export function erosionPixels() {
  let seed = 9037
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const count = size * size
  const bed = new Float32Array(count)
  for (let period = 64, gain = .46; period >= 2; period /= 2, gain *= .56) {
    const lattice = new Float32Array(count)
    for (let y = 0; y < size; y += period)
      for (let x = 0; x < size; x += period) lattice[at(x, y)] = random() - .5
    for (let y = 0; y < size; y++) {
      const j = y - y % period
      const v = smooth((y - j) / period)
      for (let x = 0; x < size; x++) {
        const i = x - x % period
        const u = smooth((x - i) / period)
        const a = lattice[at(i, j)] * (1-u) + lattice[at(i+period, j)] * u
        const b = lattice[at(i, j+period)] * (1-u) + lattice[at(i+period, j+period)] * u
        bed[at(x, y)] += gain * (a * (1-v) + b * v)
      }
    }
  }

  // D8 drainage, with diagonals weighted by their length. Visit cells in
  // topological order without sorting, then carve and soften the banks.
  const outlet = new Int32Array(count).fill(-1)
  const incoming = new Uint8Array(count)
  const flow = new Float32Array(count).fill(1)
  const queue = new Uint32Array(count)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = at(x, y)
    let slope = 0
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const j = at(x+u, y+v)
      const fall = (bed[i] - bed[j]) * (u && v ? Math.SQRT1_2 : 1)
      if (fall > slope) {
        slope = fall
        outlet[i] = j
      }
    }
    if (outlet[i] >= 0) incoming[outlet[i]]++
  }
  let end = 0
  for (let i = 0; i < count; i++) if (!incoming[i]) queue[end++] = i
  for (let k = 0; k < end; k++) {
    const i = queue[k], j = outlet[i]
    if (j < 0) continue
    flow[j] += flow[i] * .96
    if (!--incoming[j]) queue[end++] = j
  }
  const channel = new Float32Array(count)
  for (let i = 0; i < count; i++) flow[i] = Math.min(1, Math.log2(flow[i]) / 6)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = at(x, y)
    const banks = flow[at(x-1,y)] + flow[at(x+1,y)] + flow[at(x,y-1)] + flow[at(x,y+1)]
    channel[i] = .52 * flow[i] + .12 * banks
    bed[i] -= .058 * channel[i]
  }
  const pixels = new Uint8Array(count * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = at(x, y)
    pixels[4*i] = byte(.5 + 9 * (bed[at(x-1,y)] - bed[at(x+1,y)]))
    pixels[4*i+1] = byte(.5 + 9 * (bed[at(x,y-1)] - bed[at(x,y+1)]))
    pixels[4*i+2] = byte(channel[i])
    pixels[4*i+3] = byte(.5 + 1.65 * bed[i])
  }
  return pixels
}

// Keep the read-only 256 KiB bake between track switches. Each track
// still owns its GPU texture and releases it when the scenery goes away.
let baked
export function erosionMap() {
  const map = new DataTexture(baked ??= erosionPixels(), size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// World-space projection keeps detail stable across changes of LOD. On
// vertical faces compress the horizontal scale to draw long gullies.
// Colour and normal come from the same filtered field at both scales.
const terrain = `
  {
    vec3 p = earthPoint;
    vec3 n = normalize(cross(dFdx(p),dFdy(p)));
    vec3 weights = n*n;
    weights *= weights;
    weights /= max(.001, dot(weights,vec3(1.)));
    vec4 top = texture2D(reliefField, p.xz*.031);
    vec2 sideScale = vec2(.061,.018);
    vec4 sideX = texture2D(reliefField, p.zy*sideScale);
    vec4 sideZ = texture2D(reliefField, p.xy*sideScale);
    vec4 bed = top*weights.y + sideX*weights.x + sideZ*weights.z;
    vec2 fineUV = mat2(.19,.13,-.13,.19)*(p.xz + p.y*vec2(.35,-.68));
    vec4 grains = texture2D(reliefField, fineUV + .063*bed.aa);
    vec3 slope = vec3(top.r-.5,0.,top.g-.5)*weights.y +
      vec3(0.,sideX.g-.5,sideX.r-.5)*weights.x +
      vec3(sideZ.r-.5,sideZ.g-.5,0.)*weights.z;
    vec3 normalRock = normalize(n + slope*reliefScale);
    float carve = bed.b + grains.b*.37;
    float cavity = 1. - (.23+.14*airLight.w)*carve;
    float tint = .95 + .41*(bed.a-.42) + .31*(grains.a-.42);
    float bevel = dot(normalRock-n,airLight.xyz);
    float shade = 1. + .94*bevel*(1.-.72*airLight.w);
    outgoingLight *= mix(1.,clamp(tint*cavity*shade,.48,1.55),reliefScale);
    outgoingLight *= mix(vec3(1.),vec3(.9,.96,1.),carve*reliefScale);
  }
`

export function weatherTerrain(meshes, field, loose) {
  const strengths = {grass:.55, grit:.7, rock:1, terrain:.92, hills:.65, sand:.7}
  if (loose) strengths.road = .42
  for (const [key, strength] of Object.entries(strengths)) {
    const material = meshes[key]?.material
    if (!material?.isMeshBasicMaterial || !material.fog) continue
    const base = material.onBeforeCompile
    const cache = material.customProgramCacheKey()
    material.customProgramCacheKey = () => cache + '-erosion'
    material.onBeforeCompile = (shader, renderer) => {
      base.call(material, shader, renderer)
      shader.uniforms.reliefField = field
      shader.uniforms.reliefScale = {value: strength}
      const position = 'varying vec3 earthPoint;\n'
      shader.vertexShader = position + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nearthPoint=position;')
      shader.fragmentShader = position + 'uniform sampler2D reliefField; uniform float reliefScale;\n' +
        shader.fragmentShader.replace('#include <opaque_fragment>', terrain + '\n#include <opaque_fragment>')
    }
  }
}
