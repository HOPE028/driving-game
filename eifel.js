// Eifelring is an original forest circuit. Stations are measured along the
// horizontal centreline, as on the other tracks. Each arc specifies its
// radius and exit heading clockwise from the grid. Numbers are straights.
const plan = [
  // Ridge above the pits, downhill esses and a blind brow
  330,[59,-96],36,[62,-14],90,[98,36],55,[88,-11],
  135,[230,-39],158,[312,-18],330,[183,63],
  // Tighten up before the long plunge through the gorge
  110,[96,125],76,[54,25],90,[108,85],
  267,[405,66],106,[390,92],230,[78,198],
  // Valley floor, then climb the far bank in two switchbacks
  140,[68,255],88,[47,109],112,[84,157],65,[70,98],286,
  [125,33],95,[88,113],73,[42,262],66,[140,217],138,
  // Uphill sweepers, summit hairpin and the roller coaster
  [235,193],88,[362,209],262,[180,148],105,[77,215],100,
  [46,55],73,[92,135],65,[65,206],109,[110,164],215,
  // Open out into the meadow and the high-speed run home
  [360,190],130,[159,253],420,[340,270],637.2161507712584,
  [190,291],120,[85,244],95,[62,378],146,[129,403],
  107.74225416556524,[78,326],75,[108,360],191.80990166629311
]

// Vertical alignment. [station, height above grid, tangent grade in %].
// Cubic Hermite spans keep height and pitch continuous even at abrupt
// crests. Leave both sides of the timing line level for the shared grid.
const profile = [
  [0,0,0],[180,0,0],[305,7,0],[420,-1,-12],[580,-26,-13],
  [712,-35,0],[861,-25,7],[1010,-22,-5],[1195,-42,-10],
  [1275,-46,0],[1390,-34,15],[1460,-28,0],[1550,-35,-13],
  [1810,-66,-6],[1995,-70,2],[2110,-63,9],[2230,-56,0],
  [2420,-62,-5],[2560,-66,0],[2640,-68,-7],[2770,-86,-17],
  [3040,-128,-12],[3160,-136,0],[3270,-128,12],[3420,-116,0],
  [3580,-122,-7],[3790,-143,-11],[3940,-156,-4],[4030,-158,0],
  [4180,-149,10],[4360,-136,6],[4600,-103,16],[4750,-87,4],
  [4900,-86,-3],[5060,-90,0],[5200,-82,10],[5470,-43,15],
  [5680,-18,7],[5820,-14,0],[6010,-4,11],[6240,26,12],
  [6370,35,3],[6580,48,7],[6720,52,-3],[6900,37,-11],
  [7000,31,0],[7130,39,8],[7200,42,0],[7275,35,-15],
  [7410,17,-9],[7510,12,0],[7695,24,7],[7840,30,0],
  [8110,14,-9],[8450,-12,-5],[8670,-17,0],[9000,2,8],
  [9250,15,0],[9380,9,-7],[9530,5,3],[9650,13,7],
  [9740,16,0],[9910,4,-7],[10150,0,0],[10275,0,0]
]

function elevation(s) {
  let lo = 0, i = profile.length-1
  while (i-lo>1) {
    const mid = (i+lo)>>1
    if (profile[mid][0] > s) i=mid
    else lo=mid
  }
  const [start, y, inGrade] = profile[i-1], [end, top, outGrade] = profile[i]
  const h = end-start, t = (s-start)/h
  const a = inGrade*h/100, b = 3*(top-y)-2*a-outGrade*h/100
  const c = a+outGrade*h/100-2*(top-y)
  return {
    baseY: y+t*(a+t*(b+t*c)),
    grade: (a+t*(2*b+3*c*t))/h,
    curvatureY: (2*b+6*c*t)/(h*h)
  }
}

const sections = [], corners = [], kerbs = [], traps = []
let heading = 0, distance = 0
for (const item of plan) {
  if (typeof item === 'number') {
    sections.push([0,item])
    distance += item
    continue
  }
  const [radius, exit] = item, side = Math.sign(exit-heading)
  const span = radius*Math.abs(exit-heading)*Math.PI/180
  sections.push([side*radius,span])
  if (radius < 200 || radius === 230 || radius === 405) {
    corners.push([distance+span*.5,-side])
    kerbs.push([distance+3,distance+span+5,side])
    if (radius < 120) kerbs.push([distance+span-6,distance+span+31,-side])
    if (radius < 80) traps.push([distance-20,distance+span*.85,-side])
  }
  distance += span
  heading = exit
}

const strips = list => (s,side) => list.some(([a,b,d]) => d===side && s>=a && s<b)
export const eifel = {
  id:'eifel', length:10275, sections, elevation, corners,
  kerb:strips(kerbs), gravel:strips(traps),
  braking:[[330,1,150],[644,-1,100],[991,1,100],[1706,-1,200],
    [2075,-1,150],[2255,1,100],[2819,1,150],[3466,-1,300],[3751,-1,100],[3906,1,100],
    [4631,1,150],[4868,-1,100],[5064,-1,100],[6037,1,150],[6333,-1,100],
    [6523,1,100],[6918,-1,100],[7697,-1,150],[9030,-1,300],[9219,1,100],
    [9384,-1,100],[9839,1,150]],
  // Half width, left and right guardrail distances. Flare the outside
  // at braking points and pinch the fast forest sections between rails.
  dimensions:[
    [0,7.5,11,9.4],[175,7.5,11,9.4],[250,6,10,13],[347,6,10,21],
    [417,5.7,12,16],[495,5.6,18,10],[610,5.4,12,9],[780,5.4,9,11],
    [950,5.7,9,11],[1100,6,10,13],[1240,5.3,9,9],[1430,5.2,8.5,8.5],[1650,5.4,12,9],
    [1810,5.6,15,10],[2030,5.4,11,9],[2130,5.4,14,9],[2290,5.7,10,21],
    [2430,5.5,13,10],[2570,5.4,9,9],[2810,5.8,9,12],[2940,6,10,14],[3190,5.7,12,9],
    [3450,5.8,22,9],[3560,5.8,18,10],[3670,5.4,11,10],[3770,5.6,17,10],
    [3950,5.8,9,19],[4070,5.4,11,11],[4200,5.4,13,10],[4300,5.5,10,16],
    [4450,5.2,9,9],[4690,5.4,9,13],[4920,5.5,14,10],[5100,6,18,10],
    [5210,5.5,12,10],[5460,5.2,9,9],[5930,5.2,9,8.5],[6130,5.5,9,14],
    [6370,5.5,17,10],[6580,5.8,10,18],[6760,5.5,12,9],[6950,5.6,18,10],
    [7120,5.2,9,11],[7440,5.2,9,9],[7780,5.5,14,10],[7990,5.5,10,9],[8360,5.9,12,10],
    [8860,5.8,11,10],[9040,6,17,10],[9240,5.7,10,14],[9420,5.8,19,10],
    [9630,5.4,11,9],[9880,5.6,10,17],[10060,6,13,10],[10195,7.5,11,9.4],
    [10275,7.5,11,9.4]
  ]
}
