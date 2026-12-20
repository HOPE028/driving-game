import {contactOverlap} from './vehicle-contact.js'

// Metres, with north along -Z. Roads are bidirectional. The ordering of
// their endpoints is only for constructing the map once per street.
const columns = [-620,-444,-303,-155,0,121,294,462,612]
const rows = [-697,-520,-373,-228,-84,64,192,342,512,628]
const halfWidth = 8
const spawn = {x:-2,z:0,yaw:0}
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
  const id=nodes.length,b={id,x,z}
  if(i && cells[j-1]?.[i-1]!==cells[j]?.[i-1])roads.push({a:nodes[id-1],b})
  if(j && cells[j-1][i-1]!==cells[j-1][i])roads.push({a:nodes[id-columns.length],b})
  nodes.push(b)
}

// Point samples serve the suspension and camera. Report clearance to the
// closest real curb, including a diagonal normal at the corner of a lot.
// The usual barrier - |lateral| is negative on the far side of the curb.
function locate(x,z){
  const {minX,maxX,minZ,maxZ}=bounds
  let d=Math.min(x-minX,maxX-x,z-minZ,maxZ-z)
  let nx=d===x-minX?-1:d===maxX-x?1:0,nz=nx?0:d===z-minZ?-1:1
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
  }
  const barrier=Math.max(halfWidth,d)
  return {s:0,index:0,nx,nz,wallNx:nx,wallNz:nz,halfWidth,barrier,lateral:barrier-d,
    surface:'asphalt',grip:1,height:0}
}

// Reuse the oriented rectangle test for lot corners. A single tangent
// through the closest curb point would block legal turns across a junction.
const obstacles = blocks.map(({minX,maxX,minZ,maxZ})=>({
  x:(minX+maxX)/2,z:(minZ+maxZ)/2,yaw:0,
  spec:{width:maxX-minX,length:maxZ-minZ}
}))
function wallContact(car){
  const {width,length}=car.spec
  const c=Math.abs(Math.cos(car.yaw)),s=Math.abs(Math.sin(car.yaw))
  const rx=(width*c+length*s)/2,rz=(width*s+length*c)/2
  const dx=Math.max(0,car.x+rx-bounds.maxX)-Math.max(0,bounds.minX-car.x+rx)
  const dz=Math.max(0,car.z+rz-bounds.maxZ)-Math.max(0,bounds.minZ-car.z+rz)
  if(dx || dz){
    const depth=Math.hypot(dx,dz)
    return {nx:dx/depth,nz:dz/depth,depth}
  }
  for(let i=0;i<blocks.length;i++){
    const b=blocks[i]
    if(car.x+rx<=b.minX || car.x-rx>=b.maxX || car.z+rz<=b.minZ || car.z-rz>=b.maxZ)continue
    const hit=contactOverlap(car,obstacles[i])
    if(hit)return hit
  }
  return null
}

// Clip the whole arm against the lots. At a junction the camera itself
// can be on pavement while the sightline passes through a corner building.
function clipCamera({x,z},position){
  const dx=position.x-x,dz=position.z-z,pad=.38
  let t=1
  if(dx)t=Math.min(t,((dx>0?bounds.maxX-pad:bounds.minX+pad)-x)/dx)
  if(dz)t=Math.min(t,((dz>0?bounds.maxZ-pad:bounds.minZ+pad)-z)/dz)
  for(const b of blocks){
    const left=b.minX-pad,right=b.maxX+pad,top=b.minZ-pad,bottom=b.maxZ+pad
    if(!dx && (x<left || x>right) || !dz && (z<top || z>bottom))continue
    const enterX=dx?((dx>0?left:right)-x)/dx:-Infinity
    const leaveX=dx?((dx>0?right:left)-x)/dx:Infinity
    const enterZ=dz?((dz>0?top:bottom)-z)/dz:-Infinity
    const leaveZ=dz?((dz>0?bottom:top)-z)/dz:Infinity
    const enter=Math.max(enterX,enterZ)
    if(enter>=0 && enter<=Math.min(t,leaveX,leaveZ))t=enter
  }
  position.x=x+dx*t
  position.z=z+dz*t
  return position
}

// There is no lap station in touring. The one sample is a spawn frame
// for shared setup code. Maps and traffic use the entire graph above.
const start={...spawn,s:0,nx:1,nz:0,halfWidth,left:halfWidth,right:halfWidth}
export const city = {
  id:'city',surface:'asphalt',spawn,nodes,roads,blocks,bounds,halfWidth,
  locate,wallContact,clipCamera,barrierMaterial:()=>'concrete',
  length:0,centerline:[start],sample:()=>start,heightNear:()=>0
}
