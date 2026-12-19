import test from 'node:test'
import assert from 'node:assert/strict'
import {cityResolution,setMonacoDetail} from '../graphics.js'

test('Max includes graphics and rivals, even after an override and re-selection',()=>{
  const prefs={graphics:'adaptive',rivalDetail:'balanced',mapDetail:'performance'}
  const saved={...prefs}
  for(let i=0;i<2;i++){
    setMonacoDetail(prefs,'max')
    assert.equal(prefs.graphics,'max')
    assert.equal(prefs.rivalDetail,'quality')
    if(!i)prefs.graphics='performance'
  }
  setMonacoDetail(prefs,'performance')
  assert.deepEqual(prefs,saved)
})

test('a Display override survives leaving the full city',()=>{
  const prefs={graphics:'adaptive',rivalDetail:'performance'}
  setMonacoDetail(prefs,'max')
  prefs.graphics='performance'
  setMonacoDetail(prefs,'performance')
  assert.deepEqual(prefs,{graphics:'performance',rivalDetail:'performance',mapDetail:'performance'})
})

test('Max supersamples standard displays, reaches Retina and respects GPU limits',()=>{
  for(const [width,height,dpr,limit,target] of [
    [1440,810,1,8192,1.5],[1440,900,2,8192,2],[844,390,3,4096,2.5],
    [3840,2160,2,8192,1],[5120,1080,2,4096,.8],
  ]){
    const {ratio,floor}=cityResolution(width,height,dpr,limit)
    assert.equal(ratio,target)
    assert.ok(floor<=1&&floor*ratio>=Math.min(target,1.25))
    assert.ok(width*height*ratio**2<=3840*2160)
  }
})
