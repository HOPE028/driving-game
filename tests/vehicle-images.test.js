import test from 'node:test'
import assert from 'node:assert/strict'
import {Texture} from '../vendor/three.core.min.js'
import {vehicleImages} from '../vehicle-images.js'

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
