import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { LapRecords, lapLimit } from '../lap-records.js'

beforeEach(t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
})

test('slower laps and ties rank behind the best without replacing its ghost', () => {
  const records = new LapRecords('r35')
  const ghost = [0, -150, 30]
  assert.equal(records.add(false, 85, ghost).rank, 1)
  assert.equal(records.add(false, 91, []).rank, 2)
  assert.equal(records.add(false, 85, []).rank, 2)
  const saved = new LapRecords('r35').read(false)
  assert.deepEqual(saved.times.map(lap => lap.time), [85, 85, 91])
  assert.ok(saved.times.every(lap => lap.date > 0))
  assert.deepEqual(saved.frames, ghost)
})

test('only the fastest ten laps per car and weather are retained, with a total lap count', () => {
  const records = new LapRecords('r35')
  for (let i = lapLimit; i >= 0; i--) records.add(false, 80 + i, [i, 1, 2])
  assert.equal(records.add(false, 120, []).rank, null)
  records.add(true, 110, [])
  new LapRecords('other').add(false, 72, [])
  const saved = new LapRecords('r35').read(false)
  assert.equal(saved.count, lapLimit + 2)
  assert.deepEqual(saved.times.map(lap => lap.time), Array.from({ length: 10 }, (_, i) => 80 + i))
  assert.deepEqual(saved.frames, [0, 1, 2])
  assert.equal(records.read(true).times[0].time, 110)
  const all = records.leaderboard('all')
  assert.equal(all.count, lapLimit + 3)
  assert.equal(all.laps.length, lapLimit)
  assert.ok(all.laps.every(lap => lap.weather === 'dry'))
  assert.equal(records.leaderboard('wet').count, 1)
  records.add(true, 82.5, [])
  assert.equal(records.leaderboard('all').laps[3].weather, 'wet')
  assert.equal(records.leaderboard('dry').laps[3].time, 83)
})

test('a legacy personal best keeps its original ghost and unknown date', () => {
  const frames = [0, -20, 0]
  localStorage.setItem('apex.2.r35.tsukuba.dry', JSON.stringify({ time: 89, frames }))
  const records = new LapRecords('r35')
  assert.equal(records.add(false, 94, []).rank, 2)
  const saved = records.read(false)
  assert.equal(saved.count, 2)
  assert.deepEqual(saved.times[0], { time: 89, date: null })
  assert.deepEqual(saved.frames, frames)
})

test('impact samples travel only with the best path and clean laps keep the legacy format', () => {
  const key = 'apex.2.r35.tsukuba.dry', records = new LapRecords('r35')
  const frames = [0,0,0,0,-100,0], crashes = {1:[.12,2.8,.45,3]}
  records.add(false, .1, frames, crashes)
  records.add(false, .2, frames)
  assert.deepEqual(new LapRecords('r35').read(false).crashes, crashes)
  const saved = JSON.parse(localStorage.getItem(key))
  saved.crashes[1][2] = null
  localStorage.setItem(key, JSON.stringify(saved))
  assert.equal(records.read(false).crashes, undefined)
  assert.deepEqual(records.read(false).frames, frames)
  records.add(false, .09, frames, crashes)
  records.add(false, .08, frames)
  assert.ok(!('crashes' in JSON.parse(localStorage.getItem(key))))
})

test('each circuit keeps its own times and ghost under the same car and weather', () => {
  const runs = [['tsukuba', 83], ['monza', 112], ['bahrain', 127]]
  for (const [track, time] of runs)
    new LapRecords('r35', track).add(false, time, [0, -time, 5])
  for (const [track, time] of runs) {
    const records = new LapRecords('r35', track)
    assert.deepEqual(records.leaderboard('all').laps.map(lap => lap.time), [time])
    assert.deepEqual(records.read(false).frames, [0, -time, 5])
  }
  assert.equal(JSON.parse(localStorage.getItem('apex.2.r35.tsukuba.dry')).time, 83)
  assert.deepEqual(new LapRecords('r35').read(false).frames, [0, -83, 5])
})

test('a full browser store still allows timing and ranking in memory', () => {
  const records = new LapRecords('r35')
  records.add(false, 93, [])
  localStorage.setItem = () => { throw new Error('Quota exceeded') }
  records.add(false, 88, [0, -41, 0])
  assert.equal(records.add(false, 91, []).rank, 2)
  const saved = records.read(false)
  assert.deepEqual(saved.times.map(lap => lap.time), [88, 91, 93])
  assert.deepEqual(saved.frames, [0, -41, 0])
  assert.equal(records.leaderboard('all').temporary, true)
})
