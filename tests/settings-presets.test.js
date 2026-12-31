import test from 'node:test'
import assert from 'node:assert/strict'
import { currentPreset, guidanceKeys, presetChoices, presetValues } from '../settings-presets.js'
import { drivingSettings } from '../wheel-options.js'
import { menuAction } from '../wheel-protocol.js'

const garage = { garage: true }
const assists = id => presetValues('assistPreset',id,garage)
const graphics = id => presetValues('graphicsPreset',id,garage)

test('assistance runs from full guidance to a manual car without any aids', () => {
  assert.deepEqual(Object.keys(presetChoices('assistPreset')), ['beginner','normal','sport','expert'])
  const beginner = {
    transmission:'auto', abs:true, tc:true, steeringAssist:true, drivingLine:true,
    ghost:true, showPace:true, practiceHints:true
  }
  assert.deepEqual(assists('beginner'), beginner)
  assert.deepEqual(assists('normal'), {...beginner, drivingLine:false})
  const expert = {
    transmission:'manual', abs:false, tc:false, steeringAssist:false, drivingLine:false,
    ghost:false, showPace:false, practiceHints:false
  }
  assert.deepEqual(assists('sport'), {...expert,transmission:'auto',abs:true,showPace:true})
  assert.deepEqual(assists('expert'), expert)
  for (const id of Object.keys(presetChoices('assistPreset'))) {
    assert.equal(currentPreset('assistPreset',{...assists(id),damageEnabled:false,crashSimulator:true},garage),id)
  }
})

test('graphics bundles match the display controls and only the garage can change scenery', () => {
  const expected = [
    ['low','performance','performance','performance',true,'off'],
    ['balanced','adaptive','performance','balanced',true,'natural'],
    ['high','max','max','quality',true,'natural'],
    ['max','max','max','quality',false,'natural']
  ]
  assert.deepEqual(Object.keys(presetChoices('graphicsPreset')),expected.map(row => row[0]))
  for (const [id,graphicsMode,mapDetail,rivalDetail,automaticPerformance,motionBlur] of expected) {
    const display = { graphics:graphicsMode, rivalDetail, automaticPerformance, motionBlur }
    assert.deepEqual(graphics(id), {...display,mapDetail})
    assert.deepEqual(presetValues('graphicsPreset',id), display)
    const settings = {...display, mapDetail:mapDetail === 'max' ? 'performance' : 'max'}
    assert.equal(currentPreset('graphicsPreset',settings,garage),'custom')
    assert.equal(currentPreset('graphicsPreset',settings,{}),id)
  }
})

test('manual edits identify a custom combination without retaining a stale label', () => {
  const settings = {...graphics('balanced'), ...assists('normal'), shiftUp:'E', camera:'chase'}
  settings.motionBlur = 'strong'
  assert.equal(currentPreset('graphicsPreset',settings,garage),'custom')
  assert.equal(currentPreset('assistPreset',settings,garage),'normal')
  settings.drivingLine = true
  assert.equal(currentPreset('assistPreset',settings,garage),'beginner')
  settings.abs = false
  assert.equal(currentPreset('assistPreset',settings,garage),'custom')
  Object.assign(settings,graphics('max'))
  assert.equal(currentPreset('graphicsPreset',settings,garage),'max')
  assert.deepEqual([settings.abs,settings.shiftUp,settings.camera],[false,'E','chase'])
})

test('practice chooses its own line, while a city trip leaves all track guidance alone', () => {
  const practice = { practice:true }
  const drill = presetValues('assistPreset','beginner',practice)
  assert.equal(drill.practiceLine,true)
  assert.ok(!('drivingLine' in drill))
  const settings = {...drill,drivingLine:false}
  assert.equal(currentPreset('assistPreset',settings,practice),'beginner')
  assert.equal(currentPreset('assistPreset',settings,{}),'normal')
  const city = { touring:true }
  assert.deepEqual(presetValues('assistPreset','expert',city),{
    transmission:'manual',abs:false,tc:false,steeringAssist:false
  })
  assert.equal(currentPreset('assistPreset',settings,city),'beginner')
  assert.equal(assists('beginner').drivingLine,true)
})

test('phone choices are bounded, never include the shifter and use the active practice line', () => {
  const prefs = {...assists('normal'),...graphics('high'),practiceLine:true,volumes:{}}
  const phone = {phone:true}
  for (const id of Object.keys(presetChoices('assistPreset'))) {
    const patch = presetValues('assistPreset',id,phone)
    assert.ok(!('transmission' in patch))
    assert.equal(currentPreset('assistPreset',patch,phone),id)
    assert.ok(menuAction({do:'setting',value:[1,'assistPreset',id]}))
  }
  const {values} = drivingSettings(1,prefs,{}, {trial:{practice:{}}})
  assert.equal(values.graphicsPreset,'high')
  assert.equal(values.assistPreset,'beginner')
  assert.equal(values.drivingLine,true)
  assert.equal(prefs.drivingLine,false)
  const city = drivingSettings(1,prefs,{}, {trial:{touring:true}})
  assert.deepEqual(city.locked,guidanceKeys)
  assert.equal(city.touring,true)
  assert.ok(menuAction({do:'setting',value:[1,'graphicsPreset','max']}))
  assert.ok(menuAction({do:'setting',value:[1,'practiceHints',false]}))
  for (const id of ['custom','__proto__','toString','max',false,['expert'],{abs:false}]) {
    assert.equal(presetValues('assistPreset',id),null)
    assert.equal(menuAction({do:'setting',value:[1,'assistPreset',id]}),null)
  }
  assert.equal(presetValues('constructor','max'),null)
  assert.equal(menuAction({do:'setting',value:[1,'graphicsPreset','expert']}),null)
})
