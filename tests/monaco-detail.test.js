import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3,Plane} from '../vendor/three.core.min.js'
import {randomSequence} from '../scenery.js'
import {createCrowd} from '../monaco-crowd.js'
import {spectator,seatBanks} from '../monaco-spectators.js'
import {images,loadImages} from '../monaco-textures.js'

test('nearby crowd tiles switch between the original spectator meshes without replacing geometry',()=>{
  const scene=new Scene()
  const point=p=>[p.x,0,p.z]
  const crowd=createCrowd(scene,{map:{spectator,seatBanks}},{point,randomSequence},true)
  for(const x of [0,24])crowd.marshal({x,z:0,nx:1,nz:0},1,0)
  crowd.finish()
  const near=scene.children.filter(mesh=>mesh.name==='Monaco fans & marshals')
  const far=scene.getObjectByName('Monaco distant crowd')
  assert.equal(near.length,3)
  const original=near.map(m=>m.geometry)
  assert.equal(new Set(original).size,3)
  assert.ok(original.every(g=>g.index===original[0].index))
  const all={planes:[],intersectsSphere:()=>true}
  const shapes=[spectator(0),spectator(1),spectator(2)]
  for(const [distance,level] of [[0,0],[24,1],[48,2],[90,3],[5,0]]){
    crowd.update(0,new Vector3(0,1,distance),'max')
    crowd.select(all)
    const visible=[...near,far].filter(m=>m.visible)
    assert.equal(visible.reduce((n,m)=>n+m.geometry.instanceCount,0),2)
    assert.equal(visible[0].geometry.attributes.seat.getX(0),0)
    assert.equal(far.visible,level===3)
    if(level===3)continue
    const {geometry}=near[level]
    assert.equal(geometry,original[level])
    assert.ok(near[level].visible)
    if(distance===0)assert.equal(near[1].geometry.drawRange.count,shapes[1].index.count)
    const shape=shapes[level],{start,count}=geometry.drawRange
    assert.equal(count,shape.index.count)
    const base=geometry.index.getX(start)-shape.index.getX(0)
    for(let i=0;i<count;i++)assert.equal(geometry.index.getX(start+i),base+shape.index.getX(i))
    for(const key of ['position','normal','color']){
      const expected=shape[key].array
      const data=geometry.attributes[key].array
      assert.deepEqual(data.subarray(3*base,3*base+expected.length),expected)
    }
  }
  // Under pressure the same seats use a cheaper mesh. Recover the full
  // detail range without allocating or replacing any draw bindings.
  const eye=new Vector3(0,1,48)
  crowd.update(0,eye,'adaptive',.46)
  crowd.select(all)
  assert.equal(far.geometry.instanceCount,2)
  crowd.update(0,eye,'adaptive',1)
  crowd.select(all)
  assert.equal(far.visible,false)
  assert.equal(near[2].geometry,original[2])
  assert.equal(near[2].geometry.instanceCount,2)
  // A mirror can select different rows without moving the car. Restore
  // the entire view and check the same seat data and WebGL bindings.
  crowd.update(0,new Vector3(0,1,90),'max')
  const plane=new Plane(new Vector3(1,0,0),-12)
  const seats=far.geometry.attributes.seat,buffer=seats.data
  crowd.select({planes:[plane],intersectsSphere:sphere=>plane.intersectsSphere(sphere)||plane.distanceToPoint(sphere.center)>0})
  assert.equal(far.geometry.instanceCount,1)
  assert.equal(seats.getX(0),24)
  crowd.select(all)
  assert.equal(far.geometry.instanceCount,2)
  assert.deepEqual([seats.getX(0),seats.getX(1)],[0,24])
  const version=buffer.version
  crowd.select(all)
  assert.equal(buffer.version,version)
  assert.equal(far.geometry.attributes.seat.data,buffer)
  crowd.dispose()
  assert.equal(scene.children.length,0)
})

test('complete crowd tiles recover their middle rows after a cropped camera pass',()=>{
  for(const ultra of [false,true]){
    const scene=new Scene(),point=p=>[p.x,0,p.z]
    const crowd=createCrowd(scene,{map:{spectator,seatBanks}},{point,randomSequence},ultra)
    const seats=[0,1,2,3,4,20,21,22,23,24]
    for(const x of seats)crowd.marshal({x,z:0,nx:1,nz:0},1,0)
    crowd.finish()
    crowd.update(0,new Vector3(0,1,90),'max')
    const {geometry}=scene.getObjectByName('Monaco distant crowd')
    const buffer=geometry.attributes.seat
    function check(min,max){
      const planes=[new Plane(new Vector3(1,0,0),-min),new Plane(new Vector3(-1,0,0),max)]
      crowd.select({planes,intersectsSphere:s=>planes.every(p=>p.distanceToPoint(s.center)>=-s.radius)})
      const active=Array.from({length:geometry.instanceCount},(_,i)=>buffer.getX(i))
      assert.deepEqual(active,seats.filter(x=>x+1.9>=min&&x-1.9<=max))
    }
    for(const [min,max] of [[3,21],[-10,2],[23,25],[9,15],[-10,25]]){
      check(min,max)
      check(-10,40)
      const version=buffer.data.version
      check(-10,40)
      assert.equal(buffer.data.version,version)
    }
    crowd.dispose()
  }
})

test('every Monaco crowd level retains articulated arms and a solid silhouette',()=>{
  let cost=Infinity
  for(let i=0;i<4;i++){
    const {position,color,index,normal}=spectator(i)
    assert.equal(color.count,position.count)
    assert.equal(normal.count,position.count)
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(color.array.every(Number.isFinite))
    assert.ok(index.array.every(j=>j<position.count))
    assert.equal(index.count%3,0)
    assert.ok(index.count<cost)
    cost=index.count
    const groups=new Map()
    for(let j=0;j<position.count;j++){
      const length=Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))
      assert.ok(Math.abs(length-1)<1e-6,'each crowd vertex has a unit surface normal')
      const arm=color.getY(j)
      if(!groups.has(arm))groups.set(arm,[])
      groups.get(arm).push(position.getZ(j))
    }
    assert.equal(groups.size,3)
    for(const joint of [-1,0,1]){
      const z=groups.get(joint)
      assert.ok(Math.max(...z)-Math.min(...z)>.07)
    }
  }
})

test('a failed city download cannot update a later loading screen',async t=>{
  const previous=globalThis.Image
  t.after(()=>{
    if(previous)globalThis.Image=previous
    else delete globalThis.Image
  })
  let complete
  const wait=new Promise(resolve=>{complete=resolve})
  globalThis.Image=class {
    async decode(){
      if(this.src.pathname.endsWith(images.sky))throw new Error('offline')
      await wait
    }
  }
  let count=0
  await assert.rejects(loadImages(()=>count++),/offline/)
  complete()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(count,0)
})
