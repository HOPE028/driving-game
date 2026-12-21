// node model/pack-gotham.mjs /path/to/new_york_central_park_upper_manhattan_usa.glb
// New York by jack.simmons, CC BY 4.0. See CREDITS.md for provenance.
// Ship only the outlines and heights needed to build the night district.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gotham,clip,east,south} from '../gotham-layout.js'

const source=readFileSync(process.argv[2])
if(createHash('sha256').update(source).digest('hex')!==
   '5dcbd23cd563b834e064e48d068879add31ca70d439ead2adfc62aab4d37c241')
  throw Error('Unexpected Manhattan GLB')
const size=source.readUInt32LE(12)
const gltf=JSON.parse(source.toString('utf8',20,20+size))
function data(id){
  const a=gltf.accessors[id],v=gltf.bufferViews[a.bufferView]
  const Type={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
  return new Type(source.buffer,source.byteOffset+size+28+(v.byteOffset||0)+(a.byteOffset||0),
    a.count*(a.type==='SCALAR'?1:3))
}
const angle=28.93*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
const {minX,maxX,minZ,maxZ}=gotham.bounds
const pieces=[]
function area(ring){
  return ring.reduce((sum,[x,z],i)=>{
    const [u,v]=ring[(i+1)%ring.length]
    return sum+(x*v-z*u)/2
  },0)
}
function simplify(points){
  // Quantise to decimetres and remove short edges and collinear survey points.
  const out=points.map(([x,z])=>[Math.round(10*x),Math.round(10*z)])
  for(let i=0;i<out.length&&out.length>=3;){
    const [x,z]=out[(i+out.length-1)%out.length],[u,v]=out[(i+1)%out.length]
    const [a,b]=out[i]
    if(Math.hypot(x-a,z-b)<6||Math.abs((u-x)*(b-z)-(v-z)*(a-x))<=2*Math.hypot(x-u,z-v)){
      out.splice(i,1)
      i=Math.max(0,i-1)
    }else i++
  }
  return out
}
function pack(polygon,h){
  if(area(polygon)>-15)return // inside rings and roof furniture
  const x=polygon.reduce((sum,p)=>sum+p[0],0)/polygon.length
  const z=polygon.reduce((sum,p)=>sum+p[1],0)/polygon.length
  const outside=Math.max(minX-x,x-maxX,minZ-z,z-maxZ)
  if(outside>260||outside>80&&h<28)return
  let lot=-1,points
  if(outside>0){
    // Keep a second row of silhouettes beyond the playable area.
    if(polygon.some(([u,v])=>Math.max(minX-u,u-maxX,minZ-v,v-maxZ)<6))return
    if(polygon.some(([u,v])=>v<minZ&&Math.abs(u)<14||u>maxX&&Math.abs(v-gotham.highway.east.z)<14))return
    points=polygon
  }else{
    let best=0
    for(const [i,block] of gotham.blocks.entries()){
      if(x<block.l-6||x>block.r+6||z<block.a-6||z>block.b+6)continue
      let cut=polygon
      for(const edge of block.edges)cut=clip(cut,edge,3.8)
      const a=-area(cut)
      if(a<=best)continue
      best=a
      points=cut
      lot=i
    }
    if(!points)return
  }
  const ring=simplify(points)
  if(ring.length<3||area(ring)>-1500)return
  // Each record stores vertex count, block (-1 for backdrop), height,
  // then clockwise x/z pairs. Coordinates and height are in decimetres.
  const bytes=Buffer.alloc(6+4*ring.length)
  bytes.writeUInt16LE(ring.length,0)
  bytes.writeInt16LE(lot,2)
  bytes.writeUInt16LE(Math.round(h*10),4)
  ring.forEach(([u,v],i)=>{
    bytes.writeInt16LE(u,6+i*4)
    bytes.writeInt16LE(v,8+i*4)
  })
  pieces.push(bytes)
}

for(const mesh of gltf.meshes){
  if(!mesh.name.startsWith('Areas:building'))continue
  const prim=mesh.primitives[0],pos=data(prim.attributes.POSITION),ix=data(prim.indices)
  const edges=new Map()
  // The exporter splits some vertices along hard normals. Use position
  // keys so equal and opposite roof edges cancel even at those seams.
  function add(a,b){
    const x=pos[a]+','+pos[a+1]+','+pos[a+2],y=pos[b]+','+pos[b+1]+','+pos[b+2]
    if(edges.get(y)?.delete(x))return
    if(!edges.has(x))edges.set(x,new Map())
    edges.get(x).set(y,a)
  }
  for(let i=0;i<ix.length;i+=3){
    const a=3*ix[i],b=3*ix[i+1],d=3*ix[i+2]
    const h=pos[a+2]
    if(h<4||h!==pos[b+2]||h!==pos[d+2])continue
    const x=east(pos[a]*c-pos[a+1]*s),z=south(-pos[a]*s-pos[a+1]*c)
    if(x<minX-480||x>maxX+480||z<minZ-480||z>maxZ+480)continue
    add(a,b)
    add(b,d)
    add(d,a)
  }
  for(const [start,links] of edges)while(links.size){
    const ring=[]
    let key=start
    while(edges.get(key)?.size){
      const step=edges.get(key),[next,i]=step.entries().next().value
      step.delete(next)
      ring.push([east(pos[i]*c-pos[i+1]*s),south(-pos[i]*s-pos[i+1]*c)])
      key=next
      if(key===start){
        pack(ring,pos[i+2])
        break
      }
    }
  }
}
const output=Buffer.concat([Buffer.from('GOTHAM01'),...pieces])
writeFileSync(new URL('../models/gotham.bin',import.meta.url),output)
console.log(pieces.length,'footprints,',output.length,'bytes')
