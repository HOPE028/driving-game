import assert from 'node:assert/strict'

// Fresh garage page, desktop or landscape touch. Advance the car on the
// start straight only when requested, independent of browser frame times.
export async function cameraFeelTest(page) {
  await page.waitForSelector('#drive',{timeout:60000})
  const touch = await page.locator('body').evaluate(b => b.classList.contains('mobile'))
  const press = selector => touch ? page.tap(selector) : page.click(selector)
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('apex.prefs.2')).cameraFeel)
  const settings = async panel => {
    await press(panel+' [data-open=settings]')
    if (await page.isVisible('#displayTab')) await press('#displayTab')
    await page.waitForSelector('#cameraFeel')
  }
  await settings('#garage')
  assert.equal(await page.inputValue('#cameraFeel'),'simulation')
  await page.selectOption('#cameraFeel','fun')
  assert.equal(await saved(),'fun')
  await page.reload()
  await page.waitForSelector('#drive',{timeout:60000})
  await settings('#garage')
  assert.equal(await page.inputValue('#cameraFeel'),'fun')
  await press('#dismiss')

  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    const test = window.cameraAudit = {remaining:0}
    Driving.prototype.step = function() {
      if (!test.ready) {
        this.trial.reset()
        this.ride.followYaw = this.car.yaw
        this.pose.capture(this.car,this.ride)
        const {world} = this, after = world.scene.onAfterRender
        const game = this
        world.scene.onAfterRender = function(renderer,scene,camera,...rest) {
          after.call(this,renderer,scene,camera,...rest)
          if (renderer.getRenderTarget() || !test.remaining) return
          const {car} = game.pose
          // Read the actual projection to catch a stale matrix after a lens change.
          test.frame = {
            angle:game.angle, rear:camera !== world.camera, speed:car.speed,
            fov:Math.atan(1/camera.projectionMatrix.elements[5])*360/Math.PI,
            arm:Math.hypot(camera.position.x-car.x,camera.position.z-car.z)
          }
          test.remaining--
        }
        test.ready = true
      }
      step.call(this,test.remaining ? test.dt : 0,test.input ?? {})
    }
  })
  await press('#drive')
  if (touch) await press('#useArrows')
  const advance = async (input={},remaining=1,dt=0) => {
    await page.evaluate(args => Object.assign(window.cameraAudit,args),{input,remaining,dt})
    await page.waitForFunction(() => !window.cameraAudit.remaining)
    return page.evaluate(() => window.cameraAudit.frame)
  }
  const close = (n,target,epsilon=.001) => assert.ok(Math.abs(n-target)<epsilon,`${n} expected near ${target}`)
  const idle = await advance()
  close(idle.fov,60)
  close(idle.arm,5.88)
  const launch = await advance({throttle:1},16,1/8)
  const fast = await advance({throttle:1},16,1/8)
  assert.ok(launch.speed>15 && fast.speed>30)
  assert.ok(fast.fov>launch.fov && launch.fov>idle.fov)
  assert.ok(fast.arm>launch.arm && launch.arm>idle.arm)

  for (const angle of ['cockpit','hood','high','chase']) {
    await press('#hud [data-action=camera]')
    const frame = await advance()
    assert.equal(frame.angle,angle)
    if (angle==='cockpit') close(frame.fov,62)
    if (angle==='hood') close(frame.fov,67)
    if (angle==='high') assert.ok(frame.fov>62 && frame.arm>idle.arm)
    if (angle==='chase') close(frame.fov,fast.fov)
  }
  await page.keyboard.down('v')
  const rear = await advance()
  assert.ok(rear.rear)
  const aspect = await page.evaluate(() => innerWidth/innerHeight)
  close(rear.fov,Math.max(54,78/aspect**.44))
  await page.keyboard.up('v')
  const forward = await advance()
  assert.ok(!forward.rear)
  close(forward.fov,fast.fov)

  const coast = await advance({},2,1/8)
  assert.ok(coast.speed>30 && coast.fov>launch.fov)
  const bite = await advance({brake:1},1,1/60)
  close(bite.fov,coast.fov,.2)
  close(bite.arm,coast.arm,.03)
  const braking = await advance({brake:1},10,1/8)
  assert.ok(braking.speed>10 && braking.speed<20)
  assert.ok(braking.fov<coast.fov && braking.arm<coast.arm)

  await press('#hud [data-action=pause]')
  await settings('#pausePanel')
  await page.selectOption('#cameraFeel','simulation')
  assert.equal(await saved(),'simulation')
  await press('#dismiss')
  await press('#pausePanel [data-action=start]')
  const resumed = await advance()
  close(resumed.speed,braking.speed)
  close(resumed.fov,braking.fov)
  close(resumed.arm,braking.arm)
  const easing = await advance({throttle:1},1,1/8)
  assert.ok(idle.fov<easing.fov && easing.fov<resumed.fov)
  assert.ok(idle.arm<easing.arm && easing.arm<resumed.arm)
  const fixed = await advance({throttle:1},13,1/8)
  assert.ok(fixed.speed>resumed.speed+5)
  close(fixed.fov,idle.fov)
  close(fixed.arm,idle.arm)
  return {idle,launch,fast,coast,bite,braking,resumed,easing,fixed}
}

// Drift and its replay use separate ride state. Seeking or watching a lap
// must leave the live chase camera and the driver's settings intact.
export async function driftCameraTest(page) {
  await page.click('#garage [data-open=settings]')
  if (await page.isVisible('#displayTab')) await page.click('#displayTab')
  await page.selectOption('#cameraFeel','fun')
  await page.click('#dismiss')
  await page.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    Driving.prototype.step = function () {
      window.driftGame = this
      step.call(this, this.trial.ticks < 480 ? .125 : 0, {throttle:1})
    }
  })
  await page.click('#drift')
  if (await page.locator('body.mobile').count()) await page.tap('#useArrows')
  await page.waitForFunction(() => window.driftGame?.trial.ticks >= 480)
  const read = () => page.evaluate(() => [driftGame.world.camera.fov,driftGame.car.z])
  const live = await read()
  assert.ok(live[0]>62)
  await page.click('#hud [data-action=pause]')
  await page.click('#watchReplay')
  await page.selectOption('#replayCamera','chase')
  await page.waitForFunction(() => driftGame.world.camera.fov > 61 && +document.querySelector('#replaySpeed').textContent>90)
  await page.click('#exitReplay')
  assert.deepEqual(await read(),live)
}
