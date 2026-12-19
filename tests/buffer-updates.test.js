import assert from 'node:assert/strict'
import test from 'node:test'
import {BufferAttribute,InterleavedBuffer,InterleavedBufferAttribute} from '../vendor/three.core.min.js'
import {changed,replacePrefix} from '../buffer-updates.js'

test('rebuilding a shorter batch replaces pending rows, including instance transforms',()=>{
  for(const buffer of [new BufferAttribute(new Float32Array(128),16),
    new InterleavedBuffer(new Float32Array(168),21)]){
    const stride=buffer.stride??buffer.itemSize
    replacePrefix(buffer,8)
    replacePrefix(buffer,3)
    assert.deepEqual(buffer.updateRanges,[{start:0,count:3*stride}])
    assert.equal(buffer.version,2)
    replacePrefix(buffer,0)
    assert.deepEqual(buffer.updateRanges,[])
    assert.equal(buffer.version,2)
    replacePrefix(buffer,6)
    assert.deepEqual(buffer.updateRanges,[{start:0,count:6*stride}])
  }
})

test('queued edits merge across short gaps only once the gap is written',()=>{
  const vertices=new BufferAttribute(new Float32Array(300),3)
  changed(vertices,90,10)
  changed(vertices,0,10)
  assert.deepEqual(vertices.updateRanges,[{start:270,count:30},{start:0,count:30}])
  changed(vertices,10,80)
  assert.deepEqual(vertices.updateRanges,[{start:0,count:300}])
  changed(vertices,35,15)
  assert.deepEqual(vertices.updateRanges,[{start:0,count:300}])
  vertices.clearUpdateRanges()
  changed(vertices,35,15)
  assert.deepEqual(vertices.updateRanges,[{start:105,count:45}])
})

test('packed normal edits include the full interleaved row and survive a queued repair',()=>{
  const buffer=new InterleavedBuffer(new Int16Array(60),6)
  const normal=new InterleavedBufferAttribute(buffer,3,3,true)
  changed(normal,5,2)
  assert.equal(buffer.version,1)
  assert.deepEqual(buffer.updateRanges,[{start:30,count:12}])
  changed(normal,0,normal.count)
  changed(normal,2,1)
  assert.deepEqual(buffer.updateRanges,[{start:0,count:60}])
})
