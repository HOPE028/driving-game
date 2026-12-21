import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Batch} from '../scenery.js'
import {design} from '../gotham-design.js'
import {silhouette,skyline,frontage} from '../gotham-skyline.js'
import {doorstep} from '../gotham-fronts.js'

const hooks=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {buildingGroups,buildingRanges,buildingFinishes,groupDistance}=await import('../gotham-detail.js')
hooks.deregister()

function batch(ultra=true){
  const b={max:true,ultra,fabric:ultra,solid(){},spill(){}}
  for(const key of ['walk','city','metal','props','lights','relief','posters','signs','fascia','contact'])b[key]=new Batch(key)
  if(ultra)b.panes=new Batch('panes')
  b.frame=streets(b)
  return b
}

test('the five ranges leave room for advance loading and reversing across a boundary',()=>{
  for(const max of [false,true]){
    const r=buildingRanges(max)
    assert.ok(r.horizon>r.shell&&buildingRanges(max,1).horizon>r.horizon)
    let previous=r.shell
    for(const layer of [r.form,r.street,r.fine]){
      assert.ok(layer.outer<previous&&layer.inner<layer.outer&&layer.inner>0)
      assert.ok(layer.load>=layer.outer+40&&layer.drop>=layer.load+40)
      previous=layer.inner
    }
  }
})

test('rotated lots and long approaches enter each layer once and in small groups',()=>{
  const ranges=buildingRanges(true)
  const lot={x:-210,z:10,rx:.6,rz:.8,width:24,depth:32}
  const neighbour={...lot,x:-130},inner={...lot,inner:true}
  const site={...lot,kind:'museum',approach:45}
  const rows=buildingGroups({lots:[lot,neighbour,inner],courts:[lot]},ranges,[site,{plant:true}])
  assert.equal(rows.filter(r=>r.lots.includes(lot)).length,3)
  assert.ok(rows.every(r=>!r.lots.includes(inner)))
  assert.equal(rows.find(r=>r.layer===ranges.form).lots.length,2)
  assert.ok(rows.filter(r=>r.layer!==ranges.form).every(r=>r.lots.length===1))
  assert.equal(rows.filter(r=>r.courts.length).length,1)
  assert.equal(rows.filter(r=>r.sites.length).length,1)
  const form=rows.find(r=>r.sites.length)
  assert.equal(form.layer,ranges.form)
  assert.equal(groupDistance(form,lot.x,lot.z-60),0)
  const fine=rows.find(r=>r.courts.length)
  assert.equal(fine.layer,ranges.fine)
  assert.equal(groupDistance(fine,lot.x+26,lot.z),0)
  assert.equal(groupDistance(fine,lot.x+126,lot.z),100)
})

test('the base floors and window coordinates stay fixed from skyline to street',()=>{
  for(let i=0;i<28;i++){
    const lot=design({x:20,z:30,rx:.8,rz:.6,depth:17,width:20,seed:(i*0x1f123bb5)>>>0,street:'Canal'},'central')
    for(const enhanced of [false,true]){
      const far=batch(enhanced),near=batch(enhanced)
      silhouette(far,lot)
      skyline(near,lot)
      assert.deepEqual(far.city.pos.slice(0,48),near.city.pos.slice(0,48))
      assert.deepEqual(far.city.coords.slice(0,16),near.city.coords.slice(0,16))
      const form=batch(enhanced),street=batch(enhanced),fine=batch(enhanced)
      frontage(form,lot,true)
      doorstep(street,lot,'street')
      doorstep(fine,lot,'fine')
      const full=batch(enhanced)
      doorstep(full,lot)
      for(const key of Object.keys(full)){
        if(!(full[key] instanceof Batch))continue
        assert.equal(street[key].pos.length+fine[key].pos.length,full[key].pos.length)
      }
      for(const group of [form,street,fine]){
        assert.ok(group.relief.pos.length+group.lights.pos.length>0||lot.billboard)
      }
    }
  }
})

test('distance blending shares live lighting and releases each finish once',()=>{
  const finishes=buildingFinishes(),r=buildingRanges(true),source=new Batch('shop').mat
  source.userData.probe={toJSON(){throw Error('Cannot clone a live probe')}}
  const lamp={value:.5}
  source.onBeforeCompile=shader=>{shader.uniforms.lamp=lamp}
  const a={material:source},b={material:source},c={material:source}
  finishes.apply(a,r.street)
  finishes.apply(b,r.street)
  finishes.apply(c,r.fine)
  assert.equal(a.material,b.material)
  assert.notEqual(a.material,c.material)
  assert.equal(a.material.customProgramCacheKey(),c.material.customProgramCacheKey())
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'}
  c.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.lamp,lamp)
  assert.equal(shader.uniforms.buildingBand.value.x,r.fine.inner)
  assert.match(shader.vertexShader,/cameraPosition\.xz/)
  assert.match(shader.fragmentShader,/discard/)
  let retired=0
  for(const mesh of [a,c])mesh.material.addEventListener('dispose',()=>retired++)
  finishes.dispose()
  finishes.dispose()
  assert.equal(retired,2)
})
