// Kirisame Hills. Each [radius, exit heading clockwise in degrees] defines
// a bend, with short straight links in metres for changing drift direction.
// The last two radii and run home close the 3,333 m loop tangent to the pad.
const plan = [
  160, [65,72],24,[71,-20],24,[59,125],24,[85,52],
  26,[92,183],30,[53,35],22,[68,127],
  26,[96,205],26,[60,292],20,[82,236],21,[54,300],
  33,[54,131],28,[69,215],24,[68,108],
  22,[93,263],25,[65,205],24,[55,379],
  22,[73.926717818537,245],23,[100.511156977455,360],210.525437538664
]

// Heights in metres at successive crests and dips. A cosine between
// stations brings the grade smoothly to zero at each end of the climb.
const length = 3333
const hills = [
  [0,0],[150,0],[500,21],[805,4],[1210,30],[1625,2],
  [2050,29],[2460,7],[2750,24],[3170,0],[length,0]
]
function elevation(s) {
  const i = hills.findIndex(([end]) => s < end)
  const [start,y] = hills[i-1], [end,top] = hills[i]
  const k = Math.PI/(end-start), t = (s-start)*k, amplitude = (top-y)/2
  return {
    baseY: y + amplitude*(1-Math.cos(t)),
    grade: amplitude*k*Math.sin(t),
    curvatureY: amplitude*k*k*Math.cos(t)
  }
}

const sections = [], corners = [], kerbs = []
let heading = 0, distance = 0
for (const item of plan) {
  if (typeof item === 'number') {
    sections.push([0,item])
    distance += item
  } else {
    const [radius,exit] = item, side = Math.sign(exit-heading)
    const span = radius*Math.abs(exit-heading)*Math.PI/180
    sections.push([side*radius,span])
    corners.push([distance+span/2,-side])
    kerbs.push([distance,distance+span,side])
    heading = exit
    distance += span
  }
}

// Widen the same asphalt ribbon on either side of the spawn. No seam,
// median or auxiliary collision shape between the pad and the course.
export const padRadius = 84
const width = (s,r) => [s,r,r+5,r+5]
export const drift = {
  id:'drift', length, sections, elevation, corners, braking:[],
  dimensions:[
    width(0,padRadius),width(32,padRadius),width(125,16),
    width(length-125,16),width(length-32,padRadius),width(length,padRadius)
  ],
  kerb:(s,side) => kerbs.some(([a,b,d]) => side===d && s>=a && s<b),
  gravel:() => false
}
