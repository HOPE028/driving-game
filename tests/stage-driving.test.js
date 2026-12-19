import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {layoutFor} from '../layout.js'
import {TimeTrial, stepSize, bestRecording} from '../session.js'

// Digital keys at 10 Hz. Cache bend radii at 5 m intervals so the long
// braking lookahead is cheap. All motion comes from the real fixed ticks.
function driver(track, wet) {
  const n=track.length/5
  const radius=Array.from({length:n},(_,i)=>{
    const turn=track.sample(5*i+2.5).yaw-track.sample(5*i-2.5).yaw
    return 5/Math.max(.005,Math.abs(Math.sin(turn)))
  })
  const grip=track.locate(0,0).grip*(wet?.69:1)
  return ({road,car})=>{
    const aim=track.sample(road.s+4+car.speed*.69)
    const error=Math.sin(Math.atan2(car.x-aim.x,car.z-aim.z)-car.yaw)
    let target=80
    for(let j=0;j<=92;j++){
      const r=radius[(Math.round(road.s/5)+j)%n]
      target=Math.min(target,Math.sqrt(grip*(7.15*r+12.5*Math.max(0,j*5-12))))
    }
    return {throttle:car.speed<target-.8,brake:car.speed>target+.8,steer:Math.abs(error)<.03?0:Math.sign(error)}
  }
}

for (const id of ['mesa','kelo']) {
  for (const wet of [false,true]) test(id+' digital flying lap '+(wet?'wet':'dry'),t=>{
    const track=layoutFor(id), car=new Vehicle(CARS[0]), drive=driver(track,wet)
    car.wetness=Number(wet)
    const run=new TimeTrial(car,track)
    run.startFlyingLap()
    let keys, peak=0, slip=0
    const takeoffs=[]
    for(let i=0;i<270/stepSize && run.lap===1;i++){
      if(i%12===0)keys=drive(run)
      const flying=car.suspension.airborne
      run.step(keys)
      if(car.suspension.airborne){
        if(!flying)takeoffs.push({s:run.road.s,peak:0})
        const hop=takeoffs.at(-1)
        hop.peak=Math.max(hop.peak,car.suspension.clearance)
        assert.ok(car.suspension.normal.every(load=>load===0))
      }else if(flying){
        assert.ok(car.suspension.normal.every(load=>load>0))
        assert.ok(run.road.s-takeoffs.at(-1).s<100)
      }
      peak=Math.max(peak,car.speed*3.6)
      slip=Math.max(slip,Math.abs(car.driftAngle))
    }
    // The rolling start crosses the last crest once before the timed lap.
    const lips=id==='mesa'?[track.jumps.at(-1),...track.jumps]:[]
    assert.equal(takeoffs.length,lips.length)
    takeoffs.forEach(({s,peak},i)=>{
      assert.ok(Math.abs(s-lips[i].start[0])<.6)
      assert.ok(peak>.4&&peak<3)
    })
    assert.ok(!car.suspension.airborne)
    assert.equal(run.lap,2)
    assert.equal(car.damage,0)
    assert.ok(peak>155 && slip>.08)
    assert.ok(run.lastLap>90 && run.lastLap<240)
    assert.equal(run.pace.history[0].sectors.length,3)
    assert.equal(run.lastRecording.duration,run.lastLap)
    assert.equal(bestRecording(run.records,wet).duration,run.lastLap)
    assert.equal(bestRecording(run.records,!wet),null)
    t.diagnostic(run.lastLap.toFixed(3)+' s, '+Math.round(peak)+' km/h, peak slip '+(slip*180/Math.PI).toFixed(1)+'°')
    run.startFlyingLap()
    assert.equal(run.elapsed,0)
    assert.equal(run.canReplay,false)
    assert.ok(run.distance< -380 && run.ghost.length>300)
  })
}

// Isolate the tire model at a constant material, away from the banks.
// A flick and release should remain catchable. Holding lock and applying
// full power to an already sliding rear should carry it around.
function maneuver(id,lever,unwind=false) {
  const car=new Vehicle(CARS[0]), contact=layoutFor(id).locate(0,0)
  car.vz=-18
  car.gear=2
  car.tireContacts.fill(contact)
  let peak=0
  for(let i=0;i<240;i++){
    const flick=i<lever*120
    car.step(stepSize,{steer:flick||!unwind?1:0,throttle:!flick&&!unwind,handbrake:flick},contact.grip)
    peak=Math.max(peak,Math.abs(car.driftAngle))
  }
  return {peak,final:Math.abs(car.driftAngle)}
}

test('unwinding catches a slide while holding power and lock can spin on either stage',()=>{
  const paved=maneuver('tsukuba',.6)
  for(const id of ['mesa','kelo']){
    const held=maneuver(id,.6), caught=maneuver(id,.3,true)
    assert.ok(held.peak>1.2 && held.peak>2*paved.peak)
    assert.ok(caught.peak>.12 && caught.final<.06)
  }
})

test('the sandy line resists coasting more while packed snow needs more braking distance',()=>{
  function distance(id,brake){
    const car=new Vehicle(CARS[0]), contact=layoutFor(id).locate(0,0)
    car.tireContacts.fill(contact)
    car.vz=-100/3.6
    car.gear=3
    for(let i=0;i<(brake?8:2)/stepSize;i++){
      car.step(stepSize,{brake},contact.grip)
      if(!car.speed)break
    }
    if(brake)assert.equal(car.speed,0)
    return -car.z
  }
  assert.ok(distance('mesa',0)<distance('kelo',0))
  const pavement=distance('tsukuba',1), dirt=distance('mesa',1), snow=distance('kelo',1)
  assert.ok(dirt>1.15*pavement && snow>1.12*dirt && snow<2*pavement)
})
