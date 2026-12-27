import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from '../vendor/three.core.min.js'
import {layoutFor} from '../layout.js'
import {tracks} from '../tracks.js'
import {mapLighting} from '../night-lighting.js'
import {streetLights} from '../street-lights.js'
import {lightBank,raceIntroLights} from '../race-intro-lights.js'

test('light switches accelerate and cover every course before the dive',()=>{
  for(const {id} of tracks){
    const scene=new Group(),track=layoutFor(id)
    const effect=raceIntroLights({scene,track})
    const [glow]=scene.children
    const {source}=glow.geometry.attributes
    assert.equal(glow.geometry.instanceCount,0)
    const times=[]
    for(let i=0;i<source.count;i++){
      const p=track.sample(track.length*i/source.count)
      assert.ok(Math.hypot(source.getX(i)-p.x,source.getZ(i)-p.z)<=p.halfWidth)
      assert.ok(Math.abs(source.getY(i)-(p.baseY??0)-8)<.001)
      const t=source.getW(i)
      if(t===times.at(-1))continue
      if(times.length>1)assert.ok(t-times.at(-1)<times.at(-1)-times.at(-2))
      assert.equal(lightBank(t-.001),times.length)
      effect.update(t-.001)
      assert.equal(glow.geometry.instanceCount,i)
      times.push(t)
      assert.equal(lightBank(t+.001),times.length)
    }
    assert.equal(lightBank(0),0)
    assert.ok(times.length>10)
    assert.ok(times.at(-1)<1)
    effect.update(1,.25)
    assert.equal(glow.geometry.instanceCount,source.count)
    assert.ok(glow.material.uniforms.opacity.value<1&&glow.visible)
    effect.update(1,1)
    assert.equal(glow.visible,false)
    effect.dispose()
    assert.equal(scene.children.length,0)
  }
})

test('night switches gate real pools, fixtures and reflections, including on skip',()=>{
  const scene=new Group(),mirror=new Group(),course=layoutFor('tsukuba')
  const lamps=[0,.3,.65].map(t=>{
    const p=course.sample(course.length*t)
    return {position:[p.x,14,p.z]}
  })
  const lights=streetLights(scene,mirror,lamps,null,true)
  const lighting=mapLighting({},[scene],lights)
  lighting.set(true,false,[0,0,0])
  scene.userData.night=true
  const {data}=lights.map.image
  const before=data.slice()
  const effect=raceIntroLights({scene,track:{...course,lighting}})
  assert.equal(mirror.children[0].geometry.instanceCount,0)
  assert.ok(!data.some(Boolean))
  effect.update(.1)
  assert.equal(scene.children[0].geometry.instanceCount,1)
  assert.equal(mirror.children[0].geometry.instanceCount,1)
  assert.ok(data.some(Boolean))
  const version=lights.map.version
  effect.update(.11)
  assert.equal(lights.map.version,version)
  effect.dispose()
  assert.deepEqual(data,before)
  assert.equal(mirror.children[0].geometry.instanceCount,lamps.length)
  lights.dispose()
})
