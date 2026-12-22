import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {exteriors,readExterior,streamExterior,firstAddresses} from '../gotham-addresses.js'
import {countyPhoto,wallSheet} from '../gotham-photos.js'
import {landmarks} from '../gotham-geography.js'

const archive=kind=>readFileSync(new URL('../models/county/'+kind+'.bin',import.meta.url))
const exterior=kind=>landmarks.find(l=>l.kind===kind)

test('freight and facade bitmaps are released exactly once on upload or early retirement',()=>{
  for(const seen of [true,false]){
    const source={width:2048,height:3072,close(){this.width=this.height=0;closed++}}
    let closed=0
    const map=countyPhoto(source)
    assert.equal(map.image,source)
    assert.equal(map.flipY,false)
    assert.equal(map.anisotropy,8)
    const version=map.version
    if(seen)map.onUpdate(map)
    assert.equal(closed,seen?1:0)
    map.dispose()
    map.dispose()
    assert.equal(closed,1)
    assert.equal(map.onUpdate,null)
    assert.equal(map.version,version)
    assert.deepEqual(map.image,{width:2048,height:3072})
  }
})

test('every close street exterior decodes inside its surveyed plot with a single local WebP',async()=>{
  const lobby=readFileSync(new URL('../lobby-server.mjs',import.meta.url),'utf8')
  for(const kind of exteriors){
    assert.ok(lobby.includes('models/county/'+kind+'.bin'),kind)
    const site=exterior(kind),file=archive(kind)
    const {rx,rz,width,height,depth}=site
    const {pos,uv,indices,photo}=readExterior(Uint8Array.from(gunzipSync(file)).buffer,site)
    assert.equal(uv.length*3,pos.length*2)
    assert.ok(indices.length>0&&indices.length%3===0)
    assert.ok(indices.every(i=>i<pos.length/3))
    const image=Buffer.from(await photo.arrayBuffer())
    assert.equal(image.subarray(0,4).toString(),'RIFF')
    assert.equal(image.subarray(8,12).toString(),'WEBP')
    for(let i=0;i<pos.length;i+=3){
      const X=pos[i]-site.x,Y=pos[i+1],Z=pos[i+2]-site.z
      assert.ok(Math.abs(X*rx+Z*rz)<width/2+.5&&Math.abs(X*rz-Z*rx)<depth/2+.5&&
        Y>=-.5&&Y<=height+.5,kind+' escaped the lot')
    }
  }
})

test('malformed addresses cannot enter the draw list',()=>{
  const site=exterior('printshop')
  const bytes=Uint8Array.from(gunzipSync(archive(site.kind))).buffer
  assert.throws(()=>readExterior(bytes.slice(0,12),site),/Incomplete/)
  const [format,n]=new Uint32Array(bytes,0,3)
  assert.throws(()=>readExterior(bytes.slice(0,300),site),/Invalid/)
  new Uint16Array(bytes,12+n*10,1)[0]=n
  assert.throws(()=>readExterior(bytes,site),/corner/)
  new Uint32Array(bytes,0,1)[0]=format+1
  assert.throws(()=>readExterior(bytes,site),/address/)
})

test('leaving a tile releases meshes and bitmaps, even when decode finishes late',async t=>{
  const site=exterior('gasoline')
  const lighting={bind(){}}
  let signal,closed=0
  const image={close(){closed++}}
  const original=globalThis.createImageBitmap
  t.after(()=>{
    if(original)globalThis.createImageBitmap=original
    else delete globalThis.createImageBitmap
  })
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    signal=init.signal
    return new Response(archive(site.kind))
  })
  globalThis.createImageBitmap=async()=>image
  const linked=Promise.withResolvers()
  const retire=streamExterior(site,lighting,{},linked.resolve)
  const mesh=await linked.promise
  const disposed=[]
  for(const o of [mesh.geometry,mesh.material,mesh.material.map]){
    o.addEventListener('dispose',()=>disposed.push(o))
  }
  retire()
  retire()
  assert.equal(signal.aborted,true)
  assert.equal(closed,1)
  assert.equal(disposed.length,3)
  const pending=Promise.withResolvers(),started=Promise.withResolvers()
  globalThis.createImageBitmap=()=>{started.resolve();return pending.promise}
  let stale=false
  const leave=streamExterior(site,lighting,{},()=>{stale=true})
  await started.promise
  leave()
  pending.resolve(image)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(closed,2)
  assert.equal(stale,false)
})

test('The Marlowe wraps its brick courses horizontally without repeating the two stacked materials',async t=>{
  const site=exterior('marlowe')
  const data=readExterior(Uint8Array.from(gunzipSync(archive(site.kind))).buffer,site)
  assert.equal(data.wrap,true)
  assert.equal(readExterior(Uint8Array.from(gunzipSync(archive('atelier'))).buffer,exterior('atelier')).wrap,false)
  const saved=globalThis.createImageBitmap
  t.after(()=>{
    if(saved)globalThis.createImageBitmap=saved
    else delete globalThis.createImageBitmap
  })
  t.mock.method(globalThis,'fetch',async()=>new Response(archive(site.kind)))
  globalThis.createImageBitmap=async()=>({close(){}})
  const linked=Promise.withResolvers()
  const retire=streamExterior(site,{bind(){}},{},linked.resolve)
  t.after(retire)
  const {geometry,material:{map}}=await linked.promise
  assert.deepEqual(map.repeat.toArray(),[16,1])
  assert.notEqual(map.wrapS,map.wrapT)
  const {uv}=geometry.attributes
  let lo=1,hi=0
  for(let i=0;i<uv.count;i++){
    lo=Math.min(lo,uv.getX(i)*map.repeat.x-7)
    hi=Math.max(hi,uv.getX(i)*map.repeat.x-7)
  }
  assert.ok(lo<0&&hi>1)
})

test('only nearby addresses warm at spawn and transfer their bitmap to exactly one tile',async t=>{
  const site=exterior('harborMill'),far=exterior('borough')
  const previous=globalThis.createImageBitmap
  t.after(()=>{
    if(previous)globalThis.createImageBitmap=previous
    else delete globalThis.createImageBitmap
  })
  let requests=0,closed=0
  t.mock.method(globalThis,'fetch',async url=>{
    requests++
    assert.ok(url.pathname.endsWith('/harborMill.bin'))
    return new Response(archive(site.kind))
  })
  globalThis.createImageBitmap=async()=>({close(){closed++}})
  const ready=await firstAddresses([site,far],site)
  assert.equal(ready.size,1)
  let mesh
  const leave=streamExterior(site,{bind(){}},{},m=>{mesh=m},ready)
  assert.ok(mesh?.geometry)
  assert.equal(requests,1)
  assert.equal(ready.size,0)
  leave()
  leave()
  assert.equal(closed,1)
})

test('the bank scan wraps all five elevations, follows the cut corner and stays under its tile budget',()=>{
  const site=exterior('parkBank')
  const file=archive(site.kind)
  const {pos,indices}=readExterior(Uint8Array.from(gunzipSync(file)).buffer,site)
  assert.ok(file.byteLength<1.4*1024*1024&&indices.length<30000*3)
  const {x,z,rx,rz,depth}=site
  let front=0,rear=0,left=0,right=0,diagonal=0,strongroom=0
  for(let i=0;i<pos.length;i+=3){
    const X=pos[i]-x,Z=pos[i+2]-z
    const u=X*rx+Z*rz,v=X*rz-Z*rx+depth/2
    if(v<3.75)front++
    if(v>17.22&&v<17.54)rear++
    if(u<-14.4)left++
    if(u>14.4)right++
    if(v>19.87)strongroom++
    if(u<-11.5&&v<6.65){
      assert.ok(Math.abs(v+u+7.8)<.16)
      diagonal++
    }
  }
  for(const n of [front,rear,left,right,diagonal,strongroom])assert.ok(n>225)
})

test('the facade sheet is oriented once, with one lower-resolution retry on a missing 4K file',async t=>{
  const visits=[]
  const original=globalThis.createImageBitmap
  t.after(()=>{
    if(original)globalThis.createImageBitmap=original
    else delete globalThis.createImageBitmap
  })
  globalThis.createImageBitmap=async(blob,options)=>{
    assert.equal(options.imageOrientation,'flipY')
    const width=Number(await blob.text())
    return {width,height:width,close(){this.closed=true}}
  }
  let failure=''
  t.mock.method(globalThis,'fetch',async url=>{
    visits.push(url.pathname.split('/').pop())
    if(failure&&url.pathname.includes(failure))return new Response(null,{status:404})
    return new Response(url.pathname.includes('4k')?'4096':'2048')
  })
  for(const [plus,missing,width,files] of [
    [true,'',4096,['bays-4k.webp']],[false,'',2048,['bays.webp']],
    [true,'4k',2048,['bays-4k.webp','bays.webp']],[true,'bays',0,['bays-4k.webp','bays.webp']]
  ]){
    failure=missing
    const map=await wallSheet(plus)
    assert.deepEqual(visits.splice(0),files)
    if(!width){assert.equal(map,null);continue}
    const image=map.image
    assert.equal(image.width,width)
    assert.equal(map.flipY,false)
    assert.equal(map.colorSpace,'srgb')
    map.onUpdate(map)
    assert.equal(image.closed,true)
    map.dispose()
  }
})
