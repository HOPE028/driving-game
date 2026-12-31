import assert from 'node:assert/strict'

// Fresh garage with any circuit, automatic gears and no saved practice runs.
// Drive the live trial using the coach's normal analog inputs. Camera, HUD,
// menus, storage, replay and track limits all use the actual game code.
export async function practiceTest(page,{index=0,followUp=false}={}){
  const choices=page.locator('#drillChoices button')
  const menu=page.locator('#menu')
  const normalLine=()=>page.evaluate(()=>!!JSON.parse(localStorage.getItem('apex.prefs.2')).drivingLine)
  const initial=await normalLine()
  await page.click('#chooseDrill')
  await page.waitForSelector('#drillStart')
  assert.equal(await choices.count(),4)
  await choices.nth(index).click()
  const name=await choices.nth(index).locator('strong').textContent()
  const target=await page.textContent('#drillGold')
  await page.uncheck('#drillLine')
  assert.equal(await normalLine(),initial)
  await page.click('#drillDemo')
  await page.waitForSelector('#replay')
  assert.equal(await page.textContent('#replayName'),'Coach · '+name)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#drillStart')
  assert.equal(await page.isChecked('#drillLine'),false)
  await page.check('#drillLine')
  assert.equal(await choices.nth(index).getAttribute('aria-pressed'),'true')

  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const {TimeTrial}=await import('./session.js')
    const {lineControls}=await import('./line-driver.js')
    const step=Driving.prototype.step,tick=TimeTrial.prototype.step
    const test=window.drillTest={follow:false,fast:false}
    TimeTrial.prototype.step=function(input){
      if((this.practice||this.pace?.focus)&&this===test.game?.trial&&test.follow){
        if(this.ticks%4===0)test.input=lineControls(this,this.practice?.lesson.plan.path??test.lapPath)
        input=test.input
      }
      tick.call(this,input)
    }
    Driving.prototype.step=function(dt,input){
      test.game=this
      // Batch the ordinary 120 Hz ticks between renders. Return to real
      // time at the lap split so the readout stays up while we inspect it.
      step.call(this,test.fast ? .5 : dt,input)
      if(this.trial.pace?.focus?.latest)test.fast=false
    }
    test.restore=()=>{
      TimeTrial.prototype.step=tick
      Driving.prototype.step=step
    }
  })
  await page.click('#drillStart')
  await page.waitForSelector('#drillHud')
  assert.equal(await page.textContent('#drillReference'),'Coach')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#pausePanel')
  await page.evaluate(()=>{drillTest.follow=drillTest.fast=true})
  await page.keyboard.press('r')
  await page.waitForSelector('#drillResultPanel',{timeout:30000})
  assert.equal(await page.textContent('#drillOutcome'),'Gold')
  assert.equal(await page.textContent('#drillFinal'),target)
  assert.equal(await page.locator('#drillStreak .clean').count(),1)
  if(followUp){
    for(const count of [2,3]){
      await page.click('#drillRetry')
      await page.waitForSelector('#drillResultPanel',{timeout:30000})
      assert.equal(await page.locator('#drillStreak .clean').count(),count)
    }
    assert.match(await page.textContent('#drillSpread'),/Consistent · 0.000 s/)
  }
  await page.focus('#drillDistance')
  await page.keyboard.press('End')
  assert.equal(await page.textContent('#drillGap'),'Even')
  assert.equal(await page.textContent('#drillPlayerSpeed'),await page.textContent('#drillCoachSpeed'))
  await page.keyboard.press('Home')
  assert.equal(await page.textContent('#drillMetres'),'0 m')
  await page.click('#drillLinks [data-open="drills"]')
  assert.equal(await choices.nth(index).getAttribute('data-award'),'Gold')
  await choices.nth((index+1)%4).click()
  await page.keyboard.press('Escape')
  await page.click('#drillReplay')
  await page.waitForSelector('#replay')
  assert.equal(await page.textContent('#replayLap option:first-child'),'You · '+name)
  await page.click('#exitReplay')
  await page.waitForSelector('#drillResultPanel')
  await page.evaluate(()=>{drillTest.follow=drillTest.fast=false})
  await page.keyboard.press('r')
  await page.waitForSelector('#drillHud')
  assert.equal(await page.textContent('#drillReference'),'Your best')
  // Abandon the line under throttle. A wall or the outside of the first
  // turn must stop this attempt before it can overwrite the clean record.
  await page.keyboard.down('w')
  await page.evaluate(()=>{drillTest.fast=true})
  await page.waitForSelector('#drillResultPanel',{timeout:30000})
  await page.keyboard.up('w')
  const reason=await page.textContent('#drillOutcome')
  assert.match(await page.textContent('#drillSummary'),/No time recorded/)
  assert.ok(await page.isHidden('#drillStreak'))
  assert.equal(await page.evaluate(()=>drillTest.game.trial.practice.lesson.best.reason),null)
  await page.focus('#drillDistance')
  await page.keyboard.press('End')
  assert.equal(await page.textContent('#drillPlayerSpeed'),'—')
  assert.match(await page.textContent('#drillCoachSpeed'),/^\d+$/)
  await page.evaluate(()=>{drillTest.fast=false})
  await page.click('#drillNext')
  await menu.waitFor({state:'hidden'})
  assert.ok((await page.textContent('#drillHudName')).startsWith(String((index+1)%4+1).padStart(2,'0')))
  // Run the second section, then transfer directly into a normal lap.
  await page.evaluate(()=>{drillTest.follow=drillTest.fast=true})
  await page.waitForSelector('#drillResultPanel',{timeout:30000})
  assert.equal(await page.textContent('#drillOutcome'),'Gold')
  await page.evaluate(()=>{
    drillTest.lapPath=drillTest.game.trial.practice.lesson.plan.path
    drillTest.follow=drillTest.fast=false
  })
  await page.click('#drillLap')
  if(await page.isVisible('#skipIntro'))await page.click('#skipIntro')
  await page.waitForSelector('#lapHud')
  assert.equal(await normalLine(),initial)
  assert.ok(await page.evaluate(()=>!!drillTest.game.trial.pace?.focus))
  if(followUp){
    await page.evaluate(()=>{drillTest.follow=drillTest.fast=true})
    await page.waitForFunction(()=>drillTest.game.trial.pace.focus.latest,null,{timeout:60000})
    await page.waitForSelector('#focusSplit')
    assert.equal(await page.textContent('#focusName'),await choices.nth((index+1)%4).locator('strong').textContent())
    assert.match(await page.textContent('#focusTime'),/^\d+:\d\d\.\d{3}$/)
    assert.equal(await page.textContent('#focusGap'),'')
    await page.evaluate(()=>{drillTest.follow=drillTest.fast=false})
  }
  assert.ok(await page.evaluate(()=>{
    const {game}=drillTest
    drillTest.restore()
    delete window.drillTest
    return !game.trial.practice&&!game.world.scene.getObjectByName('Corner practice · timing lines')&&
      !!game.world.scene.getObjectByName('Suggested driving line')===!!JSON.parse(localStorage.getItem('apex.prefs.2')).drivingLine
  }))
  // Reopen via the public link after the in-memory lesson cache is gone.
  await page.keyboard.press('Escape')
  await page.click('#pauseGarage')
  await page.waitForSelector('#drive')
  await page.evaluate(()=>location.hash='practice')
  await page.waitForSelector('#drillStart')
  assert.equal(await page.textContent('#drillProgress'),'2 / 4 clean')
  assert.equal(await choices.nth(index).getAttribute('data-award'),'Gold')
  return {name,target,reason}
}
