import {exits,routeSurface,routeContact,routes} from './city-routes.js'
import {contactOverlap} from './vehicle-contact.js'

// Metres, with north along -Z. Roads are bidirectional. The ordering of
// their endpoints is only for constructing the map once per street.
const columns = [-620,-444,-303,-155,0,121,294,462,612]
const rows = [-697,-520,-373,-228,-84,64,192,342,512,628]
export const streetNames=[
  ['西山','Nishiyama'],['富士見','Fujimi'],['宮前','Miyamae'],['若松','Wakamatsu'],
  ['光','Hikari'],['駅前','Ekimae'],['京橋','Kyobashi'],['東町','Higashimachi'],['港','Minato'],
  ['北野','Kitano'],['白川','Shirakawa'],['桜','Sakura'],['塔前','Tomae'],['中央','Chuo'],
  ['青山','Aoyama'],['銀杏','Icho'],['夕日','Yuhi'],['高松','Takamatsu'],['南','Minami']
]
export function roadName({a,b}){
  const i=a.x===b.x?columns.indexOf(a.x):columns.length+rows.indexOf(a.z)
  return streetNames[i][1]+'-dori'
}
const halfWidth = 8
const spawn = {x:-2,z:0,yaw:0}
// A district on the original street graph. Use the same two stretches
// on the launch chart and the in-car map, without adding any road edges.
export const oldTown={
  name:'Shirakawa Old Town',
  lines:[[{x:0,z:-697},{x:0,z:-373}],[{x:-155,z:-520},{x:121,z:-520}]]
}
function district(x,z){
  if(x>=-158&&x<=124&&z>=-705&&z<=-373)return oldTown.name
}
const bounds = {
  minX:columns[0]-halfWidth, maxX:columns.at(-1)+halfWidth,
  minZ:rows[0]-halfWidth, maxZ:rows.at(-1)+halfWidth
}

// Larger lots replace pairs of blocks. A street ends in a T where two
// cells share a lot, so the pavement, signals and collision edges agree.
const largeLots = [
  [1,1,2,1], [4,1,1,2], [6,2,1,2], [1,3,1,2],
  [5,4,2,1], [2,5,2,1], [5,6,1,2], [1,7,2,1]
]
const cells = rows.slice(1).map(()=>[])
const blocks = []
function lot(i,j,w=1,h=1){
  const block = {
    minX:columns[i]+halfWidth, maxX:columns[i+w]-halfWidth,
    minZ:rows[j]+halfWidth, maxZ:rows[j+h]-halfWidth
  }
  blocks.push(block)
  for(let z=j;z<j+h;z++)for(let x=i;x<i+w;x++)cells[z][x]=block
}
for(const args of largeLots)lot(...args)
for(let j=0;j<rows.length-1;j++)for(let i=0;i<columns.length-1;i++){
  if(!cells[j][i])lot(i,j)
}

const nodes = [], roads = []
for(const [j,z] of rows.entries())for(const [i,x] of columns.entries()){
  // Adjacent blocks take about half a signal cycle at 40 km/h. Offset
  // both axes by that interval so a platoon can continue either way.
  const id=nodes.length,b={id,x,z,signalOffset:14*((i+j)%2)}
  if(i && cells[j-1]?.[i-1]!==cells[j]?.[i-1])roads.push({a:nodes[id-1],b})
  if(j && cells[j-1][i-1]!==cells[j-1][i])roads.push({a:nodes[id-columns.length],b})
  nodes.push(b)
}

for(const [i,block] of blocks.entries()){
  block.park=i===0||i===6||block.minX===-147&&block.minZ===-365
}
const ramps=exits.map(exit=>{
  const node=nodes.find(n=>n.x===exit.x-exit.dx*halfWidth&&n.z===exit.z-exit.dz*halfWidth)
  const end={x:exit.x+exit.dx*140,z:exit.z+exit.dz*140}
  return exit.dx+exit.dz>0?{a:node,b:end}:{a:end,b:node}
})

// Signed distance is to a change in driving surface, not a solid wall.
// Each tire samples a rounded 15 cm curb separately. Ground height on
// an elevated deck belongs to baseY, not the local suspension travel.
function locate(x,z){
  const {minX,maxX,minZ,maxZ}=bounds
  let d=Math.min(x-minX,maxX-x,z-minZ,maxZ-z)
  if(d<=0){
    const deck=routeSurface(x,z)
    if(deck && (d< -16||Math.abs(deck.lateral)<=deck.halfWidth))return deck
  }
  let nx=d===x-minX?-1:d===maxX-x?1:0,nz=nx?0:d===z-minZ?-1:1
  // The curb follows the sides of the ramp instead of crossing its mouth.
  if(d>=0&&d<halfWidth){
    for(const exit of exits)if(nx===exit.dx&&nz===exit.dz){
      d=Math.max(d,exit.halfWidth-Math.abs(nx?z-exit.z:x-exit.x))
    }
  }
  let lawn=false
  for(const b of blocks){
    const left=b.minX-x,right=x-b.maxX,dx=Math.max(left,right)
    if(dx>=d)continue
    const top=b.minZ-z,bottom=z-b.maxZ,dz=Math.max(top,bottom)
    if(dz>=d)continue
    const sx=left>right?1:-1,sz=top>bottom?1:-1
    if(dx>0 && dz>0){
      const gap=Math.hypot(dx,dz)
      if(gap>=d)continue
      d=gap;nx=sx*dx/gap;nz=sz*dz/gap
    }else if(dx>dz){
      d=dx;nx=sx;nz=0
    }else{
      d=dz;nx=0;nz=sz
    }
    if(d<0){
      lawn=b.park&&d< -5&&Math.abs(z-(b.minZ+b.maxZ)/2)>3
      break
    }
  }
  const barrier=Math.max(halfWidth,d)
  const edge=Math.max(0,Math.min(1,(.12-d)/.32))
  const surface=lawn?'grass':edge>0&&edge<1?'kerb':d<0?'paving':'asphalt'
  const height=edge*.15+(lawn?.01:0)
  return {s:0,index:0,nx,nz,halfWidth,barrier,lateral:barrier-d,baseY:0,grade:0,
    surface,grip:lawn?.57:edge?.83:1,height}
}

// Close only the back of the outer shop rows. Split the perimeter at
// the actual exits. Separate wall segments allow driving back in.
const perimeter=[]
function fence(x,z,width,length){
  perimeter.push({x,z,yaw:0,spec:{width,length}})
}
const l=bounds.minX-16,r=bounds.maxX+16,a=bounds.minZ-16,t=bounds.maxZ+16
for(const {x,z,dx,dz,halfWidth:w} of exits){
  if(dx)for(const [lo,hi] of [[a-.5,z-w],[z+w,t+.5]])fence(x+16*dx,(lo+hi)/2,1,hi-lo)
  if(dz)for(const [lo,hi] of [[l-.5,x-w],[x+w,r+.5]])fence((lo+hi)/2,z+16*dz,hi-lo,1)
}
function wallContact(car){
  const {x,z}=car
  if(x>bounds.minX+5&&x<bounds.maxX-5&&z>bounds.minZ+5&&z<bounds.maxZ-5)return null
  for(const box of perimeter){
    if(Math.abs(x-box.x)>box.spec.width/2+5||Math.abs(z-box.z)>box.spec.length/2+5)continue
    const hit=contactOverlap(car,box)
    if(hit)return hit
  }
  return routeContact(car)
}
function heightNear(x,z){
  const road=locate(x,z)
  return road.baseY+road.height
}
function tunnelShade({x,z}){
  if(Math.abs(x+844)>9)return 0
  const t=Math.max(0,Math.min(1,Math.min(z+211,-72-z)/12))
  return t*t*(3-2*t)
}

// There is no lap station in touring. The one sample is a spawn frame
// for shared setup code. Maps and traffic use the entire graph above.
const start={...spawn,s:0,nx:1,nz:0,halfWidth,left:halfWidth,right:halfWidth}
export const city = {
  id:'city',surface:'asphalt',spawn,nodes,roads,blocks,bounds,halfWidth,routes,ramps,
  locate,wallContact,tunnelShade,district,barrierMaterial:()=>'concrete',
  length:0,centerline:[start],sample:()=>start,heightNear
}
