import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {city} from '../city-layout.js'
import {gotham} from '../gotham-layout.js'
import {CityTraffic,green} from '../city-traffic.js'
import {CityTour} from '../city-tour.js'
import {noteImpact} from '../city-rejoin.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize as dt} from '../session.js'

const spec=CARS[0]
function retain(traffic,cars){
  for(const other of traffic.cars)if(!cars.includes(other))traffic.unlink(other)
  traffic.cars=cars
  for(const [i,c] of cars.entries())c.index=i
}

test('a minor rear bump moves the car, then its driver recovers, a high energy wreck stays put',()=>{
  for(const speed of [1.7,5,22]){
    const trial=new TimeTrial(new Vehicle(spec),{...city,tour:new CityTour([spec])})
    const {car,track:{tour:{traffic}}}=trial
    const other=traffic.cars.find(c=>c.z===-35&&c.x===-2)
    retain(traffic,[other])
    other.speed=other.vx=other.vz=0
    const {lane,z}=other
    car.reset(other.x,z+spec.length+.005)
    car.vz=-speed;car.speed=car.forwardSpeed=speed
    for(let i=0;i<5/dt;i++){
      if(i===7){car.reset(7,-11,0);trial.sampleTires()}
      const x=other.x,z=other.z
      trial.step({})
      if(i===2)assert.ok(other.loose&&other.braking&&other.speed>speed*.34)
      const travel=Math.hypot(other.x-x,other.z-z)
      assert.ok(travel<dt*(other.speed+1)+.005)
    }
    assert.ok(other.wheelAngle<0)
    if(speed<9){
      assert.equal(other.lane,lane)
      assert.equal(traffic.loose.size,0)
      assert.ok(other.speed>7&&z-other.z>11)
      assert.equal(other.body,null)
    }else{
      assert.equal(other.lane,null)
      assert.equal(traffic.loose.size,1)
      assert.equal(other.speed,0)
    }
  }
})

test('a player who braked only centimetres behind need not reverse to release a stopped driver',()=>{
  for(const id of ['sti','s13','r35','raptor','gt3rs','countach','aventador','laferrari']){
    const target=CARS.find(c=>c.id===id)
    const trial=new TimeTrial(new Vehicle(spec),{...city,tour:new CityTour([target],null,{traffic:'quiet'})})
    const {car,track:{tour:{traffic}}}=trial
    const other=traffic.cars.find(c=>c.z===-35&&c.x===-2)
    retain(traffic,[other])
    other.speed=other.vx=other.vz=0
    car.reset(other.x-.37,other.z+(target.length+spec.length)*.5+.003)
    car.vz=-2;car.speed=car.forwardSpeed=2
    for(let i=0;i<4/dt;i++){
      trial.step({brake:+(i>4&&car.speed>.2)})
      if(i===40)assert.ok(other.loose&&other.braking)
    }
    assert.ok(!other.loose&&other.speed>4,id)
    assert.ok(car.speed<.01)
  }
})

function gap(map=city,select=c=>!c.lane.road&&!c.lane.deck){
  const traffic=new CityTraffic(spec,true,'quiet',map.spawn,map)
  const car=traffic.cars.find(c=>select(c)&&c.s>30&&c.s<c.lane.length-55)
  retain(traffic,[car])
  car.vx=car.vz=car.speed=0
  const lane=car.lane
  return {car,traffic,lane}
}

function bumped(traffic,car,offset=.57,angle=.051){
  traffic.dislodge(car)
  noteImpact(car,{closing:3,slide:2},traffic.time)
  car.x-=offset*Math.cos(car.yaw)
  car.z+=offset*Math.sin(car.yaw)
  car.yaw+=angle
  traffic.time+=2
}

test('a gap has to be clear, then the original queue reconnects on both sides',()=>{
  const {traffic,car,lane}=gap()
  const neighbour=s=>({...car,s:car.s+s,x:car.x+s*lane.dx,z:car.z+s*lane.dz})
  const [back,front]=[neighbour(-16),neighbour(17)]
  lane.last=back
  back.ahead=car;car.ahead=front
  traffic.cars.push(front,back)
  bumped(traffic,car)
  assert.equal(back.ahead,front)
  const player={x:car.x,z:car.z,yaw:car.yaw,spec}
  traffic.step(dt,player)
  assert.ok(car.loose)
  player.x+=55
  for(let i=0;i<43;i++)traffic.step(dt,player)
  assert.equal(lane.last,back)
  assert.equal(back.ahead,car)
  assert.equal(car.ahead,front)
  assert.ok(!car.loose&&car.realign)
})

test('recovery smoothly follows the wheels on a local road and in both expressway systems',()=>{
  for(const [map,select] of [[city,undefined],[city,c=>c.lane.pack],[gotham,c=>c.lane.deck]]){
    const {car,traffic,lane}=gap(map,select)
    const start=car.s
    bumped(traffic,car)
    let signal=false
    for(let i=0;i<5.4/dt;i++){
      const {x,z,yaw,groundY}=car
      traffic.step(dt)
      assert.ok(!car.loose)
      assert.ok(Math.hypot(car.x-x,car.z-z)<car.speed*dt*1.12+.003)
      assert.ok(Math.abs(Math.sin(car.yaw-yaw))<.012)
      assert.ok(Math.abs(car.groundY-groundY)<.12)
      if(car.signal<0)signal=true
    }
    assert.ok(signal)
    assert.equal(car.lane,lane)
    assert.ok(car.s>start+20)
    assert.ok(!car.realign&&!traffic.changing.has(car))
  }
})

test('a red light holds a recovering driver without rotating or dragging the car',()=>{
  const {car,traffic,lane}=gap(city,c=>!c.lane.road&&!c.lane.deck&&
    Array.from({length:28},(_,i)=>green(c.lane.end.node,c.lane.axis,i)).includes(false))
  car.s=lane.length-5.9
  car.x=lane.x+lane.dx*car.s;car.z=lane.z+lane.dz*car.s
  bumped(traffic,car,.21,.04)
  for(let i=0;i<28;i++){
    if(!green(lane.end.node,lane.axis,traffic.time)&&!green(lane.end.node,lane.axis,traffic.time+3))break
    traffic.time++
  }
  car.struckAt=traffic.time-2
  const {x,z,yaw}=car
  for(let i=0;i<2/dt;i++)traffic.step(dt)
  assert.ok(!car.loose&&car.realign)
  assert.ok(Math.hypot(car.x-x,car.z-z)<.001)
  assert.ok(Math.abs(car.yaw-yaw)<1e-5)
  assert.ok(car.braking&&lane.end.waiting.has(car))
  for(let i=0;i<18/dt;i++)traffic.step(dt)
  assert.ok(!car.realign&&!lane.end.waiting.has(car))
})

test('a glancing blow in Kōyō releases the reservation, then rejoins the same arc when clear',()=>{
  const {car,traffic,lane}=gap(city,c=>c.lane.road?.name==='Bay Expressway'&&c.lane.end.node.name==='Kōyō Circle')
  const path=car.path=lane.choices.find(p=>p.exit.road.name==='North Ramp')
  car.s=lane.length+57
  car.yaw=path.sample(57).yaw
  car.crossing=true
  lane.end.active.add(car)
  traffic.step(dt)
  const start=car.s
  bumped(traffic,car)
  assert.ok(!lane.end.active.has(car))
  const ahead={...path.sample(65),spec,speed:0}
  traffic.step(dt,ahead)
  assert.ok(car.loose)
  assert.ok(!lane.end.active.has(car))
  // A different road level is clear. Recover without sliding sideways
  // while stopped, swapping paths, or losing the shared reservation.
  ahead.groundY=14
  let resumed=false
  for(let i=0;i<21/dt;i++){
    const {x,z,yaw}=car
    traffic.step(dt,ahead)
    assert.ok(Math.hypot(car.x-x,car.z-z)<car.speed*dt*1.15+.003)
    assert.ok(Math.abs(Math.sin(car.yaw-yaw))<.012)
    if(car.lane===path.exit)break
    if(car.loose)continue
    assert.ok(car.crossing&&lane.end.active.has(car))
    assert.equal(car.path,path)
    assert.ok(car.s>=start-.01)
    if(!car.realign&&car.speed>5)resumed=true
  }
  assert.ok(resumed)
  assert.equal(car.lane,path.exit)
  assert.ok(!car.crossing&&!lane.end.active.has(car))
})
