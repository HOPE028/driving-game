import test from 'node:test'
import assert from 'node:assert/strict'
import { AIField } from '../ai-drivers.js'
import { CARS } from '../cars.js'
import { layoutFor } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'

test('Red Mesa rivals land the final jump and clear a stopped player on the grid', () => {
  const track = layoutFor('mesa')
  const spec = CARS.find(car => car.id === 'laferrari')
  const player = new TimeTrial(new Vehicle(spec), track, null, null, 1)
  player.running = true
  const field = new AIField(player, 'hard', true)
  const finalLip = track.jumps.at(-1).start[0]
  const jumped = new Set()
  for (let i = 0; i < 240 / stepSize && field.bots.some(bot => !bot.finish); i++) {
    field.step({})
    for (const bot of field.bots) {
      if (bot.trial.distance > finalLip && bot.car.suspension.airborne) jumped.add(bot)
    }
  }
  assert.equal(player.car.damage, 0)
  for (const bot of field.bots) {
    assert.ok(jumped.has(bot) && !bot.car.suspension.airborne, bot.name)
    assert.ok(bot.finish && !bot.finish.invalid, bot.name)
    assert.equal(bot.car.damage, 0, bot.name)
  }
})
