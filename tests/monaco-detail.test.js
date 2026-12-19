import test from 'node:test'
import assert from 'node:assert/strict'
import {spectator} from '../monaco-spectators.js'
import {images,loadImages} from '../monaco-textures.js'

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
