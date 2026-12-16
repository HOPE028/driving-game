// Run with node tests/ai-endurance.mjs [laps] [--contact]. A stationary player forces
// the field to pass on launch and again at the end of each lap.
import assert from 'node:assert/strict'
import { AIField } from '../ai-drivers.js'
import { CARS } from '../cars.js'
import { layoutFor } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize, validLaps } from '../session.js'
import { tracks } from '../tracks.js'

const contact = process.argv.includes('--contact')
const laps = Number(process.argv.slice(2).find(arg => arg !== '--contact') ?? 1)
assert.ok(validLaps(laps), 'Specify 1 to 99 laps')
const idle = {}, issues = []

function run(track, spec, rain, difficulty) {
  const player = new TimeTrial(new Vehicle(spec), track)
  player.car.wetness = rain
  player.reset(true, laps)
  player.running = true
  const field = new AIField(player, difficulty, contact)
  const impacts = new Map()
  for (const bot of field.bots) bot.trial.hit = () => {
    if (!impacts.has(bot)) impacts.set(bot, Math.round(bot.trial.raceDistance))
  }
  const limit = laps * track.length / (10 * stepSize)
  let ticks = 0
  const start = process.cpuUsage()
  while (ticks < limit && field.bots.some(bot => !bot.finish)) {
    field.step(idle)
    ticks++
  }
  const { user, system } = process.cpuUsage(start)
  const label = [track.id, spec.id, rain ? 'wet' : 'dry', difficulty].join(' ')
  for (const bot of field.bots) {
    const context = label + ' ' + bot.name
    if (!bot.finish || bot.finish.invalid || bot.trial.raceDistance !== laps * track.length)
      issues.push(context + ' failed to finish cleanly at ' + Math.round(bot.trial.raceDistance) + ' m')
    if (bot.car.damage) issues.push(context + ' impact at ' + impacts.get(bot) + ' m, damage ' + (bot.car.damage * 100).toFixed(2) + '%')
  }
  const times = field.bots.map(bot => bot.finish?.elapsed ?? Infinity)
  return {
    label, first: Math.min(...times).toFixed(2), last: Math.max(...times).toFixed(2),
    msPerFrame: +((user + system) / 1000 / (ticks * stepSize * 60)).toFixed(3),
  }
}

console.log(contact ? 'Cars collide.' : 'No contact.', 'Times in seconds. Mean CPU ms per 60 Hz frame covers seven cars, excluding rendering.')
for (const { id } of tracks) {
  const results = []
  for (const spec of CARS) {
    for (const rain of [0, 1]) {
      let previous = Infinity
      for (const difficulty of ['easy', 'normal', 'hard', 'pro']) {
        const race = run(layoutFor(id), spec, rain, difficulty)
        if (+race.first >= previous) issues.push(race.label + ' did not improve on the easier winner')
        previous = +race.first
        results.push(race)
      }
    }
  }
  console.table(results)
}
assert.equal(issues.length, 0, issues.join('\n'))
