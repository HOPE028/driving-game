import {museum,adamsFork} from './gotham-nodes.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch} from '../scenery.js'
import {county} from '../gotham-county.js'
import {dividerCount,dividers,laneCentres,laneFits,shoulders} from '../gotham-lanes.js'
import {wearingCourse} from '../gotham-asphalt.js'
import {streetEdges} from '../gotham-crossings.js'

const {network}=county
const sides=[-1,1]
const decode=x=>x-64*Math.round(x/64)
const power=x=>((Math.round(x/64)-1)%17)/16
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,[a,b])

test('the shoulder at Brown Expressway does not advertise a phantom fourth lane',()=>{
  for(let lanes=2;lanes<=5;lanes++)assert.equal(dividerCount(shoulders[lanes]),lanes-1)
  const road=network.main.get('brown')
  let clear=0
  for(const h of network.highways)for(const p of h.line)for(const s of sides){
    const half=s<0?p.left:p.right,n=dividerCount(half)
    assert.equal(laneCentres.filter(x=>laneFits(half,x*s)).length,n+1)
    assert.ok(dividers[n-1]+2.25<half)
    if(h===road&&Math.abs(p.s-7800)<430&&half===shoulders[3]){
      assert.equal(n,2)
      clear++
    }
  }
  assert.ok(clear>4)
})

test('wheel tracks follow the complete highway taper with the original two triangles',()=>{
  const batch=new Batch('highway')
  let n=0
  for(const road of network.highways)for(let i=1;i<road.line.length;i++){
    const a=road.line[i-1],b=road.line[i]
    if(a.right===b.right&&a.left===b.left)continue
    wearingCourse(batch,{a,b,road})
    const uv=batch.uv.slice(-8)
    const expected=[-a.left,a.s,a.right,a.s,b.right,b.s,-b.left,b.s]
    for(let j=0;j<8;j++)close(j%2?uv[j]:decode(uv[j]),expected[j])
    n++
  }
  assert.ok(n>100)
  assert.equal(batch.pos.length,n*12)
})

test('a crossover fades the wheel paths on either side of the tile boundary without breaking asphalt',()=>{
  const p=s=>({s,x:0,y:0,z:-s,nx:1,nz:0})
  const road={kind:'street',width:5.7}
  function cut(a,b){
    const clamp=s=>Math.max(0,Math.min(1,(s-a.s)/(b.s-a.s)))
    return [0,clamp(24),clamp(46),1]
  }
  const batch=new Batch('crossover')
  wearingCourse(batch,{a:p(0),b:p(20),road},(a,b)=>cut(a,b).slice(0,2))
  wearingCourse(batch,{a:p(20),b:p(62),road},cut)
  const uv=batch.uv
  let previous=0,weight=1
  for(let i=0;i<uv.length;i+=8){
    close(uv[i+1],previous)
    close(power(uv[i]),weight)
    const end=uv[i+5]
    assert.ok(end>previous)
    if(end===20)close(power(uv[i+4]),.5)
    if(end===24||end===46)close(power(uv[i+4]),0)
    previous=end;weight=power(uv[i+4])
  }
  close(previous,62)
  close(weight,1)
})

test('skewed city crossings share edge corners and preserve the centreline and street width',()=>{
  const sample=new Set()
  for(const node of [museum,adamsFork])for(const a of node.approaches){
    for(const s of network.segments.around(a.point.x,a.point.z,88))if(!s.road.level)sample.add(s)
  }
  let joints=0
  for(const seg of sample){
    const {a,b,road}=seg,w=road.width
    const batch=new Batch('approach')
    wearingCourse(batch,seg,streetEdges(network,seg,8))
    const {pos,uv}=batch
    close(uv[1],a.s)
    close(uv.at(-1),b.s)
    for(let i=0;i<pos.length;i+=12){
      if(i){
        close(pos[i],pos[i-3]);close(pos[i+2],pos[i-1])
        close(pos[i+3],pos[i-6]);close(pos[i+5],pos[i-4])
        joints++
      }
      close(decode(uv[i*2/3+2])-decode(uv[i*2/3]),2*w)
    }
  }
  assert.ok(joints>1)
})

test('every street, bridge, ramp and deck agrees on its surface at the next tile',()=>{
  const all=network.segments.around(0,0,20000)
  assert.equal(all.size,network.lines.reduce((n,r)=>n+r.line.length-1,0))
  const batch=new Batch('county')
  const incoming=new WeakMap(),outgoing=new WeakMap()
  for(const seg of all){
    const {a,b,road}=seg
    batch.pos.length=batch.coords.length=batch.tints.length=0
    wearingCourse(batch,seg,road.level?null:streetEdges(network,seg,8))
    const {pos,uv}=batch
    assert.ok(pos.every(Number.isFinite)&&uv.every(Number.isFinite))
    close(uv[1],a.s)
    close(uv.at(-1),b.s)
    for(let i=0;i<uv.length;i+=8){
      assert.ok(uv[i+5]>uv[i+1])
      if(i){
        close(uv[i],uv[i-2])
        close(uv[i+1],uv[i-1])
      }
    }
    outgoing.set(a,Math.round(uv[0]/64))
    incoming.set(b,Math.round(uv.at(-2)/64))
  }
  for(const {road,a} of all)if(incoming.has(a)){
    assert.equal(outgoing.get(a),incoming.get(a),road.name+' at '+a.s)
  }
})
