import assert from 'node:assert/strict'

// Each export takes a fresh Playwright page at the garage.
const garageSettings = '#garage [data-open=settings]'
const slider = '#steeringSensitivity'
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('apex.prefs.2')))

// Make the game's frame clock slow enough to trigger the original fallback,
// independently of the test machine's GPU speed or display refresh rate.
export async function resolutionTest(page) {
  await page.waitForSelector('#drive',{timeout:60000})
  const press = await pointer(page)
  await press(garageSettings)
  await press('#displayTab')
  assert.equal(await page.isChecked('#dynamicResolution'),false)
  await page.check('#frameRate')
  await press('#dismiss')
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    const request = window.requestAnimationFrame.bind(window)
    let time = performance.now()
    const state = window.resolutionTest = {frames:0}
    window.requestAnimationFrame = fn => request(fn.name==='frame' ? () => fn(time+=50) : fn)
    Driving.prototype.step = function(...args) {
      state.frames++
      state.economy = this.world.economy
      state.city = this.world.track.mapDetail === 'max' && this.graphics === 'max'
      step.apply(this,args)
    }
  })
  await enterMode(page,press,'#drive')
  const size = () => page.evaluate(() => {
    const canvas = document.getElementById('view')
    return [canvas.width,canvas.height,window.resolutionTest.economy]
  })
  const toggle = async () => {
    await press('#hud [data-action=pause]')
    await press('#pausePanel [data-open=settings]')
    await press('#displayTab')
    await press('#dynamicResolution')
    await press('#dismiss')
    await press('#pausePanel [data-action=start]')
  }
  await page.waitForFunction(() => window.resolutionTest.frames>0)
  const initial = await size()
  const city = await page.evaluate(() => window.resolutionTest.city)
  assert.equal(initial[2],false)
  await page.waitForFunction(() => window.resolutionTest.frames>65)
  assert.match(await page.textContent('#fps'),/^20 FPS/)
  assert.deepEqual(await size(),initial)
  await toggle()
  assert.equal((await saved(page)).dynamicResolution,true)
  await page.waitForFunction(width => document.getElementById('view').width < width,initial[0])
  const low = await size()
  assert.ok(low[0]<initial[0]&&low[1]<initial[1])
  // The full city's dynamic mode only reduces its extra samples.
  assert.equal(low[2],!city)
  await toggle()
  await page.waitForFunction(width => document.getElementById('view').width === width &&
    !window.resolutionTest.economy,initial[0])
  assert.deepEqual(await size(),initial)
  await page.reload()
  await page.waitForSelector('#drive',{timeout:60000})
  assert.equal((await saved(page)).dynamicResolution,false)
}

async function pointer(page) {
  const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
  return selector => touch ? page.tap(selector) : page.click(selector)
}

async function enterMode(page, press, entry) {
  await press(entry)
  if (entry === '#aiRace') await press('#aiStart')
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
  await page.focus('#controlsTab')
  for (const [key, name] of [['ArrowLeft','Audio'], ['Home','Controls'], ['ArrowRight','Assists'],
    ['ArrowRight','Timing'], ['ArrowRight','Display'], ['End','Audio']]) {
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
  for (const entry of ['#drive','#drift','#aiRace']) {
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
  await enterMode(page, press, '#drift')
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
  await enterMode(page, press, '#drift')
  await press('#dismissAdvice')
  assert.equal(await page.isVisible('#driftAdvice'), false)
  assert.equal((await saved(page)).steeringAssist, true)
  await page.reload()
  await enterMode(page, press, '#drift')
  assert.equal(await page.isVisible('#driftAdvice'), false)
}

export async function disabledAdviceTest(page) {
  const press = await pointer(page)
  await press(garageSettings)
  await press('#assistsTab')
  await press('#steeringAssist')
  await press('#dismiss')
  await enterMode(page, press, '#drift')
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
  await enterMode(page, press, '#drift')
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
  for (const entry of [null,'#drive','#drift','#aiRace']) {
    if (entry) await enterMode(page, press, entry)
    const selector = (entry ? '#hud' : '#garage') + ' [data-full]'
    for (const full of [true,false]) {
      if (entry === '#drift') await page.locator(selector).press(full ? 'Enter' : 'Space')
      else await press(selector)
      await page.waitForFunction(full => Boolean(document.fullscreenElement) === full &&
        Array.from(document.querySelectorAll('[data-full]')).every(b =>
          b.title === (full ? 'Exit full screen' : 'Full screen')), full)
      assert.equal(await page.isVisible('#menu'), false)
    }
    if (entry !== '#drift') assert.equal(await page.isVisible('#driftAdvice'), false)
    if (entry) await garage(page, press)
  }
}
