import test from 'node:test'
import assert from 'node:assert/strict'
import {county} from '../gotham-county.js'
import {CountyTraffic} from '../gotham-traffic.js'
import {contactOverlap} from '../vehicle-contact.js'
import {Vehicle} from '../physics.js'
import {TimeTrial} from '../session.js'
import {CARS} from '../cars.js'
import {CityTour} from '../city-tour.js'
import {nextLight} from '../city-signals.js'
import {cityDriver} from './city-driver.js'

const vehicle={width:2.07,length:5.1,wheelRadius:.35,steeringLock:.54,wheelbase:2.85,height:1.61}
function traffic(spawn,amount='normal'){
  return new CountyTraffic([vehicle],amount,spawn,county)
}

test('Gotham fills each pool and keeps a clear lane even on the long bridges',()=>{
  for(const {spawn} of county.starts){
    for(const [level,count] of [['empty',0],['quiet',48],['normal',96],['rush',156]]){
      const fleet=traffic(spawn,level).cars
      assert.equal(fleet.length,count)
      let near=0
      for(const car of fleet){
        const dx=car.x-spawn.x,dz=car.z-spawn.z
        if(Math.hypot(dx,dz)<46){
          near++
          assert.ok(Math.abs(dx*Math.cos(spawn.yaw)-dz*Math.sin(spawn.yaw))>=3.45)
          assert.ok(-dx*Math.sin(spawn.yaw)-dz*Math.cos(spawn.yaw)>=19)
        }
        assert.ok(!county.wallContact(car))
      }
      if(count<=48)assert.equal(near,0)
      if(count===156)assert.ok(near>0)
    }
  }
})

test('drivers approaching Trigate from behind leave enough time for the opening merge',()=>{
  const {spawn}=county
  for(const traffic of ['normal','rush']){
    const spec=CARS.find(c=>c.id==='r35')
    const tour=new CityTour([spec],null,{layout:county,traffic,spawn})
    const trial=new TimeTrial(new Vehicle(spec),{...county,spawn,tour})
    const drive=cityDriver(trial.track,nextLight)
    for(let i=0;i<1200;i++)trial.step(drive(trial))
    assert.equal(tour.traffic.loose.size,0)
    assert.ok(trial.distance>120)
  }
})

test('theatre crowds stay in the district as remote cars recycle outside the camera range',()=>{
  const {spawn}=county.starts.find(s=>s.id==='county-neon')
  const player={...spawn,groundY:spawn.y??0,spec:vehicle,speed:0,vx:0,vz:0}
  const sim=traffic(spawn,'rush')
  const range=c=>Math.hypot(c.x-player.x,c.z-player.z)
  const local=()=>sim.cars.filter(c=>range(c)<200).length
  const previous=sim.cars.map(c=>c.x)
  assert.ok(local()>25)
  let recycled=0
  for(let t=0;t<600;t++){
    sim.step(.1,player)
    for(const car of sim.cars){
      if(Math.abs(previous[car.index]-car.x)>5){
        assert.ok(range(car)>325)
        recycled++
      }
      previous[car.index]=car.x
    }
  }
  assert.ok(recycled>0&&local()>=10)
})

test('every slip has a clear onward traffic path in the correct direction',()=>{
  const sim=traffic(county.spawn,'quiet')
  for(const road of county.network.ramps){
    const path=sim.plan({road,direction:1,s:0,side:0})
    assert.ok(path,road.name)
    const {to}=road
    if(to.road.level){
      assert.equal(path.road,to.road)
      assert.equal(path.direction,to.heading)
      assert.equal(path.side,10.6*to.heading)
      assert.equal(path.signal,1)
    }else assert.ok(to.node.arms.some(a=>a.road===path.road))
    for(const p of path.points){
      const yaw=Math.atan2(-p.nz,p.nx)
      assert.ok(!county.wallContact({...p,yaw,spec:vehicle}),road.name)
      const hit=county.locate(p.x,p.z,p.level)
      assert.ok(!hit.water&&Math.abs(hit.baseY-p.y)<.1,road.name)
    }
  }
})

test('approaching traffic can take each tight loop from the right lane at a controlled speed',()=>{
  const sim=traffic(county.spawn,'quiet')
  sim.random=()=>0
  const loops=county.network.ramps.filter(r=>r.form==='loop')
  assert.ok(loops.length>0)
  for(const ramp of loops){
    const {road,heading,p}=ramp.from
    const path=sim.plan({road,s:p.s-heading*72,direction:heading,side:10.6*heading})
    assert.ok(path?.road===ramp,ramp.name)
    assert.equal(path.signal,-1)
    assert.ok(path.limit>5&&path.limit<15,ramp.name)
  }
})

test('moving traffic steers through a turn and a merge without a position jump',()=>{
  const {spawn}=county.starts.find(s=>s.id==='aparo-south')
  const sim=traffic(spawn,'rush')
  const player={...spawn,groundY:spawn.y,spec:vehicle,speed:0,vx:0,vz:0}
  let merged=0,turned=0
  const dt=.1
  for(let tick=0;tick<420;tick++){
    const before=sim.cars.map(c=>c.road)
    sim.step(dt,player)
    for(const [i,car] of sim.cars.entries()){
      const prev=before[i]
      const travel=Math.hypot(car.x-car.prevX,car.z-car.prevZ)
      if(!travel)continue // recycling resets the interpolation pose
      if(prev!==car.road){
        if(prev.kind==='ramp')merged++
        if(!prev.level&&!car.road.level)turned++
      }
      assert.ok(travel<4&&Math.abs(car.groundY-car.prevGroundY)<1)
      if(tick%5)continue
      for(let j=0;j<i;j++){
        const other=sim.cars[j]
        if(Math.abs(other.groundY-car.groundY)<2)assert.ok(!contactOverlap(other,car))
      }
    }
  }
  assert.ok(merged>0&&turned>0)
})

test('both transfer lanes clear the gore and lead to the corresponding freeway lane',()=>{
  const sim=traffic(county.spawn,'quiet')
  sim.random=()=>0
  let count=0
  for(const ramp of county.network.ramps){
    const {road,heading,p}=ramp.from
    if(!road.level||!ramp.to.road.level){
      assert.deepEqual(ramp.laneOffsets,[0])
      continue
    }
    count++
    assert.equal(ramp.lanes,2)
    assert.deepEqual(ramp.laneOffsets,[-1.9,1.9])
    for(const side of ramp.laneOffsets){
      const lane=side<0?6.4:10.6
      const enter=sim.plan({road,s:p.s-heading*72,direction:heading,side:lane*heading})
      const leave=sim.plan({road:ramp,s:0,direction:1,side})
      const label='Exit '+ramp.number+' lane '+side
      assert.ok(enter?.road===ramp&&enter.side===side,label)
      assert.ok(leave?.road===ramp.to.road&&leave.side===ramp.to.heading*lane,label)
      function check(p,level){
        const hit=county.locate(p.x,p.z,level)
        assert.ok(hit.surface==='asphalt'&&Math.abs(hit.baseY-p.y)<.3,label)
        assert.ok(!county.wallContact({...p,yaw:Math.atan2(-p.nz,p.nx),groundY:p.y,spec:vehicle}),label)
      }
      for(const point of [...enter.points,...leave.points])check(point,point.level)
      for(let s=0;s<ramp.length;s+=2){
        const q=ramp.sample(s)
        q.x+=side*q.nx
        q.z+=side*q.nz
        check(q,ramp.level)
      }
    }
  }
  assert.equal(count,60)
})

// Diamond 5 St crosses the diagonal through Times Square at about
// 20 degrees, just before the signal on Diamond 5 Ave.
function diagonal(start){
  const road=county.network.streets.find(r=>r.name==='Diamond 5 St')
  const at=road.sample(1062),side=-2.35
  const x=at.x+side*at.nx,z=at.z+side*at.nz
  const straight=Math.atan2(-at.nz,at.nx)
  const player={x,z,yaw:straight,groundY:0,spec:vehicle,speed:0,forwardSpeed:0,vx:0,vz:0}
  const sim=traffic(player,'quiet')
  sim.cars.length=1
  const [car]=sim.cars
  Object.assign(car,{road,s:at.s+start,direction:-1,side,speed:8,cruise:8,goal:8,path:null})
  sim.refresh=sim.check=Infinity
  sim.step(0,player)
  sim.check=-1
  return {sim,car,player,at}
}

test('oncoming cars leave room for the driver to restart at a shallow crossing from either side',()=>{
  for(const sign of [-1,1]){
    const {sim,car,player,at}=diagonal(27)
    player.yaw+=sign*Math.PI/9
    for(let i=0;i<6*120;i++)sim.step(1/120,player)
    assert.equal(car.speed,0)
    assert.ok(car.s>at.s&&car.s<at.s+15)
    // Pull straight through on green. A stopped car can still have
    // its front corner sticking into the player's lane.
    player.speed=player.forwardSpeed=6
    player.vx=-Math.sin(player.yaw)*player.speed
    player.vz=-Math.cos(player.yaw)*player.speed
    for(let i=0;i<6*120;i++){
      player.x+=player.vx/120
      player.z+=player.vz/120
      sim.step(1/120,player)
      assert.ok(!contactOverlap(car,player))
    }
    assert.ok(car.s<at.s-6&&car.speed>7)
  }
})

test('a parallel lane, a separate deck and a driver stopped well before the crossing stay clear',()=>{
  const {sim,car,player,at}=diagonal(12)
  const {x,z}=player
  const crossing={...player,yaw:player.yaw-Math.PI/9}
  const approach={...crossing,x:x+12*Math.sin(crossing.yaw),z:z+12*Math.cos(crossing.yaw)}
  for(const other of [
    {...player,x:x+4.7*at.nx,z:z+4.7*at.nz},
    {...crossing,groundY:6},
    approach
  ]){
    sim.pace(car,other)
    assert.equal(car.goal,car.cruise)
  }
  const speed=8
  sim.pace(car,{...approach,speed,forwardSpeed:speed,
    vx:-speed*Math.sin(crossing.yaw),vz:-speed*Math.cos(crossing.yaw)})
  assert.ok(car.goal<car.cruise)
})

test('opposing turns can restart together on Reservoir Drive without clipping either car',()=>{
  const road=county.network.streets.find(r=>r.name==='Reservoir Drive')
  const sim=traffic(county.starts.find(s=>s.id==='robinson').spawn,'quiet')
  const {s,node}=road.cuts.find(c=>c.node.arms.some(a=>a.road.name==='East Park 11 St'))
  sim.cars.length=2
  const [east,west]=sim.cars
  for(const [car,direction,progress] of [[east,1,13],[west,-1,7.4]]){
    Object.assign(car,{road,s:s-40*direction,direction,side:2.35*direction,speed:0,goal:0,cruise:10})
    car.path=sim.toStreet(car,s,node)
    car.s=car.path.start
    car.path.progress=progress
  }
  assert.equal(east.path.road.name,'East Park 11 St')
  assert.equal(west.path.road.name,'South Green')
  // Both have stopped partway through a turn. There is no movement
  // to estimate a heading from during the first traffic decision.
  const player={x:node.x,z:node.z,groundY:30}
  sim.refresh=sim.check=Infinity
  sim.step(0,player)
  sim.check=-1
  for(let i=0;i<7*120;i++){
    sim.step(1/120,player)
    assert.ok(!contactOverlap(east,west))
  }
  assert.equal(east.road.name,'East Park 11 St')
  assert.equal(west.road.name,'South Green')
})

test('both Town Hall lanes reach Gotham Plaza without swapping lanes at the terminus',()=>{
  const sim=traffic(county.spawn,'quiet')
  const road=county.network.streets.find(r=>r.name==='Town Hall')
  const {s,node}=road.cuts.at(-1)
  const player={x:node.x,z:node.z,groundY:30}
  sim.cars.length=2
  for(const [i,car] of sim.cars.entries()){
    Object.assign(car,{road,s:s-42,direction:1,side:i?6.1:2.35,speed:0,goal:0,cruise:10})
    car.path=sim.plan(car)
    assert.equal(car.path?.road.name,'Gotham Plaza')
    assert.equal(car.path.side,car.side)
  }
  sim.refresh=sim.check=Infinity
  sim.step(0,player)
  sim.check=-1
  for(let i=0;i<49*120;i++){
    sim.step(1/120,player)
    assert.ok(!contactOverlap(...sim.cars))
    if(sim.cars.every(c=>c.road!==road))break
  }
  assert.ok(sim.cars.every(c=>c.road.name==='Gotham Plaza'))
})

test('a shallow left into Town Hall waits for the opposite green queue to pass',()=>{
  const sim=traffic(county.spawn,'quiet')
  const road=county.network.streets.find(r=>r.name==='Gotham Plaza')
  const {s,node}=road.cuts.find(c=>c.node.arms.some(a=>a.road.name==='Town Hall'))
  const player={x:node.x,z:node.z,groundY:30}
  sim.time=18
  sim.cars.length=2
  const [turn,through]=sim.cars
  Object.assign(turn,{road,s:s+71,direction:-1,side:-2.35,speed:14,goal:14,cruise:14})
  turn.path=sim.toStreet(turn,s,node)
  Object.assign(through,{road,s:s-33.5,direction:1,side:2.35,speed:0,goal:0,cruise:12,path:null})
  sim.refresh=sim.check=Infinity
  sim.step(0,player)
  sim.check=-1
  for(let i=0;i<17*120;i++){
    sim.step(1/120,player)
    assert.ok(!contactOverlap(turn,through))
    if(sim.time<21)assert.ok(through.s<=s-33)
    if(through.s<s+5)assert.equal(turn.path.progress,0)
  }
  assert.equal(turn.road.name,'Town Hall')
  assert.ok(through.s>s+55)
})

test('turning into Customs 2 Avenue waits for both lanes at the unsignalled crossing',()=>{
  const sim=traffic(county.spawn,'quiet')
  const road=county.network.streets.find(r=>r.name==='Gotham Plaza')
  const {s,node}=road.cuts.find(c=>c.node.arms.some(a=>a.road.name==='Customs 2 Ave'))
  const player={x:node.x,z:node.z,groundY:30}
  sim.time=50
  sim.cars.length=5
  const [turn,...through]=sim.cars
  Object.assign(turn,{road,s:s+19,direction:-1,side:-2.35,speed:8.6,goal:8.6,cruise:15})
  turn.path=sim.toStreet(turn,s,node)
  for(const [i,car] of through.entries()){
    const gap=51+Math.floor(i/2)*41+(i%2)*6
    Object.assign(car,{road,s:s-gap,direction:1,side:i%2?6.1:2.35,speed:14,goal:14,cruise:14,path:null})
  }
  sim.refresh=sim.check=Infinity
  sim.step(0,player)
  sim.check=-1
  for(let i=0;i<16*120;i++){
    sim.step(1/120,player)
    for(const car of through)assert.ok(!contactOverlap(turn,car))
    if(through.at(-1).s<s+5)assert.equal(turn.path.progress,0)
    if(turn.road!==road)break
  }
  assert.equal(turn.road.name,'Customs 2 Ave')
  assert.ok(through.every(c=>c.s>s+15))
})

test('the outside driver lets a right turn already in progress clear Sullivan Bridge',()=>{
  const sim=traffic(county.spawn,'quiet')
  const road=county.network.streets.find(r=>r.name==='Sullivan Bridge')
  const {s,node}=road.cuts.find(c=>c.node.arms.some(a=>a.road.name==='Customs 2 St'))
  const player={x:node.x,z:node.z,groundY:30}
  sim.time=38
  sim.cars.length=2
  const [turn,through]=sim.cars
  Object.assign(turn,{road,s:s+34,direction:-1,side:-2.35,speed:12.4,goal:12.4,cruise:13.2})
  turn.path=sim.toStreet(turn,s,node)
  Object.assign(through,{road,s:s+59.5,direction:-1,side:-6.1,speed:12.4,goal:12.4,cruise:12.4,path:null})
  sim.refresh=sim.check=Infinity
  sim.step(0,player)
  sim.check=-1
  for(let i=0;i<11*120;i++){
    sim.step(1/120,player)
    assert.ok(!contactOverlap(through,turn))
  }
  assert.equal(turn.road.name,'Customs 2 St')
  assert.ok(through.s<s-10)
})

test('a stopped driver waits for the adjacent lane and pulls around a parked car without clipping it',()=>{
  const sim=traffic(county.spawn,'quiet')
  const road=county.network.streets.find(r=>r.name==='Times Square')
  const p=road.sample(545)
  const player={x:p.x+2.35*p.nx,z:p.z+2.35*p.nz,yaw:Math.atan2(-p.nz,p.nx),
    groundY:0,spec:vehicle,speed:0,vx:0,vz:0}
  sim.cars.length=2
  const [waiting,beside]=sim.cars
  Object.assign(waiting,{road,s:536,direction:1,side:2.35,speed:0,cruise:11,goal:0,path:null})
  Object.assign(beside,{road,s:524,direction:1,side:6.1,speed:12,cruise:12,goal:12,path:null})
  sim.refresh=sim.check=Infinity
  sim.step(0,player)
  sim.check=-1
  for(let i=0;i<11*120;i++){
    sim.step(1/120,player)
    if(i<120)assert.ok(!waiting.path&&waiting.s<537)
    assert.ok(!contactOverlap(waiting,beside))
    assert.ok(!contactOverlap(waiting,player))
  }
  assert.equal(waiting.side,6.1)
  assert.ok(waiting.s>555)
})

test('a second stopped car cannot reserve the only way out for the driver in front',()=>{
  const sim=traffic(county.spawn,'quiet')
  const road=county.network.streets.find(r=>r.name==='Times Square')
  const p=road.sample(545)
  const player={x:p.x+2.35*p.nx,z:p.z+2.35*p.nz,yaw:Math.atan2(-p.nz,p.nx),
    groundY:0,spec:vehicle,speed:0,vx:0,vz:0}
  sim.cars.length=2
  // Update the following driver first to exercise both lane decisions
  // in the same frame, when neither car has started to move yet.
  const [rear,front]=sim.cars
  for(const car of sim.cars){
    Object.assign(car,{road,s:car===front?536:528,direction:1,side:2.35,speed:0,goal:0,cruise:12,path:null})
  }
  sim.refresh=sim.check=Infinity
  sim.step(0,player)
  sim.check=-1
  for(let i=0;i<16*120;i++){
    sim.step(1/120,player)
    if(!i)assert.ok(!rear.path&&front.path)
    assert.ok(!contactOverlap(front,rear))
    for(const car of sim.cars)assert.ok(!contactOverlap(car,player))
  }
  assert.ok(sim.cars.every(c=>c.side===6.1&&c.s>555))
})

test('Sullivan Island yields outside the avenue without keeping the through lane stopped',()=>{
  const sim=traffic(county.spawn,'quiet')
  const ramp=county.network.ramps.find(r=>r.name==='Sullivan Island'&&r.length>550)
  const road=county.network.streets.find(r=>r.name==='Gotham Plaza')
  const player={x:1543,z:4776,groundY:30}
  sim.cars.length=2
  sim.time=64
  const [joining,through]=sim.cars
  Object.assign(joining,{road:ramp,s:526.3,direction:1,side:0,speed:0,goal:0,cruise:12})
  joining.path=sim.plan(joining)
  Object.assign(through,{road,s:2351,direction:-1,side:-6.1,speed:0,goal:0,cruise:13,path:null})
  sim.refresh=sim.check=Infinity
  sim.step(0,player)
  sim.check=-1
  for(let i=0;i<8*120;i++){
    sim.step(1/120,player)
    assert.ok(!contactOverlap(through,joining))
    if(i===3*120)assert.ok(through.s<2342)
  }
  assert.ok(through.s<2321)
  assert.ok(joining.s>539)
})

test('the Sullivan slip restarts a blocked turn at street height once the player leaves',()=>{
  const sim=traffic(county.spawn,'quiet')
  const road=county.network.ramps.find(r=>r.name==='Sullivan Island'&&r.length>550)
  const player={x:1533,z:4777.7,yaw:2.5,groundY:0,spec:vehicle,speed:0,vx:0,vz:0}
  sim.cars.length=2
  const [turn,through]=sim.cars
  Object.assign(turn,{road,s:526.3,side:0,direction:1,speed:0,goal:0,cruise:12})
  turn.path=sim.plan(turn)
  turn.s=turn.path.start
  turn.path.progress=6
  Object.assign(through,{road:road.to.road,s:51,side:-6.1,direction:-1,speed:0,goal:0,cruise:13,path:null})
  sim.time=65
  sim.refresh=sim.check=Infinity
  sim.step(0,player)
  sim.check=-1
  for(let i=0;i<10*120;i++){
    sim.step(1/120,player)
    assert.ok(!contactOverlap(turn,through))
    assert.ok(!contactOverlap(turn,player)&&!contactOverlap(through,player))
  }
  assert.ok(turn.path.progress<7&&through.s>49)
  player.x=1517
  player.z=4783
  for(let i=0;i<24*120;i++){
    sim.step(1/120,player)
    assert.ok(!contactOverlap(turn,through))
    if(turn.road!==road&&through.s<40)break
  }
  assert.equal(turn.road,road.to.road)
  assert.ok(through.s<40)
})

test('stopped drivers can restart side by side before the highway narrows',()=>{
  for(const road of county.network.highways)for(const [lo,hi] of road.narrows){
    for(const direction of [-1,1]){
      const sim=traffic(county.spawn,'quiet')
      sim.cars.length=2
      sim.random=()=>1
      const [through,merge]=sim.cars
      const s=(direction>0?lo:hi)-435*direction
      for(const car of sim.cars){
        const side=direction*(car===merge?10.6:6.4)
        Object.assign(car,{road,s,direction,side,speed:0,goal:0,cruise:25})
        car.path=sim.plan(car)
      }
      // Both cars are stopped at the start of the lane change. Put them
      // on the surveyed road before the first traffic decision.
      const {path}=merge
      assert.equal(path.road,road)
      through.s=merge.s=path.start
      const player=road.sample(path.start-190*direction)
      sim.refresh=sim.check=Infinity
      sim.step(0,player)
      sim.check=-1
      for(let i=0;i<20*120;i++){
        sim.step(1/120,player)
        assert.ok(!contactOverlap(through,merge))
      }
      for(const car of sim.cars){
        assert.ok((car.s-path.end)*direction>0,'the merge must clear')
        assert.equal(car.side,6.4*direction)
      }
    }
  }
})
