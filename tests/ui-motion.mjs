import assert from 'node:assert/strict'

// Fresh desktop Playwright page at the game URL. Inspect the declared effects
// so slow machines can finish an animation before the next assertion.
export async function uiMotionTest(page) {
  await page.waitForSelector('#drive',{timeout:60000})
  const animated = selector => page.locator(selector).evaluate(node =>
    getComputedStyle(node).animationName !== 'none')
  const held = () => page.locator('#tips .held').allTextContents()
  for (const reduced of [false,true]) {
    await page.emulateMedia({reducedMotion:reduced ? 'reduce' : 'no-preference'})
    await page.click('#weather')
    assert.equal(await page.innerText('#weather span'),'Rain')
    await page.click('#weather')
    assert.equal(await page.innerText('#weather span'),'Clear')
    await page.click('#chooseTrack')
    assert.equal(await animated('#tracksPanel'),!reduced)
    assert.equal(await animated('[aria-pressed=true] .lapTrace'),!reduced)
    await page.keyboard.press('Escape')
    await page.click('#garage [data-open=settings]')
    await page.selectOption('#shiftUp','E')
    await page.keyboard.press('Escape')
    await page.click('#drive')
    assert.equal(await animated('#meters'),!reduced)
    assert.equal(await page.getAttribute('#hud','data-hints'),'ready')

    // Releasing one binding must not clear the other or leave a key stuck
    // after pausing. Steering alone should not start the lap clock.
    await page.keyboard.down('ArrowLeft')
    await page.keyboard.down('a')
    await page.keyboard.up('a')
    assert.deepEqual(await held(),['A'])
    await page.keyboard.down('e')
    assert.deepEqual(await held(),['A','E'])
    await page.keyboard.press('Escape')
    await page.keyboard.up('ArrowLeft')
    await page.keyboard.up('e')
    assert.deepEqual(await held(),[])
    assert.equal(await page.isVisible('#pausePanel [data-steering]'),false)
    await page.click('#pausePanel [data-action=start]')
    assert.equal(await page.innerText('#time'),'0:00.000')
    await page.keyboard.press('c')
    assert.equal(await animated('#notice span'),!reduced)
    await page.keyboard.down('w')
    await page.waitForFunction(() => Number(document.querySelector('#speed').textContent)>0)
    await page.keyboard.up('w')
    await page.keyboard.press('Escape')
    await page.click('#pausePanel [data-action=garage]')
    assert.equal(await animated('#garage footer'),!reduced)
  }
}
