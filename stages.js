// Original rally loops. Numbers are metres on the current tangent. Each
// bend gives its radius, exit bearing clockwise from the grid, and optional
// advance warning distance. The long final tangent fits the flying start.
function stage(id, surface, length, plan, dimensions, summits) {
  const sections = [], corners = [], braking = []
  let bearing = 0, s = 0
  for (const item of plan) {
    if (typeof item === 'number') {
      sections.push([0, item])
      s += item
      continue
    }
    const [radius, exit, warning] = item
    const outside = Math.sign(bearing - exit)
    const span = radius * Math.abs(exit - bearing) * Math.PI / 180
    sections.push([-outside * radius, span])
    corners.push([s + span / 2, outside])
    if (warning) braking.push([s, outside, warning])
    bearing = exit
    s += span
  }

  // Smooth rises and dips with level tangents and zero vertical curvature
  // at both ends. The grid and countdown are level on either side of zero.
  function elevation(s) {
    const i = summits.findIndex(([station]) => station > s)
    const [start, y] = summits[i-1], [end, top] = summits[i]
    const h = end-start, dy = top-y, t = (s-start)/h
    return {
      baseY: y + dy*t*t*t*(10 + t*(6*t-15)),
      grade: dy*30*t*t*(1-t)*(1-t)/h,
      curvatureY: dy*60*t*(1-t)*(1-2*t)/(h*h),
    }
  }
  return { id, surface, length, sections, corners, braking, elevation, dimensions,
    kerb: () => false, gravel: () => false }
}

export const mesa = stage('mesa', 'dirt', 3300, [
  // Climb out of camp, then a fast right over the shelf into the hairpin.
  310, [72,95,300], 85, [58,29,100], 145, [160,65], 143, [38,215,200],
  // Descending S, cross the wash, then double back between sandstone spurs.
  91, [52,135,100], 64, [88,194], 135, [136,157], 158.4000338642631,
  [56,269,200], 83, [40,139,100], 101, [82,215,100],
  // Sweep onto the ridge and brake for the drop back to the timing gate.
  115, [130,272], 267.0629628270906, [63,360,200], 430.1993447440553,
], [
  // Station, half-width for line planning, left and right wall offsets (m).
  [0,7,11,11],[125,7,11,11],[270,5.9,14,9],[351,6,18,9],[452,5.3,10,12],
  [526,5.6,9,14],[647,5,9,9],[810,5.4,12,9],[925,5.6,14,10],
  [995,6.2,19,10],[1090,5.8,12,10],[1180,5.4,9,15],[1250,5,9,10],
  [1310,5.3,13,9],[1450,5.2,9,10],[1550,5.6,9,13],[1680,5.3,10,9],
  [1790,5.9,18,10],[1900,5.4,10,11],[2010,6,9,16],[2100,5,9,10],
  [2180,5.2,14,9],[2310,5,10,9],[2450,5.3,13,9],[2590,5.5,10,10],
  [2805,6.2,18,10],[2910,5.7,11,10],[3080,5.8,10,10],[3210,7,11,11],[3300,7,11,11],
], [
  [0,0],[105,0],[440,12],[655,9],[980,22],[1430,2],[1630,5],[1900,-6],
  [2270,9],[2450,7],[2670,10],[2900,0],[3300,0],
])

export const kelo = stage('kelo', 'snow', 3950, [
  // Broad left-right through the clear cut, hook left behind the village.
  300, [165,-58,250], 80, [121,-13], 156, [81,-126,200],
  126, [186,-81], 148, [99,-181,200], 110, [90,-236,100],
  // Weave up and over the wooded ridge, then descend to the low meadows.
  80, [95,-173], 120, [211,-147], 165.92350840032017, [70,-232,200],
  112, [115,-279], 82.08314385135738, [87,-196,100],
  // The last pair of lefts are separated by a short right across the hollow.
  156, [67,-289,150], 95, [102,-254], 114, [70,-360,150], 452.93449098057056,
], [
  [0,7,11,11],[150,7,11,11],[325,6.2,10,16],[490,5.8,11,11],[600,5.5,14,9],
  [720,5.4,10,11],[848,6.1,10,18],[1010,5.6,10,10],[1140,5.6,13,10],
  [1280,5.4,10,11],[1430,5.9,10,17],[1580,5.5,9,11],[1690,5.5,10,14],
  [1790,5.2,11,10],[1875,5.4,15,9],[2020,5.7,11,10],[2160,5.8,12,10],
  [2370,6.2,10,18],[2480,5.7,10,12],[2600,5.5,9,13],[2670,5.2,11,9],
  [2740,5.6,16,10],[2880,5.2,10,10],[3020,6,10,17],[3140,5.6,11,10],
  [3220,5.6,14,10],[3300,5.5,11,11],[3405,6.3,10,17],[3550,5.7,10,11],
  [3710,6.1,10,10],[3850,7,11,11],[3950,7,11,11],
], [
  [0,0],[120,0],[415,5],[745,-4],[1100,6],[1290,3],[1660,14],[1900,11],
  [2120,15],[2470,3],[2770,7],[3070,-3],[3290,3],[3520,0],[3950,0],
])
