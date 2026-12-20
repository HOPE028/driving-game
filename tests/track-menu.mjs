import assert from 'node:assert/strict'
import {tracks,trackInfo} from '../tracks.js'
import {layoutFor} from '../layout.js'
import {checkStartLines} from './minimap.mjs'

// Tests that depend on a particular layout should select it explicitly.
export async function chooseTrack(page,id,detail){
  await page.click('#chooseTrack')
  await page.click('[data-circuit="'+id+'"]')
  await page.click('[data-detail="'+detail+'"]')
  await page.waitForSelector('#drive',{timeout:60000})
}

// Resource checks need a new page load without any Max imports or textures.
export async function reloadPerformance(page){
  await chooseTrack(page,'tsukuba','performance')
  await page.reload()
  await page.click('#skipWheel',{timeout:90000})
  await page.waitForSelector('#drive')
}

// Fresh Playwright page at the game URL. Use 1280x720 for keyboard and a
// landscape Chromium touch context (e.g. 844x390) for the swipe check.
export async function trackMenuTest(page,{touch=false}={}){
  const press=selector=>touch?page.tap(selector):page.click(selector)
  const garage=async id=>{
    await page.waitForSelector('#drive',{timeout:60000})
    assert.equal(await page.textContent('#chooseTrack [data-track-name]'),trackInfo(id).name)
    assert.equal(await page.textContent('#lapLength'),String(layoutFor(id).length))
    if(await page.isVisible('#chooseTrack .map'))await checkStartLines(page.locator('#chooseTrack .map'))
  }
  const focused=async id=>{
    const card=page.locator('[data-circuit="'+id+'"]')
    assert.ok(await card.evaluate(node=>{
      const clip=document.querySelector('#trackOptions').getBoundingClientRect()
      const rect=node.getBoundingClientRect()
      return document.activeElement===node && rect.top>=clip.top && rect.bottom<=clip.bottom
    }),id+' should have focus within the scroll area')
  }
  await garage('monaco')
  assert.equal(await page.textContent('#name'),'F1')
  assert.equal(await page.textContent('#detailName'),'Max Max Max')
  assert.equal(await page.inputValue('#graphics'),'max')
  assert.equal(await page.inputValue('#rivalDetail'),'quality')
  if(touch)await press('#chooseTrack')
  else{
    await page.focus('#chooseTrack')
    await page.keyboard.press('Space')
  }
  await focused('monaco')
  assert.deepEqual(await page.locator('.trackGroup h3').allTextContents(),[...new Set(tracks.map(t=>t.group))])
  const options=page.locator('#trackOptions')
  await checkStartLines(options.locator('.trackPreview'))
  assert.ok(await options.evaluate(node=>node.scrollHeight>node.clientHeight&&node.scrollWidth===node.clientWidth))
  assert.deepEqual(await options.locator('[data-circuit]').evaluateAll(cards=>cards.map(b=>b.dataset.circuit)),tracks.map(t=>t.id))
  if(touch){
    const cdp=await page.context().newCDPSession(page)
    const box=await options.boundingBox()
    await cdp.send('Input.synthesizeScrollGesture',{
      x:box.x+box.width*.3,y:box.y+box.height*.72,yDistance:-box.height*.55,
      speed:430,gestureSourceType:'touch'
    })
    await cdp.detach()
    await page.waitForFunction(()=>document.querySelector('#trackOptions').scrollTop>50)
    await press('[data-circuit="mesa"]')
  }else{
    await page.keyboard.press('ArrowRight')
    await focused('mesa')
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'chooseTrack')
    await page.keyboard.press('Enter')
    await focused('monaco')
    await page.keyboard.press('End')
    await focused('kelo')
    await page.keyboard.press('ArrowUp')
    await focused('mesa')
    await page.keyboard.press('Enter')
  }
  assert.match(await page.textContent('#detailTrack'),/Red Mesa/)
  await press('[data-detail="performance"]')
  await garage('mesa')
  await press('#chooseTrack')
  await focused('mesa')
  await press('#trackJumps button:text-is("Snow")')
  await focused('kelo')
  await press('[data-circuit="kelo"]')
  await press('[data-detail="performance"]')
  await garage('kelo')
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await garage('kelo')
  assert.equal(await page.inputValue('#mapDetail'),'performance')
  await press('#chooseTrack')
  await focused('kelo')
  assert.equal(await page.locator('[data-circuit][aria-pressed=true]').getAttribute('data-circuit'),'kelo')
  await page.keyboard.press('Home')
  await focused('tsukuba')
  await page.keyboard.press('Enter')
  await press('[data-detail="performance"]')
  await garage('tsukuba')
}
