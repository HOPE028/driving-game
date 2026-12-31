import { monza, bahrain } from './routes.js';
import { monaco, inTunnel } from './monaco.js';
import { eifel } from './eifel.js';
import { mesa, kelo } from './stages.js';
import { stageSurfaces } from './stage-surfaces.js';
import { drift } from './drift-layout.js';
import { city } from './city-layout.js';
import { gotham } from './gotham-layout.js';

// Tsukuba-inspired four-wheel course. Radii and arc distances based on the
// circuit's own corner table, with estimated intermediate straight lengths.
// https://www.tsukuba-circuit.jp/race/circuit-trial/pdf/4_rulebook2026.pdf#page=23
// https://www.tsukuba-circuit.jp/guide/course-spec.html
// [signed radius (right positive, zero = straight), distance] in metres.
// Small adjustments to the final arc and straights close the tangent loop.
const sections = [
  [0, 212], [55, 37.41], [35, 89.49],
  [0, 63], [-105, 44.90], [0, 50], [70, 37.87],
  [0, 47.81825460934], [-27, 92.60], [0, 140], [35, 49.18],
  [0, 99.45280421963], [-80, 73.72], [-170, 62.31],
  [0, 56.21659915002], [25, 78.10], [105, 40.32],
  [0, 437.75], [100, 165.07], [90, 97.792342021], [0, 70],
];

export const length = 2045;
// Lateral distances from the white line, shared by the mesh and tire contacts.
export const verge = { shoulder: .55, kerbStart: .03, kerbEnd: 1.1, drainEnd: 1.6, gravelStart: 2.1 };
// Metres beyond the white line and above the road. A beveled toe leads
// onto a flat crown, then a steeper face drops back to the drain.
const kerbProfile = [
  [verge.kerbStart, 0], [.14, .024], [.51, .068], [.88, .068], [verge.kerbEnd, 0],
];

// The renderer and wheel contacts share these vertices. The two ends of
// each run taper to road level over the first and last painted blocks.
function kerbStrips(centerline, kerb, side) {
  const n = centerline.length;
  const active = centerline.map(p => kerb(p.s, side));
  const rows = centerline.map((p, i) => {
    const before = active[(i+n-1)%n], after = active[i];
    if (!before && !after) return null;
    return kerbProfile.map(([edge, height]) => {
      const d = side * (p.halfWidth + edge);
      return [p.x + p.nx*d, before && after ? height : 0, p.z + p.nz*d];
    });
  });
  return active.map((on, i) => on ? {start: rows[i], end: rows[(i+1)%n]} : null);
}

// Interpolate in world XZ so the wheel follows the exact visible plane,
// including the diagonal of a tapered or curved block. A miss returns -1.
function triangleHeight(x, z, a, b, c) {
  const bx = b[0]-a[0], bz = b[2]-a[2], cx = c[0]-a[0], cz = c[2]-a[2];
  const dx = x-a[0], dz = z-a[2], det = bx*cz-bz*cx;
  const u = (dx*cz-dz*cx)/det, v = (bx*dz-bz*dx)/det;
  if (u < -1e-9 || v < -1e-9 || u+v > 1+1e-9) return -1;
  return Math.max(0, a[1] + u*(b[1]-a[1]) + v*(c[1]-a[1]));
}

function kerbHeight(x, z, {start, end}) {
  for (let i = 0; i < start.length-1; i++) {
    const first = triangleHeight(x, z, start[i], end[i], end[i+1]);
    if (first >= 0) return first;
    const second = triangleHeight(x, z, start[i], end[i+1], start[i+1]);
    if (second >= 0) return second;
  }
  return 0;
}

// Peak traction relative to dry pavement. Gravel is the loose sand trap.
export const runoffGrip = { grass: .42, gravel: .70 };
const mix = (a,b,t) => a + (b - a) * t;

// s, track half-width, left and right wall offsets. Provide extra runoff
// outside braking zones. The barrier meshes use the same values as collisions.
const dimensions = [
  [0,7.5,11,9.4], [125,7.5,11,9.4], [175,7.5,15,13],
  [212,7.5,18,15], [280,6.5,27,13], [340,6.5,21,14],
  [402,5,15,16], [467,5,13,14], [530,5.1,14,14],
  [570,6.5,15,19], [622,6.5,13,23], [681,6.5,13,16],
  [738,6.5,13,16], [813,6.5,20,13], [840,6.5,24,13],
  [902,6.5,15,15], [965,6.5,15,17], [1020,5.25,13,10], [1055,5,12,10],
  [1100,5,15,15], [1156,6.5,21,13], [1195,6.5,28,13],
  [1240,5,20,14], [1280,5,14,13], [1340,5,14,10], [1390,5,14,10], [1460,5,14,14], [1610,5,13,15],
  [1710,5.35,21,14], [1830,5.35,28,15], [1910,5.35,23,14],
  [1975,7.5,14,11], [2010,7.5,11,9.4], [length,7.5,11,9.4],
];

export function kerb(s, side) {
  return side === 1
    ? (s > 223 && s < 333) || (s > 493 && s < 545) || (s > 652 && s < 704)
      || (s > 816 && s < 873) || (s > 1028 && s < 1074)
      || (s > 1162 && s < 1238) || (s > 1752 && s < 1968)
    : (s > 317 && s < 379) || (s > 397 && s < 450) || (s > 575 && s < 673)
      || (s > 865 && s < 914) || (s > 961 && s < 1039) || (s > 1224 && s < 1309)
      || (s > 1937 && s < 2001);
}

export function gravel(s, side) {
  return side === 1
    ? (s > 549 && s < 682) || (s > 950 && s < 1040)
    : (s > 193 && s < 345) || (s > 789 && s < 860)
      || (s > 1141 && s < 1255) || (s > 1681 && s < 1955);
}

// End each run of segments at its exact tangent point. A circular chord
// misses the arc by about step²/(8*radius), so shorten the step in tight
// bends while sharing a fixed vertex budget across the entire lap.
function sampleGrid(sections, count, sample) {
  const weights = sections.map(([radius, span]) =>
    radius && Math.abs(radius) < 100 ? span * Math.sqrt(100 / Math.abs(radius)) : span
  );
  const total = weights.reduce((a, b) => a + b, 0);
  const points = [];
  let weight = 0, distance = 0;
  for (let i = 0; i < sections.length; i++) {
    weight += weights[i];
    const n = Math.round(count * weight / total) - points.length;
    const span = sections[i][1];
    for (let j = 0; j < n; j++) points.push(sample(distance + span * j / n));
    distance += span;
  }
  return points;
}

// The spatial lookup uses bit masks, so each track needs a power of two
// samples. The garage previews and tire contacts reuse the same arrays.
function createLayout({ id, length, sections, dimensions, kerb, gravel, braking, corners, elevation, jumps, surface: courseSurface }, count) {
  const soil = stageSurfaces[courseSurface];
  const ds = length / count;
  function wrap(s) {
    const distance = s - length * Math.floor(s / length);
    // A tiny negative distance can round to exactly one lap.
    return distance === length ? 0 : distance;
  }
  const maxBarrier = Math.max(...dimensions.map(([, , left, right]) => Math.max(left, right)));

  // Integrate each complete section once. Keep subtracting spans in the
  // original order so saved laps land at the same floating-point positions.
  function advance({x, z, angle, radius}, step) {
    if (!radius) {
      x += Math.sin(angle) * step;
      z -= Math.cos(angle) * step;
    } else {
      const next = angle + step / radius;
      x += radius * (Math.cos(angle) - Math.cos(next));
      z += radius * (Math.sin(angle) - Math.sin(next));
      angle = next;
    }
    return {x, z, angle};
  }
  const arcs = [];
  let start = {x:0, z:0, angle:0};
  for (const [radius, span] of sections) {
    const arc = {...start, radius, span};
    arcs.push(arc);
    start = advance(arc, span);
  }

  function sample(distance) {
    const s = wrap(distance);
    let remaining = s, i = 0;
    while (i < arcs.length - 1 && remaining > arcs[i].span) remaining -= arcs[i++].span;
    const {x, z, angle} = advance(arcs[i], Math.min(remaining, arcs[i].span));
    let j = 1;
    while (dimensions[j][0] <= s) j++;
    const a = dimensions[j-1], b = dimensions[j];
    let t = (s-a[0]) / (b[0]-a[0]);
    t = t*t*(3-2*t);
    const point = {
      s, x, z, yaw: -angle, nx: Math.cos(angle), nz: Math.sin(angle),
      halfWidth: mix(a[1], b[1], t), left: mix(a[2], b[2], t), right: mix(a[3], b[3], t)
    };
    if (elevation) Object.assign(point, elevation(s));
    return point;
  }

  // Keep the original grid and kerb boundaries for saved Tsukuba runs.
  const centerline = id === 'tsukuba'
    ? Array.from({length:count}, (_,i) => sample(ds*i))
    : sampleGrid(sections, count, sample);
  const leftKerb = kerbStrips(centerline, kerb, -1), rightKerb = kerbStrips(centerline, kerb, 1);
  const kerbStrip = (index, side) => (side < 0 ? leftKerb : rightKerb)[index];

  // Runoff widens and narrows, so the wall can be angled across the road.
  // Average adjacent segments at each vertex for continuous scrape contacts.
  function wallNormals(side) {
    const width = side > 0 ? 'right' : 'left';
    return centerline.map((_,i) => {
      const a = centerline[(i-1) & (count-1)], b = centerline[(i+1) & (count-1)];
      const dx = b.x-a.x + side*(b.nx*b[width]-a.nx*a[width]);
      const dz = b.z-a.z + side*(b.nz*b[width]-a.nz*a[width]);
      const scale = side/Math.hypot(dx,dz);
      return {nx: -dz*scale, nz: dx*scale};
    });
  }
  const leftWall = wallNormals(-1), rightWall = wallNormals(1);

  // Contact shadows need only the surface height within a few metres
  // of the car. Walk to the nearest cross-section without allocating a
  // complete tire-contact record for every vertex of the shadow.
  function heightNear(x, z, index) {
    for (let i=0; i<10; i++) {
      const a=centerline[index], b=centerline[(index+1)&(count-1)];
      if ((x-a.x)*a.nz < (z-a.z)*a.nx) index=(index-1)&(count-1);
      else if ((x-b.x)*b.nz > (z-b.z)*b.nx) index=(index+1)&(count-1);
      else {
        const side=(x-a.x)*a.nx+(z-a.z)*a.nz<0?-1:1;
        const strip=kerbStrip(index,side);
        return strip?kerbHeight(x,z,strip):0;
      }
    }
    return 0;
  }

  function locate(x, z, hint, stayLocal = false) {
    // Search locally at simulation frequency, globally on teleport or reset.
    // A chase camera can extend beyond a wall while still following this road.
    const local = Number.isInteger(hint) && hint >= 0 && hint < count;
    let nearest = Infinity, index = 0, fraction = 0;
    const radius = stayLocal ? 14 : 5;
    const first = local ? hint - radius : 0;
    const stop = local ? hint + radius + 1 : count;
    for (let i=first; i<stop; i++) {
      const n = i & (count-1);
      const a = centerline[n], b = centerline[(n+1) & (count-1)];
      const dx = x-a.x, dz = z-a.z, tx = b.x-a.x, tz = b.z-a.z;
      const t = Math.max(0, Math.min(1, (dx*tx + dz*tz) / (tx*tx + tz*tz)));
      const distSquared = (dx-t*tx)**2 + (dz-t*tz)**2;
      if (distSquared < nearest) {
        nearest = distSquared;
        index = n;
        fraction = t;
      }
    }
    if (local && !stayLocal && (nearest > maxBarrier*maxBarrier || index === (first & (count-1)) || index === ((stop-1) & (count-1)))) {
      return locate(x,z);
    }
    // Project onto the smooth interpolated track normal to avoid snapping
    // from segment to segment at the inside of a tight hairpin.
    const tangentOffset = p => (x-p.x)*p.nz - (z-p.z)*p.nx;
    if (tangentOffset(centerline[index]) < 0) index = (index-1) & (count-1);
    if (tangentOffset(centerline[(index+1) & (count-1)]) > 0) index = (index+1) & (count-1);
    const a = centerline[index], b = centerline[(index+1) & (count-1)];
    const start = tangentOffset(a), end = tangentOffset(b);
    if (start >= 0 && end <= 0 && start !== end) fraction = start / (start-end);
    const s = wrap(mix(a.s, b.s || length, fraction));
    const nx = mix(a.nx,b.nx,fraction), nz = mix(a.nz,b.nz,fraction);
    const lateral = ((x - mix(a.x,b.x,fraction))*nx + (z - mix(a.z,b.z,fraction))*nz);
    const side = lateral < 0 ? -1 : 1;
    const halfWidth = mix(a.halfWidth,b.halfWidth,fraction);
    const edge = Math.abs(lateral) - halfWidth;
    const barrier = side > 0 ? mix(a.right,b.right,fraction) : mix(a.left,b.left,fraction);
    // On reset the previous hint may refer to the opposite side of the
    // narrow infield. Reacquire globally if we are beyond this wall.
    if (local && !stayLocal && Math.abs(lateral) > barrier+.5) return locate(x,z);
    // Each painted block spans one mesh segment. Match the material at
    // its first vertex, including on the first and last stripe of a run.
    let grip = 1, surface = 'asphalt', height = 0;
    if (soil) {
      surface = courseSurface;
      grip = soil.grip;
    } else if (edge > 0) {
      const striped = kerbStrip(index,side);
      if (striped && edge >= verge.kerbStart && edge < verge.kerbEnd) {
        surface = 'kerb';
        grip = .86;
        height = kerbHeight(x, z, striped);
      } else if (id === 'monaco' || edge < (striped ? verge.drainEnd : verge.shoulder)) {
        grip = .94;
      } else if (id === 'bahrain' || (edge >= verge.gravelStart && gravel(a.s,side))) {
        surface = 'gravel';
        grip = runoffGrip.gravel;
      } else {
        surface = 'grass';
        grip = runoffGrip.grass;
      }
    }
    const wall = side > 0 ? rightWall : leftWall;
    const wa = wall[index], wb = wall[(index+1) & (count-1)];
    const wallNx = mix(wa.nx,wb.nx,fraction), wallNz = mix(wa.nz,wb.nz,fraction);
    const road = {s, lateral, halfWidth, barrier, grip, surface, height, nx, nz, index, wallNx, wallNz};
    if (soil) road.soil = soil;
    if (elevation) {
      // The same cross-sections as the rendered ribbon. Keep the suspension
      // and kerb profile in local metres, independent of world altitude.
      road.baseY = mix(a.baseY,b.baseY,fraction);
      // Evaluate the tangent at the actual station. A mesh segment can
      // straddle the apex of a short vertical curve.
      road.grade = elevation(s).grade;
      road.curvatureY = mix(a.curvatureY,b.curvatureY,fraction);
    }
    return road;
  }

  // Use the same segment for the visible barrier and the impact sound.
  function barrierMaterial(index, side) {
    const s = centerline[index].s;
    if (soil || (id === 'monaco' && inTunnel(s))) return 'concrete';
    if (id === 'drift') return s < 130 || s > length-130 ? 'concrete' : 'rail';
    if (s < 148 || s > length-47) return 'concrete';
    return id === 'tsukuba' && gravel(s, side) ? 'padding' : 'rail';
  }
  // The stages put their gate directly over the timing line.
  const gantry = soil ? 0 : id === 'monza' ? 54 : id === 'bahrain' ? 41 : 28;
  return { id, surface: courseSurface, length, centerline, sample, locate, heightNear, kerb, kerbStrip, gravel, verge, braking, corners, barrierMaterial, jumps, gantry };
}

const tsukuba = createLayout({
  id: 'tsukuba', length, sections, dimensions, kerb, gravel,
  braking: [[212,-1,150],[582,1,100],[815,-1,100],[1156,-1,100],[1712,-1,200]],
  corners: [[254,-1],[616,1],[837,-1],[993,1],[1169,-1],[1760,-1],[1830,-1],[1900,-1]],
}, 1024);

export const { sample, locate, centerline, barrierMaterial } = tsukuba;

const layouts = new Map([['tsukuba', tsukuba],['city',city],['gotham',gotham]]);
const courses = new Map([monza, bahrain, eifel, monaco, drift, mesa, kelo].map(course => [course.id, course]));
export function layoutFor(id = 'tsukuba') {
  if (!layouts.has(id)) {
    const config = courses.get(id);
    if (!config) return tsukuba;
    layouts.set(id, createLayout(config, id === 'eifel' ? 4096 : 2048));
  }
  return layouts.get(id);
}
