// node model/pack-freight.mjs <directory with the credited GLBs>
// The game only needs the outside of each stack. Bake the corrugation,
// stencils and hinges once, then put the cars and trains on the same sheet.
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {Box3,Vector3} from '../vendor/three.core.min.js'
import {readBuilding,rgba,webp,elevation} from './building-source.mjs'

const width=2560,height=2048,atlas=Buffer.alloc(width*height*4,58)
for(let i=3;i<atlas.length;i+=4)atlas[i]=255
const folder=process.argv[2],models=[],arrays=[],panels=[]
const round=Math.round

function source(name,visit){
  const file=readBuilding(join(folder,name+'.glb'))
  try{visit(file)}finally{file.close()}
}

// Extend edge colours through each gutter so distant mips stay clean.
function paste(pixels,x,y,w,h){
  for(let v=-4;v<h+4;v++){
    const row=Math.min(h-1,Math.max(v,0))*w
    for(let u=-4;u<w+4;u++){
      const j=4*((y+v)*width+x+u)
      const i=4*(row+Math.min(w-1,Math.max(u,0)))
      for(let k=0;k<3;k++)atlas[j+k]=pixels[i+k]
    }
  }
  return [(x+.5)/width,(y+.5)/height,(x+w-.5)/width,(y+h-.5)/height]
}
const photo=(src,n,x,y,size)=>paste(rgba(src.image(n),size-8),x+4,y+4,size-8,size-8)

// Retain indexed shapes for the rolling stock and wrecks. Their common
// axis is local X. Centre them on the axles and sit the tyres on ground.
function chassis(parts,maps,length){
  const box=parts.reduce((b,p)=>b.union(p.bounds),new Box3())
  const c=box.getCenter(new Vector3()),size=box.getSize(new Vector3())
  const scale=length?length/size.z:1
  const points=[],faces=[],ids=new Map()
  for(const part of parts){
    const {P,I,U}=part.load(),[x,y,X,Y]=maps[part.texture]
    const a=new Vector3(),b=new Vector3(),d=new Vector3()
    for(let j=0;j<I.length;j+=3){
      a.fromArray(P,3*I[j])
      b.fromArray(P,3*I[j+1]).sub(a)
      d.fromArray(P,3*I[j+2]).sub(a)
      b.cross(d).normalize()
      const gain=part.texture===3?132:round(179+45*b.y+24*b.x-10*b.z)
      for(let k=j;k<j+3;k++){
        const i=I[k],u=Math.max(0,Math.min(1,U[i*2])),v=Math.max(0,Math.min(1,U[i*2+1]))
        const corner=[(P[3*i+2]-c.z)*1024*scale,(P[3*i+1]-box.min.y)*1024*scale,
          (P[3*i]-c.x)*1024*scale,(x+u*(X-x))*65535,(y+v*(Y-y))*65535,gain].map(round)
        const key=corner.join(',')
        if(!ids.has(key)){
          ids.set(key,points.length/6)
          points.push(...corner)
        }
        faces.push(ids.get(key))
      }
    }
  }
  if(ids.size>65535)throw Error('Too many vertices')
  arrays.push(Buffer.from(new Uint16Array(points).buffer),Buffer.from(new Uint16Array(faces).buffer))
  models.push([ids.size,faces.length,...[size.z,size.y,size.x].map(v=>round(v*scale*1000)/1000)])
}

source('train_pack_lowpoly',src=>{
  const maps=[photo(src,0,0,0,832),photo(src,1,832,0,832)]
  for(const part of src.parts)chassis([part],maps)
})
for(const [k,name] of ['old_rusty_car','old_rusty_car_2'].entries()){
  source(name,src=>{
    const maps={0:photo(src,0,1664,784*k,784),3:photo(src,3,1664+448*k,1568,448)}
    chassis(src.parts.slice(0,2),maps,k?4.82:5.06)
  })
}

function panel(src,part,angle,span,depth,h){
  const {x,y,z}=part.bounds.getCenter(new Vector3())
  const col=panels.length%2,row=Math.floor(panels.length/2)
  const tile=(offset,w,metres,a)=>{
    const {pixels}=elevation(src,{x,y,z,w:metres*.995,h:h*.995,angle:a,
      width:w-8,height:126,keep:p=>p===part,resolution:1536,background:[36,41,49,255]})
    return paste(pixels,832*col+4+offset,836+134*row,w-8,126)
  }
  panels.push([tile(0,576,span,angle),tile(576,128,depth,angle+Math.PI/2),tile(704,128,depth,angle-Math.PI/2)])
}
source('container_pack',src=>{
  for(const i of [3,6,9,15,27,30,33,58,0,12,18,21,24]){
    const p=src.parts[i],size=p.bounds.getSize(new Vector3())
    panel(src,p,0,size.x,size.z,size.y)
  }
})
source('shipping_containers',src=>{
  const angles=[Math.PI/2,1.58096,1.74123,.06751]
  for(const [i,p] of src.parts.entries())panel(src,p,angles[i],6.02,2.43,2.59)
})
source('container',src=>panel(src,src.parts[0],Math.PI/2,273.28,98.03,97.07))

const picture=webp(atlas,width,height,93)
const directory=Buffer.from(JSON.stringify({models,panels}))
const bytes=Buffer.concat([Buffer.from('GY01'),Buffer.from(Uint32Array.of(directory.length).buffer),
  directory,Buffer.alloc(directory.length%2),...arrays,picture])
const packed=gzipSync(bytes,{level:9})
writeFileSync(new URL('../models/county/freight.bin',import.meta.url),packed)
console.log(models.length,'vehicles',panels.length,'containers',packed.length,'bytes')
