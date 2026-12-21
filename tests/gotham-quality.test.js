import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Batch} from '../scenery.js'
import {CityProps} from '../city-props.js'
import {streetTrees,treeTrunk} from '../gotham-avenues.js'
import {county} from '../gotham-county.js'
import {vacant} from '../gotham-network.js'
import {businessAt,design} from '../gotham-design.js'
import {skyline,frontage} from '../gotham-skyline.js'
import {doorstep} from '../gotham-fronts.js'
import {recess,interior} from '../gotham-retail.js'

const hooks=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
hooks.deregister()

test('county tree trunks stay on the verge and remain solid when hit at speed',()=>{
  const trees=streetTrees(county)
  assert.ok(trees.length>5000)
  for(const {x,z,h} of trees)assert.ok(vacant(county.network,x,z,1,0,h))
  const props=new CityProps(),tree=treeTrunk(props,0,0,13)
  const car={x:0,z:2,vx:0,vz:-80,spec:{massKg:2100,width:2,length:5},yaw:0,bottomY:0}
  const hit=props.contact(car)
  assert.equal(hit.object,tree)
  assert.equal(props.strike(hit,car,80),Infinity)
  assert.equal(props.contact(car).object,tree)
  assert.equal(props.broken.length,0)
})

test('a retail block varies in both directions and has physical display depth at Plus',()=>{
  const ids=new Set()
  for(let i=0;i<16;i++)for(let j=0;j<16;j++)ids.add(businessAt(i*10,j*10))
  assert.equal(ids.size,256)
  const lot={use:'store',depth:18}
  assert.ok(recess({ultra:true},lot)>3)
  assert.equal(recess({ultra:false},lot),.76)
  assert.equal(interior({brand:6}),'diner')
  assert.equal(interior({brand:4}),'florist')
  assert.equal(interior({brand:10}),'books')
})

test('Plus adds local glass and relief with identical solid footprints in all architectural families',()=>{
  function batch(ultra){
    const solids=[],b={max:true,ultra,solid(...args){solids.push(args)},spill(){}}
    for(const key of ['walk','city','metal','props','lights','relief','posters','signs','fascia','contact'])b[key]=new Batch(key)
    if(ultra)b.panes=new Batch('panes')
    b.frame=streets(b)
    return {b,solids}
  }
  const families=new Set()
  for(const zone of ['central','night','industrial','garden','village','coast'])for(let i=0;i<480;i++){
    const lot=design({x:0,z:0,rx:.8,rz:.6,depth:17,width:20,seed:(i*0x1f123bb5)>>>0,street:'Canal'},zone)
    if(families.has(lot.family))continue
    families.add(lot.family)
    if(['store','cafe'].includes(lot.use))lot.brand=i%256
    const modes=[batch(false),batch(true)]
    for(const {b} of modes){
      skyline(b,lot)
      frontage(b,lot,true)
      doorstep(b,lot)
      for(const group of Object.values(b))if(group instanceof Batch){
        assert.ok(group.pos.every(Number.isFinite)&&group.tints.every(Number.isFinite)&&group.coords.every(Number.isFinite),lot.style)
      }
    }
    assert.deepEqual(modes[1].solids,modes[0].solids)
    if(lot.brand!=null)assert.ok(modes[1].b.panes.pos.length>0)
  }
  assert.equal(families.size,40)
})
