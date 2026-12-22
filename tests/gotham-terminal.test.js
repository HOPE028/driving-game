import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {registerHooks} from 'node:module'
import {Batch} from '../scenery.js'
import {CityProps} from '../city-props.js'
import {county} from '../gotham-county.js'
import {parkAt,landAt,beachAt,reserved} from '../gotham-geography.js'
import {vacant} from '../gotham-network.js'
import {axis,terminal,terminalPoint,terminalAt,gates,loadingGate,aprons,storage} from '../gotham-terminal.js'
import {readFreight,freightBatch} from '../gotham-freight.js'
import {dressStreet} from '../gotham-sidewalk.js'
import {Group} from '../vendor/three.core.min.js'
const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {terminalArt}=await import('../gotham-terminal-art.js')
const {streets}=await import('../city-scenery.js')
hook.deregister()

const url=new URL('../models/county/freight.bin',import.meta.url)
const buffer=Uint8Array.from(gunzipSync(readFileSync(url))).buffer
const pack=readFreight(buffer)

test('freight uses a single local sheet and retains the train and wreck shapes',async()=>{
  assert.ok(readFileSync(new URL('../lobby-server.mjs',import.meta.url),'utf8').includes('models/county/freight.bin'))
  assert.equal(pack.vehicles.length,16)
  for(const model of pack.vehicles){
    assert.ok(model.indices.length>=900)
    assert.ok(model.w>=4.7&&model.w<11.3&&model.d<3.7&&model.h<4.1)
    assert.ok(model.indices.every(i=>6*i<model.data.length))
  }
  assert.equal(pack.panels.length,18)
  for(const panels of pack.panels){
    assert.equal(panels.length,3)
    for(const [l,b,r,t] of panels)assert.ok(l>=0&&l<r&&r<=1&&t>=0&&t<b&&b<=1)
  }
  const header=Buffer.from(await pack.photo.slice(0,12).arrayBuffer())
  assert.equal(header.toString('ascii',0,4),'RIFF')
  assert.equal(header.toString('ascii',8),'WEBP')
  assert.throws(()=>readFreight(buffer.slice(0,8)))
  assert.throws(()=>readFreight(buffer.slice(0,buffer.byteLength-pack.photo.size)))
})

test('both aprons follow Tricorner Yards and are continuous on the map and under the tyres',()=>{
  const road=county.network.streets.find(r=>r.name==='Tricorner Yards')
  assert.equal(aprons.length,2)
  assert.ok(storage.length>30)
  for(let u=-62;u<=380;u+=4){
    const p=road.sample(u+450),q=terminalPoint(u,0)
    assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.005)
    assert.ok(!terminalAt(q.x,q.z))
    for(const s of [-1,1])for(let v=14.1;v<216;v+=5){
      const {x,z}=terminalPoint(u+.003,v*s)
      assert.ok(landAt(x,z)&&!parkAt(x,z)&&!beachAt(x,z))
      assert.ok(terminalAt(x,z)&&reserved(x,z,0))
      assert.ok(vacant(county.network,x,z,2,0,39))
      const ground=county.locate(x,z,0)
      assert.equal(ground.surface,'asphalt')
      assert.equal(ground.name,'Tricorner Freight Terminal')
    }
  }
})

function build(detailed){
  const solids=new CityProps(),boxes=[]
  const b={solids,max:detailed,ultra:detailed,spill(){},halo(){},
    solid(...args){boxes.push(solids.addBox(...args))}}
  for(const key of ['road','paint','props','walk','lights','posters','metal','relief','loose','contact','ashlar'])
    b[key]=new Batch(key)
  if(detailed)b.cargo=freightBatch(pack)
  b.frame=streets(b)
  for(const site of terminal)terminalArt(b,site,false)
  const count=boxes.length
  for(const site of terminal)terminalArt(b,site,true)
  assert.equal(count,boxes.length)
  const objects=dressStreet(b,{terminal,lots:[],roads:[]},county.network,[])
  return {b,solids,boxes,objects}
}

test('six gate throats, full length lanes and cross aisles admit a wide car, with solid stops before the rail tracks',()=>{
  const {b,solids,objects,boxes}=build(true)
  for(const site of terminal){
    const here=boxes.filter(box=>Math.hypot(box.x-site.x,box.z-site.z)<.02)
    if(site.type==='stacks'){
      assert.equal(boxes.filter(box=>box.spec.width===12.19&&
        Math.hypot(box.x-site.x,box.z-site.z)<site.count*6.21&&
        Math.abs((box.x-site.x)*axis.rz-(box.z-site.z)*axis.rx)<.02).length,site.count)
    }else if(['wagon','warehouse','flood','fence'].includes(site.type))assert.ok(here.length,site.type)
  }
  assert.ok(objects.some(o=>o.kind==='barrel'))
  assert.equal(new Set(objects.map(o=>o.streetId)).size,objects.length)
  const yaw=Math.atan2(-axis.rz,axis.rx)
  const hit=(u,v,across=false)=>solids.contact({...terminalPoint(u,v),bottomY:0,
    yaw:yaw+(across?Math.PI/2:0),spec:{width:2.3,length:5.3,height:1.75}})
  for(const side of [-1,1])for(const u of gates){
    for(const lane of [-3.43,3.43]){
      for(let v=0;v<=164;v+=.5)assert.ok(!hit(u+lane,v*side),'obstacle at '+[u+lane,v*side])
      assert.ok(hit(u+lane,168))
    }
    assert.ok(hit(u+8.28,15*side))
  }
  for(const v of [-140,-110,-50,50,80,110,140]){
    for(let u=-51;u<=369;u+=.5)assert.ok(!hit(u,v,true),'obstacle at '+[u,v])
  }
  assert.ok(hit(0,35))
  assert.ok(hit(120,177))
  const mesh=b.cargo.finish(new Group())
  assert.ok(mesh.geometry.index.array.every(i=>i<mesh.geometry.attributes.position.count))
  for(const a of Object.values(mesh.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  for(const batch of Object.values(b))if(batch instanceof Batch)assert.ok(batch.pos.every(Number.isFinite))
})

test('Gate 7 joins the centre aisle to Cargo Avenue in both directions without a lip or fence',()=>{
  const {solids}=build(true)
  const {u,v}=loadingGate
  for(const sign of [-1,1]){
    const yaw=Math.atan2(-axis.rz,axis.rx)+(sign<0?Math.PI:0)
    const hit=(x,z)=>solids.contact({...terminalPoint(x,z),bottomY:0,
      yaw,spec:{width:2.3,length:5.3,height:1.75}})
    assert.ok(hit(u+sign*8.28,v+.92))
    for(let i=0;i<=700;i++){
      const z=sign>0?-350+i/2:-i/2,x=u+sign*3.43
      const pt=terminalPoint(x,z)
      assert.ok(!hit(x,z),'obstacle at '+[x,z])
      if(z>=-14)continue
      const ground=county.locate(pt.x,pt.z,0)
      assert.equal(ground.surface,'asphalt','gap at '+[x,z])
      assert.equal(ground.height,0)
      assert.equal(ground.baseY,0)
    }
  }
})

test('a failed freight download still leaves both trains and stacks solid',()=>{
  const {boxes}=build(false)
  for(const type of ['wagon','stacks','gate','salvage']){
    for(const site of terminal.filter(site=>site.type===type)){
      assert.ok(boxes.some(box=>Math.hypot(box.x-site.x,box.z-site.z)<(type==='wagon'?.1:16)))
    }
  }
})
