import assert from 'node:assert/strict'
import { chooseDrift } from './track-menu.mjs'

// Each export takes a fresh Playwright page at the garage.
const garageSettings = '#garage [data-open=settings]'
const slider = '#steeringSensitivity'
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('apex.prefs.2')))

// Slow only the game's animation clock. The presentation surface must
// survive adjustments and keep the paused frame until the next actual draw.
export async function resolutionTest(page,automatic=false) {
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('#drive',{timeout:60000})
  const press=await pointer(page)
  await press(garageSettings)
  await press('#displayTab')
  assert.equal(await page.isChecked('#automaticPerformance'),automatic)
  assert.equal(await page.inputValue('#motionBlur'),'natural')
  await page.selectOption('#motionBlur','strong')
  assert.equal((await saved(page)).motionBlur,'strong')
  const preview=async()=>{
    const help=await page.textContent('#resolutionHelp')
    const match=help.match(/(\d+) × (\d+)/)
    assert.ok(match,help)
    return [Number(match[1]),Number(match[2])]
  }
  const fixedSize=await preview()
  if(!automatic)await press('#automaticPerformance')
  const firstAuto=await preview()
  assert.equal((await saved(page)).automaticPerformance,true)
  await page.check('#diagnostics')
  await press('#dismiss')
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const {step,render}=Driving.prototype
    const request=window.requestAnimationFrame.bind(window)
    const canvas=document.getElementById('view'),gl=canvas.getContext('webgl2')
    let time=performance.now()
    const state=window.resolutionTest={frames:0,outputs:[],widths:[],heights:[],clears:0,blank:0}
    new MutationObserver(changes=>state.clears+=changes.length)
      .observe(canvas,{attributes:true,attributeFilter:['width','height']})
    window.requestAnimationFrame=fn=>request(fn.name==='frame'?()=>fn(time+=50):fn)
    Driving.prototype.step=function(...args){
      const q=this.world.scene.userData.quality
      state.level=q?.level??-1
      state.widths.push(q?.width??canvas.width)
      state.heights.push(q?.height??canvas.height)
      state.outputs.push(canvas.width)
      step.apply(this,args)
    }
    Driving.prototype.render=function(...args){
      render.apply(this,args)
      state.frames++
      const pixel=new Uint8Array(4)
      let visible=false
      for(const y of [.18,.5,.78]){
        gl.readPixels(Math.floor(canvas.width*.56),Math.floor(canvas.height*y),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        if(pixel[0]+pixel[1]+pixel[2]>8){visible=true;break}
      }
      if(!visible)state.blank++
    }
  })
  await enterMode(page,press,'drive')
  await page.waitForFunction(()=>resolutionTest.frames>5)
  const hud=()=>page.evaluate(()=>['time','meters','mapbox'].map(id=>{
    const {x,y}=document.getElementById(id).getBoundingClientRect()
    return [x,y]
  }))
  const positions=await hud()
  await page.waitForFunction(()=>resolutionTest.level===4)
  assert.deepEqual(await hud(),positions)
  const state=await page.evaluate(()=>resolutionTest)
  assert.equal(new Set(state.outputs).size,1,'Presentation buffer resized during play')
  assert.deepEqual([state.widths[0],state.heights[0]],firstAuto)
  assert.ok(state.widths.at(-1)<state.widths[0])
  assert.equal(state.blank,0)
  assert.match(await page.textContent('#fps'),/^20 FPS[\s\S]*P95/)
  await press('#hud [data-action=pause]')
  await press('#pausePanel [data-open=settings]')
  await press('#displayTab')
  const clears=await page.evaluate(()=>resolutionTest.clears)
  const graphics=await page.inputValue('#graphics')
  await press('#automaticPerformance')
  await page.selectOption('#graphics','performance')
  assert.match(await page.textContent('#resolutionHelp'),/^Driving resolution/)
  await page.selectOption('#graphics',graphics)
  const expected=await preview()
  if(!automatic)assert.deepEqual(expected,fixedSize)
  assert.equal(await page.evaluate(()=>resolutionTest.clears),clears,'Cleared the paused backdrop')
  await press('#dismiss')
  await press('#pausePanel [data-action=start]')
  await page.waitForFunction(()=>resolutionTest.level===-1)
  await page.keyboard.press('c')
  await page.keyboard.press('c')
  await page.waitForFunction(n=>resolutionTest.frames>n+70,state.frames)
  const fixed=await page.evaluate(()=>resolutionTest)
  assert.equal(new Set(fixed.widths.slice(-60)).size,1)
  assert.deepEqual([fixed.widths.at(-1),fixed.heights.at(-1)],expected)
  assert.equal(fixed.blank,0)
  assert.equal((await saved(page)).automaticPerformance,false)
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await page.waitForSelector('#drive',{timeout:60000})
  assert.equal(await page.isChecked('#automaticPerformance'),false)
  assert.equal(await page.inputValue('#motionBlur'),'strong')
}

async function pointer(page) {
  const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
  return selector => touch ? page.tap(selector) : page.click(selector)
}

async function enterMode(page, press, entry) {
  if (entry === 'drift') await chooseDrift(page, press)
  if (entry === 'aiRace') await press('#aiRace')
  await press(entry === 'aiRace' ? '#aiStart' : '#drive')
  await page.waitForSelector('#hud')
}

async function garage(page, press) {
  await press('#hud [data-action=pause]')
  await press('#pausePanel [data-action=garage]')
  await page.waitForSelector('#drive')
}

export async function settingsTest(page) {
  const press = await pointer(page)
  await press(garageSettings)
  assert.equal(await page.inputValue(slider), '100')
  assert.equal(await page.getByRole('tab', {selected:true}).innerText(), 'Presets')
  await page.focus('#presetsTab')
  for (const [key, name] of [['ArrowLeft','Audio'], ['Home','Presets'], ['ArrowRight','Display'],
    ['ArrowRight','Assists'], ['ArrowRight','Controls'], ['End','Audio']]) {
    await page.keyboard.press(key)
    assert.equal(await page.getByRole('tab', {selected:true}).innerText(), name)
    assert.equal(await page.getByRole('tabpanel', {name, exact:true}).count(), 1)
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-selected')), 'true')
    const fits = await page.locator('#menu').evaluate(menu => {
      const rect = menu.getBoundingClientRect()
      const panel = menu.querySelector('[role=tabpanel]:not([hidden])')
      return rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight &&
        menu.scrollWidth === menu.clientWidth && panel.scrollWidth === panel.clientWidth
    })
    assert.ok(fits, name + ' must fit the viewport and scroll vertically')
  }
  await press('#controlsTab')
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'phoneAngle')
  await page.focus(slider)
  await page.keyboard.press('Home')
  assert.equal(await page.inputValue(slider), '25')
  await page.selectOption('#shiftUp', 'E')
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await press(garageSettings)
  assert.equal(await page.getAttribute(slider,'aria-valuetext'), '25%')
  assert.equal(await page.inputValue('#shiftUp'), 'E')
  await press('#dismiss')

  // Observe keyboard input delivered to the player's car in each mode.
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    Driving.prototype.step = function(dt,input) {
      window.settingsInput = input
      return step.call(this,dt,input)
    }
  })
  for (const entry of ['drive','drift','aiRace']) {
    await enterMode(page, press, entry)
    for (const [key, sign] of [['a',1], ['d',-1]]) {
      await page.keyboard.down(key)
      await page.waitForFunction(sign => window.settingsInput?.steer === sign &&
        window.settingsInput.steerResponse === .25, sign)
      await page.keyboard.up(key)
      await page.waitForFunction(() => window.settingsInput?.steer === 0)
    }
    await garage(page, press)
  }
}

export async function driftAdviceTest(page) {
  const press = await pointer(page)
  await enterMode(page, press, 'drift')
  await page.waitForSelector('#driftAdvice')
  assert.match(await page.innerText('#openAssists'), /Countersteer assist/)
  await page.locator('#openAssists').press('Enter')
  assert.equal(await page.getByRole('tab', {selected:true}).innerText(), 'Assists')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'steeringAssist')
  assert.ok(await page.isChecked('#steeringAssist'))
  await press('#dismiss')
  await press('#pausePanel [data-action=reset]')
  await page.waitForSelector('#driftHud')
  assert.equal(await page.isVisible('#driftAdvice'), false)
  await garage(page, press)
  await press('#drive')
  await press('#dismissAdvice')
  assert.equal(await page.isVisible('#driftAdvice'), false)
  assert.equal((await saved(page)).steeringAssist, true)
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await press('#drive')
  await page.waitForSelector('#driftHud')
  assert.equal(await page.isVisible('#driftAdvice'), false)
}

export async function disabledAdviceTest(page) {
  const press = await pointer(page)
  await press(garageSettings)
  await press('#assistsTab')
  await press('#steeringAssist')
  await press('#dismiss')
  await enterMode(page, press, 'drift')
  assert.equal(await page.isVisible('#driftAdvice'), false)
  assert.equal((await saved(page)).steeringAssist, false)
}

// Run once with a desktop pointer and once in a landscape touch context.
export async function driftLayoutTest(page, snapshot = async () => {}) {
  const press = await pointer(page)
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0)
  await press(garageSettings)
  await press('#displayTab')
  await press('#frameRate')
  await press('#dismiss')
  await enterMode(page, press, 'drift')
  await page.focus('#openAssists') // Keep the recommendation visible during measurements.
  const sizes = touch ? [[844,390],[568,320]] : [[390,844],[320,568],[1280,720]]
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height})
    await page.waitForFunction(w => innerWidth === w,width)
    const result = await page.evaluate(() => {
      const rect = node => node.getBoundingClientRect()
      const visible = node => rect(node).width > 0 && rect(node).height > 0
      const cards = ['#driftAdvice','#driftHint'].map(s => document.querySelector(s))
      const controls = [...document.querySelectorAll('#hud nav button,#driftHud,#fps,#mapbox,#meters')]
      const overlaps = (a,b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
      const collisions = []
      for (const card of cards) {
        for (const other of [...controls,...cards].filter(visible)) {
          if (card !== other && overlaps(rect(card),rect(other))) collisions.push([card.id,other.id || other.ariaLabel])
        }
      }
      return {
        widths:cards.map(node => rect(node).width),
        readable:cards.every(node => node.scrollWidth <= node.clientWidth && rect(node).left >= 0 &&
          rect(node).right <= innerWidth && rect(node).bottom <= innerHeight),
        collisions
      }
    })
    assert.deepEqual(result.collisions,[],width+'×'+height)
    assert.ok(result.readable && Math.min(...result.widths) >= 160,JSON.stringify(result))
    await snapshot(width,height,result.widths)
  }
}

export async function fullscreenTest(page) {
  const press = await pointer(page)
  for (const entry of [null,'drive','drift','aiRace']) {
    if (entry) await enterMode(page, press, entry)
    const selector = (entry ? '#hud' : '#garage') + ' [data-full]'
    for (const full of [true,false]) {
      if (entry === 'drift') await page.locator(selector).press(full ? 'Enter' : 'Space')
      else await press(selector)
      await page.waitForFunction(full => Boolean(document.fullscreenElement) === full &&
        Array.from(document.querySelectorAll('[data-full]')).every(b =>
          b.title === (full ? 'Exit full screen' : 'Full screen')), full)
      assert.equal(await page.isVisible('#menu'), false)
    }
    if (entry !== 'drift') assert.equal(await page.isVisible('#driftAdvice'), false)
    if (entry) await garage(page, press)
  }
}
