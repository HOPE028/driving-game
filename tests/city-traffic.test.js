import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {city} from '../city-layout.js'
import {gotham} from '../gotham-layout.js'
import {CityTraffic,green,signalised} from '../city-traffic.js'
import {contactOverlap} from '../vehicle-contact.js'
import {stepSize} from '../session.js'

const fleet=['sti','s13','r35'].map(id=>CARS.find(spec=>spec.id===id))

test('T and four-way junctions alternate with clearance time, corners flow freely',()=>{
  for(const node of city.nodes){
    const exits=city.roads.filter(({a,b})=>a===node||b===node).length
    assert.equal(signalised(node),exits>=3)
    const phases=new Set()
    for(let time=0;time<28;time+=.25){
      const x=green(node,'x',time),z=green(node,'z',time)
      if(exits===2)assert.ok(x&&z)
      else assert.ok(!x||!z)
      phases.add(x?'x':z?'z':'clear')
    }
    if(exits>=3)assert.deepEqual(phases,new Set(['x','z','clear']))
  }
})

test('street and district drivers share their motion fields before the first tick',()=>{
  const traffic=new CityTraffic(fleet,true,'normal')
  const grid=traffic.cars.find(c=>!c.lane.pack)
  const district=traffic.cars.find(c=>c.lane.pack)
  assert.ok(grid&&district)
  const fields=Object.keys(grid)
  // Keep one field order even before the district queues first assign
  // their neighbours. A change of road should not reshape every driver.
  const drivers=[grid,district]
  const start=drivers.map(c=>[c.x,c.z,c.yaw,c.wheelAngle])
  for(const car of drivers)assert.deepEqual(Object.keys(car),fields)
  traffic.step(stepSize)
  for(const [i,car] of drivers.entries()){
    assert.deepEqual(Object.keys(car),fields)
    assert.deepEqual([car.prevX,car.prevZ,car.prevYaw,car.prevWheelAngle],start[i])
    assert.ok(Number.isFinite(car.speed)&&Number.isFinite(car.steering))
  }
})

test('street traffic follows the displayed heading through turns and changes of grade',()=>{
  for(const layout of [city,gotham]){
    const traffic=new CityTraffic(fleet,true,'normal',layout.spawn,layout)
    let straight=false,turn=false,bridge=false
    for(let i=0;i<480;i++){
      traffic.step(i%2?stepSize:1/30)
      for(const car of traffic.cars){
        // The roundabout routes track angular velocity across whole turns.
        if(car.lane.pack)continue
        assert.equal(car.vx,-Math.sin(car.yaw)*car.speed)
        assert.equal(car.vz,-Math.cos(car.yaw)*car.speed)
        if(car.lane.deck)bridge=true
        else if(car.yawRate)turn=true
        else straight=true
      }
      if(straight&&turn&&(!layout.highway||bridge))break
    }
    assert.ok(straight&&turn,layout.id)
    assert.equal(bridge,!!layout.highway)
  }
})

test('a car on Crosstown does not stop traffic on Seventh Avenue underneath',()=>{
  const {centre}=gotham.river
  function follow(level){
    const traffic=new CityTraffic(CARS[0],true,'normal',gotham.spawn,gotham)
    const lane=traffic.lanes.find(l=>l.x===2&&l.dz<0&&l.z>centre&&l.z-l.length<centre)
    const car=traffic.cars[0]
    traffic.unlink(car)
    traffic.enter(car,lane)
    traffic.cars=[car]
    const player={x:2,z:centre-2,yaw:Math.PI/2,spec:CARS[0],speed:0,groundY:gotham.locate(2,centre-2,level).baseY}
    Object.assign(car,{x:2,z:player.z+15,s:lane.z-player.z-15,yaw:0,groundY:0,speed:8,ahead:null})
    for(let i=0;i<3/stepSize;i++)traffic.step(stepSize,player)
    return car.z-player.z
  }
  assert.ok(follow(4)<-3)
  assert.ok(follow(0)>4)
})

test('traffic passes the spawn on the left, stops for a parked player and accelerates when clear',()=>{
  const traffic=new CityTraffic(CARS[0])
  const player={...city.spawn,x:-6,spec:CARS[0]}
  const following=traffic.cars.find(c=>c.x===player.x&&c.z>0&&c.z<50)
  const approaching=traffic.cars.find(c=>c.x===2&&c.z<0&&c.z> -60)
  assert.ok(following.vz<0&&approaching.vz>0)
  for(let tick=0;tick<7/stepSize;tick++){
    traffic.step(stepSize,player)
    assert.equal(contactOverlap(player,following),null)
  }
  assert.ok(approaching.z>player.z)
  assert.ok(following.braking&&following.speed<.01)
  assert.ok(following.z>CARS[0].length&&following.z<CARS[0].length+3)
  player.x=-2
  for(let tick=0;tick<2/stepSize;tick++)traffic.step(stepSize,player)
  assert.ok(following.speed>2)
  const {lane,wheelAngle,speed}=following
  lane.end.active.add(following)
  traffic.dislodge(following)
  assert.equal(following.speed,speed)
  assert.equal(following.wheelAngle,wheelAngle)
  assert.equal(following.lane,null)
  assert.ok(!lane.end.active.has(following))
  assert.ok(!traffic.cars.some(c=>c.ahead===following))
  assert.ok(traffic.loose.has(following))
  following.speed=0
  traffic.time+=13
  traffic.recycle(following,player)
  assert.ok(following.loose,'wrecks stay visible nearby')
  for(let i=0;i<16&&following.loose;i++)traffic.recycle(following,{x:1400,z:-1400})
  assert.ok(following.lane&&!following.loose&&!traffic.loose.has(following))
})

test('mixed traffic queues at red bars, clears on green and turns without overlap or jumps',()=>{
  const traffic=new CityTraffic(fleet),{cars}=traffic
  const waiting=new Set(),turns=new Set()
  let released=0,queued=0
  assert.deepEqual(new Set(cars.map(c=>c.spec)),new Set(fleet))
  const crossing=new Set()
  for(let tick=0;tick<36/stepSize;tick++){
    traffic.step(stepSize)
    for(const car of cars){
      const {lane,path}=car
      const go=green(lane.end.node,lane.axis,traffic.time)
      if(!car.crossing){
        crossing.delete(car)
        if(!go&&car.braking&&car.speed<.01){
          const node=lane.end.node
          const bumper=Math.abs((node.x-car.x)*lane.dx+(node.z-car.z)*lane.dz)-car.spec.length/2
          assert.ok(bumper>=13)
          if(bumper<13.5)waiting.add(car)
          else if(car.ahead?.speed<.01)queued++
        }
      }else if(!crossing.has(car)){
        crossing.add(car)
        assert.ok(go,'no new entries on red')
        if(waiting.delete(car))released++
        turns.add(path.turn)
      }
      assert.ok(Math.abs(car.yaw-car.prevYaw)<stepSize)
      assert.ok((car.x-car.prevX)**2+(car.z-car.prevZ)**2<=(14.01*stepSize)**2)
    }
    if(tick%24)continue
    const ordered=cars.slice().sort((a,b)=>a.x-b.x)
    for(let i=0;i<ordered.length;i++){
      const a=ordered[i]
      assert.equal(city.wallContact(a),null)
      for(let j=i+1;j<ordered.length&&ordered[j].x-a.x<7;j++){
        assert.equal(contactOverlap(a,ordered[j]),null)
      }
    }
  }
  assert.ok(queued>0&&released>0)
  assert.deepEqual(turns,new Set([-1,0,1]))
})

test('coastal traffic keeps left, rotates wheels and clears the bridge and both circles',()=>{
  const traffic=new CityTraffic(fleet,true)
  traffic.cars=traffic.coast
  const bridge=new Set(),turning=new Set()
  for(let i=0;i<60*30;i++){
    traffic.step(1/30)
    for(const [j,car] of traffic.cars.entries()){
      const spin=car.wheelAngle-car.prevWheelAngle
      assert.ok(Math.abs(spin+car.speed/30/car.spec.wheelRadius)<1e-8)
      if(car.z< -1418&&car.x>300&&car.x<1200){
        bridge.add(Math.sign(car.vx))
        assert.ok(car.vx*(car.z+1420)<0)
        assert.ok(car.groundY>23&&Math.abs(car.groundY-city.heightNear(car.x,car.z))<.01)
      }
      if(Math.abs(car.steering)>.05)turning.add(car.direction)
      if(i%6)continue
      assert.equal(city.wallContact(car),null)
      for(let k=0;k<j;k++)assert.equal(contactOverlap(car,traffic.cars[k]),null)
    }
  }
  assert.equal(bridge.size,2)
  assert.equal(turning.size,2)
})
