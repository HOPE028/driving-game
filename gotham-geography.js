import {terminalAt} from './gotham-terminal.js'
// Survey coordinates from the supplied Gotham County plate. Its three-mile
// scale runs from x=369 to 561. Keep the drawing's north and aspect intact.
export const metre=1609.344/64
export const position=(u,v)=>({x:(u-350)*metre,z:(v-470)*metre})
export function trace(numbers){
  const points=[]
  for(let i=0;i<numbers.length;i+=2)points.push(position(numbers[i],numbers[i+1]))
  return points
}

function feature(name,outline){
  return {name,points:trace(outline)}
}

// Follow both banks through the Narrows. Each pier, bridge and abutment
// shares these polygons with the road surface queries and the two maps.
export const shores=[
  feature('Somerset',[
    -460,-220,179,-220,167,16,174,40,195,74,212,110,215,143,211,161,201,182,195,204,
    176,226,161,249,152,273,150,298,161,319,159,340,164,355,154,367,149,400,
    138,418,134,448,119,477,103,514,97,540,100,570,104,597,118,642,127,687,
    123,709,145,722,151,739,128,755,121,782,117,837,124,865,145,886,165,892,
    208,873,239,866,269,877,286,900,271,931,280,1060,-460,1060]),
  feature('Gotham County',[
    197,-220,1140,-220,1140,93,831,128,762,113,705,133,666,121,627,136,610,144,600,154,583,150,567,140,
    544,129,533,114,513,109,502,117,482,114,469,120,445,118,426,112,
    407,109,394,102,356,97,346,82,318,78,303,68,284,61,263,62,241,44]),
  feature('Uptown',[
    298,177,306,171,329,179,336,190,353,194,366,186,390,176,407,181,418,187,
    443,189,463,187,482,198,504,199,522,204,510,226,498,229,495,220,481,216,
    477,218,459,216,442,220,449,235,469,235,472,242,487,241,499,239,511,237,
    501,251,476,255,474,264,484,270,500,266,514,258,529,245,543,236,546,248,
    537,260,552,273,547,284,528,285,520,294,523,316,515,335,512,349,526,355,
    549,367,552,381,548,394,559,412,554,427,540,424,529,400,519,394,504,388,
    493,394,486,389,471,395,457,382,445,380,433,383,422,361,397,353,379,351,
    358,346,344,335,316,321,302,317,284,306,273,299,282,281,268,276,256,272,
    251,255,260,246,270,224,279,214,290,196,297,193]),
  feature('Arkham',[
    247,290,265,298,284,311,302,321,325,329,341,339,355,352,348,361,332,357,
    315,358,298,365,276,379,260,376,254,365,259,350,250,339,240,327,240,314]),
  feature('Downtown',[
    198,466,205,448,222,430,238,414,251,401,268,387,285,380,305,369,322,367,
    343,370,354,362,361,354,376,357,399,361,420,370,435,392,444,386,460,391,
    472,397,481,397,480,416,471,428,456,428,441,421,444,434,470,434,480,437,
    492,451,496,474,486,480,478,478,480,492,488,505,471,499,453,502,431,513,
    424,524,434,529,456,535,480,539,497,537,506,534,514,539,531,535,539,544,
    538,554,548,565,550,583,544,611,534,633,516,652,503,675,489,687,470,692,
    456,686,443,684,426,673,400,677,383,697,361,700,345,706,320,707,304,698,
    296,688,282,683,264,672,246,677,232,668,217,658,197,636,192,618,198,607,
    204,573,201,559,192,554,184,536,181,521,189,503,198,494,191,491,206,484,
    219,481,223,473,210,471]),
  feature('Tricorner',[
    226,685,254,679,266,677,288,688,312,704,331,709,342,720,331,730,309,737,
    321,749,308,750,298,758,277,760,275,767,254,771,238,781,214,778,212,760,
    220,739,225,723]),
  feature('Paris Island',[348,707,359,702,373,702,380,715,370,723,354,721]),
  feature('Sullivan Island',[380,699,398,682,417,677,425,686,418,697,399,704,387,705]),
  feature('Landridge',[436,697,456,699,470,700,500,683,513,686,505,702,488,717,453,714,440,708]),
  feature('Blackgate Isle',[440,748,462,737,480,735,500,720,510,720,503,741,492,756,477,765,456,766,442,759]),
  feature('West Shoal',[134,807,136,789,145,782,152,788,158,810,158,834,150,845,139,842,132,826])
]
export const parks=[
  feature('Robinson Park',[
    299,423,312,421,344,419,355,447,363,483,371,504,387,531,388,554,
    396,578,372,582,338,582,332,566,330,549,315,546,316,517,312,501,300,475]),
  feature('Gotham Botanical Gardens',[338,289,347,275,355,246,393,249,384,276,378,294,357,291]),
  feature('Aparo Park',[256,253,265,243,279,247,272,272,261,269]),
  feature('Sheldon Park',[524,267,535,265,545,276,541,281,526,280]),
  feature('Arkham Grounds',[257,319,285,318,313,334,326,350,295,361,276,366,265,350]),
  feature('Cape Carmine',[537,398,547,399,555,417,544,421]),
  feature('North Common',[450,200,475,203,484,213,451,214]),
  feature('Bristol Woods',[539,39,547,35,560,37,566,49,562,59,549,63,538,54]),
  feature('Grand Circus',[387,570,395,563,402,564,408,571,402,582,393,583,387,577])
]
// Ease into the longer view across Robinson Park before reaching its
// gates. Measure from the actual perimeter so the angled streets and
// the corners beside the lakes get the same treatment.
const robinson=parks[0].points
const parkBounds=robinson.reduce((b,p)=>[Math.min(b[0],p.x),Math.max(b[1],p.x),
  Math.min(b[2],p.z),Math.max(b[3],p.z)],[Infinity,-Infinity,Infinity,-Infinity])
export function parkOutlook(x,z){
  const reach=535
  if(x<parkBounds[0]-reach||x>parkBounds[1]+reach||z<parkBounds[2]-reach||z>parkBounds[3]+reach)return 0
  if(contains(robinson,x,z))return 1
  let best=reach*reach
  for(let i=0;i<robinson.length;i++){
    const a=robinson[i],b=robinson[(i+1)%robinson.length]
    const dx=b.x-a.x,dz=b.z-a.z,u=x-a.x,v=z-a.z
    const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz)))
    best=Math.min(best,(u-t*dx)**2+(v-t*dz)**2)
  }
  const k=Math.min(1,(reach-Math.sqrt(best))/(reach-62))
  return k*k*(3-2*k)
}

export const lakes=[
  feature('The Reservoir',[310,467,315,457,330,452,343,454,353,464,356,477,353,493,345,501,326,501,316,494]),
  feature('South Pond',[343,563,346,557,356,561,363,567,370,562,379,565,380,572,371,577,354,574,350,568]),
  feature('Mirror Lake',[316,440,318,432,325,429,330,433,331,441,326,448,321,447])
]

// All headings are in the same frame as the street mesh. Keep the same
// surveyed footprint for lot placement, the driver's approach and the map.
function plot(kind,name,u,v,width,depth,height,angle,approach=0,landing=0){
  const {x,z}=position(u,v),rx=Math.cos(angle),rz=Math.sin(angle)
  const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>({
    x:x+(rx*i*width+rz*j*depth)/2,z:z+(rz*i*width-rx*j*depth)/2
  }))
  return {kind,name,x,z,rx,rz,width,depth,height,points,approach,landing}
}

export const landmarks=[
  plot('parkBank','West Park Bank',300.82057,507.43847,34,21,21,1.049779,8),
  plot('harborMill','Old Harbor Foundry',239.42952,759.30719,66,66,41,-1.817022,9),
  plot('tubeWorks','Tricorner Tube Works',261.67002,735.24259,64,44,32,.540420,9),
  plot('marlowe','The Marlowe',354.53343,621.29332,22,26,27,-0.426627,7),
  plot('state','Gotham State Tower',385.34166,591.09981,84,48,393,-1.951303,20),
  plot('borough','Heights Borough Hall',338.37753,211.81450,32,78,21,-0.708626,13),
  plot('atelier','Diamond House',373.01008,620.69362,20,20,28,-1.722390,7),
  plot('printshop','Fifth Avenue Printworks',252.41978,583.07336,20,20,13,-1.836180,8),
  plot('gasoline','Port Adams Service Station',485.67338,569.86407,34,36,10,3.001884,11),
  plot('hangar','Goodwin Aircraft Hangars',79.5529,66.7896,111,74,36,1.156289,28),
  plot('customs','Somerset Customs Hall',80.1117,623.9218,83,59,44,1.396124,28),
  plot('dockWorks','Dixon Docks Crane Hall',208.3007,611.4393,88,67,56,1.681454,21),
  plot('yard','Tricorner Roundhouse',264.0051,745.7344,114,85,36,2.872425,33),
  plot('marketEast','East Market Hall',511.3654,301.1593,69,48,36,0.96007,14),
  plot('observatory','Sheldon Park Observatory',534.9266,274.028,68,55,45,-2.498092,27),
  plot('beacon','Cape Carmine Lighthouse',547.055,394.4708,36,35,58,1.134169,30),
  plot('yacht','Rogers Yacht Club',482.1698,243.1546,72,74,32,0,22),
  plot('ferryHall','West River Ferry Terminal',203.8343,457.9964,67,42,35,-0.963128,17),
  plot('arcade','Amusement Mile Arcade',476.8541,200.4657,62,42,30,-2.657115,16),
  plot('foundry','Narrows Foundry',277.38,368.2438,78,53,62,0.27982,14),
  plot('cathedral','Gotham Cathedral',411.3222,252.927,63,103,117,2.02464,23),
  plot('stadium','Gotham Stadium',389.022,489.3484,184,126,47,-1.768192,37),
  plot('gatehouse','Reservoir Gatehouse',359.3684,468.2105,39,30,38,-1.892547,21),
  plot('central','Gotham Central Station',386.9527,402.6111,106,72,54,-0.272146,33),
  plot('hospital','Gotham General Hospital',432.9723,395.3447,82,61,67,2.50198,32),
  plot('elevated','54th Street Elevated Station',290.2315,580.9611,74,26,19,0.657075,13),
  plot('wayne','Wayne Tower',397.8276,584.4272,77,66,337,1.126377,27),
  plot('market','Bowery Market',242.1306,585.7892,56,37,24,0.066568,17),
  plot('gate','Chinatown Gate',260.3243,640.916,28,16,20,-0.129703,16),
  plot('press','Tribune Press Works',254.7128,527.0537,66,49,68,-1.335251,13),
  plot('bank','Gotham National Bank',306.0174,633.6489,56,52,92,1.215558,14),
  plot('exchange','Gotham Stock Exchange',295.4507,633.071,64,46,62,2.462179,18),
  plot('police','GCPD Headquarters',290.9891,615.1621,61,55,73,0.030665,12),
  plot('hall','Gotham City Hall',328.9584,634.4116,96,64,78,1.107149,36),
  plot('courthouse','Gotham Courthouse',324.1156,621.9348,73,58,76,1.304544,24),
  plot('library','Gotham Public Library',313.0514,612.1444,71,56,37,-0.851966,22),
  plot('news','Gotham City News',363.680108,617.220234,32,18,152,-.463648,8),
  plot('square','Times Square',364.6642,620.862,60,48,164,2.691614,22),
  plot('orpheum','Orpheum Theatre',402.5569,605.791,45,48,38,2.907849,14),
  plot('opera','Gotham Opera House',404.2796,619.9391,72,53,52,-1.196463,21),
  plot('club','Iceberg Lounge',261.4159,587.0799,54,40,33,-1.863799,16),
  plot('wheel','Amusement Wheel',459.5,206,70,17,72,1.435,32),
  plot('museum','Gotham Museum',372,224,70,48,49,Math.PI,27),
  plot('glass','Botanical Gardens',366,268,115,75,36,0,42,51.5),
  plot('asylum','Arkham Asylum',292,340,155,92,65,0,58,68.2),
  plot('prison','Blackgate Isle',462,750,173,98,45,-1.545,113),
  plot('estate','Wayne Manor',551,49,111,71,37,Math.PI/2,54,66.1),
  plot('control','Goodwin Tower',107,78,22,22,62,-1.893,16),
  plot('airport','Goodwin Terminal',113,79,117,67,22,1.249,49),
  plot('circus','Grand Circus',399,574,114,114,37,0,0),
  plot('works','Gotham Light & Power',97,375,133,81,115,-Math.PI/2,49,61.1),
  plot('college','Gotham University',232.5,436,62,48,59,.777,18),
  plot('diamond','Diamond Tower',391.5,621.5,41,35,285,2.964,12),
  plot('station','Port Adams Station',508,569.5,59,40,27,-0.504,92),
  plot('uptown','Uptown Exchange',393.5,299.5,43,36,226,-1.144,13),
  plot('heights','Heights Tower',310,236,57,53,246,-0.984,25),
  plot('plaza','Gotham Plaza',335,647,47,43,230,-2.565,18),
  plot('pavilion','Robinson Pavilion',358,546,73,49,23,0.165,80)
]
export const runways=[
  plot('runway','Goodwin 34',71,59,46,2040,0,-.28),
  plot('runway','Goodwin 01',86,64,46,2190,0,.177)
]

function within(site,x,z,r){
  const dx=x-site.x,dz=z-site.z
  return Math.abs(dx*site.rx+dz*site.rz)<=site.width/2+r&&
    Math.abs(dx*site.rz-dz*site.rx)<=site.depth/2+r
}
export function runwayAt(x,z){
  for(const strip of runways)if(within(strip,x,z,0))return strip
}

// Only a few blocks have a special use. Index the reservations so most
// parcel and tree candidates can skip all oriented footprint checks.
const reservations=new Map()
const block=(x,z)=>Math.floor(x/256)+Math.floor(z/256)*65536
for(const site of [...landmarks,...runways]){
  const xs=site.points.map(p=>p.x),zs=site.points.map(p=>p.z)
  const margin=42+site.approach
  const right=Math.max(...xs)+margin,end=Math.max(...zs)+margin
  for(let x=Math.min(...xs)-margin;x<right+256;x+=256){
    for(let z=Math.min(...zs)-margin;z<end+256;z+=256){
      const id=block(x,z)
      if(!reservations.has(id))reservations.set(id,[])
      reservations.get(id).push(site)
    }
  }
}
// The path flares at the doors and narrows between the curb returns
// of skew cross streets. Measure v forward from the facade.
export function courtRadius(site,v){
  const edge=site.width*.5+1.46
  if(v<=0)return edge
  const fraction=Math.min(1,v/(site.approach+1.5))
  return edge+(Math.min(edge,12)-edge)*fraction
}

// The public squares replace lawn inside a park. Use the same dimensions
// as the threshold walks in landmark(), keeping planted corners on grass.
export function pavedCourt(x,z){
  const sites=reservations.get(block(x,z))
  if(sites)for(const site of sites){
    if(!site.kind)continue
    const dx=x-site.x,dz=z-site.z
    const u=dx*site.rx+dz*site.rz,v=dx*site.rz-dz*site.rx
    if(site.landing&&Math.abs(u)<=12&&v<=-site.depth/2&&v>=-site.depth/2-site.landing)return true
    if(site.kind==='circus'){
      if(u>=-66.3&&u<0&&Math.abs(v)<7.5)return true
      if(Math.abs(Math.abs(u)-40)<=13&&Math.abs(Math.abs(v)-40)<=13)continue
    }
    if(Math.abs(u)<=courtRadius(site,-v-site.depth/2)&&v>=-site.depth/2-site.approach-1.5&&v<=site.depth/2+1.5)return true
  }
  return false
}

const emptyBlock=[]
export function reservationsAt(x,z){
  return reservations.get(block(x,z))??emptyBlock
}

export function reserved(x,z,r){
  if(terminalAt(x,z,r))return true
  const sites=reservations.get(block(x,z))
  if(sites)for(const site of sites){
    if(within(site,x,z,r+4))return true
    if(!site.approach)continue
    const dx=x-site.x,dz=z-site.z,d=dz*site.rx-dx*site.rz-site.depth/2
    if(d>=-r&&d<=Math.max(site.landing||0,site.approach+1.5)+r&&Math.abs(dx*site.rx+dz*site.rz)<r+courtRadius(site,Math.max(0,d-r))+1)return true
  }
  return false
}

export function contains(points,x,z){
  let inside=false
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j]
    if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside
  }
  return inside
}

// Bucket scan lines by latitude once. Most wheel samples are inside a
// road, so the bank lookup is only needed for off-road and shore queries.
function rows(polygons){
  const buckets=new Map()
  for(const region of polygons){
    const {points}=region
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length]
      const start=Math.floor(Math.min(a.z,b.z)/128),end=Math.floor(Math.max(a.z,b.z)/128)
      for(let j=start;j<=end;j++){
        if(!buckets.has(j))buckets.set(j,new Map())
        const list=buckets.get(j)
        if(!list.has(region))list.set(region,[])
        list.get(region).push({a,b})
      }
    }
  }
  return (x,z)=>{
    const row=buckets.get(Math.floor(z/128))
    if(row)for(const [region,edges] of row){
      let inside=false
      for(const {a,b} of edges){
        if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside
      }
      if(inside)return region
    }
    return null
  }
}
const mainland=rows(shores),lake=rows(lakes)
export const parkAt=rows(parks)
export const landAt=(x,z)=>lake(x,z)?null:mainland(x,z)

// Sandy fringes follow a surveyed bank. The first part of each shelf is
// dry, then a shallow wet collar, then a drop to the harbour floor.
export const tide=-1.35
export const sandStart=24
export const shallowsEnd=34
// A narrower slope at either headland joins the vertical quay. Work
// in beach coordinates so the driving surface, surf and buoys agree.
export function beachScale(s,length){
  const t=Math.min(1,Math.max(0,Math.min(s,length-s)/54))
  return .026+.974*(1-(1-t)**2.2)*(1+.087*Math.sin(.052*s)+.036*Math.sin(.156*s+1))
}
export const beaches=[
  ['Cape Carmine Beach',554,427],
  ['Amusement Beach',390,176],
  ['Tricorner Sands',254,771],
  ['Bristol Beach',482,114],
  ['Sheldon Cove',547,284],
  ['West Beach',197,636]
].map(([name,u,v])=>{
  const a=position(u,v)
  const shore=shores.find(region=>region.points.some(p=>p.x===a.x&&p.z===a.z))
  const b=shore.points[(shore.points.findIndex(p=>p.x===a.x&&p.z===a.z)+1)%shore.points.length]
  const length=Math.hypot(b.x-a.x,b.z-a.z)
  const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length
  const side=landAt((a.x+b.x)*.5-dz,(a.z+b.z)*.5+dx)?-1:1
  const nx=-dz*side,nz=dx*side
  const point=(s,d)=>{
    const across=d>0?d*beachScale(s,length):d
    return {x:a.x+dx*s+nx*across,z:a.z+dz*s+nz*across,y:-.04+(tide+.04)*Math.max(0,d)/sandStart}
  }
  return {name,a,b,length,dx,dz,nx,nz,point}
})
// Offshore direction at a quay or lake follows the nearest bank.
export function nearestBank(x,z){
  let d=Infinity,u=0,v=0
  for(const {points} of banks)for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length]
    const dx=b.x-a.x,dz=b.z-a.z
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)))
    const aX=x-a.x-t*dx,aZ=z-a.z-t*dz,q=aX*aX+aZ*aZ
    if(q<d){d=q;u=aX;v=aZ}
  }
  const length=Math.sqrt(d)
  return {distance:length,nx:length?u/length:1,nz:length?v/length:0}
}

export function distanceToWater(x,z){
  return landAt(x,z)?nearestBank(x,z).distance:0
}

export function beachAt(x,z){
  for(const beach of beaches){
    const {a,dx,dz,nx,nz,length}=beach
    const d=(x-a.x)*nx+(z-a.z)*nz
    if(d< -40||d>(shallowsEnd+5)*1.13)continue
    const s=(x-a.x)*dx+(z-a.z)*dz
    if(s<0||s>length)continue
    const scale=d>0?beachScale(s,length):1
    if(d>(shallowsEnd+5)*scale)continue
    return {beach,s,d:d/scale,scale}
  }
  return null
}

// Fingers of the old freight and ferry terminals. Each entry identifies
// a bank on the survey, the number of piers and the longest berth.
// The deck, shoreline test and chart use the same four corners.
export const piers=[]
for(const [name,u,v,count,length] of [
  ['Aparo Pier',270,224,4,78],['Aparo Pier',279,214,3,64],
  ['Rogers Basin',442,220,2,66],['Rogers Basin',459,216,2,56],
  ['West Quay',205,448,6,80],['West Quay',238,414,4,69],
  ['Dixon Docks',184,536,4,101],['Dixon Docks',192,554,5,75],
  ['Dixon Docks',198,607,9,118],['Dixon Docks',217,658,7,132],
  ['Port Adams',538,554,4,104],['Port Adams',550,583,6,135],
  ['Port Adams',544,611,6,107],['Port Adams',534,633,5,89],
  ['Port Adams',516,652,5,93],['Port Adams',489,687,5,54],
  ['Tricorner Yards',298,758,4,129],['Tricorner Yards',275,767,5,142],
  ['Tricorner Yards',214,778,5,74],
  ['Tricorner Yards',212,760,6,68],['Tricorner Yards',220,739,4,76]
]){
  const a=position(u,v)
  const bank=shores.find(area=>area.points.some(p=>p.x===a.x&&p.z===a.z))
  const b=bank.points[(bank.points.findIndex(p=>p.x===a.x&&p.z===a.z)+1)%bank.points.length]
  const run=Math.hypot(b.x-a.x,b.z-a.z),rx=(b.x-a.x)/run,rz=(b.z-a.z)/run
  const sign=landAt((a.x+b.x)/2+rz,(a.z+b.z)/2-rx)?-1:1
  const nx=rz*sign,nz=-rx*sign
  for(let i=0;i<count;i++){
    const s=run*(i+.5)/count,h=length-(i%3)*8
    const width=Math.min(run/count*.47,18+6*(i%2))
    const x=a.x+s*rx,z=a.z+s*rz
    const point=(w,d)=>({x:x+w*rx+d*nx,z:z+w*rz+d*nz})
    const points=[point(-width/2,-1),point(width/2,-1),point(width/2,h),point(-width/2,h)]
    const bay=[...points.slice(2),point(-width/2,h+41),point(width/2,h+41)]
    if(bay.some(p=>landAt(p.x,p.z)||beachAt(p.x,p.z)))continue
    piers.push({name,points,x,z,nx,nz,width,length:h})
  }
}
// Separate yacht and ferry landings. Align them with the two banks, so
// cars can drive out on the same decks that appear on both maps.
for(const [name,berth,u,v,dx,dz,width,length] of [
  ['Rogers Landing','sail',482.14583,241.32361,-1,-15,12,53],
  ['West River Landing','ferry',201.54107,456.8944,-18,-7,16,67]
]){
  const {x,z}=position(u,v),run=Math.hypot(dx,dz),nx=dx/run,nz=dz/run
  const points=[[-1,-1],[1,-1],[1,length],[-1,length]].map(([i,s])=>({
    x:x-nz*i*width/2+nx*s,z:z+nx*i*width/2+nz*s
  }))
  piers.push({name,berth,points,x,z,nx,nz,width,length})
}
export const pierAt=rows(piers)
const banks=[...shores,...lakes,...piers]
