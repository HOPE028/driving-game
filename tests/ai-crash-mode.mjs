// Start from the garage on a fresh Playwright page after the wheel prompt.
import assert from 'node:assert/strict'
import {resetInSettings} from './crash-mode.mjs'

export async function aiCrashTest(page,shot=async()=>{}){
  const click=selector=>page.click(selector)
  await click('#aiRace')
  assert.equal(await page.inputValue('#aiCrashSimulator'),'off')
  await page.fill('#aiLaps','2')
  await page.selectOption('#aiCrashSimulator','on')
  await page.selectOption('#aiContact','on')
  await shot('setup')
  await page.evaluate(async()=>{
    const {AIRace}=await import('./ai-race.js')
    const step=AIRace.prototype.step
    AIRace.prototype.step=function(...args){
      window.aiRun=this
      return step.apply(this,args)
    }
  })
  await click('#aiStart')
  const grid=async(enabled,laps,contact,difficulty)=>{
    await page.waitForFunction(()=>window.aiRun&&!aiRun.finish)
    assert.equal(await page.evaluate(()=>aiRun.field.contact),contact)
    assert.ok(await page.evaluate(([on,count])=>aiRun.field.entries.every(driver=>
      !!driver.car.parts===on&&driver.trial.raceLaps===count),[enabled,laps]))
    assert.equal(await page.textContent('#resultLaps'),laps+(laps===1?' lap':' laps')+' · '+difficulty)
    assert.equal(await page.isVisible('#aiPanel'),false)
    assert.equal(await page.isVisible('#crashHud'),enabled)
    assert.equal(await page.isVisible('#repairCar'),false)
    assert.equal(await page.isVisible('#rematchCrashRule'),false)
  }
  await grid(true,2,true,'normal')
  await page.waitForFunction(()=>aiRun.game.trial.running)
  const hit=()=>page.evaluate(()=>{
    const {car,trial}=aiRun.game
    trial.impact(0,-car.spec.length/2,14,'concrete',0,{wall:true,nx:0,nz:-1})
  })
  await hit()
  await page.waitForSelector('#partMap [data-zone="engine"][data-stage="1"]')
  assert.equal(await page.isVisible('#repairCar'),false)
  await page.keyboard.press('r')
  assert.ok(await page.evaluate(()=>aiRun.game.car.parts.engine>0))
  const distance=await page.evaluate(()=>aiRun.game.trial.raceDistance)
  await resetInSettings(page)
  assert.ok(await page.evaluate(before=>!aiRun.game.car.parts.worst&&aiRun.game.trial.raceDistance<before,distance))
  await hit()
  for(const key of [false,true]){
    if(key)await hit()
    await hit()
    await page.waitForSelector('#repairCar')
    assert.equal(await page.innerText('#repairCar'),'R')
    if(!key)await shot('critical')
    const before=await page.evaluate(()=>{
      const {trial}=aiRun.game
      return [trial.raceElapsed,trial.raceDistance,trial.lap,aiRun.field.ticks]
    })
    if(key)await page.keyboard.press('r')
    else await click('#repairCar')
    await page.waitForSelector('#repairCar',{state:'hidden'})
    await page.waitForFunction(ticks=>aiRun.field.ticks>ticks,before[3])
    const after=await page.evaluate(()=>{
      const {trial,car}=aiRun.game
      return [trial.raceElapsed,trial.raceDistance,trial.lap,car.parts.worst,trial.raceInvalid]
    })
    assert.ok(after[0]>before[0]&&after[1]<before[1])
    assert.deepEqual(after.slice(2),[before[2],0,false])
  }
  const choices=()=>Promise.all(['CrashSimulator','Laps','Contact','Difficulty'].map(key=>page.inputValue('#ai'+key)))
  let current=['on','2','on','normal']
  for(const [next,laps,contact,difficulty] of [['off',1,'on','pro'],['on',4,'off','hard']]){
    await page.waitForFunction(()=>aiRun.game.trial.running)
    await page.evaluate(()=>{
      const {trial}=aiRun.game
      trial.lap=trial.raceLaps+1
    })
    await page.waitForSelector('#raceAgain')
    assert.equal(await page.isVisible('#rematchCrashRule'),false)
    assert.equal(await page.isVisible('#crashHud'),false)
    if(next==='off'){
      await shot('results')
      await click('#raceAgain')
      await page.waitForSelector('#menu[open] #aiPanel')
      await click('#aiFewer')
      assert.equal(await page.inputValue('#aiLaps'),'1')
      assert.ok(await page.isDisabled('#aiFewer'))
      await page.fill('#aiLaps','98')
      await click('#aiMore')
      assert.equal(await page.inputValue('#aiLaps'),'99')
      assert.ok(await page.isDisabled('#aiMore'))
      await page.selectOption('#aiCrashSimulator','off')
      await page.fill('#aiLaps','0')
      await click('#aiStart')
      assert.ok(await page.isVisible('#aiPanel'))
      await page.fill('#aiLaps','7')
      await click('#aiCancel')
      await page.waitForSelector('#menu',{state:'hidden'})
      assert.ok(await page.isVisible('#raceAgain'))
      await page.keyboard.press('r')
      await page.waitForSelector('#menu[open] #aiPanel')
      assert.deepEqual(await choices(),current)
      await page.keyboard.press('Escape')
      await page.waitForSelector('#raceAgain:focus')
    }
    await click('#raceAgain')
    await page.waitForSelector('#menu[open] #aiPanel')
    assert.deepEqual(await choices(),current)
    await page.fill('#aiLaps',String(laps))
    await page.selectOption('#aiDifficulty',difficulty)
    await page.selectOption('#aiContact',contact)
    await page.selectOption('#aiCrashSimulator',next)
    // The scoreboard updates whenever a trailing driver finishes.
    await page.evaluate(()=>aiRun.results())
    current=[next,String(laps),contact,difficulty]
    assert.deepEqual(await choices(),current)
    if(next==='off')await shot('race-again')
    await click('#aiStart')
    await grid(next==='on',laps,contact==='on',difficulty)
  }
}
