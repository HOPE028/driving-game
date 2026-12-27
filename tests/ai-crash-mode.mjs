// Start from the garage on a fresh Playwright page after the wheel prompt.
import assert from 'node:assert/strict'
import {resetInSettings} from './crash-mode.mjs'

export async function aiCrashTest(page,shot=async()=>{}){
  const click=selector=>page.click(selector)
  await click('#aiRace')
  assert.equal(await page.inputValue('#aiCrashSimulator'),'off')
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
  const grid=async enabled=>{
    await page.waitForFunction(on=>window.aiRun&&!aiRun.finish&&aiRun.field.contact&&
      aiRun.field.entries.every(driver=>!!driver.car.parts===on),enabled)
    assert.equal(await page.isVisible('#crashHud'),enabled)
    assert.equal(await page.isVisible('#repairCar'),false)
    assert.equal(await page.isVisible('#rematchCrashRule'),false)
  }
  await grid(true)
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
  for(const next of ['off','on']){
    await page.waitForFunction(()=>aiRun.game.trial.running)
    await page.evaluate(()=>{
      const {trial}=aiRun.game
      trial.lap=trial.raceLaps+1
    })
    await page.waitForSelector('#rematchCrashSimulator')
    assert.equal(await page.inputValue('#rematchCrashSimulator'),next==='off'?'on':'off')
    assert.equal(await page.isVisible('#crashHud'),false)
    if(next==='off')await shot('results')
    await page.selectOption('#rematchCrashSimulator',next)
    // The scoreboard updates whenever a trailing driver finishes.
    await page.evaluate(()=>aiRun.results())
    assert.equal(await page.inputValue('#rematchCrashSimulator'),next)
    await click('#raceAgain')
    await grid(next==='on')
  }
}
