import test from 'node:test'
import assert from 'node:assert/strict'
import { AIField } from '../ai-drivers.js'
import { CARS } from '../cars.js'
import { layoutFor } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'

// Check both AWD and a powerful rear-drive car that needs extra room
// to change lanes at the end of the snow stage.
for (const [id, model] of [['mesa', 'r35'], ['kelo', 'laferrari']]) {
  const carSpec = CARS.find(car => car.id === model)
  test(id + ' AI braking plan accounts for the selected car’s tire fitment', () => {
    const track = layoutFor(id)
    const slowestBend = multiplier => {
      const spec = { ...carSpec, surfaceGrip: { [track.surface]: multiplier } }
      const player = new TimeTrial(new Vehicle(spec), track, null, null, 1)
      return Math.min(...new AIField(player, 'normal').bots[0].plan)
    }
    assert.ok(slowestBend(1.1) > slowestBend(1))
  })

  test(id + ' Pro field passes a stationary player and finishes in clear weather and rain', () => {
    const track = layoutFor(id)
    assert.equal(track.id, id)
    const winners = [0, 1].map(wet => {
      const car = new Vehicle(carSpec)
      car.wetness = wet
      const player = new TimeTrial(car, track, null, null, 1)
      player.running = true
      const field = new AIField(player, 'pro', true)
      const limit = track.length / (10 * stepSize)
      for (let i = 0; i < limit && field.bots.some(bot => !bot.finish); i++) field.step({})
      assert.equal(car.damage, 0)
      return Math.min(...field.bots.map(bot => {
        assert.ok(bot.finish && !bot.finish.invalid, bot.name)
        assert.equal(bot.car.damage, 0, bot.name)
        return bot.finish.elapsed
      }))
    })
    assert.ok(winners[0] < winners[1])
  })
}
