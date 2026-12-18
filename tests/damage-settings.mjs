// Run with a fresh Playwright page at the game URL. Repeat on a touch
// page in landscape. All instrumentation lives on the test page.
import assert from 'node:assert/strict'

export async function damageSettingsTest(page){
  await page.waitForSelector('#drive',{timeout:60000})
  const touch=await page.evaluate(()=>document.body.classList.contains('mobile'))
  const press=selector=>touch?page.tap(selector):page.click(selector)
  const open=async from=>{
    await press(from+' [data-open=settings]')
    await press('#assistsTab')
    await page.locator('#settingsAssists #damageEnabled').scrollIntoViewIfNeeded()
  }
  await open('#garage')
  assert.ok(await page.isChecked('#damageEnabled'))
  await press('#damageEnabled')
  await press('#displayTab')
  await page.selectOption('#cameraFeel','fun')
  await page.selectOption('#rivalDetail','performance')
  await page.reload()
  await page.waitForSelector('#drive',{timeout:60000})
  await open('#garage')
  assert.equal(await page.isChecked('#damageEnabled'),false)
  assert.ok(await page.isChecked('#abs') && await page.isChecked('#tc'))
  await press('#dismiss')
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const start=Driving.prototype.start
    Driving.prototype.start=function(...args){
      start.apply(this,args)
      window.testDrive=this
    }
  })
  await press('#drift')
  if(touch)await press('#useArrows')
  await page.waitForSelector('#driftHud')
  const strike=()=>page.evaluate(()=>{
    const {trial,car,view}=window.testDrive
    trial.impact(car.spec.width/2,0,24,'rail',12,{nx:1,nz:0,wall:true,slide:12})
    return [car.damage,view.model.getObjectByName('Body_Paint').geometry.attributes.wear.array.some(Boolean)]
  })
  assert.deepEqual(await strike(),[0,false])
  assert.equal(await page.textContent('#damage'),'DMG OFF')
  async function toggle(){
    await press('#hud [data-action=pause]')
    await open('#pausePanel')
    await press('#damageEnabled')
    await press('#dismiss')
    await press('#pausePanel [data-action=start]')
  }
  await toggle()
  assert.deepEqual(await strike(),[.84,true])
  await page.waitForFunction(()=>document.querySelector('#damage').textContent==='DMG 84%')
  await toggle()
  assert.deepEqual(await strike(),[0,false])
  await toggle()
  assert.deepEqual(await strike(),[.84,true])
  await press('#hud [data-action=pause]')
  await press('#pausePanel [data-action=reset]')
  await page.waitForFunction(()=>document.querySelector('#damage').textContent==='DMG 0%')
  assert.ok(await page.evaluate(()=>!testDrive.view.model.getObjectByName('Body_Paint').geometry.attributes.wear.array.some(Boolean)))

  // Start the whole AI field with damage off. A camera change and race
  // restart must keep the offline setting and the independent display choices.
  await toggle()
  await press('#hud [data-action=pause]')
  await press('#pausePanel [data-action=garage]')
  await press('#aiRace')
  await press('#aiStart')
  await page.waitForFunction(()=>window.testDrive.field?.bots.length)
  const checkField=async enabled=>{
    assert.ok(await page.evaluate(on=>{
      const {field,cameraFeel,rivalDetail}=window.testDrive
      return cameraFeel==='fun' && rivalDetail==='performance' &&
        field.entries.every(d=>d.trial.damageEnabled===on)
    },enabled))
  }
  await press('#hud [data-action=camera]')
  await checkField(false)
  await press('#hud [data-action=reset]')
  await checkField(false)
  await toggle()
  await checkField(true)
}
