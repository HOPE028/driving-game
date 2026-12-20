import test from 'node:test'
import assert from 'node:assert/strict'
import {AIField} from '../ai-drivers.js'
import {CARS} from '../cars.js'
import {layoutFor} from '../layout.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'

const spec=CARS.find(c=>c.id==='r35')

function position(trial,distance,yaw=0,speed=0){
  const {car,track}=trial
  car.reset(0,-distance,yaw)
  car.vz=-speed
  car.speed=car.forwardSpeed=speed
  trial.road=track.locate(car.x,car.z)
  trial.distance=distance
}

test('a bot can roll back onto its wheels against a barrier even with contact and damage off',()=>{
  const player=new TimeTrial(new Vehicle(spec),layoutFor('tsukuba'),null,null,1)
  player.running=true
  player.setDamageEnabled(false)
  const field=new AIField(player,'normal',false)
  const [bot]=field.bots,{trial,car}=bot
  position(trial,45)
  car.x=trial.road.barrier-spec.width/2
  car.vx=car.speed=31
  trial.road=trial.track.locate(car.x,car.z)
  let roll=0
  for(let i=0;i<6/stepSize;i++){
    field.step({})
    roll=Math.max(roll,Math.abs(car.suspension.crashRoll))
  }
  assert.ok(roll>Math.PI*1.9)
  assert.equal(car.damage,0)
  assert.ok(!car.overturned&&!car.suspension.airborne)
  assert.ok(car.forwardSpeed>5&&trial.raceDistance>55)
})

// Strike a rival broadside on Monza's start straight. Use the real field's
// contact and timing steps, including the post-finish AI-only race ticks.
for(const afterFinish of [false,true]){
  const striker=afterFinish?'another AI driver after the player finishes':'the player'
  test('AI rollover, recovery and restart after a side hit from '+striker,()=>{
    const player=new TimeTrial(new Vehicle(spec),layoutFor('monza'),null,null,1)
    const field=new AIField(player,'normal',true)
    player.running=true
    if(afterFinish)player.lap++
    const [bot,partner,rear]=field.bots
    const {car,trial}=bot
    const attacker=afterFinish?rear.trial:player
    // Hold the remaining grid clear. An interrupted pass must free both
    // drivers' lane reservations, even between scheduled AI decisions.
    for(const other of field.bots)if(other!==bot)other.release=Infinity
    bot.passing=partner
    partner.passing=bot
    bot.input.throttle=.5
    position(trial,65,Math.PI/2)
    position(attacker,65-(spec.length+spec.width)/2-.2,0,52)
    function step(){
      const brake=attacker.car.speed>4?1:0
      if(afterFinish)rear.input.brake=brake
      field.step(afterFinish?undefined:{brake})
    }
    let peak=0,roll=0,rest
    for(let i=0;i<10/stepSize;i++){
      step()
      const ride=car.suspension
      peak=Math.max(peak,ride.clearance)
      roll=Math.max(roll,Math.abs(ride.crashRoll))
      if(ride.clearance>0)assert.ok(Number.isFinite(ride.frame.baseY))
      if(car.overturned){
        assert.equal(bot.passing,null)
        assert.equal(partner.passing,null)
        assert.equal(bot.input.throttle,0)
        assert.equal(bot.input.brake,0)
        assert.equal(bot.input.steer,0)
        assert.ok(ride.normal.every(load=>load===0))
        if(car.speed<.01)rest??={time:trial.raceElapsed,distance:trial.raceDistance,damage:car.damage}
      }else if(rest)break
    }
    assert.ok(peak>.7&&roll>Math.PI*.9)
    assert.ok(rest&&rest.damage>0&&attacker.car.damage>0)
    assert.ok(!car.overturned&&!car.suspension.airborne)
    assert.equal(car.suspension.crashRoll,0)
    const wait=trial.raceElapsed-rest.time
    assert.ok(wait>2.5&&wait<3.5,'time at rest '+wait)
    assert.ok(Math.abs(trial.raceDistance-rest.distance)<.01)
    assert.equal(car.damage,rest.damage)
    assert.equal(trial.lap,1)
    if(afterFinish)assert.equal(player.raceElapsed,0)
    for(let i=0;i<3/stepSize;i++)step()
    assert.ok(car.forwardSpeed>5&&trial.raceDistance>rest.distance+10)
  })
}
