import assert from 'node:assert/strict'
import test from 'node:test'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'
import {RivalMotion,crashPose} from '../rival-motion.js'
import {RivalContact,ghostOpacity} from '../race-contact.js'
import * as track from '../layout.js'

test('every pairing shows a ghost alongside and through overlap, then restores the full car',()=>{
  for(const spec of CARS)for(const other of CARS){
    const car={x:0,z:0,yaw:0,spec}
    const opacity=(x,z=0,yaw=0,visible=false)=>ghostOpacity(car,{x,z,yaw},other,visible)
    const side=(spec.width+other.width)/2
    const adjacent=opacity(side+.25)
    assert.ok(adjacent>0 && adjacent<1)
    assert.ok(opacity(0)>0 && opacity(0)<adjacent)
    assert.ok(opacity(0,(spec.length+other.length)/2)>0)
    assert.ok(opacity(side+1.3,0,Math.PI/2)>0)
    assert.equal(opacity(side+1.3),0)
    assert.ok(opacity(side+1.3,0,0,true)>0)
    assert.equal(opacity(0,-(spec.length+other.length)/2-1.5,0,true),0)
  }
})

function snapshot(trial){
  const {x,z,vx,vz,yaw,speed,yawRate,steering,braking}=trial.car
  return {x,z,vx,vz,yaw,speed,yawRate,steering,braking,crash:crashPose(trial.car),
    elapsed:trial.raceElapsed,distance:trial.raceDistance}
}

function driver(z,vz,spec=CARS[0]){
  const hits=[]
  const trial=new TimeTrial(new Vehicle(spec),track,(...hit)=>hits.push(hit))
  trial.reset(true)
  trial.running=true
  const {car}=trial
  car.z=z
  car.vz=vz
  car.speed=Math.abs(vz)
  trial.road=track.locate(0,z)
  trial.distance=trial.road.s
  return {trial,car,hits,motion:new RivalMotion(snapshot(trial))}
}

// Two independent simulations exchanging the same poses as the game.
// Deliver snapshots every six ticks, with asymmetric latency and loss.
function pass(contact,delays,a,b){
  const pair=[driver(0,-24,a),driver(-30,0,b)]
  for(const [i,d] of pair.entries()){
    const rival=pair[1-i]
    const proxy=new RivalContact(rival.car.spec,rival.motion)
    if(contact)d.trial.vehicleContacts=t=>proxy.step(d.trial,t)
  }
  const packets=[]
  for(let tick=1;tick<=240;tick++){
    for(const {to,state,arrival} of packets){
      if(arrival===tick)to.receive(state,tick*stepSize)
    }
    for(const [i,d] of pair.entries()){
      d.trial.step({})
      if(tick%6===0 && tick%42!==0){
        packets.push({to:d.motion,state:snapshot(d.trial),arrival:tick+delays[i]})
      }
      assert.ok(Math.abs(d.trial.road.s+d.car.z)<.01)
      assert.equal(d.trial.raceInvalid,false)
    }
  }
  return pair
}

for(const a of CARS){
  test(a.displayName+' passes through every stopped rival in the default mode',()=>{
    const solo=driver(0,-24,a)
    for(let tick=0;tick<240;tick++)solo.trial.step({})
    for(const b of CARS){
      const [rear,lead]=pass(false,[1,1],a,b)
      assert.ok(rear.car.z<lead.car.z-a.length)
      assert.deepEqual(snapshot(rear.trial),snapshot(solo.trial))
      assert.equal(lead.car.z,-30)
      for(const d of [rear,lead]){
        assert.equal(d.hits.length,0)
        assert.equal(d.car.damage,0)
      }
    }
  })

  test(a.displayName+' makes one rear impact against each rival with late and missing packets',()=>{
    for(const [index,b] of CARS.entries()){
      const delay=[[1,1],[8,16],[16,3]][index%3]
      const [rear,lead]=pass(true,delay,a,b)
      assert.ok(rear.car.z-lead.car.z>(a.length+b.length)/2)
      // Compare against the pair's center-of-mass speed before drag.
      // A light coupe hitting a two-tonne vehicle sheds much more speed.
      const speed=24*a.massKg/(a.massKg+b.massKg)
      const minimum=b.massKg>=2000||a.openWheel ? .55*speed : 6
      // The truck can impart over 16 m/s to a 798 kg single-seater.
      const maximum=b.openWheel?speed:Math.min(speed,16)
      assert.ok(rear.car.speed>minimum && lead.car.speed>rear.car.speed && lead.car.speed<maximum)
      for(const d of [rear,lead]){
        assert.equal(d.hits.length,1)
        assert.ok(d.car.damage>0 && d.car.damage<1)
        d.trial.reset()
        assert.equal(d.trial.vehicleContacts,null)
        assert.equal(d.car.damage,0)
      }
    }
  })
}

test('stale or finished cars and a stream resuming on top of us cannot push the car',()=>{
  const {trial,car,hits}=driver(0,0)
  const peer=driver(-8,0)
  const {motion}=peer
  const proxy=new RivalContact(peer.car.spec,motion)
  const send=(elapsed,z,finished=false)=>motion.receive({...snapshot(peer.trial),elapsed,z,finished},elapsed)
  send(.1,-8)
  proxy.step(trial,.11)
  assert.ok(proxy.active)
  proxy.step(trial,.38)
  assert.ok(!proxy.active)
  send(.4,0)
  proxy.step(trial,.41)
  assert.ok(!proxy.active)
  send(.45,-5)
  proxy.step(trial,.46)
  assert.ok(proxy.active)
  send(.5,-4,true)
  proxy.step(trial,.51)
  assert.ok(!proxy.active)
  assert.deepEqual([car.x,car.z,car.speed,car.damage,hits.length],[0,0,0,0,0])
})

test('a nearby solid rival stays aligned with the camera between contact ticks',()=>{
  const {trial,car}=driver(0,0)
  const peer=driver(-6,-30)
  const proxy=new RivalContact(peer.car.spec,peer.motion)
  peer.motion.receive({...snapshot(peer.trial),elapsed:.05},.05)
  proxy.step(trial,.05+stepSize)
  const z=proxy.body.z
  const sample={x:0,z:-5,yaw:0,vx:0,vz:-30}
  assert.equal(proxy.display(sample,car,0).z,z)
  proxy.step(trial,.05+2*stepSize)
  const end=proxy.body.z
  assert.ok(end<z)
  for(const fraction of [0,.25,.5,.75,1]){
    const drawn=proxy.display(sample,car,fraction)
    assert.ok(Math.abs(drawn.z-(z-30*stepSize*fraction))<1e-9)
    assert.equal(proxy.body.z,end)
  }
})

test('airborne rivals clear the local car and resetting underneath cannot cause a hit',()=>{
  const {trial,car,hits}=driver(0,0)
  const peer=driver(-1,10)
  const proxy=new RivalContact(peer.car.spec,peer.motion)
  const sample={...snapshot(peer.trial),elapsed:.05,crash:[5,.25,.6,1,.7,3]}
  peer.motion.receive(sample,.05)
  const packet=structuredClone(peer.motion.last)
  for(let i=1;i<=6;i++){
    proxy.step(trial,.05+i*stepSize)
    assert.ok(proxy.active)
    assert.ok(proxy.body.bottomY>car.spec.height)
    const visible=proxy.display(peer.motion.last,car,1)
    assert.ok(Math.abs(visible.lift-(5+i*stepSize))<1e-6)
    assert.ok(Math.abs(visible.roll-(.6+3*i*stepSize))<1e-6)
    assert.equal(ghostOpacity(car,visible,peer.car.spec,false),0)
  }
  assert.deepEqual(peer.motion.last,packet)
  peer.motion.receive({...snapshot(peer.trial),elapsed:.1,z:-.5},.1)
  for(let i=1;i<=6;i++){
    proxy.step(trial,.1+i*stepSize)
    assert.ok(!proxy.active)
  }
  assert.deepEqual([car.x,car.z,car.speed,car.damage,hits.length],[0,0,0,0,0])
})
