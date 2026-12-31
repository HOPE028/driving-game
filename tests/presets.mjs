import assert from 'node:assert/strict'

// Each check starts in a fresh circuit garage with Performance scenery.
const garage = '#garage [data-open=settings]'
const paused = '#pausePanel [data-open=settings]'
const radio = (group,id) => '#'+group+' input[value='+id+']'
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('apex.prefs.2')))
const selected = (page,group) => page.locator('#'+group).evaluate(bar =>
  bar.querySelector('input:checked')?.value ?? (bar.parentElement.querySelector('.customPreset').hidden ? null : 'custom'))

async function observe(page) {
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const {start,render,changeTrack} = Driving.prototype
    window.mapChanges = 0
    Driving.prototype.changeTrack = function(...args) {
      const changed = changeTrack.apply(this,args)
      if (changed) window.mapChanges++
      return changed
    }
    Driving.prototype.start = function(...args) {
      window.driveTest = this
      return start.apply(this,args)
    }
    // The line is visible only while rendering the forward camera.
    Driving.prototype.render = function(...args) {
      if (this.world.scene.getObjectByName('Suggested driving line')?.visible) window.renderedLine = true
      return render.apply(this,args)
    }
  })
}

export async function presetTest(page) {
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0)
  const choose = (group,id) => touch ? page.tap(radio(group,id)) : page.click(radio(group,id))
  const graphics = id => choose('graphicsPreset',id)
  const assists = id => choose('assistPreset',id)
  const read = () => page.evaluate(() => {
    const {car,world,trial,showGhost,graphics} = driveTest
    return {x:car.x,z:car.z,ticks:trial.ticks,parts:!!car.parts,
      aids:[car.manual,car.abs,car.tc,car.steeringAssist,showGhost],
      line:!!world.scene.getObjectByName('Suggested driving line'),graphics}
  })
  await page.click(garage)
  for (const group of ['Graphics','Driving assistance']) {
    assert.equal(await page.getByRole('radiogroup',{name:group,exact:true}).getByRole('radio').count(),4)
  }
  assert.equal(await selected(page,'assistPreset'),'normal')
  await page.click('#editAssists')
  await page.check('#crashSimulator')
  await page.click('#controlsTab')
  await page.selectOption('#shiftUp','E')
  await page.click('#presetsTab')
  await assists('beginner')
  await page.keyboard.press('End')
  assert.equal(await selected(page,'assistPreset'),'expert')
  assert.match(await page.textContent('#assistPresetInfo'),/\bE\b/)
  await page.keyboard.press('ArrowLeft')
  assert.equal(await selected(page,'assistPreset'),'sport')
  await page.keyboard.press('Home')
  assert.equal(await selected(page,'assistPreset'),'beginner')
  // Moving across two other levels previews Expert without saving them.
  const center = id => page.locator(radio('assistPreset',id)).evaluate(node => {
    const rect = node.getBoundingClientRect()
    return {x:rect.x+rect.width/2,y:rect.y+rect.height/2}
  })
  const start = await center('beginner'), end = await center('expert')
  await page.mouse.move(start.x,start.y)
  await page.mouse.down()
  await page.mouse.move(end.x,end.y,{steps:6})
  assert.equal(await page.inputValue('#assistPreset .preview input'),'expert')
  assert.equal((await saved(page)).drivingLine,true)
  await page.mouse.up()
  assert.equal(await selected(page,'assistPreset'),'expert')
  if (touch && page.context().browser().browserType().name() === 'chromium') {
    const session = await page.context().newCDPSession(page)
    const swipe = (type,point) => session.send('Input.dispatchTouchEvent',{type,touchPoints:point ? [point] : []})
    await swipe('touchStart',end)
    await swipe('touchMove',start)
    await page.waitForSelector('#assistPreset .preview')
    await swipe('touchCancel')
    assert.equal(await selected(page,'assistPreset'),'expert')
    await swipe('touchStart',end)
    await swipe('touchMove',start)
    await swipe('touchEnd')
    await page.waitForSelector(radio('assistPreset','beginner')+':checked')
    await session.detach()
  } else await assists('beginner')
  await graphics('balanced')
  const prefs = await saved(page)
  for (const id of ['drivingLine','practiceLine','practiceHints','abs','tc','steeringAssist','showPace','ghost','crashSimulator']) {
    assert.equal(prefs[id],true,id)
  }
  assert.equal(prefs.transmission,'auto')
  assert.equal(prefs.graphics,'adaptive')
  await page.click('#editGraphics')
  await page.selectOption('#motionBlur','strong')
  await page.click('#presetsTab')
  assert.equal(await selected(page,'graphicsPreset'),'custom')
  await page.click('#editAssists')
  await page.uncheck('#tc')
  await page.click('#presetsTab')
  assert.equal(await selected(page,'assistPreset'),'custom')
  await page.reload()
  await page.click('#skipWheel',{timeout:90000})
  await page.click(garage)
  for (const group of ['assistPreset','graphicsPreset']) assert.equal(await selected(page,group),'custom')
  assert.equal((await saved(page)).motionBlur,'strong')
  assert.equal((await saved(page)).tc,false)
  await assists('beginner')
  assert.equal(await selected(page,'graphicsPreset'),'custom')
  await graphics('low')
  await page.click('#dismiss')
  await observe(page)
  await page.click('#drive')
  await page.waitForFunction(() => window.renderedLine)
  await page.click('#hud [data-action=pause]')
  await page.click(paused)
  const before = await read()
  assert.deepEqual(before.aids,[false,true,true,true,true])
  assert.ok(before.parts && before.line)
  await assists('expert')
  await graphics('max')
  assert.deepEqual(await read(),{...before,aids:[true,false,false,false,false],line:false,graphics:'max'})
  assert.equal(await page.evaluate(() => mapChanges),0)
  const after = await saved(page)
  assert.equal(after.mapDetail,'performance')
  assert.equal(after.shiftUp,'E')
  for (const id of ['practiceHints','practiceLine','showPace','ghost','drivingLine']) assert.equal(after[id],false,id)
  await page.click('#dismiss')
  await page.click('#pausePanel [data-action=start]')
  await page.waitForSelector('#hud')
  assert.deepEqual((await read()).aids,[true,false,false,false,false])
}

export async function practicePresetTest(page) {
  await observe(page)
  await page.click('#chooseDrill')
  await page.click('#drillStart')
  await page.waitForSelector('#drillHud')
  await page.keyboard.press('Escape')
  await page.click(paused)
  const marks = () => page.evaluate(() => {
    const {world,trial} = driveTest
    const gates = world.scene.children.filter(mesh => mesh.name === 'Corner practice · timing lines')
    return [gates.length,gates[0].geometry.attributes.position.count,trial.practice.lesson.coach.brake,
      !!world.scene.getObjectByName('Suggested driving line')]
  })
  const [count,vertices,brake,line] = await marks()
  assert.equal(count,1)
  assert.equal(line,true)
  assert.notEqual(brake,null)
  await page.click(radio('assistPreset','expert'))
  assert.deepEqual(await marks(),[1,vertices-24,brake,false])
  await page.click('#editAssists')
  await page.check('#practiceHints')
  await page.click('#presetsTab')
  assert.deepEqual(await marks(),[1,vertices,brake,false])
  assert.equal(await selected(page,'assistPreset'),'custom')
  await page.click(radio('assistPreset','beginner'))
  assert.deepEqual(await marks(),[1,vertices,brake,true])
  const prefs = await saved(page)
  assert.equal(prefs.drivingLine,false)
  assert.equal(prefs.practiceLine,true)
}

export async function sceneryPresetTest(page) {
  await observe(page)
  await page.click(garage)
  for (const id of ['max','low','high']) await page.click(radio('graphicsPreset',id))
  assert.equal(await page.evaluate(() => mapChanges),0)
  assert.match(await page.textContent('#graphicsPresetInfo'),/close settings/i)
  await page.click('#editGraphics')
  await page.selectOption('#rivalDetail','balanced')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#drive',{timeout:90000})
  assert.equal(await page.evaluate(() => mapChanges),1)
  assert.equal((await saved(page)).mapDetail,'max')
  assert.equal((await saved(page)).rivalDetail,'balanced')
  await page.click(garage)
  assert.equal(await selected(page,'graphicsPreset'),'custom')
  await page.click(radio('graphicsPreset','balanced'))
  await page.click('#dismiss')
  await page.waitForSelector('#drive',{timeout:90000})
  assert.equal(await page.evaluate(() => mapChanges),2)
  assert.equal((await saved(page)).mapDetail,'performance')
  await page.click(garage)
  assert.equal(await selected(page,'graphicsPreset'),'balanced')
}
