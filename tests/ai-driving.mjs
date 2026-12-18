// Optional browser check. Supply a fresh page at the game URL. Use a
// controlled frame interval to exercise frames between 120 Hz ticks.
import assert from 'node:assert/strict'

export async function aiDrivingTest(page, shot = async () => {}) {
  for (const contact of [false, true]) {
    await page.click('#aiRace')
    await page.waitForSelector('#aiContact')
    assert.equal(await page.inputValue('#aiContact'), 'off')
    assert.equal(await page.inputValue('#aiDifficulty'), 'normal')
    if (contact) {
      await page.selectOption('#aiContact', 'on')
      await page.selectOption('#aiDifficulty', 'pro')
      assert.equal(await page.locator('#aiHint span:visible').count(), 1)
      assert.match(await page.innerText('#aiHint'), /tenth of a second/)
    }
    await page.evaluate(async () => {
      const { AIRace } = await import('./ai-race.js')
      const step = AIRace.prototype.step
      const check = window.aiCheck = { frames: 0, stopped: 0 }
      AIRace.prototype.step = function (dt, input) {
        if (check.race && this !== check.race) {
          check.restarted = this.field.contact
          return step.call(this, dt, input)
        }
        const { game, field } = this
        // Approach a slower moving car 16 m ahead in the same grid lane.
        if (!check.race) {
          check.race = this
          this.time = 1
          for (const bot of field.bots) bot.release = Infinity
          Object.assign(game.car, { speed: 34, forwardSpeed: 34, vz: -34 })
          Object.assign(field.bots[1].car, { speed: 10, forwardSpeed: 10, vz: -10 })
        }
        if (check.hold) return
        step.call(this, 1 / 144, input)
        const { group, body, shadow, bot, ghost } = game.world.rival.grid[1]
        const gap = game.pose.car.z - group.position.z
        if (check.frames++ > 2 && group.position.z === check.z) check.stopped++
        check.z = group.position.z
        if (!check.passed && (field.contact ? game.car.damage > 0 : Math.abs(gap) < .15)) {
          check.hold = true
          check.result = {
            length: game.car.spec.length, contact: field.contact, gap, stopped: check.stopped,
            visible: group.visible && body.visible && shadow.visible,
            ghost: body.material === ghost && ghost.opacity > 0 && ghost.opacity < 1,
            damage: game.car.damage, rivalDamage: bot.car.damage
          }
        }
        if (gap < -7) check.clear = group.visible && body.material !== ghost
      }
    })
    await page.click('#aiStart')
    if (await page.isVisible('#useArrows')) await page.tap('#useArrows')
    await page.waitForFunction(() => window.aiCheck.hold)
    const result = await page.evaluate(() => aiCheck.result)
    assert.equal(result.contact, contact)
    assert.equal(result.stopped, 0)
    assert.ok(result.visible)
    assert.equal(result.ghost, !contact)
    assert.equal(result.damage > 0, contact)
    assert.equal(result.rivalDamage > 0, contact)
    await shot(contact ? 'impact' : 'overlap')
    if (contact) {
      assert.ok(Math.abs(result.gap - result.length) < .5)
      await page.keyboard.press('r')
      await page.waitForFunction(() => aiCheck.restarted)
      assert.match(await page.textContent('#resultLaps'), /pro/i)
    } else {
      await page.evaluate(() => { aiCheck.passed = true; aiCheck.hold = false })
      await page.waitForFunction(() => aiCheck.clear)
    }
    await page.reload()
  }
  await page.click('#aiRace')
  assert.equal(await page.inputValue('#aiContact'), 'on')
  assert.equal(await page.inputValue('#aiDifficulty'), 'pro')
}
