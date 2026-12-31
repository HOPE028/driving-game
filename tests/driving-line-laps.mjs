// Optional serial check: node tests/driving-line-laps.mjs [track ...]
// Follow the plan with analog inputs. This exercises the suggested path
// and speed envelope, not a human's reaction to the displayed colors.
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {tracks} from '../tracks.js'
import {layoutFor} from '../layout.js'
import {Vehicle} from '../physics.js'
import {TimeTrial, stepSize} from '../session.js'
import {planLine} from '../driving-line-plan.js'
import {lineControls} from '../line-driver.js'

const requested = process.argv.slice(2)
for (const id of requested.length ? requested : tracks.map(t => t.id)) {
  const track = layoutFor(id)
  assert.equal(track.id,id)
  for (const spec of CARS) for (const wet of [0,1]) {
    const label = [id,spec.id,wet?'rain':'clear'].join(' ')
    const car = new Vehicle(spec)
    car.wetness = wet
    const trial = new TimeTrial(car,track)
    const {path} = planLine(track,spec,wet)
    trial.onContact = () => assert.fail(label+' wall at '+trial.road.s)
    trial.startFlyingLap()
    let input
    for (let tick=0; tick<(track.length/6+50)/stepSize && trial.lap===1; tick++) {
      if (tick%4===0) input = lineControls(trial,path)
      trial.step(input)
      if (trial.approachTicks!==null) continue
      for (const p of car.tireContacts) {
        if (p && Math.abs(p.lateral)>p.halfWidth) assert.fail(label+' tire off at '+p.s)
      }
    }
    assert.ok(trial.lap===2 && !trial.hadInvalidLap, label)
    console.log(label, trial.lastLap.toFixed(2)+' s')
  }
}
