import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from '../vendor/three.core.min.js'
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
  const [near,other]=scene.children.filter(mesh=>mesh.name==='Monaco fans & marshals')
  const {geometry}=near
  assert.notEqual(other.geometry,geometry)
  assert.equal(other.geometry.index,geometry.index)
  const shapes=[spectator(0),spectator(1),spectator(2)]
  for(const [distance,level] of [[0,0],[24,1],[48,2],[90,3],[5,0]]){
    const eye=geometry.boundingSphere.center.clone()
    eye.z+=distance
    crowd.update(0,eye,'max')
    assert.equal(near.geometry,geometry)
    assert.equal(near.visible,level!==3)
    if(distance===0)assert.equal(other.geometry.drawRange.count,shapes[1].index.count)
    if(!near.visible)continue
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
  crowd.dispose()
  assert.equal(scene.children.length,0)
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
