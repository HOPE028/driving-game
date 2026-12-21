import {gotham} from './gotham-layout.js'

// See model/pack-gotham.mjs. Decode only on entry to this district.
export function decodeBuildings(buffer){
  const data=new DataView(buffer)
  const invalid=()=>{throw Error('Invalid Gotham building data')}
  if(new TextDecoder().decode(new Uint8Array(buffer,0,Math.min(8,buffer.byteLength)))!=='GOTHAM01')invalid()
  const buildings=[]
  for(let k=8;k<buffer.byteLength;){
    if(k+6>buffer.byteLength)invalid()
    const n=data.getUint16(k,true),lot=data.getInt16(k+2,true),height=data.getUint16(k+4,true)/10
    k+=6
    if(n<3||k+4*n>buffer.byteLength||lot< -1||lot>=gotham.blocks.length||!height)invalid()
    const ring=[]
    for(let i=0;i<n;i++,k+=4)ring.push([data.getInt16(k,true)/10,data.getInt16(k+2,true)/10])
    buildings.push({lot,height,ring})
  }
  if(!buildings.length)invalid()
  return buildings
}

export async function loadBuildings(){
  const response=await fetch(new URL('./models/gotham.bin',import.meta.url))
  if(!response.ok)throw Error('Could not load Gotham buildings')
  return decodeBuildings(await response.arrayBuffer())
}

// The ring runs clockwise as seen from above. Keep collision geometry
// just inside the actual shell, including the slanted Broadway frontage.
export function buildingFaces({lot,ring},height,solids){
  const block=gotham.blocks[lot],walls=[]
  for(let i=0;i<ring.length;i++){
    const [a,b]=ring[i],[u,v]=ring[(i+1)%ring.length]
    const x=(a+u)/2,z=(b+v)/2,w=Math.hypot(u-a,v-b)
    if(!w)continue
    const dx=(u-a)/w,dz=(v-b)/w
    const front=block?.edges.some(e=>e.dx*dx+e.dz*dz< -.74&&(z-e.z)*e.dx-(x-e.x)*e.dz<13)
    if(block)solids.addBox(x+.45*dz,z-.45*dx,w+.04,.9,height,Math.atan2(-dz,dx))
    walls.push({x,z,dx,dz,w,h:height,front})
  }
  return walls
}
