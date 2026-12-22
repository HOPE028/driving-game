import {test} from 'node:test'
import assert from 'node:assert/strict'
import {county} from '../gotham-county.js'
import {offset,spatial,vacant} from '../gotham-network.js'
import {overlaps} from '../gotham-lots.js'
import {movements,streetEdges,streetPaint} from '../gotham-crossings.js'
import {walkSites} from '../gotham-walk.js'
import {nextLight} from '../city-signals.js'

const {network,junctions:{nodes}}=county
const heads=nodes.flatMap(n=>n.heads??[])

test('the Port Adams fork clears both long approaches and keeps the far crossing close',()=>{
  const n=nodes[607]
  assert.equal(n.legs,3)
  assert.equal(n.heads.length,3)
  for(const a of n.heads){
    assert.ok(a.zebra)
    assert.notEqual(a.street,a.road.name)
    if(a.dir<0)assert.ok(a.stop>43&&a.stop<55)
    else assert.ok(a.stop<18)
    const p=a.road.sample(a.bar-8*a.dir)
    const pos=offset(p,2.04*a.dir)
    const patch=county.locate(pos.x,pos.z,0)
    const car={...pos,suspension:{road:patch},spec:{length:4},yaw:Math.atan2(-a.dir*p.nz,a.dir*p.nx)}
    const cue=nextLight(car,0,county)
    assert.equal(cue.node,n)
    assert.equal(cue.distance,6)
  }
  assert.deepEqual(movements(n.approaches[0]),{ahead:true,left:false,right:false})
  assert.deepEqual(movements(n.approaches[1]),{ahead:true,left:false,right:true})
})

test('turn arrows follow a renamed street across Museum Row and obey outgoing one-ways',()=>{
  const a=nodes[144].approaches.find(h=>h.road.name==='Museum Row')
  assert.ok(Math.abs(a.s-a.road.length)<.01)
  assert.deepEqual(movements(a),{ahead:true,left:true,right:true})
  const head={road:{length:88},s:88,dir:1,point:{nx:0,nz:1}}
  const branch=(nx,nz,oneWay)=>({s:0,road:{length:80,oneWay,sample:()=>({nx,nz})}})
  head.node={arms:[branch(-1,0,1),branch(1,0,-1),branch(0,1,-1)]}
  assert.deepEqual(movements(head),{ahead:false,left:false,right:true})
})

test('paint stops at a crossing on the ground and continues underneath an overpass',()=>{
  const r={width:8.55,cuts:[]},a={x:0,y:0,z:0,nx:0,nz:1,s:0},b={...a,x:40,s:40}
  const seg={road:r,a,b,ds:40,span:r.width,mid:{x:20,z:0}}
  function crossing(y){
    const segments=spatial()
    const q={x:20,y,z:-18,nx:-1,nz:0},s={...q,z:18}
    segments.insert({a:q,b:s,road:{width:5},span:5,ds:36,mid:{x:20,z:0}},q,s,5)
    return streetEdges({segments},seg)
  }
  const edges=crossing(0)
  assert.deepEqual(edges(a,b,0,0),[0,.375,.625,1])
  assert.ok(!crossing(13))
  const faces=[]
  streetPaint({quad:(...p)=>faces.push(p.slice(0,4))},seg,edges)
  assert.ok(faces.length>8)
  for(const corners of faces)assert.ok(corners.every(([x])=>x<=15)||corners.every(([x])=>x>=25))
})

test('county zebra crossings never overlap a second crossing or a surface stop bar',()=>{
  const index=spatial()
  function shape(a,width,depth,d){
    const {nx, nz}=a.point
    const shape={...offset(a.point,0,d*a.dir),rx:nx,rz:nz,width,depth}
    if(d)for(const other of index.at(shape.x,shape.z))assert.ok(!overlaps(shape,other),
      'A crossing overlaps another marking at '+a.node.id)
    index.insert(shape,shape,shape,29)
  }
  for(const a of heads)if(!a.road.level)shape(a,2*a.road.width-.39,.44,0)
  let count=0
  for(const a of heads)if(a.zebra){
    assert.ok(a.node.signalised&&!a.road.level)
    shape(a,Math.floor(a.road.width-.3)*2+.48,2.61,2.39)
    count++
  }
  assert.ok(count>3000)
})

test('countdown posts stand outside traffic and never share a corner with a second post',()=>{
  const index=spatial()
  let count=0
  for(const a of heads)for(const p of walkSites(network,a)){
    assert.ok(a.zebra&&a.node.phaseCount===2&&a.node.legs<=4)
    assert.ok(vacant(network,p.x,p.z,.5,0,3.4))
    for(const other of index.at(p.x,p.z))assert.ok(Math.hypot(p.x-other.x,p.z-other.z)>.87)
    index.insert(p,p,p,1)
    count++
  }
  assert.ok(count>4200)
})
