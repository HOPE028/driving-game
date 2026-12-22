import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Batch} from '../scenery.js'
import {county} from '../gotham-county.js'
import {parcels} from '../gotham-lots.js'
import {courts,courtSurfaces,insideCourt,truckLane} from '../gotham-courts.js'
import {courtyard} from '../gotham-courtyard-art.js'
import {readFreight,freightBatch} from '../gotham-freight.js'

const hooks=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
hooks.deregister()

const file=new URL('../models/county/freight.bin',import.meta.url)
const cargo=readFreight(Uint8Array.from(gunzipSync(readFileSync(file))).buffer)
function scene(full){
  const contacts=[]
  const b={max:true,ultra:full,contacts,spill(){},halo(){},solid(x,z,w,d,h){
    contacts.push({x,z,w,d,h})
  }}
  for(const key of ['road','props','paint','relief','lights','posters','contact'])b[key]=new Batch(key)
  if(full){
    b.cargo=freightBatch(cargo)
    b.fascia=new Batch('fascia')
  }
  b.frame=streets(b)
  return b
}

function industry(x,z,span){
  const rows=[]
  parcels(county.network,x,z,span,rows)
  return courts(county.network,x,z,span,rows).filter(site=>site.use==='yard')
}
const district=industry(-2410,7335,690)
const uses=['depot','salvage','silo','stack','steel','trailer']

test('Foundry Way links all six businesses with a continuous paved truck route',()=>{
  const network=courtSurfaces()
  const blocks=district.filter(y=>y.block)
  assert.deepEqual([...new Set(blocks.map(y=>y.operation))].sort(),uses)
  network.load(district)
  const at=(x,z)=>network.patch(x,z,{grip:.89,surface:'paving'})
  let joins=0
  for(const {x,z,hardstand} of blocks){
    for(const sign of [-1,1]){
      for(const offset of [-15.999,0,15.999]){
        assert.deepEqual(at(x+offset,z+sign*(truckLane-.01)),{grip:1,surface:'asphalt'})
        const pad=at(x+offset,z+sign*(truckLane+.01))
        assert.deepEqual(pad,hardstand?{grip:1,surface:'asphalt'}:{grip:.72,surface:'gravel'})
      }
    }
    if(blocks.some(b=>b.x===x+32&&b.z===z)){
      assert.equal(at(x+16,z).surface,'asphalt')
      joins++
    }
  }
  assert.ok(joins>50)
  network.release(district)
  for(const site of blocks)assert.equal(at(site.x,site.z).surface,'paving')
})

test('the loading equipment stays inside the survey and clear of moving traffic and delivery crates',()=>{
  for(const site of district){
    const b=scene(false)
    courtyard(b,site,false)
    const {x,z,rx,rz,width,depth}=site
    assert.ok(b.contacts.length>=2)
    for(const body of b.contacts){
      const {w,d,h}=body
      assert.ok(w>0&&d>0&&h>0)
      const u=(body.x-x)*rx+(body.z-z)*rz,v=(body.x-x)*rz-(body.z-z)*rx
      const name=site.operation+' at '+[x,z]
      assert.ok(Math.abs(u)+w/2<=width/2+.001&&Math.abs(v)+d/2<=depth/2+.001,name)
      for(const a of [u-w/2,u+w/2])for(const c of [v-d/2,v+d/2]){
        assert.ok(insideCourt(site,a*rx+c*rz,a*rz-c*rx),name)
      }
      if(site.block)assert.ok(Math.abs(v)-d/2>=truckLane,name)
      assert.ok(v-d/2>-depth/2+1.95,name)
    }
  }
})

test('the close layer adds equipment detail without changing collision or depending on the freight download',()=>{
  for(const use of uses)for(const full of [true,false]){
    const site=district.find(s=>s.operation===use&&s.block)
    const b=scene(full)
    courtyard(b,site,false)
    const count=b.contacts.length
    assert.ok(count>1)
    if(full&&use==='salvage')assert.ok(b.cargo.idx.length>15000)
    courtyard(b,site,true)
    assert.equal(b.contacts.length,count)
    assert.ok(b.relief.pos.length>360)
    for(const group of Object.values(b))if(group instanceof Batch){
      assert.ok(group.pos.every(Number.isFinite)&&group.tints.every(Number.isFinite)&&group.coords.every(Number.isFinite),use)
      assert.ok(group.idx.every(idx=>idx<group.pos.length/3),use)
    }
  }
})
