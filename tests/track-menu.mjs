import assert from 'node:assert/strict'
import {maps,trackInfo} from '../tracks.js'
import {layoutFor} from '../layout.js'
import {checkStartLines} from './minimap.mjs'

// Tests that depend on a particular layout should select it explicitly.
export async function chooseTrack(page,id,detail){
  await page.click('#chooseTrack')
  await page.click('[data-circuit="'+id+'"]')
  await page.click('[data-detail="'+detail+'"]')
  await page.waitForSelector('#drive',{timeout:60000})
}

export async function chooseDrift(page,press=selector=>page.click(selector)){
  await press('#chooseTrack')
  await press('[data-circuit="drift"]')
  await press('[data-detail][aria-pressed=true]')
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
  assert.deepEqual(await page.locator('.trackGroup h3').allTextContents(),[...new Set(maps.map(t=>t.group))])
  const options=page.locator('#trackOptions')
  await checkStartLines(options.locator('.trackGroup:not([data-solo]) .trackPreview'))
  assert.ok(await options.evaluate(node=>node.scrollWidth===node.clientWidth))
  assert.deepEqual(await options.locator('[data-circuit]').evaluateAll(cards=>cards.map(b=>b.dataset.circuit)),maps.map(t=>t.id))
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
    await focused('gotham')
    await page.keyboard.press('ArrowUp')
    await focused('monaco')
    await page.keyboard.press('ArrowRight')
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

// Keep the race circuit separate and inspect the actual conditions after
// launch. A saved district must not override a later garage weather edit.
export async function mapLaunchTest(page){
  const click=selector=>page.click(selector)
  const pick=async id=>{
    await click('#chooseTrack')
    await click('[data-circuit="'+id+'"]')
  }
  const selected=async (name,action)=>{
    assert.equal(await page.textContent('#chooseTrack [data-track-name]'),name)
    assert.equal(await page.textContent('#drive span:visible'),action)
    assert.ok(await page.isVisible('#chooseTrack .selectArrow'))
  }
  const garage=async()=>{
    await page.keyboard.press('Escape')
    await click('#pauseGarage')
    await page.waitForSelector('#drive')
  }
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const start=Driving.prototype.start
    Driving.prototype.start=function(...args){
      start.apply(this,args)
      window.mapRun=this
    }
  })
  async function check(id,wet,night,detail){
    await page.waitForSelector('#hud',{timeout:90000})
    assert.deepEqual(await page.evaluate(()=>{
      const {world,car}=window.mapRun
      return [world.track.id,!!car.wetness,world.scene.userData.night,world.track.mapDetail]
    }),[id,wet,night,detail])
  }

  await pick('drift')
  await click('#detailConditions [data-sky=rain]')
  await click('#detailConditions [data-time=night]')
  await click('[data-detail=performance]')
  await selected('Kirisame Hills','Drift')
  assert.equal(await page.textContent('#weather span'),'Rain / Night')
  await click('#drive')
  await check('drift',true,true,'performance')
  await garage()
  await selected('Kirisame Hills','Drift')

  await pick('city')
  for(const selector of ['#cityTime input[value=true]','#cityWeather input[value=true]','#cityVisuals input[value=performance]']){
    assert.ok(await page.isChecked(selector))
  }
  await page.check('#cityDensity input[value=empty]')
  await click('#cityStart')
  await selected('Hikari City','Drive City')
  await click('#weather')
  await click('#weatherPicker [data-sky=clear]')
  await click('#weatherPicker [data-time=day]')
  await click('#weather')
  await page.keyboard.press('w')
  await check('city',false,false,'performance')
  await garage()

  await pick('gotham')
  await click('#cityStart')
  await selected('Gotham City','Drive City')
  assert.equal(await page.textContent('#weather span'),'Clear / Night')
  assert.ok(await page.isDisabled('#weatherPicker [data-time=day]'))
  await click('#weather')
  await click('#weatherPicker [data-sky=rain]')
  await click('#weather')
  await click('#drive')
  await check('gotham',true,true,'performance')
  await garage()

  await click('#multiplayer')
  await page.waitForSelector('#lobbyTrack')
  assert.equal(await page.textContent('#lobbyTrack'),'Monaco')
  await page.keyboard.press('Escape')
  await selected('Gotham City','Drive City')

  await chooseTrack(page,'monaco','performance')
  await selected('Monaco','Drive')
  assert.equal(await page.textContent('#weather span'),'Rain / Day')
  await click('#drive')
  await check('monaco',true,false,'performance')
}
