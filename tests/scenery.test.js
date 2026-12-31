import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Frustum,Matrix4,Scene,PerspectiveCamera,Texture,Vector3,BufferAttribute,BufferGeometry} from '../vendor/three.core.min.js'
import {Batch,shareColors,localIndices,packScenery,packOwnedScenery,reserveQuads} from '../scenery.js'
import {CityProps} from '../city-props.js'
import {cullScenery,scenerySections} from '../scenery-culling.js'

function panel(b,x,z,tint=0xffffff,uv=[0,0,1,1]){
  b.quad([x,0,z],[x+1,0,z],[x+1,1,z],[x,1,z],tint,uv)
}

test('reserved Gotham batches grow without rounding corners or drawing unused faces',()=>{
  const regular=new Batch('Shop',new Texture()),small=new Batch('Shop',new Texture())
  const large=new Batch('Shop',new Texture()),empty=new Batch('No shops')
  const seal=reserveQuads([[small,1],[large,12],[empty,6]])
  // The first two positions round to the same float. Only identical
  // doubles may share a corner in the original mesh.
  for(const b of [regular,small,large]){
    for(const x of [833.13,833.130001,833.13,966.43,1056]){
      panel(b,x,110.1,0xd6c798,[64.58,-2,64.81,4.125])
    }
  }
  seal()
  assert.equal(empty.finish(new Scene()),undefined)
  panel(empty,0,0)
  assert.equal(empty.pos.length,12)
  assert.throws(()=>reserveQuads([[empty,1]]),/before building/)
  for(const b of [small,large]){
    for(const key of ['pos','coords','tints'])assert.deepEqual([...b[key]],regular[key])
  }
  const reference=regular.finish(new Scene())
  for(const b of [small,large]){
    const mesh=b.finish(new Scene())
    for(const name of ['position','color','uv']){
      assert.deepEqual(mesh.geometry.attributes[name].array,reference.geometry.attributes[name].array)
    }
    assert.deepEqual(mesh.geometry.index.array,reference.geometry.index.array)
    panel(b,1,0)
    assert.equal(b.finish(new Scene()).geometry.index.count,6)
  }
})

test('Midtown releases replaced buffers while mirrors and breakable lamps share the packed vertices',()=>{
  const b=new Batch('Gotham · standards',new Texture())
  const seal=reserveQuads([[b,17002]])
  const props=new CityProps(()=>0)
  for(let i=0;i<17000;i++)panel(b,i,0,i%2?0xa0b0c0:0x405060)
  const lamp=props.fixture('lamp',17000,0,.3,.3,7.8,[b],joint=>{
    panel(b,17000,0)
    joint()
    panel(b,17003,0)
  })
  seal()
  props.tag()
  assert.ok(b.mat.userData.motionMargin>=22)
  const scratch=b.pos
  const mesh=b.finish(new Scene(),true,1000),mirror=mesh.clone()
  const {position,color}=mesh.geometry.attributes
  packOwnedScenery(mesh)
  if(ArrayBuffer.prototype.transfer){
    for(const source of [scratch,position.array,color.array])assert.equal(source.byteLength,0)
  }
  assert.ok(mesh.geometry.attributes.color.palette)
  props.bind({hardware:mesh})
  assert.deepEqual(lamp.pieces.map(p=>[p.arm,p.count]),[[false,4],[true,4]])
  mesh.traverse(({geometry})=>{
    for(const a of Object.values(geometry.attributes))a.onUploadCallback()
  })
  const {position:arm,first}=lamp.pieces[1]
  assert.equal(arm.getX(first),17003)
  arm.setY(first,3)
  assert.equal(mirror.children.at(-1).geometry.attributes.position.getY(first),3)
  assert.equal(lamp.pieces[0].position.getY(lamp.pieces[0].first),0)
})

test('a new block starts with an empty corner lookup even at the same address',()=>{
  const batch=new Batch('Streamed shop',new Texture())
  for(const x of [4,5,4,3,4]){
    panel(batch,x,10)
    panel(batch,x,10)
    const {geometry}=batch.finish(new Scene())
    assert.equal(geometry.attributes.position.count,4)
    assert.equal(geometry.attributes.position.getX(0),x)
    assert.deepEqual([...geometry.index.array],[0,1,2,0,2,3,0,1,2,0,2,3])
  }
})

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
  assert.ok(mesh.geometry.index.array instanceof Uint32Array)
  assert.equal(mesh.geometry.index.array.at(-1),65535)
  localIndices(mesh)
  assert.ok(mesh.geometry.index.array instanceof Uint32Array)
  assert.equal(mesh.geometry.index.array.at(-1),65535)
  const g=mesh.children[0].geometry
  assert.ok(g.index.array instanceof Uint16Array)
  assert.deepEqual([...g.index.array],[0,1,2,0,2,3])
  assert.equal(g.attributes.position.getX(0),16384)
})

test('interleaved tiles preserve face order, edited triangles and the bounds of every corner',()=>{
  const batch=new Batch('Alternating walls')
  const xs=[81,-28,42]
  for(let i=0;i<2100;i++)panel(batch,xs[i%3],i/100)
  // Change the first triangle pair after generating the usual indices.
  // Its second triangle now extends all the way to the other wall.
  batch.idx[3]=4
  batch.idx[4]=6
  const source=batch.idx.slice(),positions=Float32Array.from(batch.pos)
  const root=batch.finish(new Scene(),true,40)
  assert.equal(root.children.length,2)
  for(const [tile,mesh] of [root,...root.children].entries()){
    const {index,attributes,boundingSphere}=mesh.geometry
    assert.ok(index.array instanceof Uint16Array)
    assert.equal(index.count,700*6)
    const p=new Vector3(),bounds=new Box3()
    for(let i=0;i<index.count;i++){
      const q=Math.floor(i/6)*3+tile,j=source[6*q+i%6]
      p.fromArray(positions,3*j)
      bounds.expandByPoint(p)
      assert.deepEqual(new Vector3().fromBufferAttribute(attributes.position,index.getX(i)),p)
    }
    assert.equal(boundingSphere.radius,bounds.getSize(p).length()/2)
    assert.deepEqual(boundingSphere.center,bounds.getCenter(p))
  }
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

test('compact quads match editable corners across tiled edges, UV seams and repeated tints',()=>{
  const compact=new Batch('Signs',new Texture()),editable=new Batch('Signs',new Texture())
  const colors=editable.col,uv=editable.uv,indices=editable.idx
  for(let i=0;i<2101;i++){
    const u=i%6?i/4:-7
    const tint=i%11===0?0x806040:0x90a0b0
    for(const batch of [compact,editable])panel(batch,i,-4,tint,[u,0,(i+1)/4,1.25])
  }
  assert.equal(compact.tints.length,2101*3)
  assert.equal(compact.coords.length,2101*4)
  assert.equal(compact.indices,null)
  const a=compact.finish(new Scene(),true,120)
  const b=editable.finish(new Scene(),true,120)
  for(const k of ['position','color','uv']){
    assert.deepEqual(a.geometry.attributes[k].array,b.geometry.attributes[k].array,k)
  }
  assert.ok(a.children.length)
  assert.deepEqual([a,...a.children].map(m=>m.geometry.index.array),
    [b,...b.children].map(m=>m.geometry.index.array))
  for(const array of [colors,uv,indices])assert.equal(array.length,0)
})

test('editing deck UVs or terrain normals keeps the other stream compact',()=>{
  for(const edited of ['uv','col']){
    const small=new Batch('Surface',new Texture()),reference=new Batch('Original',new Texture())
    reference.expandCorners()
    for(const b of [small,reference]){
      panel(b,0,0,0xffaa33)
      b[edited][0]=.375
      panel(b,1,0,0x5a8f93,[1,0,2,1])
      b[edited][b[edited].length-1]=.625
    }
    assert.equal(small.tints.length,edited==='col'?24:6)
    assert.equal(small.coords.length,edited==='uv'?16:8)
    const {geometry:a}=small.finish(new Scene()),{geometry:b}=reference.finish(new Scene())
    for(const name of ['position','color','uv'])assert.deepEqual(a.attributes[name].array,b.attributes[name].array)
    assert.deepEqual(a.index.array,b.index.array)
    panel(small,0,0)
    assert.equal(small.tints.length,3)
    assert.equal(small.coords.length,4)
  }
})

test('explicit indices retain a single triangle or remove a whole face',()=>{
  const batch=new Batch('Cut panel')
  panel(batch,0,-4)
  panel(batch,1,-4)
  batch.idx.splice(3)
  const {geometry}=batch.finish(new Scene())
  assert.deepEqual([...geometry.index.array],[0,1,2])
  panel(batch,2,-4)
  batch.idx.length=0
  assert.equal(batch.finish(new Scene()),undefined)
})

test('editing a late corner and appending another face preserves the entire batch',()=>{
  const batch=new Batch('Road',new Texture())
  panel(batch,0,-4,0xff0000,[-5,2,1,4])
  panel(batch,1,-4,0x00ff00)
  const uv=batch.uv,indices=batch.idx
  uv.splice(-2,2,-3.125,.25)
  batch.col.fill(.625,-3)
  panel(batch,2,-4,0x0000ff)
  assert.deepEqual(indices.slice(-6),[8,9,10,8,10,11])
  const {geometry:g}=batch.finish(new Scene())
  const read=(key,j)=>{
    const a=g.attributes[key],i=g.index.getX(j)*a.itemSize
    return [...a.array.slice(i,i+a.itemSize)]
  }
  assert.deepEqual(read('uv',2),[1,4])
  assert.deepEqual(read('color',2),[1,0,0])
  assert.deepEqual(read('uv',11),[-3.125,.25])
  assert.deepEqual(read('color',11),[.625,.625,.625])
  assert.deepEqual(read('uv',17),[0,1])
  assert.deepEqual(read('color',17),[0,0,1])
  panel(batch,0,-8,0xff0000)
  const next=batch.finish(new Scene()).geometry
  assert.equal(next.index.count,6)
  assert.equal(next.attributes.position.count,4)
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

test('streamed shop detail uses the camera and intervening walls without trimming the next view',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(60,1,.1,200),batch=new Batch('Doorsteps')
  for(let i=0;i<12;i++)for(let j=0;j<128;j++)panel(batch,0,i===11?8:-4-i)
  const mesh=batch.finish(scene),material=mesh.material,original=mesh.geometry.groups
  const section=scenerySections(mesh)
  assert.ok(section)
  let end=-8
  const release=cullScenery(scene,[],(frustum,eye,{clip})=>{
    assert.equal(eye,camera)
    clip(section,box=>box.max.z<end)
  })
  for(const stop of [-8,-100,0]){
    end=stop
    scene.onBeforeRender(null,scene,camera)
    const runs=mesh.geometry.groups.map(({start,count})=>[start,count/768])
    assert.deepEqual(runs,stop===0?[]:[[0,stop===-8?5:11]])
    scene.onAfterRender()
    assert.equal(mesh.geometry.groups,original)
    assert.equal(mesh.material,material)
  }
  release()
  material.transparent=true
  assert.equal(scenerySections(mesh),undefined)
  material.transparent=false
  material.userData.vertexMotion=true
  assert.equal(scenerySections(mesh),undefined)
})

test('probing ahead preserves the linear draw ranges for every 14-block visibility pattern',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(75,1,.1,200),batch=new Batch('Arcade')
  // A short last block also checks the end of the index buffer.
  for(let i=0;i<14;i++)for(let j=0;j<(i===13?11:128);j++)panel(batch,0,-10-i)
  const mesh=batch.finish(scene),base=mesh.material,g=mesh.geometry
  const section=scenerySections(mesh),size=768
  camera.updateMatrixWorld()
  let mask,seen
  const release=cullScenery(scene,[],(frustum,eye,{clip})=>{
    clip(section,box=>{
      const bit=1<<Math.round(-box.min.z-10)
      assert.equal(seen&bit,0,'each block is tested at most once')
      seen|=bit
      return !(mask&bit)
    })
  })
  for(mask=0;mask<1<<14;mask++){
    seen=0
    const expected=[]
    for(let i=0;i<14;i++)if(mask&(1<<i)){
      const start=i*size,end=Math.min(start+size,g.index.count),last=expected.at(-1)
      if(last&&start-last[0]-last[1]<6*size)last[1]=end-last[0]
      else expected.push([start,end-start])
    }
    scene.onBeforeRender(null,scene,camera)
    const actual=mesh.material===base?[[0,g.index.count]]:g.groups.map(({start,count})=>[start,count])
    assert.deepEqual(actual,expected,mask.toString(2))
    scene.onAfterRender()
  }
  assert.equal(seen,1|1<<6|1<<12|1<<13,'a fully visible strip takes four probes')
  release()
})

test('static scenery keeps tile bounds and draw metadata after its first upload',()=>{
  const batch=new Batch('Town'),scene=new Scene()
  for(let i=0;i<3000;i++)panel(batch,i,0)
  const mesh=batch.finish(scene,true,1500)
  const mirror=mesh.clone()
  packScenery(mesh)
  const g=mesh.geometry,other=mesh.children[0].geometry
  assert.notEqual(g.boundingBox,other.boundingBox)
  assert.equal(g.boundingBox.max.x,1500)
  assert.equal(other.boundingBox.min.x,1500)
  const {blocks}=scenerySections(mesh)
  const shared=g.attributes.position
  assert.equal(other.attributes.position,shared)
  for(const attr of [g.index,shared]){
    const {count,array}=attr
    assert.ok(array.byteLength>1024)
    attr.onUploadCallback()
    assert.equal(attr.array.length,0)
    assert.equal(attr.array.constructor,array.constructor)
    assert.equal(attr.count,count)
  }
  assert.equal(scenerySections(mirror).blocks,blocks)
  assert.equal(g.index.count,9000)
  assert.ok(other.index.array.length,'an unseen tile still needs its own index buffer')
})

test('ordinary scenery packing preserves editable and animated vertex data',()=>{
  for(const type of ['motion','callback','margin']){
    const batch=new Batch('Road furniture',new Texture())
    for(let i=0;i<200;i++)panel(batch,i,0)
    if(type==='motion')batch.mat.userData.vertexMotion=true
    if(type==='callback')batch.mat.onBeforeRender=()=>{}
    if(type==='margin')batch.mat.userData.motionMargin=4
    const mesh=batch.finish(new Scene())
    packScenery(mesh)
    const {index,attributes}=mesh.geometry
    for(const attr of [index,attributes.position]){
      const data=attr.array
      assert.ok(data.byteLength>1024)
      attr.onUploadCallback()
      assert.equal(attr.array,data,type)
    }
  }
})

test('road fixtures stay editable and boats keep their IDs after the static data uploads',()=>{
  for(const name of ['fixture','craft']){
    const batch=new Batch('Quayside',new Texture())
    for(let i=0;i<256;i++)panel(batch,i,0,i%2?0xeeffaa:0x010101)
    batch.mat.userData.motionMargin=1
    const ids=new Uint16Array(1024).fill(1)
    batch.parts={name,ids}
    const mesh=batch.finish(new Scene())
    packScenery(mesh)
    const {index,attributes:a}=mesh.geometry
    for(const attr of [index,...Object.values(a)])attr.onUploadCallback()
    assert.equal(index.array.length,0)
    assert.equal(a.color.array.length,0)
    assert.equal(a[name].getX(1000),1)
    if(name==='fixture'){
      a.position.setY(0,3)
      a.uv.setX(0,2)
      assert.equal(a.position.getY(0),3)
      assert.equal(a.uv.getX(0),2)
    }else{
      assert.equal(a.position.array.length,0)
      assert.equal(a.uv.array.length,0)
    }
  }
})
