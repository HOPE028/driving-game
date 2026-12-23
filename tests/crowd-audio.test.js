import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createCrowdAudio,crowdAt,prepareCrowdAudio} from '../monaco-audio.js'
import {allowed} from '../lobby-server.mjs'

test('each crowd recording ships with the local and online game and has a source credit',()=>{
  const credits=readFileSync(new URL('../CREDITS.md',import.meta.url),'utf8')
  for(const name of ['murmur','applause','cheer']){
    const file='music/crowd-'+name+'.mp3'
    assert.ok(existsSync(new URL('../'+file,import.meta.url)),file)
    assert.ok(allowed.has(file),file)
    assert.ok(credits.includes(file),file)
  }
})

const right={origin:[10,2,0],nx:1,nz:0,half:70,size:1}
const middle={x:0,y:2,z:0}

test('warm-up and the first drive share in-flight crowd requests and can retry a failed clip',async t=>{
  const requests=[]
  t.mock.method(globalThis,'fetch',async url=>{
    requests.push(url.pathname.split('/').pop())
    return {ok:false}
  })
  const node=()=>({Q:{},gain:{},connect(out){return out},disconnect(){}})
  const ctx={createBiquadFilter:node,createStereoPanner:node,createGain:node}
  prepareCrowdAudio()
  prepareCrowdAudio()
  createCrowdAudio({ctx,channels:{weather:node()}},[right]).dispose()
  const names=['crowd-murmur.mp3','crowd-applause.mp3','crowd-cheer.mp3']
  assert.deepEqual(requests,names)
  await new Promise(resolve=>setImmediate(resolve))
  prepareCrowdAudio()
  assert.deepEqual(requests,[...names,...names])
})

test('a long stand stays close along the pit straight but fades across the track and past its ends',()=>{
  const at=(x,y,z)=>crowdAt([right],{x,y,z},0)
  const near=at(0,2,0)
  assert.ok(near.level>.8)
  assert.deepEqual(at(0,2,70),near)
  assert.ok(at(0,2,110).level<near.level/3)
  assert.ok(at(-40,2,0).level<near.level/4)
  assert.ok(at(0,42,0).level<near.level/3)
  assert.deepEqual(at(0,2,-200),{level:0,pan:0})
})

test('cheers follow the driver’s right ear and balance between facing stands',()=>{
  const left={...right,origin:[-10,2,0]}
  const near=crowdAt([right],middle,0)
  assert.ok(near.pan>.75)
  assert.ok(crowdAt([right],middle,Math.PI).pan<-.75)
  assert.deepEqual(crowdAt([left,right],middle,0),{level:near.level,pan:0})
  const balcony={...left,size:.2}
  assert.ok(crowdAt([balcony,right],middle,0).pan>.6)
  const rotated={...right,origin:[0,2,-10],nx:0,nz:-1}
  assert.deepEqual(crowdAt([rotated],{...middle,x:60},Math.PI/2),near)
})
