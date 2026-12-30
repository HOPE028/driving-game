import * as T from './vendor/three.core.min.js'

// Keep the selected car's bodywork, glazing, lamps and wheels without six
// copies of its interior, textures, instruments or live mirror materials.
// The rigs bake exterior parts in chassis space and rims in hub space.
function trim(mesh){
  const m=mesh.material
  if(m.name==='Glass')return new T.Color(0x101d31)
  if(m.name==='Headlight')return new T.Color(0xd9eeff)
  if(m.name==='Mirror'||mesh.name==='Body_Mirrors')return new T.Color(0x889799)
  if(m.map)return new T.Color(0x292d34)
  return m.color
}

// Cluster vertices once per model, separately by finish so paint can't
// bleed into the glass. Use the original normals for smooth highlights.
export function shell(parts,resolution,decals=false,rigged=false){
  const marks=decals?[]:null
  const hubs=rigged?[]:null
  const surfaces=parts[0]?.finish!=null?[]:null
  const xyz=[],normals=[],colors=[],counts=[],indices=[[],[],[]]
  for(const {mesh,center,finish} of parts){
    const {geometry:g,material:m}=mesh
    const slot=m.name==='Paint'?1:m.name==='Brake'||m.name==='Tail'?2:0
    const tint=trim(mesh)
    const print=m.name==='Wing'?1:m.name==='Sidewall'?2:m.name==='Paint'?3:0
    // Keep small parts (mirrors, badges, wheel nuts and headlamps) intact.
    // They cost little, but a single grid cell can swallow a whole badge.
    // The Gotham GLBs split the rims and chrome into many small
    // primitives. Keep their lamp lenses, signs and windows intact,
    // but simplify the individual spokes even in small primitives.
    const threshold=surfaces&&(finish<2||finish>7)?20:400
    const cells=resolution&&g.index.count>3*threshold?new Map():null
    const scale=m.name==='Brake'?85:slot===2?42:finish===1?Math.max(8,resolution):resolution
    const {position:p,normal:n,wheelHub}=g.attributes
    const remap=new Uint32Array(p.count)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)+(center?.x??0),y=p.getY(i)+(center?.y??0),z=p.getZ(i)+(center?.z??0)
      const key=cells&&Math.round(x*scale)+512*(Math.round(y*scale)+512*(Math.round(z*scale)+512*(wheelHub?.getW(i)??0)))
      let j=cells?.get(key)
      if(j===undefined){
        j=counts.length
        cells?.set(key,j)
        counts.push(0);xyz.push(0,0,0);normals.push(0,0,0)
        colors.push(tint.r,tint.g,tint.b)
        if(surfaces)surfaces.push(finish)
        if(hubs){
          if(wheelHub)hubs.push(wheelHub.getX(i),wheelHub.getY(i),wheelHub.getZ(i),wheelHub.getW(i))
          else hubs.push(0,0,0,0)
        }
        if(marks){
          const uv=g.attributes.uv
          marks.push(uv?.getX(i)??0,uv?.getY(i)??0,print)
        }
      }
      remap[i]=j;counts[j]++
      xyz[3*j]+=x;xyz[3*j+1]+=y;xyz[3*j+2]+=z
      normals[3*j]+=n.getX(i);normals[3*j+1]+=n.getY(i);normals[3*j+2]+=n.getZ(i)
    }
    const ix=g.index.array
    for(let i=0;i<ix.length;i+=3){
      const a=remap[ix[i]],b=remap[ix[i+1]],c=remap[ix[i+2]]
      if(a===b||b===c||a===c)continue
      // The Porsche's glass includes its lamp covers. Expose the lamps.
      if(m.name==='Glass'&&Math.abs(p.getZ(ix[i]))>1.75)continue
      indices[slot].push(a,b,c)
    }
  }
  for(let i=0;i<xyz.length;i++)xyz[i]/=counts[Math.floor(i/3)]
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.normalizeNormals()
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  if(hubs)geometry.setAttribute('wheelHub',new T.Float32BufferAttribute(hubs,4))
  if(surfaces)geometry.setAttribute('finish',new T.BufferAttribute(new Uint8Array(surfaces),1))
  if(marks)geometry.setAttribute('racePrint',new T.Float32BufferAttribute(marks,3))
  geometry.setIndex(indices[0].concat(indices[1],indices[2]))
  let start=0
  for(let i=0;i<indices.length;i++){
    if(indices[i].length)geometry.addGroup(start,indices[i].length,i)
    start+=indices[i].length
  }
  return geometry
}
