import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'

// Pass a fresh Playwright page at the local game URL. Drive a lap at
// 120 Hz with the same inputs as lap.test.js, skipping intermediate draws.
export async function replayTest(page,{car=0,rain=false,output}={}){
  const errors=[]
  const report=e=>errors.push(e.message)
  page.on('pageerror',report)
  const shot=async name=>output&&page.screenshot({path:output+'/'+car+'-'+name+'.png'})
  await page.waitForSelector('#drive',{timeout:90000})
  if(car){
    await page.click('#cars')
    await page.locator('#carOptions [data-car]').nth(car).click()
    await page.waitForSelector('#drive',{timeout:90000})
  }
  if(rain)await page.click('#weather')
  // The LAN server only permits game assets. Supply this test-only
  // driving helper directly, without opening access to the tests folder.
  await page.route('**/tests/lap-driver.js',route=>route.fulfill({
    path:fileURLToPath(new URL('./lap-driver.js',import.meta.url)),contentType:'text/javascript'
  }),{times:1})
  const run=await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const {controls}=await import('./tests/lap-driver.js')
    const step=Driving.prototype.step
    const key=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code}))
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    Driving.prototype.step=function(...args){
      window.gameTest=this
      step.apply(this,args)
    }
    document.getElementById('drive').click()
    if(!document.getElementById('steeringPanel').hidden)document.getElementById('useArrows').click()
    await frame()
    Driving.prototype.step=step
    const {car:c,trial:t,world,view}=gameTest
    const result={car:c.spec.id,cameras:[],wet:!!c.wetness}
    for(const angle of ['chase','cockpit','hood','high']){
      await frame()
      result.cameras.push(gameTest.angle)
      if(!world.camera.projectionMatrix.elements.every(Number.isFinite))throw Error('Invalid '+angle+' camera')
      if(angle!=='high')key('KeyC')
    }
    let input
    for(let i=0;i<30000&&t.lap===1;i++){
      if(i%12===0)input=controls(t.track,c.x,c.z,c.yaw,c.speed,t.road.s,c.wetness,c.spec)
      t.step(input)
    }
    if(t.lap!==2||!t.lastLap)throw Error('Driver did not complete a valid lap')
    for(let i=0;i<241;i++)t.step({throttle:1})
    // These fixed ticks skipped intermediate renders and pose captures.
    gameTest.pose.capture(c,gameTest.ride)
    gameTest.step(0,{})
    key('Escape')
    const snapshot=()=>JSON.stringify([c,t.ticks,t.frames,t.telemetry,t.ghost,localStorage])
    const snapshotBefore=snapshot()
    window.liveIntact=()=>snapshot()===snapshotBefore&&gameTest.angle==='high'
    window.poseMatches=()=>Math.abs(view.root.position.z-c.z)<.0001
    return {...result,best:t.best,last:t.lastLap}
  })
  assert.deepEqual(run.cameras,['chase','cockpit','hood','high'])
  assert.equal(run.best,run.last)
  assert.equal(run.wet,rain)
  await page.click('#watchReplay')
  await page.waitForFunction(()=>document.getElementById('replaySeek').valueAsNumber>0)
  assert.equal(await page.locator('#replayLap option').count(),2)
  const seek=seconds=>page.evaluate(async seconds=>{
    const bar=document.getElementById('replaySeek')
    bar.value=seconds
    bar.dispatchEvent(new Event('input'))
    await new Promise(resolve=>requestAnimationFrame(resolve))
  },seconds)
  await seek(9)
  assert.equal(await page.inputValue('#replayCamera'),'trackside')
  assert.equal(await page.textContent('#replayTime'),'0:09.000')
  assert.ok(await page.isVisible('#replayInputs'))
  await shot('trackside')
  await seek(15)
  assert.ok(await page.evaluate(()=>gameTest.world.camera.position.y-gameTest.view.root.position.y>20))
  await shot('drone')
  await page.keyboard.press('c')
  assert.equal(await page.inputValue('#replayCamera'),'chase')
  await page.selectOption('#replayCamera','high')
  await seek(34)
  await shot('high')
  await page.selectOption('#replayCamera','hood')
  await seek(44)
  await shot('hood')
  await page.keyboard.press('r')
  await page.selectOption('#replayLap','1')
  await seek(1000)
  assert.equal(await page.getAttribute('#replayPlay','aria-label'),'Play again')
  await page.click('#replayPlay')
  await page.waitForFunction(()=>document.getElementById('replaySeek').valueAsNumber<2)
  await page.keyboard.press('Escape')
  assert.ok(await page.isVisible('#pausePanel'))
  assert.ok(await page.evaluate(()=>liveIntact()&&poseMatches()))
  await page.click('#pausePanel [data-action=garage]')
  await page.reload()
  await page.click('#garage [data-open=times]',{timeout:90000})
  await page.click('[data-condition='+(rain?'wet':'dry')+']')
  await page.click(rain?'#watchWet':'#watchDry')
  await seek(21)
  assert.ok(await page.isVisible('#estimated'))
  assert.ok(!await page.isVisible('#replayInputs'))
  await shot('best')
  await page.click('#exitReplay')
  assert.ok(await page.isVisible('#timesPanel'))
  assert.equal(await page.getAttribute('[data-condition='+ (rain?'wet':'dry')+']','aria-pressed'),'true')
  assert.ok(await page.isVisible('#garage'))
  page.off('pageerror',report)
  assert.deepEqual(errors,[])
  return run
}
