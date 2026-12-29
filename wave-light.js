import {PlaneGeometry} from './vendor/three.core.min.js'
import {microfacet} from './surface-light.js'

// Concentrate vertices around the camera. Waves taper to the undisturbed
// sea level before the grid opens up toward the far clipping plane.
export function harbourGrid(detailed) {
  const n = detailed ? 128 : 80
  const grid = new PlaneGeometry(2, 2, n, n)
  const position = grid.attributes.position
  const stretch = t => t * (49 + 2050 * t**6)
  for (let i = 0; i < position.count; i++) {
    position.setXY(i, stretch(position.getX(i)), stretch(position.getY(i)))
  }
  return grid
}

// Trochoidal swell with deep-water dispersion. Horizontal compression
// steepens the crest and widens the trough. Differentiate both horizontal
// and vertical displacement to keep highlights on the moving surface.
export const harbourVertex = `
  uniform float time,rain;
  varying vec3 world, swellNormal;
  varying float waveHeight;
  void train(vec2 p, vec2 dir, float k, float amplitude, float offset,
             inout vec3 point, inout vec3 dx, inout vec3 dz) {
    float phase = dot(p,dir)*k - time*sqrt(9.81*k) + offset;
    float s = sin(phase), c = cos(phase);
    point += amplitude * vec3(dir.x*c,s,dir.y*c);
    vec3 derivative = amplitude*k * vec3(-dir.x*s,c,-dir.y*s);
    dx += dir.x*derivative;
    dz += dir.y*derivative;
  }
  void main() {
    vec2 p = cameraPosition.xz + position.xy*vec2(1.,-1.);
    vec3 dx = vec3(1.,0.,0.), dz = vec3(0.,0.,1.);
    float distanceOut = length(position.xy);
    float wind = (1.+.52*rain)*(1.-smoothstep(30.,66.,distanceOut));
    vec3 lift = vec3(0.);
    train(p,vec2(.8,.6),.52,.089*wind,0.,lift,dx,dz);
    train(p,vec2(-.28,.96),.83,.047*wind,1.91,lift,dx,dz);
    train(p,vec2(.96,-.28),1.27,.024*wind,4.62,lift,dx,dz);
    swellNormal = cross(dz,dx);
    waveHeight = lift.y;
    world = vec3(p.x,modelMatrix[3].y,p.y) + lift;
    gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
  }
`

export const waterLight = microfacet + `
  // Four crossing bands of wind chop. Filter each band's slope by its
  // projected wavelength. Unresolved energy broadens the specular lobe.
  vec2 windSlope(vec2 p, float time, float wet, float footprint) {
    if (footprint >= 4.) return vec2(0.);
    vec4 k = vec4(2.37,4.63,8.29,16.31);
    vec4 weight = 1. - smoothstep(vec4(.7),vec4(3.12),footprint*k);
    vec4 along = p.x*vec4(.8,-.6,.28,.96) + p.y*vec4(.6,.8,.96,-.28);
    vec2 drift = sin(p*vec2(.31,.52) + p.yx*vec2(.18,-.21) - time*vec2(.63,.74));
    vec4 phase = k*along - sqrt(9.81*k)*time + drift.xyyx*vec4(.73,1.34,1.93,2.75);
    vec4 slope = cos(phase) * weight * vec4(.037,.031,.021,.014);
    vec2 fine = vec2(dot(slope,vec4(.8,-.6,.28,.96)),dot(slope,vec4(.6,.8,.96,-.28)));
    vec2 longWaves = cos(vec2(dot(p,vec2(.49,.32)),dot(p,vec2(.67,-.73))) -
                         vec2(2.397,3.117)*time + .77*drift);
    vec2 broad = mat2(.022,.014,.014,-.015) * longWaves;
    return -(fine + broad * (1.-smoothstep(1.,4.,footprint))) * (1.+.69*wet);
  }
  float seaGloss(vec3 n, vec3 eye, vec3 light, float wet, float footprint) {
    float roughness = .19 + .14*wet + .16*smoothstep(.02,1.4,footprint);
    float energy = directGloss(n,eye,light,roughness,.0204);
    return 4.5*(1.-exp(-energy*.83))*(1.-.95*wet);
  }
  vec3 waterBody(vec3 tint, float path, float crest) {
    // Red is absorbed first. Remaining light is scattered by sediment
    // and transmitted through the thinner, raised part of the wave.
    vec3 transport = exp(-vec3(.59,.18,.105)*max(.0,path));
    return tint*(.31+.85*transport) + vec3(.009,.073,.057)*crest;
  }
`

// A storm on still water needs local impacts even under the bridge's
// wind shelter. Each cell holds a short, outward-travelling pair of ripples.
export const rainRings = `
  vec2 rainSlope(vec2 p, float time, float footprint) {
    if (footprint >= .039) return vec2(0.);
    vec2 q = p*1.47;
    vec3 seed = fract(floor(q).xyx*vec3(.1031,.11369,.13787));
    seed += dot(seed,seed.zyx+19.19);
    seed = fract((seed.xxy+seed.yzz)*seed.zyx);
    vec2 delta = fract(q) - (.33+.34*seed.xy);
    float radius = length(delta);
    float age = fract(time*(1.64+seed.y)+seed.z);
    float ring = radius - .31*age;
    float fade = (1.-smoothstep(.007,.039,footprint))*(1.-age);
    float slope = sin(117.*ring)*exp(-340.*ring*ring);
    return delta/max(.026,radius)*slope*.11*fade;
  }
`
