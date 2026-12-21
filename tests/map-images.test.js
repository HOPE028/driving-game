import test from 'node:test'
import assert from 'node:assert/strict'
import {loadImages} from '../monaco-textures.js'

test('home and visiting circuits share matching photos and sky canvases',async t=>{
  const orig=globalThis.Image,document=globalThis.document
  t.after(()=>{
    if(orig)globalThis.Image=orig
    else delete globalThis.Image
    if(document)globalThis.document=document
    else delete globalThis.document
  })
  const reads=[],draws=[]
  globalThis.Image=class {
    async decode(){reads.push(this.src.pathname)}
  }
  globalThis.document={createElement(){return {getContext:()=>({drawImage(input){draws.push(input)}})}}}
  const manifest={sky:'sky.jpg',road:'road.jpg'}
  const a=[],b=[]
  const [home,guest]=await Promise.all([
    loadImages(n=>a.push(n),manifest,'test/'),
    loadImages(n=>b.push(n),{sky:'test/sky.jpg',track:'test/road.jpg'},'')
  ])
  assert.equal(home.road,guest.track)
  assert.equal(home.sky,guest.sky)
  assert.deepEqual(a,[1,2])
  assert.deepEqual(b,[1,2])
  const next=await loadImages(null,{...manifest,sky:'evening.jpg',whole:'sky.jpg'},'test/')
  assert.equal(next.road,home.road)
  assert.notEqual(next.sky,home.sky)
  assert.notEqual(next.whole,home.sky)
  assert.equal(reads.length,4)
  assert.equal(draws.length,2)
})

test('a shared request can be retried after a failed decode',async t=>{
  const orig=globalThis.Image
  t.after(()=>{
    if(orig)globalThis.Image=orig
    else delete globalThis.Image
  })
  let calls=0
  globalThis.Image=class {
    async decode(){if(++calls===1)throw new Error('retry')}
  }
  const load=()=>loadImages(null,{rock:'retry.jpg'},'test/')
  const results=await Promise.allSettled([load(),load()])
  assert.ok(results.every(r=>r.status==='rejected'&&r.reason.message==='retry'))
  await load()
  assert.equal(calls,2)
})
