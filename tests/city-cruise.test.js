import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'
import {CityTour} from '../city-tour.js'
import {CityCruise} from '../city-cruise.js'
import {CityTraffic,green,signalised} from '../city-traffic.js'
import {city} from '../city-layout.js'
import {gotham} from '../gotham-layout.js'
import {districtFor} from '../city-starts.js'
import {nextLight} from '../city-signals.js'
import {circles} from '../city-routes.js'

function drive(spec,id='central'){
  const {layout=city,spawn}=districtFor(id)
  const tour=new CityTour([spec],null,{layout,spawn,traffic:'empty'})
  const car=new Vehicle(spec)
  const trial=new TimeTrial(car,{...layout,spawn,tour})
  return {car,trial,tour,traffic:tour.traffic,cruise:tour.cruise}
}

test('a held cruise pedal uses the real brakes at red and leaves in forward gear on green',()=>{
  for(const spec of CARS)for(const wet of [0,1]){
    const {trial,traffic,car,cruise}=drive(spec)
    car.wetness=wet
    traffic.time=9
    let stopped=0,closest=Infinity,passed=false
    for(let i=0;i<27/stepSize;i++){
      trial.step({cruise:true})
      const light=nextLight(car,traffic.time)
      if(light?.node.z===-84){
        if(!light.green){
          closest=Math.min(closest,light.metres)
          if(car.speed<.01&&car.braking)stopped++
        }else if(light.metres<=0)passed=true
      }
      assert.ok(car.gear>=1,spec.id)
    }
    assert.ok(closest>1&&closest<4,spec.id)
    assert.ok(stopped>4/stepSize&&passed,spec.id)
    assert.ok(car.speed>8&&car.speed<12,spec.id)
    assert.ok(cruise.active)
    assert.equal(trial.elapsed,0)
    assert.equal(car.damage,0)
    trial.reset()
    assert.ok(!cruise.active)
  }
})

test('lifting coasts, steering stays manual and braking or a slide needs a fresh press',()=>{
  const {car,trial,tour,cruise}=drive(CARS[0])
  for(let i=0;i<3/stepSize;i++)trial.step({cruise:true})
  const v=car.speed
  assert.ok(v>4)
  trial.step({cruise:true,steer:1})
  assert.ok(car.stick>0)
  for(let i=0;i<.5/stepSize;i++)trial.step({})
  assert.ok(car.speed<v)
  assert.ok(!cruise.active&&car.throttle<.005&&!car.braking)
  function press(input){return cruise.pedals(input,car,trial.road,tour.traffic,stepSize)}
  const full={cruise:true,throttle:1,steer:-.4}
  assert.equal(press(full),full)
  for(const override of [{brake:.6},{handbrake:1}]){
    const command={cruise:true,...override}
    assert.equal(press(command),command)
    assert.equal(press({cruise:true}).throttle,undefined)
    press({})
    assert.ok(press({cruise:true}).throttle>0)
  }
  car.drifting=true
  press({cruise:true})
  car.drifting=false
  assert.ok(cruise.blocked)
  press({})
  assert.ok(!cruise.blocked)
})

test('the climb on Maple Pass can accelerate past the lower limit of its namesake roundabout',()=>{
  const {car,cruise,traffic}=drive(CARS[0],'maple')
  const road=city.locate(car.x,car.z)
  const hub=circles.find(h=>h.name===road.name)
  assert.equal(road.name,'Maple Pass')
  assert.ok(cruise.pace(car,road,traffic)>12)
  car.reset(hub.x+hub.radius,hub.z,Math.PI)
  const circle=city.locate(car.x,car.z)
  assert.equal(circle.name,road.name)
  assert.equal(cruise.pace(car,circle,traffic),7.5)
})

test('city cruise accounts for vehicle widths, oncoming traffic and stacked roads',()=>{
  const {car,trial,cruise,traffic}=drive(CARS[0],'bay')
  const road=trial.road
  const normal=cruise.pace(car,road,traffic)
  assert.ok(normal>20)
  const truck={x:car.x+11,z:car.z,groundY:road.baseY,spec:CARS.find(c=>c.id==='raptor'),
    yaw:car.yaw,vx:0,vz:0,speed:0}
  traffic.cars.push(truck)
  assert.ok(cruise.pace(car,road,traffic)<3)
  truck.groundY-=9
  assert.equal(cruise.pace(car,road,traffic),normal)
  truck.groundY+=9
  truck.z+=4
  truck.yaw+=Math.PI
  truck.vx=-18
  truck.speed=18
  assert.equal(cruise.pace(car,road,traffic),normal)
  assert.equal(cruise.reason,'Cruise')
})

test('Broadway approaches slow for the painted yield line when the street surface is supplied',()=>{
  const {car,trial,cruise,traffic}=drive(CARS[0],'broadway')
  car.yaw+=Math.PI
  const target=cruise.pace(car,trial.road,traffic)
  assert.ok(target>=6.4&&target<8.5)
})

test('slowing down for a stationary truck leaves an air gap, then the queue moves',()=>{
  const {car,trial,traffic,cruise}=drive(CARS[0],'bay')
  const truck={spec:CARS.find(c=>c.id==='raptor'),x:car.x+75,z:car.z,groundY:trial.road.baseY,
    yaw:car.yaw,vx:0,vz:0,speed:0}
  // The parked vehicle only supplies a target. Neither collisions nor
  // a correction to the player's position can hide a missed stop.
  const sensors={time:0,cars:[truck]}
  const pedal=new CityCruise()
  for(let i=0;i<13/stepSize;i++){
    sensors.time=traffic.time
    const input=pedal.pedals({cruise:true},car,trial.road,sensors,stepSize)
    trial.step({...input,cruise:false})
  }
  assert.ok(!cruise.active)
  const gap=truck.x-car.x-(truck.spec.length+car.spec.length)/2
  assert.ok(gap>1&&gap<4)
  assert.ok(car.speed<.08&&car.gear>0)
  sensors.cars.length=0
  for(let i=0;i<2/stepSize;i++){
    sensors.time=traffic.time
    const input=pedal.pedals({cruise:true},car,trial.road,sensors,stepSize)
    trial.step({...input,cruise:false})
  }
  assert.ok(car.speed>2)
})

test('Cruise can finish a turn past a waiting queue, with the wheels still turned at rest',()=>{
  const {car,cruise,traffic}=drive(CARS.find(c=>c.id==='raptor'))
  const spec=CARS.find(c=>c.id==='sti')
  car.reset(-7.77,-82.88,54*Math.PI/180)
  const road=city.locate(car.x,car.z)
  traffic.cars.push({spec,x:-15.58,z:-86,yaw:-Math.PI/2,groundY:0,vx:0,vz:0,speed:0})
  assert.ok(cruise.pace(car,road,traffic)<.15)
  car.steering=.53
  assert.ok(cruise.pace(car,road,traffic)>2)
  // A stopped car across the far side is still several metres away.
  // Its distance down the original straight can be very small.
  car.reset(-306.38,63.26,132*Math.PI/180)
  car.steering=-.34
  traffic.cars[0].x=-318.58
  traffic.cars[0].z=58
  assert.ok(cruise.pace(car,city.locate(car.x,car.z),traffic)>1.5)
})

test('the front corner needs room to swing out even when the centre would miss',()=>{
  for(const sign of [-1,1])for(const [id,x,z,yaw] of [
    ['r35',1,5,0],['laferrari',3,3.5,Math.PI/2]
  ]){
    const {car,cruise,trial,traffic}=drive(CARS.find(c=>c.id===id),'pier')
    car.steering=sign*car.spec.steeringLock
    const other={spec:CARS.find(c=>c.id==='s13'),x:car.x+sign*x,z:car.z-z,
      yaw,groundY:car.groundY,vx:0,vz:0,speed:0}
    traffic.cars.push(other)
    assert.equal(cruise.pace(car,trial.road,traffic),0)
    other.x+=sign*25
    assert.ok(cruise.pace(car,trial.road,traffic)>3)
  }
})

test('a tight city turn eases off the accelerator without changing the steering',()=>{
  const {car,cruise,trial,traffic}=drive(CARS.find(c=>c.id==='raptor'))
  car.speed=9
  assert.equal(cruise.pace(car,trial.road,traffic),38/3.6)
  car.steering=.32
  const dry=cruise.pace(car,trial.road,traffic)
  car.wetness=1
  const wet=cruise.pace(car,trial.road,traffic)
  assert.ok(wet<dry&&wet>4&&dry<7)
  assert.equal(car.steering,.32)
})

test('a straight through car can inch past a stationary nose only with lateral clearance',()=>{
  const spec=CARS.find(c=>c.id==='s13'),truck=CARS.find(c=>c.id==='raptor')
  for(const layout of [city,gotham])for(const gap of [-.25,.24]){
    const traffic=new CityTraffic(spec,false,'normal',layout.spawn,layout)
    const car=traffic.cars.find(c=>!c.lane.deck&&!c.lane.road&&c.lane.straight)
    const {lane}=car,{sx,sz}=lane
    const s=lane.length+2
    Object.assign(car,{s,path:lane.straight,x:lane.x+sx*s,z:lane.z+sz*s,yaw:lane.yaw,
      ahead:null,crossing:true,speed:0})
    traffic.cars=[car]
    const side=(spec.width+truck.width)/2+gap
    const player={spec:truck,x:car.x+sx*7+sz*side,z:car.z+sz*7-sx*side,
      yaw:lane.yaw+Math.PI,speed:0,groundY:0}
    for(let i=0;i<120*4;i++)traffic.step(stepSize,player)
    if(gap<0)assert.ok(car.s<s+1)
    else assert.ok(car.s>s+7)
  }
})

test('turning traffic waits for a green start but can pass someone parked behind the line',()=>{
  for(const layout of [city,gotham])for(const parked of [true,false]){
    const spec=CARS.find(c=>c.id==='r35')
    const traffic=new CityTraffic(spec,false,'normal',layout.spawn,layout)
    const car=traffic.cars.find(({lane})=>!lane.deck&&lane.bend?.turn*lane.offset<0&&signalised(lane.end.node))
    const {lane}=car,{dx,dz,end}=lane
    traffic.cars=[car]
    Object.assign(car,{s:lane.length-6.4,speed:0,path:lane.bend,decided:true,ahead:null})
    lane.bend.exit.last=null
    end.waiting.clear()
    end.active.clear()
    for(let i=1;i<=28;i++)if(!green(end.node,lane.axis,i-1)&&green(end.node,lane.axis,i)){
      traffic.time=i-.5
      break
    }
    const incoming={spec,yaw:lane.yaw+Math.PI}
    for(let i=0;i<6.5/stepSize;i++){
      const t=parked?0:Math.max(0,i*stepSize-1.6)
      const d=17.75-1.5*t*t
      Object.assign(incoming,{x:end.node.x+dx*d-dz*lane.offset,z:end.node.z+dz*d+dx*lane.offset,
        speed:3*t,vx:-dx*3*t,vz:-dz*3*t})
      traffic.step(stepSize,incoming)
      if(i*stepSize<2||!parked&&d> -9)assert.ok(!car.crossing)
    }
    assert.ok(car.crossing)
  }
})

test('a turn across the player yields before blocking the straight lane in both traffic systems',()=>{
  for(const layout of [city,gotham]){
    const traffic=new CityTraffic(CARS[0],false,'normal',layout.spawn,layout)
    const car=traffic.cars.find(c=>!c.lane.deck&&c.lane.bend&&c.lane.bend.turn*c.lane.offset<0)
    const {lane}=car,{dx,dz,end}=lane
    traffic.cars=[car]
    car.s=lane.length-6.25
    car.speed=0
    car.path=lane.bend
    car.decided=true
    car.ahead=null
    lane.bend.exit.last=null
    end.waiting.clear()
    end.active.clear()
    const incoming={spec:CARS[0],yaw:lane.yaw+Math.PI,speed:10,vx:-10*dx,vz:-10*dz}
    for(let i=0;i<28;i++)if(green(end.node,lane.axis,i)&&green(end.node,lane.axis,i+8)){
      traffic.time=i
      break
    }
    for(let i=0;i<4.4/stepSize;i++){
      const d=28-10*i*stepSize
      incoming.x=end.node.x+dx*d-dz*lane.offset
      incoming.z=end.node.z+dz*d+dx*lane.offset
      traffic.step(stepSize,incoming)
      if(d> -9)assert.ok(!car.crossing)
    }
    for(let i=0;i<1.55/stepSize;i++)traffic.step(stepSize)
    assert.ok(car.crossing)
  }
})
