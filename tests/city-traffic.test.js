import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {city} from '../city-layout.js'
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

test('traffic passes the spawn on the left, stops for a parked player and recovers after impact',()=>{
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
  traffic.stop(following)
  const stopped=following.z
  for(let tick=0;tick<1/stepSize;tick++)traffic.step(stepSize,player)
  assert.equal(following.z,stopped)
  assert.equal(Math.abs(following.vz),0)
  for(let tick=0;tick<2/stepSize;tick++)traffic.step(stepSize,player)
  assert.ok(following.z<stopped)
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
