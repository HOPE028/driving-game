import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {county} from '../gotham-county.js'
import {parks,landAt,parkAt,beachAt,pavedCourt} from '../gotham-geography.js'
import {vacant} from '../gotham-network.js'
import {parkPlan,parkPlanting} from '../gotham-trails.js'
import {parkPoster} from '../gotham-posters.js'
import {kerbSlabs,thresholdSlabs,courtSlabs,courtApron,parkGravel} from '../gotham-stone.js'
import {streetTrees,treeBed} from '../gotham-avenues.js'
import {parkFeature} from '../gotham-gardens.js'
import {Batch} from '../scenery.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
hook.deregister()

const {network}=county
const plan=parkPlan(network)
const {paths,fronts,walkAt,border}=plan
const gates=fronts.filter(f=>f.entry)
const {trees,fixtures}=parkPlanting(network,plan)

test('the same park survey guides grip and paving and preserves the road through each crossing',()=>{
  assert.equal(parkPlan(network),plan)
  assert.equal(new Set(gates.map(g=>g.park)).size,parks.length)
  assert.ok(gates.length>240&&gates.filter(f=>f.court).length>38)
  assert.ok(gates.every(f=>f.axis>0&&walkAt(f.x,f.z)))
  let grass=0,crossings=0,trimmed=0
  for(const link of paths){
    const {a,b,style,w}=link
    for(const t of [.05,.5,.95]){
      const x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t
      assert.ok(landAt(x,z)&&!beachAt(x,z)&&walkAt(x,z))
      const {surface,water}=county.locate(x,z,0)
      assert.ok(!water)
      if(vacant(network,x,z,6,0,1))assert.equal(surface,'paving')
      if(surface==='asphalt')crossings++
    }
    if(style==='circle')continue
    for(const sign of [-1,1]){
      const spans=border(link,sign)
      if(!spans.length||spans[0][0]!==0||spans[0][1]!==1)trimmed++
      let end=0
      for(const [l,r] of spans){
        assert.ok(l>=end&&l<r&&r<=1)
        end=r
      }
      const d=(w+1)*sign,x=link.x+a.nx*d,z=link.z+a.nz*d
      if(!walkAt(x,z)&&parkAt(x,z)&&!pavedCourt(x,z)&&county.locate(x,z,0).surface==='grass')grass++
    }
  }
  assert.ok(grass>7000&&trimmed>2100&&crossings>300)
})

test('clear walking routes extend to the curbside tree line and between the flower beds',()=>{
  assert.ok(trees.filter(t=>t.k!==4).length>4600)
  assert.ok(fixtures.filter(f=>f.bed).length>300)
  for(const {x,z} of streetTrees(county))assert.ok(!walkAt(x,z,.96))
  for(const {x,z,h,k} of trees){
    assert.ok(h>0&&landAt(x,z)&&parkAt(x,z)&&!walkAt(x,z,.2))
    if(k!==4)assert.ok(vacant(network,x,z,5,0,h))
  }
  for(const {x,z,rx,rz,bed} of fixtures){
    assert.ok(!walkAt(x,z,.12))
    assert.ok(Math.abs(Math.hypot(rx,rz)-1)<1e-7)
    if(bed)for(const d of [-2.38,2.38])for(const v of [-.88,.88])
      assert.ok(!walkAt(x+rx*d+rz*v,z+rz*d-rx*v,.21))
  }
})

function scene(){
  const solids=[]
  const b={ultra:true,liveShrubs:true,halo(){},spill(){},pathBorder:border,solids,
    solid(...box){solids.push(box)}}
  for(const key of ['walk','props','posters','lights','relief','contact'])b[key]=new Batch(key)
  b.frame=streets(b)
  return b
}

test('a gate has an open centre, luminous posts and a separate enamel name for each park',()=>{
  const labels=new Set()
  for(const park of parks){
    const uv=parkPoster(park)
    assert.ok(uv.every(s=>s>0&&s<1)&&uv[2]>uv[0]&&uv[3]>uv[1])
    labels.add(uv.join())
    const gate=gates.find(f=>f.park===park&&f.len>13)
    const b=scene()
    parkFeature(b,gate,false)
    assert.ok(b.lights.pos.length&&b.posters.pos.length)
    assert.equal(b.solids.length,4)
    for(const [x,z,w] of b.solids)assert.ok(Math.hypot(x-gate.x,z-gate.z)-w/2>2.93)
    parkFeature(b,gate,true)
    assert.equal(b.solids.length,4)
    assert.ok(b.relief.pos.length>b.props.pos.length)
    for(const batch of [b.relief,b.walk,b.props,b.posters,b.lights])assert.ok(batch.pos.every(Number.isFinite))
  }
  assert.equal(labels.size,parks.length)
  for(const sample of [fixtures.find(f=>f.bed),fixtures.find(f=>f.seat),fixtures.find(f=>!f.bed&&!f.seat)]){
    const b=scene()
    parkFeature(b,sample,false)
    parkFeature(b,sample,true)
    assert.ok(b.relief.pos.length>0&&b.relief.pos.every(Number.isFinite))
    assert.equal(b.solids.length,1)
  }
})

test('walks meet at shared stations and the dressed forecourt follows a rotated tapered plot',()=>{
  const b=scene()
  const f=b.frame(727.5,-4880,.6,.8)
  const a=kerbSlabs({s:104.5},{s:122.6}),c=kerbSlabs({s:122.6},{s:145})
  assert.equal(a[3],c[1])
  assert.ok(parkGravel[2]<a[0]&&a[2]<thresholdSlabs(43,4.09)[0])
  const street=paths.find(q=>q.trail&&q.style!=='circle')
  parkFeature(b,street,false)
  const path=b.walk.uv.slice(0,8)
  assert.deepEqual(path,[8,0,9,0,9,1,8,1])
  f.strip(b.walk,0,8,28,16,.018,0xffffff,courtSlabs(0,8,28,16))
  courtApron(b.walk,f.at,14,9.75,13.75,0xffffff,true)
  assert.deepEqual(b.walk.uv.slice(-16,-12),b.walk.uv.slice(-8,-4))
  assert.deepEqual(b.walk.uv.slice(-4),[1033.75,1010.25,1014.25,1010.25])
  assert.deepEqual(b.walk.uv.slice(0,8),path)
  assert.equal(b.walk.pos.length/3,b.walk.uv.length/2)
})

test('close iron tree guards stay on the pavement and reuse the solid trunk',()=>{
  const b=scene()
  b.max=true
  treeBed(b,{x:0,z:0,h:9.1,rx:1,rz:0})
  assert.ok(b.relief.pos.length>1200)
  assert.ok(b.relief.pos.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<[.71,.86,.99][i%3]))
  assert.equal(b.solids.length,0)
})
