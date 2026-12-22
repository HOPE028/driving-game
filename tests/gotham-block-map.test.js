import {test} from 'node:test'
import assert from 'node:assert/strict'
import {laneMap,deckPlan} from '../gotham-lane-map.js'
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

test('the street chart follows the widening side, the median and the one-way street below it',()=>{
  const point=s=>({x:s,z:30,y:9,nx:0,nz:1,left:9.45,right:s===0?13.65:21,s})
  const a=point(0),b=point(60),c=point(120)
  const road={id:43,level:1,length:120,sample:point}
  const lower={...road,level:0,sample:s=>({...point(s),z:0}),oneWay:-1}
  const network={segments:{around:()=>[{i:2,a:b,b:c,road},{i:1,a,b:c,road:lower},{i:1,a,b,road}]}}
  const {levels,oneWay}=deckPlan(network,0,0,200,true)
  assert.equal(levels.length,1)
  assert.match(oneWay,/^M54 0L/)
  const top=levels[0]
  assert.equal(top.middle,'M0 30L60 30L120 30')
  assert.equal(top.decks,'M0 20.6L60 20.6L120 20.6L120 51L60 51L0 43.7Z')
  assert.equal(top.directions.match(/M/g).length,2)
  assert.equal(top.lanes.match(/M/g).length,5)
  assert.equal(deckPlan(network,0,0,200,false).levels[0].lanes,'')
})

test('every ramp has directional arrows, both merge surfaces and a stripe only for two lanes',()=>{
  for(const road of county.network.ramps){
    const segs=road.line.slice(1).map((b,i)=>({road,i:i+1,a:road.line[i],b}))
    const plan=deckPlan({segments:{around:()=>segs.reverse()}},0,0,0,true)
    const count=key=>plan.levels.map(layer=>layer[key]).join('').match(/M/g)?.length??0
    assert.equal(count('flow'),Math.max(1,Math.round(road.length/115)),road.name)
    assert.equal(count('shoulder'),road.forks.length*2,road.name)
    assert.ok(plan.levels.every(t=>!!t.double===(road.lanes===2)))
    assert.doesNotMatch(JSON.stringify(plan),/NaN|undefined/)
  }
})

test('the lane overlay reuses a local window then releases its geometry on fit and close',()=>{
  const ac=new AbortController()
  const doc={
    createDocumentFragment:()=>({paths:[],append(p){this.paths.push(p)}}),
    createElementNS:()=>({style:{},setAttribute(k,v){this[k]=v}})
  }
  const detail={ownerDocument:doc,replaceChildren(group){this.paths=group?.paths??[]}}
  const wide={setAttribute(){this.hidden=true},removeAttribute(){this.hidden=false}}
  const chart={querySelector:s=>s==='.countyFreeways'?wide:detail}
  const {x,z}=county.network.main.get('eastern').sample(382)
  const zoom=laneMap(chart,county.network,ac.signal)
  const box=[x-580,z-480,1160,960]
  zoom(box,910)
  const paths=detail.paths
  assert.ok(wide.hidden&&paths.length>10&&paths.length<100)
  assert.ok(paths.some(p=>p.fill==='#074d49'&&p.stroke==='none'))
  zoom([box[0]+250,...box.slice(1)],910)
  assert.equal(detail.paths,paths)
  zoom([box[0]+420,...box.slice(1)],910)
  assert.notEqual(detail.paths,paths)
  zoom(county.chart,910)
  assert.ok(!wide.hidden&&!detail.paths.length)
  zoom(box,910)
  assert.ok(wide.hidden)
  ac.abort()
  zoom(box,910)
  assert.ok(!wide.hidden&&!detail.paths.length)
})
