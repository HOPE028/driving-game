import {BufferAttribute,BufferGeometry,Color,Mesh} from 'three'
import {boundQuadSections} from './scenery-culling.js'

// A sash might have 60 tiny faces. Almost every shared corner changes
// colour at a fold. Write this one world-lit, untextured finish directly
// into typed arrays instead of looking up every corner in the tile cache.
const linear=new Float64Array(256)
const swatch=new Color()
for(let i=0;i<256;i++)linear[i]=swatch.setHex(i).b

// Linear colour can use 16 bits per channel. An emissive or overbright
// group keeps its original floating-point range.
function colors(rgb,count,pack){
  if(pack){
    const data=new Uint16Array(count)
    for(let i=0;i<count;i+=12){
      const r=rgb[i],g=rgb[i+1],b=rgb[i+2]
      if(Math.max(r,g,b)>1||Math.min(r,g,b)<0)break
      data[i]=data[i+3]=data[i+6]=data[i+9]=Math.round(r*65535)
      data[i+1]=data[i+4]=data[i+7]=data[i+10]=Math.round(g*65535)
      data[i+2]=data[i+5]=data[i+8]=data[i+11]=Math.round(b*65535)
      if(i+12===count)return new BufferAttribute(data,3,true)
    }
  }
  return new BufferAttribute(rgb.slice(0,count),3)
}

// Every trim quad uses the same immutable two triangles. Share the
// index pattern on the CPU, including for rows not yet seen. Each draw
// has its own attribute so an upload or disposal affects only that row.
let small,large
function corners(count){
  const wide=count*4>=65536
  let indices=wide?large:small
  if(!indices||indices.length<count*6){
    const Index=wide?Uint32Array:Uint16Array
    const n=2**Math.ceil(Math.log2(count))
    indices=new Index(n*6)
    for(let i=0,v=0;i<indices.length;i+=6,v+=4){
      indices[i]=indices[i+3]=v
      indices[i+1]=v+1
      indices[i+2]=indices[i+4]=v+2
      indices[i+5]=v+3
    }
    if(wide)large=indices
    else small=indices
  }
  return new BufferAttribute(indices.subarray(0,count*6),1)
}

// These meshes have no moving parts. Store the closest trim in a local
// grid, translated and scaled by the mesh's ordinary world transform.
// A power-of-two step keeps shared vertices on the same grid and avoids
// adding any rounding from the scale itself. Cap the error at 1 mm per
// axis. Very wide groups retain their original world floats.
function localTrim(mesh,points){
  const g=mesh.geometry,box=g.boundingBox
  const {min,max}=box
  const origin=mesh.position.copy(min).floor()
  const step=n=>2**Math.ceil(Math.log2(Math.max(1,n)/65535))
  const sx=step(max.x-origin.x),sy=step(max.y-origin.y),sz=step(max.z-origin.z)
  if(Math.max(sx,sy,sz)>1/512){
    origin.set(0,0,0)
    return false
  }
  const xyz=new Uint16Array(points.length)
  for(let i=0;i<points.length;i+=3){
    xyz[i]=Math.round((points[i]-origin.x)/sx)
    xyz[i+1]=Math.round((points[i+1]-origin.y)/sy)
    xyz[i+2]=Math.round((points[i+2]-origin.z)/sz)
  }
  mesh.scale.set(sx,sy,sz)
  mesh.updateMatrix()
  mesh.matrixWorld.copy(mesh.matrix)
  g.setAttribute('position',new BufferAttribute(xyz,3))
  // Block culling and streaming use world metres. Three's own volume
  // has to be in object coordinates for projection and draw sorting.
  mesh.userData.streetBounds=box.clone().expandByScalar(.001)
  min.sub(origin).divide(mesh.scale).round()
  max.sub(origin).divide(mesh.scale).round()
  box.getBoundingSphere(g.boundingSphere)
  return true
}

export function trimBatch({name,mat},pack=false,{local=false}={}){
  let xyz=new Float32Array(12*2048),rgb=new Float32Array(xyz.length),offset=0
  function grow(){
    const a=new Float32Array(xyz.length*2),b=new Float32Array(a.length)
    a.set(xyz)
    b.set(rgb)
    xyz=a
    rgb=b
  }
  function quad(a,b,c,d,tint=0xffffff,uv,gain=1){
    if(offset===xyz.length)grow()
    const i=offset
    xyz[i]=a[0]
    xyz[i+1]=a[1]
    xyz[i+2]=a[2]
    xyz[i+3]=b[0]
    xyz[i+4]=b[1]
    xyz[i+5]=b[2]
    xyz[i+6]=c[0]
    xyz[i+7]=c[1]
    xyz[i+8]=c[2]
    xyz[i+9]=d[0]
    xyz[i+10]=d[1]
    xyz[i+11]=d[2]
    rgb[i]=rgb[i+3]=rgb[i+6]=rgb[i+9]=linear[tint>>16&255]*gain
    rgb[i+1]=rgb[i+4]=rgb[i+7]=rgb[i+10]=linear[tint>>8&255]*gain
    rgb[i+2]=rgb[i+5]=rgb[i+8]=rgb[i+11]=linear[tint&255]*gain
    offset+=12
  }
  function finish(root){
    if(!offset)return
    const g=new BufferGeometry()
    // Each row owns its upload. Recycling the scratch buffers or dropping
    // a row on the opposite shore cannot invalidate this row's attributes.
    const points=xyz.subarray(0,offset)
    g.setAttribute('position',new BufferAttribute(points,3))
    g.setAttribute('color',colors(rgb,offset,pack))
    g.setIndex(corners(offset/12))
    offset=0
    boundQuadSections(g)
    const mesh=new Mesh(g,mat)
    if(!local||!localTrim(mesh,points))g.attributes.position.array=points.slice()
    mesh.name=name
    mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false
    root.add(mesh)
    return mesh
  }
  return {quad,finish}
}
