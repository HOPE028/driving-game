import test from 'node:test'
import assert from 'node:assert/strict'
import {city} from '../city-layout.js'
import {CARS} from '../cars.js'

const truck=CARS.find(car=>car.id==='raptor')
const clearance=({barrier,lateral})=>barrier-Math.abs(lateral)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`)

test('every junction is reachable, with turns, T junctions and through streets',()=>{
  const links=city.nodes.map(()=>new Set())
  for(const {a,b} of city.roads){
    assert.equal(city.nodes[a.id],a)
    assert.equal(city.nodes[b.id],b)
    assert.notEqual(a.x===b.x,a.z===b.z)
    assert.ok(!links[a.id].has(b.id))
    links[a.id].add(b.id)
    links[b.id].add(a.id)
  }
  const reached=new Set([0])
  for(const id of reached)for(const other of links[id])reached.add(other)
  assert.equal(reached.size,city.nodes.length)
  assert.deepEqual(new Set(links.map(l=>l.size)),new Set([2,3,4]))
  assert.ok(city.nodes.some(({id,x,z})=>links[id].size===3 && Math.abs(x)<400 && Math.abs(z)<400))
})

test('the spawn and all four lanes on every street are clear for the largest car',()=>{
  assert.equal(city.wallContact({...city.spawn,spec:truck}),null)
  assert.equal(city.spawn.yaw,0)
  assert.ok(city.spawn.x<0)
  for(const {a,b} of city.roads){
    const yaw=a.x===b.x?0:Math.PI/2
    for(const offset of [-6,-2,2,6])for(let i=0;i<=20;i++){
      const x=a.x+(b.x-a.x)*i/20+(a.x===b.x?offset:0)
      const z=a.z+(b.z-a.z)*i/20+(a.z===b.z?offset:0)
      const road=city.locate(x,z)
      assert.equal(road.surface,'asphalt')
      assert.equal(road.grip,1)
      assert.ok(clearance(road)>=city.halfWidth-Math.abs(offset))
      assert.equal(city.wallContact({x,z,yaw,spec:truck}),null)
    }
  }
})

test('the drawn road network fills exactly the space between solid blocks',()=>{
  const {minX,minZ,maxX,maxZ}=city.bounds
  for(let x=minX-3;x<maxX+8;x+=13)for(let z=minZ-4;z<maxZ+8;z+=11){
    const onStreet=city.roads.some(({a,b})=>
      x>=a.x-city.halfWidth && x<=b.x+city.halfWidth &&
      z>=a.z-city.halfWidth && z<=b.z+city.halfWidth)
    const road=city.locate(x,z)
    assert.equal(clearance(road)>=0,onStreet,`at ${x},${z}`)
    near(Math.hypot(road.nx,road.nz),1)
  }
})

test('curbs, corner impacts and the outer perimeter resolve to a clear footprint',()=>{
  for(const {x,z,yaw} of [
    {x:7.2,z:0,yaw:0}, {x:-7.2,z:0,yaw:0},
    {x:6.2,z:-77.8,yaw:-3*Math.PI/4},
    {x:city.bounds.maxX-.5,z:city.bounds.minZ+1,yaw:0}
  ]){
    const car={x,z,yaw,spec:truck}
    const {nx,nz,depth}=city.wallContact(car)
    assert.ok(depth>0)
    near(Math.hypot(nx,nz),1)
    car.x-=nx*(depth+1e-6)
    car.z-=nz*(depth+1e-6)
    assert.equal(city.wallContact(car),null)
    car.x+=nx*2e-6
    car.z+=nz*2e-6
    assert.ok(city.wallContact(car))
  }
})

test('chase camera checks the whole sightline across corners and along straight walls',()=>{
  const car={x:6,z:-72},eye={x:12,z:-78,y:2}
  assert.ok(clearance(city.locate(eye.x,eye.z))>0)
  city.clipCamera(car,eye)
  near(eye.x,7.62)
  near(eye.z,-73.62)
  assert.equal(eye.y,2)
  near(city.clipCamera(city.spawn,{x:-9,z:0}).x,-7.62)
  const clear={x:0,z:-85}
  assert.deepEqual(city.clipCamera({x:0,z:-79},{...clear}),clear)
  const edge=city.bounds.maxX
  near(city.clipCamera({x:edge-2,z:0},{x:edge+3,z:0}).x,edge-.38)
})
