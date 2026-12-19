import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Frustum,Matrix4,Scene,PerspectiveCamera,Texture,Vector3,BufferAttribute,BufferGeometry} from '../vendor/three.core.min.js'
import {Batch,shareColors,localIndices} from '../scenery.js'
import {cullScenery} from '../scenery-culling.js'

function panel(b,x,z,tint=0xffffff,uv=[0,0,1,1]){
  b.quad([x,0,z],[x+1,0,z],[x+1,1,z],[x,1,z],tint,uv)
}

test('large tiled scenery reuses local corners with unchanged shader inputs, bounds and ordering',()=>{
  const batch=new Batch('Illuminated panels',new Texture())
  for(let i=0;i<17000;i++)panel(batch,i,0,i%2?0xa0b0c0:0x405060,[-7,0,1,2])
  batch.parts={name:'craft',ids:Uint16Array.from({length:68000},(_,i)=>i%320)}
  const mesh=batch.finish(new Scene(),true,1000)
  shareColors(mesh)
  const tiles=[mesh,...mesh.children].map(m=>m.geometry),attrs={...mesh.geometry.attributes}
  const originals=tiles.map(g=>({indices:g.index.array,bounds:g.boundingSphere.clone()}))
  assert.equal(attrs.position.count,68000)
  assert.ok(attrs.color.palette)
  localIndices(mesh)
  assert.equal(tiles[0].attributes.position,tiles[1].attributes.position)
  assert.notEqual(tiles[0].attributes.position,tiles.at(-1).attributes.position)
  for(const [t,g] of tiles.entries()){
    const {indices,bounds}=originals[t]
    assert.ok(g.index.array instanceof Uint16Array)
    assert.equal(g.index.count,indices.length)
    assert.deepEqual(g.boundingSphere,bounds)
    for(const [key,source] of Object.entries(attrs)){
      const local=g.attributes[key]
      assert.equal(local.name,source.name)
      assert.equal(local.array.constructor,source.array.constructor)
      assert.equal(local.normalized,source.normalized)
      assert.equal(local.palette,source.palette)
      for(let i=0;i<indices.length;i++){
        const start=g.index.array[i]*local.itemSize,old=indices[i]*source.itemSize
        for(let j=0;j<local.itemSize;j++)assert.equal(local.array[start+j],source.array[old+j])
      }
    }
  }
})

test('a tile larger than 65535 corners keeps wide indices while a small neighbour can shrink',()=>{
  const batch=new Batch('Very dense block',new Texture())
  for(let i=0;i<16385;i++)panel(batch,i,0)
  const mesh=batch.finish(new Scene(),true,16384)
  localIndices(mesh)
  assert.ok(mesh.geometry.index.array instanceof Uint32Array)
  assert.equal(mesh.geometry.index.array.at(-1),65535)
  const g=mesh.children[0].geometry
  assert.ok(g.index.array instanceof Uint16Array)
  assert.deepEqual([...g.index.array],[0,1,2,0,2,3])
  assert.equal(g.attributes.position.getX(0),16384)
})

test('keep shared buffers when duplicating the boundary costs more than shorter indices save',()=>{
  const batch=new Batch('Overlapping panels')
  panel(batch,0,0)
  const mesh=batch.finish(new Scene()),tile=mesh.clone()
  const p=new BufferAttribute(new Float32Array(65536*3),3)
  mesh.geometry.setAttribute('position',p)
  const a=new BufferAttribute(Uint32Array.from({length:65535},(_,i)=>i),1)
  const b=new BufferAttribute(Uint32Array.from({length:65535},(_,i)=>i+1),1)
  mesh.geometry.setIndex(a)
  tile.geometry=new BufferGeometry()
  tile.geometry.setAttribute('position',p)
  tile.geometry.setIndex(b)
  mesh.add(tile)
  localIndices(mesh)
  assert.equal(mesh.geometry.index,a)
  assert.equal(tile.geometry.index,b)
  assert.equal(tile.geometry.attributes.position,p)
})

test('packed scenery shares exact corners but preserves UV and baked color seams',()=>{
  const batch=new Batch('Wall',new Texture())
  panel(batch,0,-5)
  panel(batch,1,-5,0xffffff,[1,0,2,1]) // two shared corners
  panel(batch,2,-5)                   // wrapped texture seam
  panel(batch,3,-5,0x808080,[1,0,2,1])
  const source=batch.idx.slice(),pos=batch.pos.slice(),uv=batch.uv.slice(),col=batch.col.slice()
  const {geometry:g}=batch.finish(new Scene())
  assert.equal(g.attributes.position.count,14)
  for(const a of [batch.idx,batch.pos,batch.uv,batch.col])assert.equal(a.length,0)
  for(const [i,v] of source.entries()){
    const vertex=g.index.getX(i)
    for(const [key,a,offset,n] of [
      ['position',pos,3*v,3],['uv',uv,2*v,2],['color',col,3*v,3],
    ]){
      const actual=g.attributes[key].array.slice(vertex*n,vertex*n+n)
      assert.deepEqual([...actual],a.slice(offset,offset+n).map(Math.fround))
    }
  }
})

test('a different per-corner normal or lighting value prevents sharing just that corner',()=>{
  const batch=new Batch('Hills')
  panel(batch,0,-4)
  panel(batch,1,-4)
  batch.col.splice(-12,3,.25,.5,.75)
  const {geometry:g}=batch.finish(new Scene())
  assert.equal(g.attributes.position.count,7)
  const a=g.index.getX(1),b=g.index.getX(6)
  assert.notEqual(a,b)
  assert.deepEqual([...g.attributes.color.array.slice(3*b,3*b+3)],[.25,.5,.75])
  assert.equal(g.index.getX(2),g.index.getX(11))
})

test('alternating faces can reuse earlier vertices without merging material seams',()=>{
  const batch=new Batch('Facade',new Texture())
  panel(batch,0,-4)
  panel(batch,0,-4,0x444444)
  panel(batch,0,-4)
  const {geometry:g}=batch.finish(new Scene())
  assert.equal(g.attributes.position.count,8)
  assert.deepEqual(g.index.array.slice(0,6),g.index.array.slice(12))
})

test('coincident corners share storage only within the same moving part',()=>{
  for(const [Ids,id] of [[Uint8Array,2],[Uint16Array,256]]){
    const batch=new Batch('Moorings')
    for(let i=0;i<3;i++)panel(batch,0,-4)
    batch.parts={name:'craft',ids:new Ids(12).fill(id,4)}
    const {geometry:g}=batch.finish(new Scene())
    assert.equal(g.attributes.position.count,8)
    assert.deepEqual([...g.attributes.craft.array],[0,0,0,0,id,id,id,id])
    for(let i=0;i<g.index.count;i++)
      assert.equal(g.attributes.craft.getX(g.index.getX(i)),i<6?0:id)
  }
})

test('a moving part just outside the frustum keeps its motion margin',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(90,1),meshes=[]
  for(const margin of [0,1]){
    const batch=new Batch('Quay')
    batch.mat.userData.motionMargin=margin
    for(let i=0;i<1280;i++)panel(batch,i<512?0:5.5,-5)
    meshes.push(batch.finish(scene))
  }
  const release=cullScenery(scene,meshes)
  scene.onBeforeRender(null,scene,camera)
  assert.equal(meshes[0].geometry.groups[0].count,512*6)
  assert.ok(!Array.isArray(meshes[1].material))
  scene.onAfterRender()
  release()
})

test('UVs use unnormalized bytes only when all coordinates fit exactly',()=>{
  for(const n of [0,1,12,255,-1,-5,-128,-129,.1,256]){
    const batch=new Batch('Signs',new Texture())
    panel(batch,0,-4,0xffffff,[0,0,n,1])
    const {geometry:{attributes:{uv}}}=batch.finish(new Scene())
    assert.equal(uv.array instanceof Uint8Array,[0,1,12,255].includes(n))
    assert.equal(uv.array instanceof Int8Array,[-1,-5,-128].includes(n))
    assert.equal(uv.normalized,false)
    assert.equal(uv.getX(1),Math.fround(n))
  }
  const signs=new Batch('Signs',new Texture())
  panel(signs,0,-4,0xffffff,[-1,0,255,1])
  const {geometry:{attributes:{uv}}}=signs.finish(new Scene())
  assert.ok(uv.array instanceof Float32Array)
  assert.equal(uv.getX(0),-1)
  assert.equal(uv.getX(1),255)
})

test('constant white and unused UVs take no storage, custom shaders keep their inputs',()=>{
  for(const custom of [false,'early','late']){
    const batch=new Batch('Panels')
    if(custom==='early')batch.mat.onBeforeCompile=()=>{}
    if(custom==='late')batch.shaderInputs=true
    panel(batch,0,-4)
    panel(batch,1,-4)
    const {geometry:g,material}=batch.finish(new Scene())
    assert.equal(!!g.attributes.uv,!!custom)
    assert.equal(!!g.attributes.color,!!custom)
    assert.equal(material.vertexColors,!!custom)
    assert.equal(g.attributes.position.count,custom?8:6)
  }
})

test('world projections discard unused UVs and keep every lighting height on shared edges',()=>{
  for(const inputs of ['world','height']){
    const sheet=new Batch('Fittings')
    sheet.shaderInputs=inputs
    panel(sheet,0,0,0xffffff,[0,-2,1,1])
    panel(sheet,1,0,0xffffff,[0,-2,1,1])
    panel(sheet,2,0,0xffffff,[0,0,1,1])
    const {geometry:g,material}=sheet.finish(new Scene())
    const {position,color,uv}=g.attributes
    assert.equal(color.count,position.count)
    if(inputs==='world'){
      assert.equal(position.count,8)
      assert.equal(uv,undefined)
    }else{
      assert.equal(position.count,9)
      assert.equal(material.defines.WALL_HEIGHT,1)
      assert.equal(uv.itemSize,1)
      assert.ok(uv.array instanceof Int8Array)
      assert.deepEqual(Array.from(g.index.array,i=>uv.getX(i)),[
        -2,-2,1,-2,1,1, -2,-2,1,-2,1,1, 0,0,1,0,1,1
      ])
    }
  }
})

test('a texture or a separate shader keeps the complete UV pair on a projected surface',()=>{
  for(const inputs of ['height','world'])for(const map of [null,new Texture()]){
    const batch=new Batch('Sign',map)
    if(!map)batch.mat.onBeforeCompile=()=>{}
    batch.shaderInputs=inputs
    panel(batch,0,0)
    panel(batch,1,0)
    const {geometry,material}=batch.finish(new Scene())
    assert.equal(geometry.attributes.uv.itemSize,2)
    assert.equal(geometry.attributes.uv.count,8)
    assert.equal(material.defines?.WALL_HEIGHT,undefined)
  }
})

test('shared baked colors round-trip through byte and two-byte indices without clipping',()=>{
  for(const distinct of [256,257,65536]){
    const batch=new Batch('Masonry')
    panel(batch,0,-4)
    const mesh=batch.finish(new Scene())
    const data=new Float32Array(65536*3)
    for(let i=0;i<65536;i++){
      data[3*i]=(i%distinct)/173
      data[3*i+1]=.1234567
      data[3*i+2]=1.25
    }
    const original=new BufferAttribute(data,3)
    mesh.geometry.setAttribute('color',original)
    mesh.material.vertexColors=true
    const compile=mesh.material.onBeforeCompile=shader=>{shader.original=true}
    shareColors(mesh)
    const attr=mesh.geometry.attributes.color
    if(distinct===65536){
      assert.equal(attr,original)
      assert.equal(mesh.material.onBeforeCompile,compile)
      continue
    }
    assert.equal(attr.array.BYTES_PER_ELEMENT,distinct===256?1:2)
    const {palette}=attr
    const table=palette.image.data
    assert.ok(table.byteLength+attr.array.byteLength<data.byteLength/2)
    for(let i=0;i<data.length;i++){
      const entry=attr.getX(Math.floor(i/3))
      assert.equal(table[4*entry+i%3],data[i])
    }
    const shader={uniforms:{},vertexShader:'#include <color_vertex>'}
    mesh.material.onBeforeCompile(shader)
    assert.equal(shader.original,true)
    assert.equal(shader.uniforms.bakedTints.value,palette)
    let disposed=false
    palette.addEventListener('dispose',()=>{disposed=true})
    mesh.material.dispose()
    assert.ok(disposed)
  }
})

test('tile spheres contain every remapped vertex, including shared edges across tiles',()=>{
  const batch=new Batch('Track')
  for(let i=0;i<2100;i++)panel(batch,i,-4)
  const mesh=batch.finish(new Scene(),true),p=new Vector3()
  const position=mesh.geometry.attributes.position
  assert.equal(position.count,4202)
  assert.equal(mesh.children.length,4)
  mesh.traverse(({geometry:g})=>{
    assert.equal(g.attributes.position,position)
    for(const index of g.index.array){
      p.fromBufferAttribute(position,index)
      assert.ok(g.boundingSphere.distanceToPoint(p)<1e-6)
    }
  })
})

test('a packed mesh retains large indices past the WebGL primitive restart value',()=>{
  const batch=new Batch('Long road',new Texture())
  for(let i=0;i<16385;i++)panel(batch,i,0)
  const {geometry:g}=batch.finish(new Scene())
  assert.ok(g.index.array instanceof Uint32Array)
  assert.equal(g.index.array.at(-1),65539)
})

test('fully visible, animated and translucent scenery keep their original draws',()=>{
  const scene=new Scene(),meshes=[]
  for(const type of ['static','callback','motion','transparent']){
    const batch=new Batch('Flags')
    if(type==='callback')batch.mat.onBeforeRender=()=>{}
    if(type==='motion')batch.mat.userData.vertexMotion=true
    if(type==='transparent')batch.mat.transparent=true
    // The second half would normally be culled. Only the static control
    // has every block in front of the camera.
    for(let i=0;i<1200;i++)panel(batch,0,type==='static'||i<512?-5:5)
    const indices=batch.idx.slice()
    const mesh=batch.finish(scene)
    if(type==='motion'||type==='transparent')assert.deepEqual([...mesh.geometry.index.array],indices)
    meshes.push(mesh)
  }
  const release=cullScenery(scene,meshes)
  scene.onBeforeRender(null,scene,new PerspectiveCamera())
  for(const mesh of meshes)assert.ok(!Array.isArray(mesh.material))
  scene.onAfterRender()
  release()
})

test('block bounds match Three across all clip planes and a partial final block',()=>{
  const batch=new Batch('Markers'),scene=new Scene(),camera=new PerspectiveCamera(60,1,.5,40)
  const blocks=[]
  for(let i=0;i<42;i++){
    const centre=new Vector3().setComponent(i%3,(i%6<3?1:-1)*(i<6?.15:i===41?15:i+2))
    const {x,y,z}=centre
    const count=i===41?13:128
    for(let j=0;j<count;j++)batch.quad([x,y,z],[x+.2,y,z],[x+.2,y+.2,z],[x,y+.2,z])
    blocks.push({start:i*768,count:count*6})
  }
  const mesh=batch.finish(scene),g=mesh.geometry,release=cullScenery(scene,[mesh])
  for(const block of blocks){
    const p=new Vector3(),box=new Box3()
    for(let j=block.start;j<block.start+block.count;j++)
      box.expandByPoint(p.fromBufferAttribute(g.attributes.position,g.index.getX(j)))
    block.box=box.expandByScalar(.02)
  }
  for(const [x,y,z] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],[1,.3,-.2]]){
    camera.lookAt(x,y,z)
    camera.updateMatrixWorld()
    const planes=new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const visible=blocks.filter(b=>planes.intersectsBox(b.box))
    scene.onBeforeRender(null,scene,camera)
    const actual=g.groups.map(({start,count})=>[start,count])
    const expected=[]
    for(const {start,count} of visible){
      const prior=expected.at(-1)
      if(prior&&start-prior[0]-prior[1]<6*768)prior[1]=start+count-prior[0]
      else expected.push([start,count])
    }
    assert.deepEqual(actual,expected)
    scene.onAfterRender()
  }
  release()
})

test('nested cameras select different ranges and restore the full shared geometry',()=>{
  const scene=new Scene(),reflection=new Scene(),batch=new Batch('Barriers')
  for(let block=0;block<12;block++){
    const z=[0,2,9].includes(block)?-10:10
    for(let j=0;j<128;j++)panel(batch,0,z)
  }
  const mesh=batch.finish(scene),copy=mesh.clone(),g=mesh.geometry
  const original=g.groups,material=mesh.material
  reflection.add(copy)
  const front=new PerspectiveCamera(),back=new PerspectiveCamera()
  back.rotation.y=Math.PI
  back.updateMatrixWorld()
  const ranges=()=>g.groups.map(({start,count})=>[start/768,count/768])
  const releaseReflection=cullScenery(reflection,[copy])
  const before=scene.onBeforeRender=()=>{
    reflection.onBeforeRender(null,reflection,back)
    assert.deepEqual(ranges(),[[1,11]])
    reflection.onAfterRender()
    assert.equal(g.groups,original)
    assert.equal(copy.material,material)
  }
  const release=cullScenery(scene,[mesh])
  for(let i=0;i<2;i++){
    scene.onBeforeRender(null,scene,front)
    assert.deepEqual(ranges(),[[0,3],[9,1]])
    assert.equal(mesh.material[0],material)
    scene.onAfterRender()
    assert.equal(g.groups,original)
    assert.equal(mesh.material,material)
  }
  let frames=0
  const restore=scene.onAfterRender
  scene.onAfterRender=function(...args){frames++;restore.apply(this,args)}
  release()
  releaseReflection()
  assert.equal(scene.onBeforeRender,before)
  scene.onAfterRender()
  assert.equal(frames,1)
})
