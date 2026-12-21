import assert from 'node:assert/strict'

// Keep the current time of day unless the test requests a specific one.
export async function chooseWeather(page,sky,time){
  await page.click('#weather')
  await page.click('#weatherPicker [data-sky="'+sky+'"]')
  if(time)await page.click('#weatherPicker [data-time="'+time+'"]')
  await page.click('#weather')
}

// Start in a fresh garage and leave it clear and daytime for the next drive.
export async function weatherPickerTest(page){
  async function check(sky,time){
    const label=sky==='Clear'&&time==='Day'?'Sunny':sky
    assert.equal(await page.textContent('#weather span'),label+' / '+time)
    assert.equal(await page.textContent('#weatherPicker [data-sky][aria-pressed=true]'),label)
    for(const [key,value] of [['sky',sky],['time',time]]){
      const active=page.locator('#weatherPicker [data-'+key+'][aria-pressed=true]')
      assert.equal(await active.getAttribute('data-'+key),value.toLowerCase())
    }
    assert.equal(await page.isChecked('#night'),time==='Night')
  }
  await page.click('#weather')
  await check('Clear','Day')
  await page.click('#weatherPicker [data-sky=rain]')
  await check('Rain','Day')
  await page.click('#weatherPicker [data-time=night]')
  await check('Rain','Night')
  await page.click('#weatherPicker [data-sky=clear]')
  await check('Clear','Night')
  await page.keyboard.press('Escape')
  assert.equal(await page.isVisible('#weatherPicker'),false)
  await page.click('#weather')
  await check('Clear','Night')
  await page.click('#weatherPicker [data-time=day]')
  await check('Clear','Day')
  await page.click('#weather')
}
