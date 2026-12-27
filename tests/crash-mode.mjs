// Use fresh game pages after dismissing the wheel prompt. Keep simulated
// impacts inside this browser check, away from playable controls and laps.
import assert from 'node:assert/strict'
import {chooseDrift} from './track-menu.mjs'

async function watchDrive(page){
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const start=Driving.prototype.start
    Driving.prototype.start=function(...args){
      start.apply(this,args)
      window.testDrive=this
    }
  })
}
const hit=(page,speed)=>page.evaluate(speed=>{
  const {trial,car}=window.testDrive
  trial.impact(0,-car.spec.length/2,speed,'concrete',0,{wall:true,nx:0,nz:-1})
},speed)

export async function resetInSettings(page){
  await page.keyboard.press('Escape')
  await page.click('#pausePanel [data-open=settings]')
  await page.click('#resetCar')
  await page.waitForSelector('#menu',{state:'hidden'})
}

export async function checkCrashes(page,capture=async()=>{}){
  await watchDrive(page)
  const click=selector=>page.click(selector)
  const wait=selector=>page.waitForSelector(selector,{timeout:60000})
  assert.equal(await page.locator('#crashSwitch,#testHit,#impactPad,#partRows').count(),0)
  await click('#garage [data-open=settings]')
  assert.equal(await page.isVisible('#resetCar'),false)
  await click('#assistsTab')
  await page.check('#crashSimulator')
  assert.ok(await page.isChecked('#damageEnabled'))
  await capture('assists')
  await click('#dismiss')
  await chooseDrift(page)
  await click('#drive')
  await wait('#crashHud')
  assert.equal((await page.innerText('#crashHud')).trim(),'')
  assert.equal(await page.isVisible('#hud nav [data-action=reset]'),false)
  await page.evaluate(()=>{testDrive.trial.drift.best=25})
  await resetInSettings(page)
  assert.equal(await page.evaluate(()=>testDrive.trial.drift.best),25)
  await hit(page,14)
  await wait('[data-zone=engine][data-stage="1"]')
  assert.equal(await page.isVisible('#repairCar'),false)
  await capture('warning')
  await hit(page,14)
  await wait('#repairCar')
  assert.equal(await page.innerText('#crashHud'),'R')
  await capture('critical')
  await hit(page,14)
  await wait('[data-zone=engine][data-stage="3"]')
  await page.keyboard.down('w')
  await page.waitForTimeout(600)
  assert.equal(await page.textContent('#speed'),'0')
  await page.keyboard.up('w')
  await resetInSettings(page)
  await wait('[data-zone=engine][data-stage="0"]')
  assert.equal(await page.isVisible('#repairCar'),false)
  await page.evaluate(()=>{
    const {trial,car}=testDrive
    trial.impact(-car.spec.width/2,0,12,'rail',8,{wall:true,nx:-1,nz:0})
  })
  await wait('[data-zone=mirrorL][data-stage="3"]')
  assert.equal(await page.isVisible('#repairCar'),false,'a mirror by itself does not need a critical repair prompt')
  await page.keyboard.press('r')
  await wait('[data-zone=mirrorL][data-stage="0"]')
  await page.keyboard.press('Escape')
  await click('#pausePanel [data-action=restart]')
  await wait('#crashHud')
  await click('#hud [data-action=pause]')
  await click('#pausePanel [data-open=settings]')
  await click('#assistsTab')
  assert.ok(await page.isChecked('#crashSimulator'))
  await click('#damageEnabled')
  assert.equal(await page.isChecked('#crashSimulator'),false)
  await click('#dismiss')
  await click('#pausePanel [data-action=start]')
  await wait('#hud #damage')
  assert.equal(await page.isVisible('#crashHud'),false)
  await page.evaluate(()=>{testDrive.trial.drift.best=42})
  await resetInSettings(page)
  assert.deepEqual(await page.evaluate(()=>[testDrive.trial.drift.best,testDrive.trial.damageEnabled]),[42,false])
}

export async function multiplayerCrashTest(host,guest,capture=async()=>{}){
  const both=fn=>Promise.all([host,guest].map(fn))
  await both(watchDrive)
  await host.click('#multiplayer')
  await host.fill('#lobbyLaps','1')
  await host.selectOption('#lobbyContact','on')
  await host.click('#lobbyHost')
  await host.waitForSelector('#lobbyOutput')
  await guest.click('#multiplayer')
  await guest.fill('#lobbyInput',await host.inputValue('#lobbyOutput'))
  await guest.click('#lobbyJoin')
  const ready=()=>both(p=>p.waitForSelector('#lobbyStatus[data-phase=ready]',{timeout:90000}))
  await ready()
  assert.equal(await guest.isVisible('#lobbyCrashSimulator'),false)
  await host.selectOption('#lobbyCrashSimulator','on')
  await guest.waitForFunction(()=>document.getElementById('guestCrashSimulator').textContent==='On')
  await ready()
  await capture('room')
  await host.click('#lobbySubmit')
  await both(p=>p.waitForFunction(()=>window.testDrive?.multiplayer&&testDrive.trial.running&&testDrive.car.parts))
  await guest.keyboard.press('c')
  await hit(guest,14)
  await guest.waitForSelector('[data-zone=engine][data-stage="1"]')
  await guest.keyboard.press('r')
  assert.ok(await guest.evaluate(()=>testDrive.car.parts.engine>0))
  await hit(guest,14)
  await guest.waitForSelector('#repairCar')
  await guest.waitForFunction(()=>!document.getElementById('countdown').textContent)
  await capture('guest-critical',guest)
  const elapsed=await guest.evaluate(()=>testDrive.trial.raceElapsed)
  await guest.keyboard.press('r')
  await guest.waitForFunction(()=>testDrive.trial.raceElapsed>0&&!testDrive.car.parts.worst)
  assert.ok(await guest.evaluate(t=>testDrive.trial.raceElapsed>=t&&testDrive.trial.raceDistance<0&&!testDrive.trial.raceInvalid,elapsed))
  await host.waitForFunction(()=>[...testDrive.world.rival.rivals.values()][0].car.last.repairs===1)
  assert.equal(await host.evaluate(()=>testDrive.trial.raceDistance),0)
  await hit(host,24)
  await host.click('#repairCar')
  await host.waitForFunction(()=>!testDrive.car.parts.worst)
  // Cross the line with real race ticks and finish packets.
  await both(p=>p.evaluate(()=>{
    const {trial,car}=testDrive
    trial.distance=trial.track.length-.2
    car.z=.2;car.yaw=0;car.vz=-24;car.vx=0
    trial.road=trial.track.locate(car.x,car.z)
  }))
  await host.waitForSelector('#rematchCrashSimulator')
  await guest.waitForSelector('#rematchCrashValue')
  await host.selectOption('#rematchCrashSimulator','off')
  await guest.waitForFunction(()=>document.getElementById('rematchCrashValue').textContent==='Off')
  await capture('rematch')
  await host.click('#rematch')
  await both(p=>p.waitForFunction(()=>testDrive.multiplayer&&!testDrive.car.parts&&!testDrive.trial.raceFinished))
  await both(async p=>{
    assert.equal(await p.isVisible('#crashHud'),false)
    assert.equal(await p.isVisible('#repairCar'),false)
    assert.equal(await p.isVisible('#hud nav [data-action=reset]'),false)
  })
  await guest.waitForFunction(()=>testDrive.trial.running)
  const distance=await guest.evaluate(()=>testDrive.trial.raceDistance)
  await resetInSettings(guest)
  assert.ok(await guest.evaluate(before=>testDrive.trial.raceDistance<before,distance))
  await host.waitForFunction(()=>[...testDrive.world.rival.rivals.values()][0].car.last.repairs===1)
}
