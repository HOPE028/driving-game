import {test} from 'node:test'
import assert from 'node:assert/strict'
import {county} from '../gotham-county.js'
import {bridgeSupport,vacant} from '../gotham-network.js'
import {courts,insideCourt} from '../gotham-courts.js'
import {overlaps,parcels} from '../gotham-lots.js'
import {barrierDrain,bridgeMetal,dividerFace,viaductPier} from '../gotham-viaduct.js'
import {Batch} from '../scenery.js'
import {registerHooks} from 'node:module'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
hook.deregister()
const network=county.network

test('both faces of a cut rail end at the opening and read towards the driver',()=>{
  assert.equal(bridgeMetal(false).mat.map,null)
  for(const len of [.031,1.9,5,7.4,11.2,16,37]){
    for(const side of [-1,1]){
      const b={metal:new Batch('rail')}
      const at=(t,h)=>[len*t,h,side*.22]
      dividerFace(b,at,{x:-830,z:124},len,side,0xffffff,1.12)
      const {pos,coords}=b.metal
      assert.equal(pos[0],0)
      assert.equal(pos.at(-6),len)
      if(len>5)barrierDrain(b.metal,at,.25/Math.max(1,Math.round(len/7.8)),len)
      for(let i=0;i<pos.length;i+=3)assert.ok(pos[i]>=0&&pos[i]<=len)
      assert.ok(coords.every(v=>v>=0&&v<=1))
      assert.equal(Math.sign(coords[2]-coords[0]),side)
    }
  }
})

test('court clipping follows real pier footprints and leaves the roadway open across the interchanges',()=>{
  let columns=0,sheltered=0,areas=0
  for(const ramp of network.ramps.filter(r=>r.lanes===2)){
    const {x,z}=ramp.sample(.5*ramp.length)
    const nearby=[]
    parcels(network,x,z,240,nearby)
    const lots=courts(network,x,z,240,nearby).filter(l=>l.deck)
    const points=[]
    for(const seg of network.segments.around(x,z,172)){
      if(seg.road.level===0||seg.water)continue
      const p=bridgeSupport(network,seg)
      if(!p)continue
      assert.ok(vacant(network,p.x,p.z,3,0,(seg.a.y+seg.b.y)/2-2,seg.road))
      points.push(p)
    }
    columns+=points.length
    for(const lot of lots){
      for(const p of points){
        assert.ok(!overlaps(lot,p))
        for(const u of [-1,1])for(const v of [-1,1]){
          const dx=p.x+u*2.64*p.rx+v*2.93*p.rz-lot.x,dz=p.z+u*2.64*p.rz-v*2.93*p.rx-lot.z
          assert.ok(!insideCourt(lot,dx,dz),[ramp.number,lot.id,p.x,p.z])
        }
      }
      if(lot.use==='parking')sheltered++
      areas+=lot.area
    }
  }
  assert.ok(columns>250&&sheltered>200&&areas>400000)
})

test('service furniture is on land, outside the lane, under the flared pier cap',()=>{
  for(const height of [4.03,6.59,8.3,12,41])for(const foot of [0,-2.5]){
    const b={spill(){},halo(){}}
    for(const key of ['metal','posters','paint','lights'])b[key]=new Batch(key)
    const p=streets(b)(0,0,1,0)
    viaductPier(b,p,{x:56,z:-110,y:height},13.65,foot)
    for(const batch of [b.metal,b.posters,b.paint,b.lights]){
      for(let i=0;i<batch.pos.length;i+=3){
        const [x,y,z]=batch.pos.slice(i,i+3)
        assert.ok(y>=foot&&y<height-1&&Math.abs(x)<13.65&&Math.abs(z)<3.01)
      }
      assert.ok(batch.coords.every(Number.isFinite))
    }
    assert.equal(b.paint.pos.length===0,foot<0)
    assert.equal(b.lights.pos.length>0,height>8.2&&foot===0)
  }
})
