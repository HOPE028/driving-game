import assert from 'node:assert/strict'
import {test} from 'node:test'
import {CARS} from '../cars.js'
import {city} from '../city-layout.js'
import {circles,decks,routeHeight} from '../city-routes.js'
import {CityTraffic,green} from '../city-traffic.js'
import {contactOverlap} from '../vehicle-contact.js'

const fleet=['sti','s13','r35','raptor','gt3rs','countach','aventador','laferrari'].map(id=>CARS.find(c=>c.id===id))
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)

test('all ramps, bypasses and mountain roads connect in both directions on the left',()=>{
  const {districts}=new CityTraffic(fleet,true,'quiet')
  assert.equal(districts.length,decks.length*2)
  for(const {name} of decks){
    const pair=districts.filter(l=>l.road.name===name)
    assert.deepEqual(pair.map(l=>l.road.sign),[1,-1])
    for(const lane of pair){
      assert.ok(lane.last)
      const {road,length}=lane
      const point=road.sample(length*.5)
      assert.ok(Math.abs(city.locate(point.x,point.z).lateral+road.sign*2)<.025)
      if(!lane.choices){
        assert.ok(lane.straight||lane.bend)
        continue
      }
      assert.equal(lane.choices.length,road.to.h.mouths.length)
      for(const arc of lane.choices){
        assert.ok(distance(arc.sample(0),road.sample(length))<1e-6)
        assert.ok(distance(arc.sample(arc.length),arc.exit.road.sample(0))<1e-6)
        for(let s=0;s<arc.length;s+=1.5){
          const q=arc.sample(s)
          assert.equal(city.wallContact({...q,spec:fleet[3]}),null)
          assert.ok(Math.abs(routeHeight(q.x,q.z)-q.y)<.001)
          if(road.to.h.inner===0)assert.ok(distance(q,road.to.h)>40)
        }
      }
    }
  }
})

test('rush-hour drivers travel between town and the districts, yield at circles and merge without stacking',()=>{
  const traffic=new CityTraffic(fleet,true,'rush')
  const entered=new Set(),departed=new Set(),shared=new Set(),merging=new Set()
  const previous=new Map(),waiting=new Map()
  const dt=1/20
  for(let tick=0;tick<95/dt;tick++){
    traffic.step(dt)
    const check=tick%5===0
    const list=[]
    for(const car of traffic.cars){
      const {lane}=car
      const prior=previous.get(car)
      if(prior&&prior!==lane){
        if(!prior.road&&lane.road)departed.add(lane.road.name)
        if(prior.road&&!lane.road)entered.add(prior.road.name)
      }
      previous.set(car,lane)
      if(!lane.road)continue
      if(!lane.pack&&car.crossing&&!car.wasInside)
        assert.ok(green(lane.end.node,lane.axis,traffic.time))
      car.wasInside=!lane.pack&&car.crossing
      if(car.crossing&&lane.pack&&lane.end.active.size>=2)shared.add(lane.end.node)
      assert.ok(Math.abs(car.yawRate)<1.1)
      assert.ok(Math.hypot(car.x-car.prevX,car.z-car.prevZ)<car.speed*dt+.05)
      if(car.change&&car.merge<310)merging.add(car)
      if(car.side&&car.merge<100&&car.speed<.2){
        const since=waiting.get(car)??traffic.time
        assert.ok(traffic.time-since<15,'stalled merge on '+lane.road.name)
        waiting.set(car,since)
      }else waiting.delete(car)
      if(check)list.push(car)
    }
    list.sort((a,b)=>a.x-b.x)
    for(let j=0;j<list.length;j++){
      const a=list[j]
      assert.equal(city.wallContact(a),null)
      for(let k=j+1;k<list.length&&list[k].x-a.x<7;k++){
        if(Math.abs(list[k].z-a.z)<7)assert.equal(contactOverlap(a,list[k]),null)
      }
    }
  }
  const ramps=new Set(decks.filter(d=>!d.start.h).map(d=>d.name))
  assert.deepEqual(entered,ramps)
  assert.deepEqual(departed,ramps)
  assert.equal(shared.size,circles.length)
  assert.ok(merging.size>20)
})

test('an impact vacates the reserved roundabout space immediately and a new trip is independent',()=>{
  const traffic=new CityTraffic(fleet,true)
  let car
  for(let i=0;i<300&&!car;i++){
    traffic.step(1/30)
    car=traffic.cars.find(c=>c.lane.pack&&c.crossing&&c.s>c.lane.length)
  }
  assert.ok(car)
  const {lane}=car
  const fresh=new CityTraffic(fleet,true)
  const same=fresh.districts.find(l=>l.road===lane.road)
  assert.ok(lane.end.active.has(car))
  assert.equal(same.end.active.size,0)
  traffic.dislodge(car)
  assert.ok(!lane.end.active.has(car))
  assert.equal(car.lane,null)
  assert.ok(traffic.loose.has(car))
})
