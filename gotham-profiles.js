// Dimensions in metres measured on the supplied NYC block. Retain the
// proportions of all 81 addresses when fitting them to Gotham lots.
// Width, depth, storeys including ground, rise, first and second setbacks
// (in storeys), plant room height. The source's floor numbers are not
// used for navigation or collision. Those follow the final scaled walls.
function survey(group,rows){
  return rows.map(([width,depth,stories,pitch,podium=0,middle=0,plant=0])=>
    ({group,width,depth,stories,pitch,podium,middle,plant}))
}

const low=survey('walkup',[
  [15.93,21.59,4,3.32],[15.36,21.95,5,3.48],[15.04,21.32,5,3.39],[20.86,23.42,3,3.53],
  [21.49,22.61,4,3.26],[21.76,22.1,6,3.44],[16.14,16.66,6,3.31],[18.63,16.6,3,3.58],
  [16.08,16.47,4,3.26],[11.86,16.77,6,3.32],[17.76,16.41,3,3.47],[23.58,16.52,4,3.37],
  [21.97,16.12,3,3.22],[13.79,21.3,6,3.25],[11.93,21.13,6,3.38],[16.83,21.42,5,3.21],
  [13.01,18.42,3,3.6],[16.11,19.57,6,3.41],[16.77,18.23,6,3.59],[16.8,19.18,4,3.33]
])
const mid=survey('apartments',[
  [28.35,22.15,18,3.32,12],[14.75,19.95,13,3.42,9],[20.4,23.03,14,3.38],
  [28.14,40.23,16,3.55,11],[22.04,17.46,19,3.55,13],[20.29,21.81,9,3.49],
  [21.47,22.63,19,3.51,13],[20.25,20.85,10,3.36],[17.12,20.38,15,3.39,10],
  [17.83,29.89,14,3.21,10],[30.29,19.21,17,3.25],[29.18,19.03,19,3.53],
  [31.65,19.11,13,3.58,9],[18.73,19.99,17,3.45,12],[17.73,20.31,14,3.24]
])
const high=survey('setback',[
  [29.81,44.81,41,3.67,4,24,4.3],[45.01,27.43,41,3.67,4,24,5.09],
  [40.02,31.25,35,3.68,4,20,5.4],[29.5,41.53,44,3.67,4,26,5.49],
  [42.66,28.95,23,3.67,3,13,5.6],[45.08,26.07,44,3.67,4,26,6.02],
  [34.63,45.61,37,3.67,4,21,6.61],[31.89,17.91,24,3.67,3,13,7.43],
  [20.24,27.19,22,3.67,3,12,6.25],[33.21,20.86,28,3.67,4,15,5.33],
  [21.27,28.76,28,3.67,4,15,6.92],[31.69,20.47,40,3.68,4,23,4.24],
  [20.24,31.49,26,3.67,3,14,6.94]
])
const industrial=survey('depot',[
  [30.28,19.03,4,3.91],[34.86,19.11,4,3.91],[33.44,19.19,4,3.91],[31.07,18.31,5,3.91],
  [32.83,18.61,4,3.91],[32.43,17.29,5,3.91],[31.14,17.43,5,3.91],[35.62,19.11,3,3.91],
  [28.55,19.1,3,3.91],[37.43,18.87,3,3.91]
])
const commercial=survey('merchant',[
  [23.66,19.03,6,3.59],[19.87,19.09,6,3.5],[20.62,19.02,7,3.31],[21.11,20.18,11,3.29],
  [16.36,16.75,7,3.28],[16.49,16.84,5,3.59],[14.42,16.5,9,3.58],[21.91,16.04,8,3.21],
  [22.71,16.91,10,3.44],[18.44,16.86,7,3.3],[19.97,22.61,8,3.33],[24.18,19.84,9,3.22],
  [17.73,19.34,6,3.49],[19.22,17.08,11,3.39],[19.09,17.38,7,3.54],[17.91,20.2,11,3.42],
  [13.1,20.96,9,3.27],[11.26,20.31,8,3.55],[15.01,21.04,7,3.23],[12.15,21,11,3.46],
  [12.52,20.58,8,3.29],[15.33,21.26,9,3.39],[23.37,19.8,9,3.34]
])

// The standalone office has five groups of windows on the long face and
// three on the end, recessed lobbies, a deep fascia and rooftop machinery.
const [office]=survey('office',[[30.78,19.98,20,3.14,0,0,3.12]])
const cylinders=survey('round',[[35.59,35.59,28,3.36,2],[58.39,59.36,49,3.51,3,0,7.2]])

// Large interior plots on the four sides of Robinson Park. Keep taller
// apartment buildings behind the brownstones. Pairs of shorter wings
// frame the towers when seen across the water. Storeys exclude the lobby.
export const parkResidences=new Map([
  // East bank
  [0,-21,'hotel',41],[2,-17,'twins',57],[7,-18,'wedge',66],[8,-14,'exchange',49],
  [3,-13,'wing',34],[9,-9,'lantern',72],[4,-9,'hotel',48],[6,-5,'terraces',39],
  [11,-5,'loggias',41],[7,-4,'lantern',56],[12,-2,'exchange',63],[8,0,'wing',45],
  [12,2,'beacon',78],[11,6,'wedge',45],[14,7,'terraces',55],[12,12,'twins',54],
  [16,15,'hotel',49],[17,18,'lantern',64],[15,20,'wing',38],[18,23,'beacon',68],
  [22,23,'loggias',47],
  // West bank
  [-32,-21,'exchange',58],[-27,-19,'loggias',37],[-31,-16,'lantern',64],[-27,-12,'hotel',44],
  [-32,-7,'wedge',52],[-27,-6,'twins',56],[-31,-4,'terraces',37],[-27,-1,'hotel',43],
  [-30,1,'beacon',73],[-29,5,'wing',54],[-26,12,'lantern',61],[-23,14,'hotel',42],
  [-23,19,'twins',46],[-21,25,'exchange',57],[-19,32,'wedge',49],[-20,35,'loggias',40],
  [-21,40,'beacon',64],[-16,46,'wing',39],
  // North of Central Avenue
  [-31,-27,'hotel',45],[-27,-28,'loggias',33],[-22,-26,'beacon',67],[-18,-26,'wing',41],
  [-16,-29,'lantern',55],[-12,-27,'exchange',43],[-8,-27,'twins',49],[-6,-31,'terraces',38],
  [-3,-31,'hotel',41],[-1,-29,'wedge',53],[0,-25,'wing',36],
  // South of the pavilion
  [-15,52,'terraces',46],[-12,56,'twins',66],[-5,57,'exchange',61],[-4,62,'wedge',65],
  [1,57,'beacon',77],[6,57,'twins',63],[11,61,'lantern',68],[14,57,'terraces',48],
  [19,57,'hotel',52],[27,59,'wedge',66]
].map(([i,j,plan,floors])=>['court:'+i+':'+j,{i,j,plan,floors,profile:cylinders[1]}]))

// Extra options for an interior lot large enough for the two waterfront
// podiums. A conventional block or offices can occupy the same lot.
export const towerPlans=['round','exchange','flat','wedge','office','loggias',
  'setback','hotel','setback','flat','lantern','wing']
const classes=[low,low,mid,mid,high,high,commercial,commercial,industrial,low]
export function blockProfile(lot,type,roll,billboard,plan,form){
  if(billboard||lot.width<9)return null
  if(lot.inner&&type>=2&&type<=5&&roll%5===0){
    // District use already depends on roll % 5. An independent draw
    // keeps the entire coastal residential strip from matching one plan.
    if(form==='flat')return mid[(plan>>>8)%mid.length]
    if(form==='office')return office
    if(form==='setback')return high[(plan>>>8)%high.length]
    return cylinders[(roll>>>3)%2]
  }
  if(type===5&&roll%6===1&&lot.width>18)return office
  if((roll>>>17)%10>=6)return null
  // Prefer a compatible plan, with a second candidate so neighbours
  // on the same avenue don't all pick its single closest footprint.
  const list=classes[type]
  const a=list[(lot.seed>>>7)%list.length],c=list[(roll>>>4)%list.length]
  const gap=p=>Math.abs(p.width*lot.depth-p.depth*lot.width)/p.depth
  return gap(a)<gap(c)?a:c
}
