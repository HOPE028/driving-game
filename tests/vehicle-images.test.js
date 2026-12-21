import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {inflateSync} from 'node:zlib'
import {CARS} from '../cars.js'
import {Texture,RedFormat,RGFormat} from '../vendor/three.core.min.js'
import {compactSurface,vehicleImages} from '../vehicle-images.js'

function attach(spec,loadTexture,images=[{bufferView:0}]){
  const parser={json:{images},loadTexture,associations:new Map()}
  let hook
  const resources=vehicleImages({register:create=>{hook=create(parser)}},spec)
  return {resources,hook,parser}
}

test('concurrent drivers share a decode, keep their own texture settings and release the last copy',async()=>{
  const spec={},bitmap={closed:0,close(){this.closed++}}
  let decodes=0
  const decode=async()=>{decodes++;return new Texture(bitmap)}
  const a=attach(spec,decode),b=attach(spec,decode)
  const [x,y]=await Promise.all([a.hook.loadTexture(0),b.hook.loadTexture(0)])
  assert.equal(decodes,1)
  assert.notEqual(x,y)
  assert.equal(x.source,y.source)
  x.offset.x=.2
  assert.equal(y.offset.x,0)
  assert.deepEqual(b.parser.associations.get(y),{textures:0})
  a.resources.dispose()
  a.resources.dispose()
  assert.equal(bitmap.closed,0)
  const c=attach(spec,decode)
  assert.equal((await c.hook.loadTexture(0)).source,y.source)
  b.resources.dispose()
  c.resources.dispose()
  assert.equal(bitmap.closed,1)
  const fresh=attach(spec,async()=>new Texture())
  assert.notEqual((await fresh.hook.loadTexture(0)).source,x.source)
  fresh.resources.dispose()
})

test('failed decodes can retry and different car specifications stay independent',async()=>{
  let attempts=0
  const decode=async()=>{
    if(++attempts===1)throw Error('decode')
    return attempts===2?null:new Texture()
  }
  const a=attach({},decode),b=attach({},decode)
  await assert.rejects(a.hook.loadTexture(0),/decode/)
  assert.equal(await a.hook.loadTexture(0),null)
  assert.notEqual((await a.hook.loadTexture(0)).source,(await b.hook.loadTexture(0)).source)
  assert.equal(attempts,4)
  a.resources.dispose()
  b.resources.dispose()
})

test('an abandoned model releases pending images and leaves external images to the loader',async()=>{
  let closed=0
  const a=attach({},async()=>new Texture({close(){closed++}}))
  const pending=a.hook.loadTexture(0)
  a.resources.cabin.add({close(){closed++}})
  a.resources.dispose()
  await pending
  assert.equal(closed,2)
  const external=attach({},null,[{uri:'other.png'}])
  assert.equal(external.hook.loadTexture,undefined)
  external.resources.dispose()
})

test('fixed artwork shares sources without retaining them after the final car',()=>{
  const spec={},open=()=>attach(spec,null,[]).resources
  let draws=0
  function create(){
    draws++
    return {map:new Texture({}),bumpMap:new Texture({})}
  }
  const first=open(),second=open()
  const a=first.layers(create),b=second.layers(create)
  assert.equal(draws,1)
  assert.notEqual(a.map,b.map)
  assert.equal(a.map.source,b.map.source)
  assert.equal(a.bumpMap.source,b.bumpMap.source)
  assert.notEqual(a.map.source,b.bumpMap.source)
  first.dispose()
  assert.equal(second.layers(create).map.source,b.map.source)
  second.dispose()
  const next=open()
  assert.notEqual(next.layers(create).map.source,b.map.source)
  assert.equal(draws,2)
  next.dispose()
})

async function vehicleSource(car){
  const bytes=await readFile(new URL('../'+car.model,import.meta.url))
  const end=20+bytes.readUInt32LE(12)
  const json=JSON.parse(bytes.toString('utf8',20,end))
  function image(texture){
    const source=json.images[json.textures[texture.index].source]
    const view=json.bufferViews[source.bufferView]
    const start=end+8+view.byteOffset
    return bytes.subarray(start,start+view.byteLength)
  }
  return {json,image}
}

test('only two all-white embedded GT-R maps can be omitted before decoding',async()=>{
  const car=CARS.find(c=>c.id==='r35')
  const {json,image}=await vehicleSource(car)
  const expected=structuredClone(json)
  const {hook,resources,parser}=attach(car,null,json.images)
  Object.assign(parser.json,json)
  hook.beforeRoot()
  resources.dispose()

  for(const [name,key] of [['Texture','metallicRoughnessTexture'],['GTR_35_2024_INT_LEATHER','baseColorTexture']]){
    const pbr=expected.materials.find(m=>m.name===name).pbrMetallicRoughness
    const png=image(pbr[key])
    // 1024 square, one-bit grayscale, no transparency or ancillary chunks.
    assert.equal(png.toString('ascii',12,16),'IHDR')
    assert.equal(png.readUInt32BE(16),1024)
    assert.equal(png.readUInt32BE(20),1024)
    assert.deepEqual([...png.subarray(24,29)],[1,0,0,0,0])
    assert.equal(png.toString('ascii',37,41),'IDAT')
    const stop=41+png.readUInt32BE(33)
    assert.equal(png.toString('ascii',stop+8,stop+12),'IEND')
    // First row uses Sub (0xff repeated), then Up repeats the row.
    const rows=Buffer.alloc(1024*129)
    rows[0]=1
    rows[1]=255
    for(let y=1;y<1024;y++)rows[129*y]=2
    assert.ok(inflateSync(png.subarray(41,stop)).equals(rows))
    delete pbr[key]
  }
  assert.deepEqual(json,expected)
})

test('packed surface maps keep every varying palette channel and the original UV set',async()=>{
  for(const [id,names] of [
    ['countach',['Source2']],['aventador',['Source1','Source17','Source21']],
    ['gt3rs',['Source15']],['s13',['number_tex']]
  ]){
    const car=CARS.find(c=>c.id===id)
    const {json,image}=await vehicleSource(car)
    for(const name of names){
      const material=json.materials.find(m=>m.name===name)
      const ref=material.pbrMetallicRoughness.metallicRoughnessTexture
      const png=image(ref)
      assert.equal(png[25],3) // Indexed colour
      assert.equal(png.toString('ascii',37,41),'PLTE')
      const palette=png.subarray(41,41+png.readUInt32BE(33))
      const texture=new Texture()
      texture.channel=ref.texCoord??0
      const surface={name,roughnessMap:texture,metalnessMap:texture,
        aoMap:material.occlusionTexture?.index===ref.index?texture:null}
      compactSurface(car,surface)
      const maps=[surface.aoMap,surface.roughnessMap,surface.metalnessMap]
      const channels=texture.format===RedFormat?1:texture.format===RGFormat?2:4
      for(const [k,map] of maps.entries()){
        const values=palette.filter((v,i)=>i%3===k)
        assert.ok(values.length>0)
        if(!map)assert.ok(values.every(v=>v===255),name+' drops a varying channel')
        else{
          assert.equal(map,texture)
          assert.equal(map.channel,ref.texCoord??0)
          assert.ok(k<channels&&values.some(v=>v!==255))
        }
      }
      assert.equal(channels,({0:1,1:2,2:4})[maps.findIndex(Boolean)])
    }
  }
})
