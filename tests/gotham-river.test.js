import test from 'node:test'
import assert from 'node:assert/strict'
import {gotham as g} from '../gotham-layout.js'
import {riverLevel} from '../gotham-river.js'
import {districtFor} from '../city-starts.js'
import {planTrip} from '../city-guide.js'

const {river,bay}=g
const ramps=bay.ramps.filter(d=>d.access)
const spec={width:2.3,length:5.2}

test('the river splits two connected grids with no zero-length links or duplicate junctions',()=>{
  const keys=new Set()
  for(const [id,node] of g.nodes.entries()){
    assert.equal(node.id,id)
    assert.ok(node.links>=2)
    const key=node.x+','+node.z
    assert.ok(!keys.has(key),key)
    keys.add(key)
    if(node.east)assert.ok(node.streetSign>=0&&node.streetSign<32)
  }
  assert.ok(g.nodes.filter(n=>n.east).length>=35)
  for(const {a,b} of g.roads)assert.ok(Math.hypot(b.x-a.x,b.z-a.z)>35)
  for(const {l,r,a,b} of river.lots)assert.ok(r-l>50&&b-a>50)
  assert.equal(river.bridges.length,4)
  for(const {a,b} of river.bridges){
    assert.ok(a.signalised&&b.signalised)
    assert.equal(a.z,b.z)
    assert.ok(a.x<river.west&&b.x>river.east)
    const road=g.locate((a.x+b.x)/2,a.z,0)
    assert.equal(road.surface,'asphalt')
    assert.equal(road.index,0)
    assert.ok(!road.water)
  }
})

test('River Drive and Quay Street start at street level facing water on the right',()=>{
  for(const id of ['river','eastend']){
    const {spawn:{x,z,yaw}}=districtFor(id)
    const dir=Math.cos(yaw)
    const road=g.locate(x,z)
    assert.equal(road.index,0)
    assert.equal(road.surface,'asphalt')
    assert.equal(road.baseY,0)
    assert.ok(!g.locate(x-dir*10,z).water)
    const water=g.locate(x+dir*12,z,0)
    assert.ok(water.water)
    assert.equal(water.nx,dir)
    assert.equal(water.tide,riverLevel)
    assert.equal(g.wallContact({x:x+dir*9,z,yaw,groundY:0,spec}),null)
  }
})

test('street and river underpasses never promote a car onto the deck above',()=>{
  const z=river.centre
  for(const x of [-553.6,-279.5,0,278,594.4,752.3,1080,1336,1578]){
    const local=g.locate(x,z,0),upper=g.locate(x,z,4)
    assert.equal(local.baseY,0)
    assert.equal(local.index,0)
    assert.ok(upper.baseY>10)
    assert.equal(upper.index,4)
    assert.equal(upper.name,'Crosstown Expressway')
    assert.equal(g.wallContact({x,z,yaw:0,spec,groundY:0}),null)
  }
  assert.ok(g.locate(river.west+4,z,0).water)
  assert.equal(g.locate(1450,1,0).baseY,0)
  assert.ok(g.locate(1450,1,5).baseY>7)
  assert.equal(g.locate(1450,54,0).baseY,0)
  assert.ok(g.locate(1450,54,2).baseY>7)
})

test('both directions follow the grade when the deck changes level over Adams Avenue',()=>{
  const road=g.highway
  const mid=road.line.find(p=>road.levelAt(p.s)===5).s
  for(const dir of [-1,1]){
    let level=0
    for(let i=-90;i<=90;i++){
      const s=mid+48+i*dir,q=road.sample(s)
      const p=g.locate(q.x+6*dir*q.nx,q.z+6*dir*q.nz,level)
      level=p.index
      assert.equal(level,road.levelAt(s))
      assert.ok(Math.abs(q.y-p.baseY)<.01)
    }
  }
})

test('all Crosstown connections merge on the outside and change levels without a step or barrier',()=>{
  assert.equal(ramps.length,14)
  for(const d of ramps){
    const {exit,at}=d.access,port=exit?d.from:d.to
    assert.equal(port.laneOffset,10)
    assert.equal(g.locate(at.x,at.z,0).index,0)
    assert.ok(d.length>180)
    const path=[...d.from.path.slice(0,-1),...d.line,...d.to.path.slice(1)]
    let level=exit?4:0
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z
      const yaw=Math.atan2(-dx,-dz),length=Math.hypot(dx,dz)
      assert.ok(length>0&&Math.abs(b.y-a.y)/length<.101)
      for(let j=0;j<length;j+=.5){
        const f=j/length,x=a.x+dx*f,z=a.z+dz*f,groundY=a.y+f*(b.y-a.y)
        const road=g.locate(x,z,level)
        level=road.index
        assert.equal(road.surface,'asphalt')
        assert.ok(!road.water&&Math.abs(road.baseY-groundY)<.17)
        assert.equal(g.wallContact({x,z,yaw,groundY,spec}),null)
      }
    }
    assert.equal(level,exit?0:4)
  }
  for(const side of [-1,1]){
    const ports=bay.artery.ports.filter(p=>p.side===side).sort((a,b)=>a.lo-b.lo)
    for(let i=1;i<ports.length;i++)assert.ok(ports[i].lo>ports[i-1].hi)
  }
})

test('the outside lane clears each flared ramp mouth on a sweeping right turn',()=>{
  for(const {access:{at,exit,side}} of ramps){
    const dir=exit?1:-1
    let level=exit?4:0
    for(let j=0;j<=32;j++){
      const angle=(exit?32-j:j)*Math.PI/64
      const x=at.x+side*dir*(6+9*(1-Math.cos(angle)))
      const z=at.z-side*9*(1-Math.sin(angle))
      const yaw=Math.atan2(side*Math.sin(angle),dir*side*Math.cos(angle))
      const road=g.locate(x,z,level)
      level=road.index
      assert.equal(road.surface,'asphalt')
      assert.ok(road.baseY<.1&&!road.water)
      assert.equal(g.wallContact({x,z,yaw,spec,groundY:road.baseY}),null)
    }
  }
})

test('navigation uses the actual ramp and does not announce arrival on the wrong level',()=>{
  const start=districtFor('cross').spawn
  const target=planTrip(g.spawn,'Times Square',g)
  const route=target.route({...start,groundY:12.5})
  assert.equal(route.cue.action,'Exit 14')
  assert.equal(route.cue.street,'Seventh Avenue')
  const below=planTrip({x:0,z:river.centre},'Seventh Avenue',g)
  const over={x:0,z:river.centre-2,yaw:Math.PI/2,groundY:12.5}
  assert.ok(!below.route(over).arrived)
  assert.ok(below.route({...over,groundY:0,yaw:0}).arrived)
})
