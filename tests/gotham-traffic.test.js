import test from 'node:test'
import assert from 'node:assert/strict'
import {county} from '../gotham-county.js'
import {CountyTraffic} from '../gotham-traffic.js'
import {contactOverlap} from '../vehicle-contact.js'

const vehicle={width:2.07,length:5.1,wheelRadius:.35,steeringLock:.54,wheelbase:2.85,height:1.61}
function traffic(spawn,amount='normal'){
  return new CountyTraffic([vehicle],amount,spawn,county)
}

test('Gotham traffic fills the chosen pool even on the long bridges',()=>{
  for(const {spawn} of county.starts){
    const fleet=traffic(spawn,'rush').cars
    assert.equal(fleet.length,82)
    for(const car of fleet){
      assert.ok(Math.hypot(car.x-spawn.x,car.z-spawn.z)>=46)
      assert.ok(!county.wallContact(car))
    }
  }
  assert.equal(traffic(county.spawn,'empty').cars.length,0)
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
