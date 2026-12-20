import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {maxResolution,setMapDetail} from '../graphics.js'

test('Max includes graphics and rivals, even after an override and re-selection',()=>{
  const prefs={graphics:'adaptive',rivalDetail:'balanced',mapDetail:'performance'}
  const saved={...prefs}
  for(let i=0;i<2;i++){
    setMapDetail(prefs,'max')
    assert.equal(prefs.graphics,'max')
    assert.equal(prefs.rivalDetail,'quality')
    if(!i)prefs.graphics='performance'
  }
  setMapDetail(prefs,'performance')
  assert.deepEqual(prefs,saved)
})

test('a Display override survives leaving the Max map',()=>{
  const prefs={graphics:'adaptive',rivalDetail:'performance'}
  setMapDetail(prefs,'max')
  prefs.graphics='performance'
  setMapDetail(prefs,'performance')
  assert.deepEqual(prefs,{graphics:'performance',rivalDetail:'performance',mapDetail:'performance'})
})

test('Max supersamples standard displays, reaches Retina and respects GPU limits',()=>{
  for(const [width,height,dpr,limit,target] of [
    [1440,810,1,8192,1.5],[1440,900,2,8192,2],[844,390,3,4096,2.5],
    [3840,2160,2,8192,1],[5120,1080,2,4096,.8],
  ]){
    const {ratio,floor}=maxResolution(width,height,dpr,limit)
    assert.equal(ratio,target)
    assert.ok(floor<=1&&floor*ratio>=Math.min(target,1.25))
    assert.ok(width*height*ratio**2<=3840*2160)
  }
})

test('Max bounds the Batmobile driving buffers without changing small screens or other cars',()=>{
  const limit=CARS.find(car=>car.id==='batmobile').maxRenderPixels
  assert.equal(maxResolution(1280,720,1,8192,limit).ratio,1.5)
  for(const [w,h] of [[1920,1080],[3024,1964],[3840,2160]]){
    const {ratio}=maxResolution(w,h,2,8192,limit)
    assert.ok(Math.abs(w*h*ratio**2-2560*1440)<1)
    assert.ok(maxResolution(w,h,2,8192).ratio>ratio)
  }
})
