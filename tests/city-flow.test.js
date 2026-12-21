import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {city} from '../city-layout.js'
import {gotham} from '../gotham-layout.js'
import {CityTraffic,signalPhase} from '../city-traffic.js'
import {CityTour} from '../city-tour.js'
import {CityProps} from '../city-props.js'
import {contactOverlap} from '../vehicle-contact.js'
import {nextLight,yieldAhead} from '../city-hud.js'
import {districtFor} from '../city-starts.js'
import {decks} from '../city-routes.js'

const fleet=['sti','s13','r35','raptor','gt3rs','countach','aventador','laferrari'].map(id=>CARS.find(c=>c.id===id))

test('a steady 38 km/h keeps a wave of greens along Hikari-dori in either direction',()=>{
  const road=city.nodes.filter(n=>n.x===0)
  for(const stops of [road,road.slice().reverse()]){
    const start=stops[0],t=signalPhase(start,'z',6)==='green'?6:20
    for(const node of stops){
      const time=t+Math.abs(node.z-start.z)*3.6/38
      assert.equal(signalPhase(node,'z',time),'green')
      assert.equal(signalPhase(node,'x',time),'red')
    }
  }
})

test('a stopped player sees seconds until green and moving drivers see the stop line',()=>{
  const car={...city.spawn,z:-61,speed:0,spec:fleet[0]}
  for(const t of [12,15.7,23.6,27.98,40]){
    const light=nextLight(car,t)
    assert.equal(light.wait,Math.ceil(28-t%28))
    assert.ok(!light.green&&light.distance>4)
    assert.equal(nextLight({...car,speed:5},t).wait,0)
    assert.equal(nextLight({...car,z:0},t).wait,0)
    assert.ok(nextLight(car,t+light.wait).green)
    assert.ok(!nextLight(car,t+light.wait-1).green)
  }
})

test('a driver can avoid a backed-up road before indicating and stays put when both exits are full',()=>{
  for(const blocked of [false,true]){
    const traffic=new CityTraffic(fleet)
    const car=traffic.cars.find(c=>c.lane.bend&&c.lane.straight&&c.lane.offset===2)
    const {lane}=car
    traffic.cars=[car]
    car.s=lane.length-37
    car.path=lane.straight
    car.ahead=null
    lane.straight.exit.last={s:14,speed:0,spec:fleet[0]}
    lane.bend.exit.last=blocked?{s:12,speed:0,spec:fleet[1]}:null
    traffic.step(1/120)
    assert.equal(car.path,blocked?lane.straight:lane.bend)
    assert.equal(car.signal,0)
    car.s=lane.length-29
    lane.straight.exit.last=null
    traffic.step(1/120)
    assert.equal(car.signal,blocked?0:lane.bend.turn)
  }
})

test('only inbound approaches to a circle announce the yield teeth, from both sides of a deck',()=>{
  const spec=fleet[0]
  for(const deck of decks)for(const start of [true,false]){
    const node=start?deck.start:deck.end
    const point=start?deck.line[6]:deck.line.at(-7)
    const sign=start?-1:1
    const x=point.x-sign*2*point.nx,z=point.z-sign*2*point.nz
    const yaw=Math.atan2(-sign*point.nz,sign*point.nx)
    const next=yieldAhead({x,z,yaw,spec})
    assert.equal(!!next,!!node.h,deck.name)
    if(next){
      assert.equal(next.node,node)
      assert.ok(next.yield)
      const metres=(start?point.s:deck.length-point.s)-1.45-spec.length/2
      assert.ok(Math.abs(next.distance-metres)<.6)
    }
    const away=yieldAhead({x,z,yaw:yaw+Math.PI,spec})
    assert.notEqual(away?.node,node)
  }
  assert.equal(yieldAhead({...city.spawn,spec}),null)
})

test('Broadway gives the driver room before cross traffic and marks the actual inbound line',()=>{
  const spec=fleet[3]
  const {layout,spawn}=districtFor('broadway')
  const ahead=yieldAhead({...spawn,spec},layout)
  assert.ok(ahead.yield&&ahead.distance>=44)
  assert.equal(ahead.node,layout.broadway[6])
  const back=yieldAhead({...spawn,spec,yaw:spawn.yaw+Math.PI},layout)
  assert.ok(back.distance>0&&back.distance<6)
  assert.equal(back.node,layout.broadway[5])
  assert.equal(yieldAhead({...spawn,spec,yaw:Math.PI/2},layout),null)
})

test('traffic levels scale the population, keep a clear start and reset deterministically',()=>{
  let previous=-1
  for(const traffic of ['empty','quiet','normal','rush']){
    const spawn={x:491,z:-1426,yaw:-Math.PI/2}
    const tour=new CityTour(fleet,null,{traffic,spawn})
    tour.reset()
    const {cars}=tour.traffic
    assert.ok(cars.length>previous)
    previous=cars.length
    if(traffic==='empty')assert.equal(cars.length,0)
    else{
      if(traffic==='normal')assert.ok(cars.length>600)
      if(traffic==='rush')assert.ok(cars.length>1000)
      assert.ok(cars.every(c=>Math.hypot(c.x-spawn.x,c.z-spawn.z)>15))
      assert.ok(cars.filter(c=>c.spec.id==='sti').length>cars.filter(c=>c.spec.id==='countach').length*4)
    }
    const frame=c=>[c.spec.id,c.x,c.z,c.yaw]
    const start=cars.map(frame)
    tour.traffic.step(1/30)
    tour.reset()
    assert.deepEqual(tour.traffic.cars.map(frame),start)
  }
})

test('both cities mix models at launch and still favour ordinary cars on local streets',()=>{
  for(const layout of [city,gotham]){
    const {cars}=new CityTraffic(fleet,true,'rush',layout.spawn,layout)
    assert.deepEqual(new Set(cars.map(c=>c.spec)),new Set(fleet))
    let close=0,repeated=0
    const streets=[],expressways=[]
    for(const car of cars){
      const {lane,s,spec}=car
      const road=lane.road?.limit>20||lane.deck?expressways:streets
      road.push(spec)
      for(let n=lane.adjacent?.last;n;n=n.ahead){
        if(Math.abs(s-n.s)>62)continue
        close++
        if(n.spec===spec)repeated++
      }
    }
    assert.ok(close>100&&repeated/close<.13)
    const share=road=>road.filter(c=>fleet.indexOf(c)<4).length/road.length
    assert.ok(share(streets)>.73)
    assert.ok(share(streets)>share(expressways))
    // A slower pickup uses the outer lane, but the spawn station and
    // route of each car stay fixed when only one model loads.
    const spawn=spec=>new CityTraffic(spec,true,'normal',layout.spawn,layout).cars
      .map(c=>[c.lane.x,c.lane.z,c.s,c.path.turn,c.cruise])
    assert.deepEqual(spawn(fleet[0]),spawn(fleet[3]))
  }
})

test('drivers take the adjacent lane early around a parked car without snapping sideways or losing their queue',()=>{
  const traffic=new CityTraffic(fleet,false,'quiet')
  const car=traffic.cars.find(c=>c.s>25&&c.lane.length-c.s>75&&!c.lane.adjacent.last)
  const {lane}=car
  const parked={x:car.x+lane.dx*56,z:car.z+lane.dz*56,spec:fleet[0],speed:0,yaw:car.yaw}
  const dt=1/120
  let blinking=false
  for(let i=0;i<600;i++){
    traffic.step(dt,parked)
    assert.equal(contactOverlap(car,parked),null)
    assert.ok(Math.hypot(car.x-car.prevX,car.z-car.prevZ)<15*dt)
    assert.ok(Math.abs(car.yaw-car.prevYaw)<.9*dt)
    if(car.change){
      blinking=true
      assert.equal(car.signal,Math.sign(lane.adjacent.offset-lane.offset))
    }
  }
  assert.ok(blinking)
  assert.equal(car.lane,lane.adjacent)
  assert.equal(car.change,null)
  assert.ok(!traffic.changing.has(car))
  assert.notEqual(lane.last,car)
})

test('traffic uses both sides of the divided lanes and merges before the roundabouts',()=>{
  const traffic=new CityTraffic(fleet,true,'rush')
  traffic.cars=traffic.coast
  const lanes=new Set()
  let merges=0
  for(let i=0;i<30*58;i++){
    traffic.step(1/30)
    for(const car of traffic.cars){
      if(car.x>310&&car.x<1200&&car.z< -1400&&!car.change)lanes.add(Math.round(car.z+1420))
      if(car.merge<0)assert.ok(!car.change&&!car.side)
      if(car.change&&car.change.sign<0)merges++
      if(i%10)continue
      assert.equal(city.wallContact(car),null)
      for(const other of traffic.coast){
        if(other.index<=car.index||Math.abs(other.x-car.x)>7||Math.abs(other.z-car.z)>7)continue
        assert.equal(contactOverlap(car,other),null)
      }
    }
  }
  assert.ok(merges>0)
  assert.deepEqual(lanes,new Set([-6,-2,2,6]))
})

test('both the HUD and physical light pass through amber with time for a safe stop',()=>{
  const player={...city.spawn,spec:fleet[0]}
  const phases=new Map()
  for(let t=0;t<28;t++){
    const light=nextLight(player,t)
    const phase=signalPhase(light.node,'z',t)
    assert.equal(light.amber,phase==='amber')
    assert.equal(light.green,phase!=='red')
    if(phase==='amber')assert.equal(signalPhase(light.node,'x',t),'red')
    phases.set(phase,(phases.get(phase)??0)+1)
  }
  assert.deepEqual(Object.fromEntries(phases),{red:16,green:10,amber:2})
})

// Start the returning driver just ahead, at the end of a pass on the
// straight. The two cars' centres have crossed, but the bodies haven't.
function hoshinoPass(behind=.3,speed=22.2,height=0,s=885){
  const spec=fleet[1],traffic=new CityTraffic(spec,true,'normal')
  const car=traffic.cars.find(c=>c.lane.road?.name==='Hoshino Bridge'&&c.yaw<0)
  const {lane}=car
  const p=lane.road.sample(s,1),q=lane.road.sample(s-behind)
  Object.assign(car,p,{s,side:1,slow:false,pace:1.032,speed:25.8,limit:25.8,groundY:p.y,
    entry:s,merge:lane.length-s})
  const player={...q,groundY:q.y+height,spec,speed}
  traffic.cars=[car]
  return {car,player,traffic}
}

test('a driver passing on Hoshino leaves a following interval before coming back across',()=>{
  const {car,player,traffic}=hoshinoPass()
  let gap,s=car.s-.3
  for(let i=0;i<120*10;i++){
    traffic.step(1/120,player)
    s+=player.speed/120
    const p=car.lane.road.sample(s)
    Object.assign(player,p,{groundY:p.y,speed:22.2})
    if(car.change&&gap==null)gap=car.s-s
    assert.equal(contactOverlap(car,player),null)
  }
  assert.ok(gap>22&&gap<30,'following distance '+gap)
  assert.equal(car.side,0)
  assert.ok(!car.change)
})

test('a faster car closing from behind delays a merge, a lower road does not',()=>{
  for(const [speed,height,clear] of [[34,0,false],[22,0,true],[34,-12,true]]){
    const {car,player,traffic}=hoshinoPass(39,speed,height)
    traffic.step(1/120,player)
    assert.equal(!!car.change,clear)
  }
})

test('the blind spot follows both bends on Hoshino Bridge',()=>{
  for(const s of [180,380,480,980]){
    const {car,player,traffic}=hoshinoPass(45,39,0,s)
    traffic.step(1/120,player)
    assert.ok(!car.change)
    traffic.step(1/120)
    assert.equal(car.change?.sign,-1)
  }
})

test('expressway traffic goes around a stopped driver, keeping space for the merge',()=>{
  const parked={x:700,z:-1426,yaw:-Math.PI/2,speed:0,spec:fleet[2]}
  const traffic=new CityTraffic(fleet,true,'normal',parked)
  traffic.cars=traffic.coast
  const passing=new Set()
  let completed=false
  for(let i=0;i<30*32;i++){
    traffic.step(1/30,parked)
    for(const car of traffic.coast){
      if(car.x<614||car.x>790||Math.abs(car.z+1420)>10)continue
      if(car.detour>0)passing.add(car)
      if(car.x>705&&passing.has(car))completed=true
      assert.equal(contactOverlap(car,parked),null)
      for(const other of traffic.coast)if(other!==car&&Math.abs(other.x-car.x)<7){
        assert.equal(contactOverlap(other,car),null)
      }
    }
  }
  assert.ok(completed)
})

test('a wall can hide traffic, a narrow post, low roof or a corner cannot',()=>{
  const props=new CityProps()
  const eye={x:-30,y:2,z:0},target={x:30,y:1,z:0}
  props.addBox(-12,0,5,16,.8)
  props.addBox(-6,0,3,.8,9)
  props.addBox(10,5,8,10,9)
  assert.ok(!props.hidesCar(eye,target,60))
  props.addBox(2,0,11,15,10)
  assert.ok(props.hidesCar(eye,target,60))
  assert.ok(!props.hidesCar({...eye,y:34},target,69))
})
