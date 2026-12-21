import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {parseBuffers} from './model-buffers.js'
import {CARS} from '../cars.js'
import {downloadSilviaCabin,cabinNodes,retrimmed,selectCabin} from '../silvia-loading.js'

const url=CARS.find(c=>c.id==='s13').cabin
const file=readFileSync(new URL('../'+url,import.meta.url))
const bin=file.readUInt32LE(12)+28
const gltf=JSON.parse(file.subarray(20,bin-8))

test('the Silvia cockpit references the credited, unchanged 180SX source',()=>{
  assert.equal(createHash('sha256').update(file).digest('hex'),
    '39fcc369beddb9756f05575f33cfa3dc1d5c83f4a142fea8fb3ddd9d5af5e4e5')
  const {author,license,source}=gltf.asset.extras
  assert.ok(author.startsWith('autoNgraphic'))
  assert.ok(license.startsWith('CC-BY-4.0'))
  for(const name of ['index.html','CREDITS.md']){
    const credits=readFileSync(new URL('../'+name,import.meta.url),'utf8')
    // The artist renamed the listing after the export. Its ID is unchanged.
    assert.ok(credits.includes(source.slice(-32))&&credits.includes('autoNgraphic'))
  }
})

function checkProgress(progress){
  assert.equal(progress[0],0)
  assert.equal(progress.at(-1),100)
  assert.deepEqual(progress,[...new Set(progress)].sort((a,b)=>a-b))
}

test('range requests preserve the original cabin geometry, textures and metadata',async t=>{
  let transferred=0
  const request=t.mock.method(globalThis,'fetch',async (path,{headers})=>{
    assert.equal(path,url)
    const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(headers.Range)
    const data=file.subarray(+a,+b+1)
    transferred+=data.length
    return new Response(data,{status:206,headers:{'Content-Range':`bytes ${a}-${b}/${file.length}`}})
  })
  const progress=[]
  const source=await downloadSilviaCabin(url,p=>progress.push(p))
  checkProgress(progress)
  assert.ok(request.mock.callCount()<=8)
  assert.ok(transferred<file.length/3)
  const size=source.ranges.reduce((sum,r)=>sum+r.bytes.byteLength,source.prefix.byteLength)
  assert.equal(size,transferred)
  assert.ok(file.subarray(0,bin).equals(new Uint8Array(source.prefix)))
  const {json,view}=await parseBuffers(source)
  assert.deepEqual(json,gltf)
  selectCabin(json)
  assert.deepEqual(json.scenes[0].nodes,cabinNodes)
  const used=new Set()
  let bytes=0
  for(const i of cabinNodes){
    for(const p of gltf.meshes[gltf.nodes[i].mesh].primitives){
      for(const id of [p.indices,...Object.values(p.attributes)])used.add(id)
      const texture=gltf.materials[p.material].pbrMetallicRoughness.baseColorTexture
      if(texture&&!retrimmed.includes(p.material)){
        const image=gltf.images[gltf.textures[texture.index].source]
        const v=gltf.bufferViews[image.bufferView],start=bin+v.byteOffset
        assert.ok(file.subarray(start,start+v.byteLength).equals(new Uint8Array(await view(image.bufferView))))
      }
    }
  }
  for(const i of used){
    const a=gltf.accessors[i],src=gltf.bufferViews[a.bufferView]
    const b=json.accessors[i],stride={SCALAR:4,VEC2:8,VEC3:12}[a.type]
    assert.equal(a.componentType,a.type==='SCALAR'?5125:5126)
    assert.equal(src.byteStride??4,stride)
    assert.deepEqual(b,{...a,bufferView:b.bufferView,byteOffset:0})
    const start=bin+(src.byteOffset??0)+(a.byteOffset??0)
    const data=new Uint8Array(await view(b.bufferView))
    assert.ok(file.subarray(start,start+stride*a.count).equals(data))
    bytes+=data.length
  }
  assert.equal(used.size,128)
  assert.ok(bytes<3200000)
  assert.throws(()=>view(0),/Incomplete vehicle/)
})

test('a changed or incomplete cabin section never reports completion',async t=>{
  let issue
  t.mock.method(globalThis,'fetch',async (path,{headers})=>{
    const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(headers.Range)
    const extra=+a?issue==='short'?-1:issue==='long'?1:0:0
    return new Response(file.subarray(+a,+b+1+extra),{status:206,headers:{
      'Content-Range':`bytes ${a}-${b}/${file.length}`,ETag:+a&&issue==='changed'?'other':'original'
    }})
  })
  for(issue of ['changed','short','long']){
    const progress=[]
    await assert.rejects(downloadSilviaCabin(url,p=>progress.push(p)),/180SX/)
    assert.ok(!progress.includes(100))
  }
})

test('a server ignoring Range delivers the complete GLB in one request',async t=>{
  const request=t.mock.method(globalThis,'fetch',async ()=>new Response(file))
  const progress=[]
  const data=await downloadSilviaCabin(url,p=>progress.push(p))
  checkProgress(progress)
  assert.equal(request.mock.callCount(),1)
  assert.ok(file.equals(new Uint8Array(data)))
})

test('invalid status, range, size and GLB header never report completion',async t=>{
  const partial={status:206,headers:{'Content-Range':`bytes 0-${bin-1}/${file.length}`}}
  const cases=[
    new Response(null,{status:404}),
    new Response(file.subarray(0,bin),{status:206,headers:{'Content-Range':`bytes 1-${bin}/${file.length}`}}),
    new Response(file.subarray(0,bin)),
    new Response(file.subarray(0,bin-1),partial),
    new Response(file.subarray(0,bin+1),partial),
    new Response(Buffer.alloc(bin),partial)
  ]
  t.mock.method(globalThis,'fetch',async index=>cases[index])
  for(const i of cases.keys()){
    const progress=[]
    await assert.rejects(downloadSilviaCabin(i,p=>progress.push(p)))
    assert.ok(!progress.includes(100))
  }
})
