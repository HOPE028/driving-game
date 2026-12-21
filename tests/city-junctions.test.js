import assert from 'node:assert/strict'
import {test} from 'node:test'
import {CARS} from '../cars.js'
import {city} from '../city-layout.js'
import {circles,decks,routeHeight} from '../city-routes.js'
import {CityTraffic,green} from '../city-traffic.js'
import {circlePace,circleRoom,orderDistrictTraffic} from '../city-junctions.js'
import {contactOverlap} from '../vehicle-contact.js'

const fleet=['sti','s13','r35','raptor','gt3rs','countach','aventador','laferrari'].map(id=>CARS.find(c=>c.id===id))
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)

test('Bay Expressway yields to a player coming round Kōyō even before they reach the sight line',()=>{
  const {districts}=new CityTraffic(fleet,true,'quiet')
  const lane=districts.find(l=>l.road.name==='Bay Expressway'&&l.end.node.name==='Kōyō Circle')
  const path=lane.choices.find(p=>p.exit.road.name==='North Ramp')
  path.exit.last=null
  const car={lane,path,spec:fleet[0]}
  const stop=car.spec.length/2+1.4
  const player={x:-21,z:-935.2,vx:6.05,vz:-3.59,speed:7,groundY:3}
  const room=p=>circleRoom(car,stop,p)
  assert.equal(room(),Infinity)
  assert.equal(room(player),0)
  assert.equal(room({...player,groundY:14}),Infinity)
  assert.equal(room({...player,x:0,z:-900}),Infinity)
  assert.equal(room({...player,vx:-6.05,vz:3.59}),Infinity)
  const upstream={x:-36,z:-919,vx:3.3,vz:-6.15,speed:7}
  assert.equal(room(upstream),Infinity)
  assert.equal(room({...upstream,vx:6.6,vz:-12.3,speed:14}),0)
  // Now follow the player rather than crossing the same stretch twice.
  car.crossing=true
  const lead=path.sample(55)
  const follow={...lead,speed:6,vx:-6*Math.sin(lead.yaw),vz:-6*Math.cos(lead.yaw)}
  assert.ok(Math.abs(circleRoom(car,-40,follow)-7)<.08)
  assert.equal(circleRoom(car,-61,follow),Infinity)
})

test('a player waiting at Minato gets one gap without stopping the ring or weakening the yield rule',()=>{
  const {districts}=new CityTraffic(fleet,true,'quiet')
  const arm=districts.find(l=>l.pack&&l.road.name==='East Ramp')
  const lane=districts.find(l=>l.end===arm.end&&l.road.name==='Harbour Road')
  const player={...arm.road.sample(arm.length-5),speed:0,spec:fleet[0]}
  const through=lane.choices.find(p=>p.exit.road.name==='Bay Expressway')
  const other={lane,path:through,limit:7,crossing:true,spec:fleet[1]}
  const line=arm.choices[0].station-player.spec.length/2-1.4
  const remaining=through.station-line+30
  const wait=seconds=>{
    for(let i=0;i<seconds*30;i++)orderDistrictTraffic(districts,[],1/30,player)
    return circlePace(other,remaining)
  }
  const yaw=player.yaw
  player.yaw+=Math.PI
  assert.equal(wait(7),7)
  player.yaw=yaw
  assert.equal(wait(5),7)
  const slower=wait(1)
  assert.ok(slower<7&&slower>3)
  const exiting=lane.choices.find(p=>p.exit.road.name==='East Ramp')
  assert.equal(circlePace({...other,path:exiting},remaining),7)
  // A car already at the merge still has full priority.
  other.s=lane.length-through.station+line
  arm.end.active.add(other)
  const incoming={lane:arm,path:arm.choices[1],spec:player.spec}
  assert.equal(circleRoom(incoming,player.spec.length/2+1.4),0)
  assert.equal(wait(5),7)
  assert.equal(wait(6),7)
  player.speed=2
  assert.equal(wait(.1),7)
  assert.ok(!arm.waiter)
})

test('a blocked exit or dislodged lead car never holds a roundabout open',()=>{
  const traffic=new CityTraffic(fleet,true,'quiet')
  const lane=traffic.districts.find(l=>l.pack&&l.road.name==='West Ramp')
  const first=lane.last
  first.s=lane.length-first.spec.length/2-1.4
  first.speed=0
  const wait=()=>{
    for(let i=0;i<180;i++)orderDistrictTraffic(traffic.districts,[first],1/30)
    return lane.end.waiting.has(lane)
  }
  first.path.exit.last={s:2,speed:0}
  assert.equal(wait(),false)
  first.path.exit.last=null
  assert.equal(wait(),true)
  traffic.dislodge(first)
  assert.ok(!lane.end.waiting.has(lane)&&!lane.waiter)
})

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
