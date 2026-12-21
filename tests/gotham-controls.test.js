import test from 'node:test'
import assert from 'node:assert/strict'
import {county} from '../gotham-county.js'
import {offset} from '../gotham-network.js'
import {signalPhase,secondsToGreen} from '../city-traffic.js'
import {nextLight,yieldAhead} from '../city-signals.js'
import {CountyTraffic} from '../gotham-traffic.js'

const {nodes}=county.junctions
const vehicle={width:2,length:4.8,wheelRadius:.32,steeringLock:.54,wheelbase:2.8,height:1.6}
function driver(a,metres){
  const {road,bar,dir}=a
  const p=road.sample(bar-dir*(metres+vehicle.length/2))
  const pos=offset(p,road.oneWay||road.level?0:dir*2.25)
  const patch=county.locate(pos.x,pos.z,road.level)
  return {...pos,yaw:Math.atan2(-dir*p.nz,dir*p.nx),road,s:p.s,direction:dir,side:patch.lateral,
    spec:vehicle,suspension:{road:patch},nearby:[],groundY:p.y,speed:0,cruise:15}
}

test('every five, six and seven leg crossing has controlled incoming lanes and separate conflicting phases',()=>{
  let total=0
  const rows=new Set()
  for(const n of nodes){
    if(n.legs>=5){
      total++
      assert.ok(n.signalised,'node '+n.id)
      for(const {road,s} of n.arms)for(const dir of [-1,1]){
        if((dir>0?s:road.length-s)<12||road.oneWay&&road.oneWay!==dir)continue
        assert.ok(n.approaches.some(a=>a.road===road&&a.dir===dir),road.name)
      }
    }
    if(!n.signalised)continue
    for(const a of n.approaches){
      assert.ok(a.axis>=0&&a.axis<n.phaseCount&&n.heads.includes(a.lead??a))
      assert.ok(!a.road.oneWay||a.road.oneWay===a.dir)
      assert.ok(a.road.controls.includes(a))
    }
    for(const h of n.heads)for(const q of n.heads){
      if(h!==q&&h.axis===q.axis)assert.ok(h.nx*q.nx+h.nz*q.nz<-.94)
    }
    for(let phase=0;phase<n.phaseCount;phase++){
      const row=n.firstRow+phase
      assert.ok(!rows.has(row))
      rows.add(row)
      const start=14*n.phaseCount+14*phase-n.signalOffset
      assert.equal(signalPhase(n,phase,start),'green')
      assert.equal(signalPhase(n,phase,start+10),'amber')
      for(let k=0;k<n.phaseCount;k++){
        if(k!==phase)assert.equal(signalPhase(n,k,start+4),'red')
        for(const t of [12,13])assert.equal(signalPhase(n,k,start+t),'red')
      }
      assert.equal(secondsToGreen(n,phase,start+12),n.phaseCount*14-12)
    }
  }
  assert.equal(total,60)
  assert.equal(Math.max(...rows)+1,rows.size)
})

test('all street exits have either a signal or a give-way point, independent of the flyovers',()=>{
  const off=county.network.ramps.filter(r=>!r.to.road.level)
  assert.equal(off.length,84)
  let yields=0
  for(const road of off){
    assert.equal(road.controls.length,1)
    const [a]=road.controls
    assert.equal(a.dir,1)
    assert.ok(a.bar>0&&a.stop>=13)
    assert.equal(a.yield,!a.node.signalised)
    if(a.yield)yields++
    const car=driver(a,9)
    const cue=a.yield?yieldAhead(car,county):nextLight(car,0,county)
    assert.ok(cue?.node===a.node&&cue.distance===9,'Exit '+road.number)
    car.yaw+=Math.PI
    assert.equal(nextLight(car,0,county),null)
    assert.equal(yieldAhead(car,county),null)
  }
  assert.ok(yields>=10&&yields<off.length)
  for(const r of county.network.highways)assert.equal(r.controls,undefined)
  for(const r of county.network.ramps)if(r.to.road.level)assert.equal(r.controls,undefined)
})

test('the Chinatown exit, its six-way junction, AI and the driver HUD use the same bars and timer',()=>{
  const r=county.network.ramps.find(r=>r.number===23)
  const n=r.to.node
  assert.equal(n.legs,6)
  assert.equal(n.phaseCount,4)
  const sim=new CountyTraffic([vehicle],'quiet',county.spawn,county)
  sim.cars=[]
  const player={x:0,z:0,groundY:40}
  for(const a of n.approaches){
    const car=driver(a,2)
    const t=14*n.phaseCount+14*a.axis-n.signalOffset
    const red=nextLight(car,t+14,county)
    assert.ok(red?.node===n&&!red.green&&red.wait===42&&red.distance===2,a.road.name)
    assert.ok(nextLight(car,t+10,county).amber)
    assert.ok(nextLight(car,t,county).green)
    car.path=sim.plan(car)
    sim.time=t+14
    sim.pace(car,player)
    const slow=car.goal
    sim.time=t
    sim.pace(car,player)
    assert.ok(slow<car.goal&&slow<3,a.road.name)
  }
})
