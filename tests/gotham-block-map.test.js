import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blockMap} from '../gotham-block-map.js'
import {county} from '../gotham-county.js'
import {surveyBlock} from '../gotham-courts.js'
import {traceBlock} from '../gotham-atlas.js'

test('both charts preserve clipped courts and rotated footprints in world metres',()=>{
  const points=[]
  traceBlock({
    courts:[{x:17,z:-70,use:'garden',outline:[[-2,1],[3,2],[3,8]]},
      {x:10,z:20,use:'parking',width:12,depth:18}],
    lots:[{x:-15,z:60,width:20,depth:8,rx:0,rz:1,height:62}]
  },(name,height)=>{
    const path=[name]
    if(height)path.push(height)
    points.push(path)
    return {rect:(...p)=>path.push(p),moveTo:(...p)=>path.push(p),lineTo:(...p)=>path.push(p),closePath(){}}
  })
  assert.deepEqual(points,[
    ['garden',[15,-69],[20,-68],[20,-62]],['parking',[4,11,12,18]],
    ['building',62,[-11,70],[-11,50],[-19,50],[-19,70]]
  ])
})

// A clock that permits one block per frame makes zoom cancellation
// deterministic even on fast machines.
function chart(blocks=new Map(),network=county.network){
  const paths=new Set(),ac=new AbortController()
  let time=0,scheduled,loading=false
  const view={
    performance:{now:()=>time+=3},
    requestAnimationFrame(fn){assert.equal(scheduled,undefined);scheduled=fn;return 0},
    cancelAnimationFrame(){scheduled=undefined}
  }
  const group={
    ownerDocument:{defaultView:view,createElementNS(){
      return {setAttribute(k,v){this[k]=v},remove(){paths.delete(this)}}
    }},
    append(path){paths.add(path)},
    replaceChildren(){paths.clear()},
    setAttribute(){loading=true},removeAttribute(){loading=false}
  }
  const zoom=blockMap(group,{network,pavement:{courtyards:{blocks}}},ac.signal)
  return {zoom,paths,ac,pending:()=>loading,step(){
    const fn=scheduled
    scheduled=undefined
    fn?.()
    assert.equal(loading,!!scheduled)
  }}
}
const square=[60,3660,120,120]
const wharf=[-2340,7260,120,120]

test('a loaded block is reused without a new survey or changes to the live lots',()=>{
  const block=surveyBlock(county.network,120,3720)
  const saved=structuredClone(block)
  const c=chart(new Map([[block.courts,block]]),null)
  c.zoom(square,720)
  c.step()
  assert.ok(c.paths.size>=4)
  assert.equal(c.pending(),false)
  assert.deepEqual(structuredClone(block),saved)
  const first=[...c.paths]
  c.zoom(square,720)
  assert.equal(c.pending(),false)
  assert.deepEqual([...c.paths],first)
  c.ac.abort()
  assert.equal(c.paths.size,0)
})

test('panning to the freight yards discards old paths and cancels queued work on fit or close',()=>{
  const c=chart()
  c.zoom([0,3600,1320,1000],700)
  c.step()
  assert.ok(c.paths.size>0&&c.pending())
  c.zoom(wharf,700)
  assert.equal(c.paths.size,0)
  c.step()
  const yard=surveyBlock(county.network,-2280,7320)
  const drives=yard.courts.filter(s=>s.block&&s.use==='yard')
  const shapes=[...c.paths].map(p=>p.d).join('')
  assert.ok(drives.length>10)
  assert.equal(shapes.match(/M/g).length,yard.courts.length+yard.lots.length+drives.length)
  assert.doesNotMatch(shapes,/NaN|undefined/)
  assert.equal(c.pending(),false)
  c.zoom([0,3600,1320,1000],700)
  c.zoom([0,0,30039,24291],700)
  c.step()
  assert.equal(c.paths.size,0)
  c.zoom(wharf,700)
  c.ac.abort()
  c.step()
  assert.equal(c.paths.size,0)
})
