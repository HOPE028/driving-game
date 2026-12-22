// node model/pack-addresses.mjs <directory with the credited GLBs> [key ...]
// This is an offline conversion. Only a nearby Max street ever needs its
// quantised exterior. Keep the original GLBs and their source photos local.
import {join} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {bankWalls} from './bank-walls.mjs'
import {foundry} from './foundry.mjs'
import {readBuilding,rgba,webp} from './building-source.mjs'

const output=fileURLToPath(new URL('../models/county/',import.meta.url))

// Each fit maps source metres to the landmark's local U, height and depth.
// The compact binary uses signed 1/256 m steps and unsigned 16-bit UVs.
const addresses={
  parkBank:{
    file:'park_bank',
    bake:bankWalls
  },
  harborMill:{
    file:'abandoned_factory',
    bake:foundry
  },
  tubeWorks:{
    file:'vaccume_tube_factory',
    // The painted edge bleeds nine thousandths of a tile beyond the top.
    clampTop:true,
    fit:(x,y,z)=>[x+15.92,y+1.71,22-(z+.805)],
    wrap:true,
    sheets:[[0,2048,2048]]
  },
  marlowe:{
    file:'apartmen_building',
    fit:(x,y,z)=>[z*1.35,(y-.3)*1.35+.071,13+x*1.35],
    // Brick, cornices, and joinery. The game supplies its
    // own stairs, panes, entrance and lettering in place of the adverts.
    keep:p=>p.index<2&&![4,209,211,219,221,223,225,227,229,231,233,235,237].includes(p.id),
    wrap:true,
    // Remove the unused advert from the trim sheet before packing.
    sheets:[[0,2048,2048],[4,2048,1024,436]]
  },
  borough:{
    file:'aizuwakamatsu_city_hall_ver_2024',
    fit:(x,y,z)=>[-(x+10.335)*1.92,(y-1.15)*1.92+.04,39+(z+5.615)*1.92],
    // The original aerial alone uses over 20,000 triangles.
    keep:p=>p.texture===0&&p.id<404&&p.id!==10&&p.id!==165,
    sheets:[[0,1024,1024]]
  },
  atelier:{
    file:'fachada_crtr_new_york',
    fit:(x,y,z)=>[(x-.305)*1.98,y*1.98+.06,10-(z+.095)*1.98],
    keep:p=>p.texture===0,
    // The return used opaque white cards in place of the shop windows.
    // Remove only those coplanar panes to open the matching display cases.
    discard:points=>[[8.17,6.83,8.97],[8.17,11.57,13.79],[7.84,3.52,5.93],[7.84,15.37,17.76]]
      .some(([wall,left,right])=>points.every(([u,h,v])=>
        Math.abs(u-wall)<.014&&v>=left-.011&&v<=right+.011&&h>=1.2&&h<4.722)),
    sheets:[[0,1536,1536]]
  },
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
  for(const [t,w,h,blank=0] of sheets){
    if(w!==width)throw Error('Different sheet width')
    const color=rgba(src.image(t),w,h)
    if(blank)color.fill(Buffer.from([66,62,57,255]),0,blank*w*4)
    color.copy(pixels,y*w*4)
    areas.set(t,[0,y/height,1,h/height])
    y+=h
  }
  return {areas,photo:webp(pixels,width,height,94)}
}

function pack(spec,src){
  const {areas,photo,emit}=spec.bake?spec.bake(src):atlas(src,spec.sheets)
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
  if(emit)emit(vertex,triangle)
  else for(const part of src.parts){
    if(spec.keep&&!spec.keep(part))continue
    const [u,v,w,h]=areas.get(part.texture)
    const {P,U,I}=part.load()
    const cache=new Int32Array(P.length/3).fill(-1)
    function idx(i){
      if(cache[i]<0){
        const p=spec.fit(P[i*3],P[i*3+1],P[i*3+2])
        // GC02 uses the same vertex stride as GC01. Horizontal UVs
        // occupy sixteen repeats. The seven-tile bias is an integer
        // so that wrapping preserves the location of every joint.
        const a=U[i*2],b=spec.clampTop?Math.max(0,U[i*2+1]):U[i*2+1]
        cache[i]=vertex(...p,u+w*(spec.wrap?(a+7)/16:a),v+h*b)
      }
      return cache[i]
    }
    for(let i=0;i<I.length;i+=3){
      if(spec.discard&&spec.discard([I[i],I[i+1],I[i+2]].map(j=>spec.fit(P[j*3],P[j*3+1],P[j*3+2]))))continue
      triangle(idx(I[i]),idx(I[i+1]),idx(I[i+2]))
    }
  }
  const wide=ids.size>65535
  if(!indices.length||wide&&spec.wrap)throw Error('Invalid address layout')
  const format=wide?0x33304347:spec.wrap?0x32304347:0x31304347
  const header=Buffer.from(new Uint32Array([format,ids.size,indices.length]).buffer)
  // A single atlas can exceed 64K vertices at a large industrial site.
  // GC03 aligns its 32-bit indices, but preserves the compact vertex data.
  if(wide&&points.length%2)points.push(0)
  const body=Buffer.from(Uint16Array.from(points).buffer)
  const faces=Buffer.from((wide?Uint32Array:Uint16Array).from(indices).buffer)
  const bytes=gzipSync(Buffer.concat([header,body,faces,photo]),{level:9})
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
