import assert from 'node:assert/strict'
import test from 'node:test'
import { OnlineLaps } from '../online-laps.js'
import { boardKey, garageSetup, lapSetup, rules, switches } from '../lap-conditions.js'

function fixture(send) {
  const trial = {
    car:{ spec:{id:'f1'}, tc:true, abs:true, steeringAssist:false, manual:false, wetness:1 },
    track:{id:'monaco'}, damageEnabled:true, ticks:9500, worldInvalidReason:null
  }
  const calls = [], reports = [], state = {name:'Apex', line:true}
  const laps = new OnlineLaps(() => state.name, () => state.line,
    (_, ...message) => reports.push(message),
    async (action, payload) => {
      calls.push([action,payload])
      if (send) return send(action)
      return {id:'first'}
    })
  laps.attach(trial)
  return {calls, reports, trial, laps, state}
}

test('an approach, reset, guest, AI race, duel, practice or city tour never sends a time', async () => {
  for (const mode of [{duel:true}, {duel:true, aiRace:true}, {drift:{}}, {touring:true}, {track:{id:'city'}}]) {
    const {trial, calls} = fixture()
    Object.assign(trial, mode)
    trial.onLapStart()
    await trial.onLapFinish()
    assert.deepEqual(calls, [])
  }
  const {trial, calls, laps, state} = fixture()
  await trial.onLapFinish()
  state.name = null
  trial.onLapStart()
  state.name = 'Ember'
  await trial.onLapFinish()
  assert.deepEqual(calls, [])
  trial.onLapStart()
  laps.reset()
  await trial.onLapFinish()
  trial.onLapStart()
  trial.invalid = true
  await trial.onLapFinish()
  assert.deepEqual(calls.map(c => c[0]), ['start','start'])
})

test('freeze real car, weather and enabled assists at the beam, including the phone automatic override', async () => {
  const {trial, calls, state} = fixture()
  const prefs = {tc:true, abs:true, rain:true, transmission:'manual', steeringAssist:false, drivingLine:true}
  const setup = garageSetup('monaco','f1',prefs,true)
  assert.deepEqual(lapSetup(trial, state.line), setup)
  assert.notEqual(boardKey(setup),boardKey(garageSetup('monaco','f1',prefs,false)))
  trial.onLapStart()
  const submitted = trial.onLapFinish()
  trial.ticks = 0
  trial.worldInvalidReason = 'Wall contact'
  trial.car.tc = false
  trial.onLapStart()
  await submitted
  assert.deepEqual(calls[0], ['start', {rules,expectedName:state.name,setup}])
  assert.deepEqual(calls[2], ['finish', {rules,setup,id:'first',ticks:9500,valid:true,clean:true}])
  trial.ticks = 8000
  await trial.onLapFinish()
  assert.equal(calls[3][1].clean,false)
  assert.equal(calls[3][1].setup.tc,false)
})

test('switching back after a setup or account change cannot rescue the original attempt', async () => {
  for (const key of [...Object.keys(switches),'name','parts']) {
    const {trial, calls, state, laps, reports} = fixture()
    const [target, field] = ({
      name:[state, 'name'], drivingLine:[state,'line'], rain:[trial.car,'wetness'],
      damageEnabled:[trial,'damageEnabled']
    })[key] ?? [trial.car, key]
    const before = target[field]
    trial.onLapStart()
    target[field] = key === 'name' ? 'Other' : !before
    laps.check(trial)
    target[field] = before
    await trial.onLapFinish()
    assert.equal(calls.length,1,key)
    assert.match(reports[0][0],/Local only/)
    trial.onLapStart()
    await trial.onLapFinish()
    assert.equal(calls.at(-1)[0],'finish')
  }
})

test('offline and expired session failures do not throw into the game or enqueue retries', async () => {
  for (const fail of ['start','finish']) {
    const {trial, reports, calls} = fixture(action => {
      if (action === fail) throw Object.assign(Error('Offline'), {status:401})
      return {id:'test'}
    })
    trial.onLapStart()
    await trial.onLapFinish()
    await trial.onLapFinish()
    assert.equal(calls.length,fail === 'start' ? 1 : 2)
    assert.equal(reports.length,1)
    assert.equal(reports[0][1],401)
  }
})
