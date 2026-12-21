// node model/pack-addresses.mjs <directory with the credited GLBs> [key ...]
// This is an offline conversion. Only a nearby Max street ever needs its
// quantised exterior. Keep the original GLBs and their source photos local.
import {join} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {readBuilding,rgba,webp} from './building-source.mjs'

const output=fileURLToPath(new URL('../models/county/',import.meta.url))

// Each fit maps source metres to the landmark's local U, height and depth.
// The compact binary uses signed 1/256 m steps and unsigned 16-bit UVs.
const addresses={
  printshop:{
    file:'abadoned_building__lowpoly',
    fit:(x,y,z)=>[x*1.94,.046+y*1.94,10-z*1.94],
    sheets:[[0,1024,512],[2,1024,512],[1,1024,512]]
  },
  gasoline:{
    file:'old_gas_station',
    fit:(x,y,z)=>[(z-425)*.0165,(y-8)*.0165+.08,18+(x-210)*.0165],
    // The street supplies its own road, lights, utility poles and wires.
    keep:p=>p.index===0&&![7,53,103,107,109,135].includes(p.id),
    sheets:[[0,1024,1024]]
  }
}

function atlas(src,sheets){
  const width=sheets[0][1],height=sheets.reduce((t,s)=>t+s[2],0)
  const pixels=Buffer.alloc(width*height*4)
  const areas=new Map()
  let y=0
  for(const [t,w,h] of sheets){
    if(w!==width)throw Error('Different sheet width')
    const color=rgba(src.image(t),w,h)
    color.copy(pixels,y*w*4)
    areas.set(t,[0,y/height,1,h/height])
    y+=h
  }
  return {areas,photo:webp(pixels,width,height,94)}
}

function pack(spec,src){
  const {areas,photo}=atlas(src,spec.sheets)
  const points=[],ids=new Map(),indices=[]
  function vertex(x,y,z,u,v){
    const q=[x,y,z].map(n=>Math.round(n*256))
    if(!q.every(n=>n>=-32768&&n<=32767))throw Error('Address outside grid')
    for(const t of [u,v]){
      if(!(t>=-.001&&t<=1.001))throw Error('Texture outside sheet '+t)
      q.push(Math.round(Math.min(1,Math.max(0,t))*65535))
    }
    const key=q.join(',')
    if(ids.has(key))return ids.get(key)
    const id=ids.size
    ids.set(key,id)
    points.push(...q)
    return id
  }
  function triangle(a,b,c){
    if(a!==b&&b!==c&&c!==a)indices.push(a,b,c)
  }
  for(const part of src.parts){
    if(spec.keep&&!spec.keep(part))continue
    const [u,v,w,h]=areas.get(part.texture)
    const {P,U,I}=part.load()
    const cache=new Int32Array(P.length/3).fill(-1)
    function idx(i){
      if(cache[i]<0){
        const p=spec.fit(P[i*3],P[i*3+1],P[i*3+2])
        cache[i]=vertex(...p,u+w*U[i*2],v+h*U[i*2+1])
      }
      return cache[i]
    }
    for(let i=0;i<I.length;i+=3)triangle(idx(I[i]),idx(I[i+1]),idx(I[i+2]))
  }
  if(ids.size>65535||!indices.length)throw Error('Address needs a smaller exterior')
  const header=Buffer.from(new Uint32Array([0x31304347,ids.size,indices.length]).buffer)
  const body=Buffer.from(Uint16Array.from(points.concat(indices)).buffer)
  const bytes=gzipSync(Buffer.concat([header,body,photo]),{level:9})
  return {vertices:ids.size,triangles:indices.length/3,bytes}
}

const [dir,...chosen]=process.argv.slice(2)
if(!dir)throw Error('Expected local source directory')
mkdirSync(output,{recursive:true})
for(const key of chosen.length?chosen:Object.keys(addresses)){
  const spec=addresses[key],src=readBuilding(join(dir,spec.file+'.glb'))
  try{
    const {vertices,triangles,bytes}=pack(spec,src)
    writeFileSync(join(output,key+'.bin'),bytes)
    console.log(key,vertices,'vertices,',triangles,'triangles,',bytes.length,'bytes')
  }finally{src.close()}
}
