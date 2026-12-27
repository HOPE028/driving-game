import assert from 'node:assert/strict'

// Pass a fresh Playwright page in the garage, after the controls prompt.
export async function raceIntroTest(page) {
  await page.waitForSelector('#drive')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.evaluate(async () => {
    const {RaceIntro} = await import('./race-intro.js')
    const draw = RaceIntro.prototype.draw
    RaceIntro.prototype.draw = function(...args) {
      draw.apply(this,args)
      window.shot = this
    }
    window.cues = []
    const count = document.querySelector('#startCount')
    new MutationObserver(() => window.cues.push(count.textContent))
      .observe(count,{childList:true,characterData:true,subtree:true})
  })
  await page.click('#drive')
  await page.waitForFunction(() => window.shot?.bank > 0)
  assert.equal(await page.isVisible('#hud'),false)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#pausePanel')
  const frozen = await page.evaluate(() => shot.time)
  await page.waitForTimeout(350)
  assert.equal(await page.evaluate(() => shot.time),frozen)
  await page.click('#pausePanel [data-action=start]')
  await page.waitForSelector('#startCue')
  assert.equal(await page.textContent('#startCount'),'3')
  assert.equal(await page.isVisible('#raceIntro'),false)
  await page.waitForFunction(() => document.querySelector('#startCount').textContent==='GO')
  assert.deepEqual(await page.evaluate(() => window.cues),['3','2','1','GO'])

  const garage = async () => {
    await page.keyboard.press('Escape')
    await page.click('#pauseGarage')
    await page.waitForSelector('#drive')
  }
  await garage()
  await page.click('#aiRace')
  await page.click('#aiStart')
  await page.waitForSelector('#skipIntro')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#countdown',{timeout:3000})
  assert.equal(await page.textContent('#countdown'),'3')
  await page.waitForFunction(() => document.querySelector('#countdown').textContent==='GO')
  await garage()
  await page.click('#drive')
  await page.waitForSelector('#skipIntro')
  await garage()
  assert.equal(await page.isVisible('#raceIntro'),false)
  assert.equal(await page.evaluate(() => !!shot.game.world.scene.getObjectByName('Aerial floodlights')),false)
}
