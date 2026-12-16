import test from 'node:test'
import assert from 'node:assert/strict'
import { AIField } from '../ai-drivers.js'
import { CARS } from '../cars.js'
import { layoutFor } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import { tracks } from '../tracks.js'

function race(id, difficulty, laps = 1, rain = false, contact) {
  const player = new TimeTrial(new Vehicle(CARS[0]), layoutFor(id))
  player.car.wetness = Number(rain)
  player.reset(true, laps)
  player.running = true
  const field = new AIField(player, difficulty, contact)
  return { field, player }
}

test('seven distinct grid positions behind the line and no lap awarded at launch', () => {
  const { field, player } = race('tsukuba', 'normal')
  assert.equal(field.bots.length, 6)
  assert.equal(new Set(field.bots.map(bot => bot.name)).size, 6)
  const grid = [player, ...field.bots.map(bot => bot.trial)]
  for (const trial of grid) {
    assert.ok(trial.raceDistance < 0)
    assert.ok(Math.abs(trial.raceDistance + trial.car.z) < .001)
    assert.ok(Math.abs(trial.road.lateral - trial.car.x) < .001)
    for (const other of grid) {
      if (other === trial) continue
      assert.ok(Math.abs(trial.car.z - other.car.z) > trial.car.spec.length ||
        Math.abs(trial.car.x - other.car.x) > trial.car.spec.width)
    }
  }
  for (let tick = 0; tick < 6 / stepSize; tick++) {
    field.step({ throttle: 1 })
  }
  for (const trial of grid) {
    assert.ok(trial.raceDistance > 0)
    assert.equal(trial.lap, 1)
    assert.equal(trial.raceElapsed, 6)
  }
})

test('a driver queued behind a stopped player steers around them at the start', () => {
  const { field, player } = race('tsukuba', 'normal')
  const rear = field.bots.find(bot => bot.car.z > player.car.z && bot.car.x === player.car.x)
  assert.ok(rear)
  for (let tick = 0; tick < 12 / stepSize; tick++) {
    field.step({})
    if (rear.car.z <= player.car.z) {
      assert.ok(Math.abs(rear.car.x - player.car.x) > rear.car.spec.width)
      return
    }
  }
  assert.fail('The trailing car never passed the stopped player')
})

// Keep the field on the grid and roll one car into the next in its lane.
function runInto(field, rear, front) {
  for (const bot of field.bots) bot.release = Infinity
  Object.assign(rear.car, { speed: 24, forwardSpeed: 24, vz: -24 })
  const hits = []
  for (const trial of [front, rear]) trial.hit = (x, z) => hits.push({ trial, x, z })
  for (let i = 0; i < 1 / stepSize; i++) {
    field.step(field.local.trial.raceFinished ? undefined : {})
    for (const trial of [front, rear]) {
      if (!trial.raceFinished) assert.ok(Math.abs(trial.raceDistance + trial.car.z) < .001)
    }
  }
  return hits
}

test('default AI rules let the player drive through a rival without damage', () => {
  const { field, player } = race('tsukuba', 'normal')
  const front = field.bots[1].trial
  assert.equal(runInto(field, player, front).length, 0)
  assert.ok(player.car.z < front.car.z - front.car.spec.length)
  assert.equal(front.car.speed, 0)
  assert.equal(player.car.damage, 0)
  assert.equal(front.car.damage, 0)
})

test('AI contact transfers speed and registers one impact on each bumper', () => {
  for (const fromBehind of [false, true]) {
    const { field, player } = race('tsukuba', 'normal', 1, false, true)
    const front = fromBehind ? player : field.bots[1].trial
    const rear = fromBehind ? field.bots[4].trial : player
    const hits = runInto(field, rear, front)
    assert.equal(hits.length, 2)
    assert.ok(hits.find(hit => hit.trial === front).z > 2)
    assert.ok(hits.find(hit => hit.trial === rear).z < -2)
    assert.ok(rear.car.z - front.car.z > front.car.spec.length)
    assert.ok(front.car.speed > rear.car.speed && rear.car.speed > 0)
    assert.ok(front.car.damage > 0 && rear.car.damage > 0)
  }
})

test('trailing AI cars still collide with each other after the player finishes', () => {
  const { field, player } = race('tsukuba', 'normal', 1, false, true)
  player.lap++
  const front = field.bots[0].trial, rear = field.bots[2].trial
  assert.equal(runInto(field, rear, front).length, 2)
  assert.ok(front.car.speed > rear.car.speed)
  assert.equal(player.raceElapsed, 0)
  assert.equal(player.car.damage, 0)
})

test('a finished AI car is clear of contact even when the player drives through it', () => {
  const { field, player } = race('tsukuba', 'normal', 1, false, true)
  const bot = field.bots[1]
  bot.trial.lap++
  bot.finish = { elapsed: 60, invalid: false }
  assert.equal(runInto(field, player, bot.trial).length, 0)
  assert.ok(player.car.z < bot.car.z - bot.car.spec.length)
  assert.equal(bot.car.speed, 0)
})

test('difficulty changes launch decisions and braking distance before the first chicane', () => {
  const starts = [], brakes = []
  for (const level of ['easy', 'normal', 'hard', 'pro']) {
    const { field } = race('monza', level)
    const leader = field.bots[0]
    let start = 0
    for (let tick = 0; tick < 40 / stepSize; tick++) {
      field.step({})
      if (!start && leader.car.throttle > .1) start = tick
      if (leader.car.brake > .1 && leader.trial.distance > 100) {
        starts.push(start)
        brakes.push(leader.trial.distance)
        break
      }
    }
  }
  assert.equal(starts.length, 4)
  for (let i = 1; i < starts.length; i++) {
    assert.ok(starts[i] < starts[i - 1], 'launch ticks ' + starts)
    assert.ok(brakes[i] > brakes[i - 1], 'braking points ' + brakes)
  }
})

test('the Pro field beats Hard in the same car in both dry and wet conditions', () => {
  for (const rain of [false, true]) {
    const times = level => {
      const { field, player } = race('tsukuba', level, 1, rain, true)
      for (let i = 0; i < 120 / stepSize && field.bots.some(bot => !bot.finish); i++) field.step({})
      return field.bots.map(bot => {
        assert.equal(bot.car.spec, player.car.spec)
        assert.equal(bot.car.wetness, player.car.wetness)
        assert.equal(bot.car.damage, 0)
        assert.ok(bot.finish && !bot.finish.invalid, bot.name)
        return bot.finish.elapsed
      }).sort((a, b) => a - b)
    }
    const hard = times('hard'), pro = times('pro')
    assert.ok(pro.every((elapsed, i) => elapsed < hard[i]), 'finishing times ' + pro + ' vs ' + hard)
  }
})

// A conservative stand-in at the keyboard steers at 10 Hz. All seven
// cars use real controls, suspension and timing lines throughout the race.
function controls({ car, track, road }) {
  const aim = track.sample(road.s + 4 + car.speed * .65)
  const error = Math.sin(Math.atan2(car.x - aim.x, car.z - aim.z) - car.yaw)
  let target = 36, yaw = track.sample(road.s).yaw
  for (let ahead = 0; ahead < 160; ahead += 20) {
    const next = track.sample(road.s + ahead + 20).yaw
    const curvature = Math.abs(Math.sin((next - yaw) / 2)) / 10
    target = Math.min(target, Math.sqrt(5 / curvature + 9 * Math.max(0, ahead - 8)))
    yaw = next
  }
  return {
    steer: Math.abs(error) < .03 ? 0 : Math.sign(error),
    throttle: car.speed < target - .8,
    brake: car.speed > target + .8,
  }
}

for (const { id } of tracks) {
  test('player and AI finish ' + id + ' with independent race clocks and no solo records', t => {
    const laps = id === 'tsukuba' ? 2 : 1
    const { field, player } = race(id, 'normal', laps, id === 'monza')
    let input, left = false, right = false, braking = false
    const limit = laps * player.track.length / (10 * stepSize)
    for (let tick = 0; tick < limit; tick++) {
      if (tick % 12 === 0) input = controls(player)
      field.step(input)
      const { car } = field.bots[0]
      left ||= car.steering > .05
      right ||= car.steering < -.05
      braking ||= car.brake > .2
      if (player.raceFinished && field.bots.every(bot => bot.finish)) break
    }
    assert.ok(left && right && braking)
    for (const bot of field.bots) {
      assert.ok(bot.finish && !bot.finish.invalid, bot.name)
      assert.equal(bot.finish.elapsed, bot.trial.raceElapsed)
      assert.equal(bot.car.wetness, player.car.wetness)
      assert.equal(bot.car.damage, 0, bot.name)
    }
    for (const trial of [player, ...field.bots.map(bot => bot.trial)]) {
      assert.ok(trial.raceFinished && !trial.raceInvalid)
      assert.equal(trial.raceDistance, laps * trial.track.length)
      assert.equal(trial.ghost.length, 0)
      assert.equal(trial.frames.length, 0)
      assert.equal(trial.records.leaderboard('all').count, 0)
    }
    t.diagnostic('AI times (s) ' + field.bots.map(bot => bot.finish.elapsed.toFixed(2)).join(', '))
  })
}
