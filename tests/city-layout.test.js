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

test('the drawn road network fills exactly the space between raised pavements',()=>{
  const {minX,minZ,maxX,maxZ}=city.bounds
  for(let x=minX+1;x<maxX;x+=13)for(let z=minZ+1;z<maxZ;z+=11){
    const onStreet=city.roads.some(({a,b})=>
      x>=a.x-city.halfWidth && x<=b.x+city.halfWidth &&
      z>=a.z-city.halfWidth && z<=b.z+city.halfWidth)
    const road=city.locate(x,z)
    assert.equal(clearance(road)>=0,onStreet,`at ${x},${z}`)
    near(Math.hypot(road.nx,road.nz),1)
  }
})

test('curbs are traversable and lead to raised paving and park grass',()=>{
  for(const sign of [-1,1]){
    for(const x of [7.2,8,8.2,10,11.6]){
      assert.equal(city.wallContact({x:x*sign,z:0,yaw:0,spec:truck}),null)
    }
    const curb=city.locate(sign*8,0),path=city.locate(sign*9,0)
    assert.equal(curb.surface,'kerb')
    assert.ok(curb.height>0&&curb.height<.15)
    assert.equal(path.surface,'paving')
    near(city.heightNear(sign*9,0),.15)
    assert.ok(path.grip<1)
  }
  const park=city.blocks.find(b=>b.park)
  assert.equal(city.locate(park.minX+8,park.minZ+9).surface,'grass')
})

test('the outside perimeter remains solid beyond the sidewalk, except at both ramp mouths',()=>{
  const {minX,minZ,maxX,maxZ}=city.bounds
  for(const [x,z] of [[minX-15,0],[maxX+15,0],[100,minZ-15],[100,maxZ+15]]){
    const car={x,z,yaw:0,spec:truck}
    const {nx,nz,depth}=city.wallContact(car)
    assert.ok(depth>0)
    near(Math.hypot(nx,nz),1)
    car.x-=nx*(depth+1e-6)
    car.z-=nz*(depth+1e-6)
    assert.equal(city.wallContact(car),null)
  }
  for(const d of [-.05,0,.05,15,16,17])for(const [x,z] of [[0,minZ-d],[maxX+d,-84]]){
    near(city.heightNear(x,z),0)
    assert.equal(city.wallContact({x,z,yaw:0,spec:truck}),null)
  }
})
