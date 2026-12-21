import assert from 'node:assert/strict'

// Accept an already open, isolated Playwright page in the garage. Drive
// through the public controls so the picker and the trip lifecycle are
// exercised together. This helper never launches or closes a browser.
export async function cityMapTest(page){
  const active=()=>page.waitForSelector('#hud.touring #cityHud',{timeout:60000})
  const click=selector=>page.click(selector)
  const close=async()=>{
    await page.keyboard.press('Escape')
    await page.waitForSelector('#cityOverview',{state:'hidden'})
    assert.equal(await page.isVisible('#pausePanel'),false)
  }
  const cityChoice=(group,choice)=>page.check('input[name="city-'+group+'"][value="'+choice+'"]')
  const saved=()=>page.evaluate(()=>{
    const {track,rain,night,graphics,rivalDetail,mapDetail}=JSON.parse(localStorage.getItem('apex.prefs.2'))
    return {track,rain,night,graphics,rivalDetail,mapDetail}
  })
  const before=await saved()
  await click('#city')
  assert.equal(await page.locator('#cityAtlas button').count(),10)
  await page.selectOption('#cityOrigin','central')
  await cityChoice('traffic','normal')
  await cityChoice('time',true)
  await cityChoice('weather',true)
  await cityChoice('visuals',true)
  await click('#cityStart')
  await active()
  await click('#cityMapButton')
  await page.selectOption('#cityDestination','Harbour Drift Pier')
  await page.waitForSelector('#cityCue')
  assert.equal(await page.textContent('#cityStreet'),'Chuo-dori')
  assert.ok((await page.getAttribute('#cityTrail','d')).startsWith('M'))
  await click('#cityClear')
  assert.equal(await page.isVisible('#cityCue'),false)
  await click('#cityLabels [data-place="Bay Expressway"]')
  assert.match(await page.textContent('#cityAction'),/^Exit 2/)
  const box=await page.locator('#cityChart').boundingBox()
  await page.mouse.click(box.x+box.width*.461,box.y+box.height*.46)
  assert.equal(await page.inputValue('#cityDestination'),'custom')
  assert.match(await page.textContent('#cityRemaining'),/ m$| km$/)
  await page.selectOption('#cityDestination','Hinoki Pass')
  await close()
  assert.equal(await page.textContent('#cityStreet'),'Maple Pass')
  await page.keyboard.down('w')
  try{await page.waitForFunction(()=>parseFloat(document.getElementById('trip').textContent)>.01)}
  finally{await page.keyboard.up('w')}
  await page.keyboard.press('Escape')
  await click('#changeDistrict')
  await page.selectOption('#cityOrigin','hoshino')
  await cityChoice('traffic','empty')
  await cityChoice('weather',false)
  await cityChoice('time',false)
  await cityChoice('visuals',false)
  await click('#cityStart')
  await active()
  await page.waitForFunction(()=>document.getElementById('cityDistrict').textContent==='Hoshino Bridge')
  await click('#cityMapButton')
  assert.equal(await page.inputValue('#cityDestination'),'')
  assert.equal(await page.isVisible('#cityCue'),false)
  await page.selectOption('#cityDestination','Hoshino Bridge')
  assert.equal(await page.textContent('#cityAction'),'Arrived')
  await close()
  await page.keyboard.press('Escape')
  await click('#pauseGarage')
  await page.waitForSelector('#drive')
  assert.deepEqual(await saved(),before)
}
