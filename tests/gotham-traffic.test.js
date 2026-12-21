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
