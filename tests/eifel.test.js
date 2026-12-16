import test from 'node:test'
import assert from 'node:assert/strict'
import { CARS } from '../cars.js'
import { layoutFor } from '../layout.js'
import { Vehicle } from '../physics.js'
import { TimeTrial, stepSize } from '../session.js'
import { forestDriver } from './eifel-drive.mjs'

const track=layoutFor('eifel')
const {sample,locate,length,centerline}=track

test('Eifelring closes at a level grid and the road and guardrails follow the profile',()=>{
  assert.equal(track.id,'eifel')
  assert.equal(length,10275)
  assert.deepEqual(sample(0),sample(length))
  for(const s of [-70,-.001,0,175]){
    const p=sample(s)
    assert.ok(Math.hypot(p.x,p.z+s)<1e-6 && Math.abs(p.nz)<1e-6)
    assert.deepEqual([p.baseY,p.grade,p.halfWidth,p.left,p.right],[0,0,7.5,11,9.4])
  }
  let climb=0,crests=0,last=0
  for(let i=0;i<centerline.length;i++){
    const a=centerline[i],b=centerline[(i+1)%centerline.length]
    const p=sample((a.s+(b.s||length))*.5)
    assert.ok(Math.abs(p.grade)<.18 && Math.abs(p.curvatureY)<.004)
    assert.ok(Math.abs(a.grade-b.grade)<.01)
    assert.ok(Math.max(Math.abs(p.x),Math.abs(p.z))<5000)
    climb+=Math.max(0,b.baseY-a.baseY)
    if(last>0&&p.grade<0)crests++
    last=p.grade
    for(const d of [-p.left,0,p.right]){
      const q=locate(p.x+d*p.nx,p.z+d*p.nz)
      assert.ok(Math.abs(q.s-p.s)<.001 && Math.abs(q.baseY-p.baseY)<.004)
      assert.ok(Math.abs(q.grade-p.grade)<.001)
      assert.ok(Math.abs(q.lateral-d)<.025 && q.barrier>q.halfWidth+1.6)
      if(d)assert.ok(Math.abs(q.barrier-Math.abs(d))<.05)
      else assert.equal(q.grip,1)
    }
  }
  assert.ok(climb>300 && crests>=7)
  assert.ok(sample(6720).baseY-sample(4030).baseY>=210)
  assert.ok(sample(1390).grade>.14 && sample(1550).grade<-.12)
})

test('a negative-altitude kerb retains its local crown and contact shadow',()=>{
  const p=sample(3970),d=-(p.halfWidth+.6)
  const x=p.x+d*p.nx,z=p.z+d*p.nz,q=locate(x,z)
  assert.equal(q.surface,'kerb')
  assert.ok(q.baseY< -150 && Math.abs(q.height-.068)<1e-6)
  assert.equal(track.heightNear(x,z,q.index),q.height)
})

for(const spec of CARS) {
  test(spec.id+' accelerates with the downhill component, including when turned around',()=>{
    function coast(s,angle){
      const p=sample(s),car=new Vehicle(spec),run=new TimeTrial(car,track)
      car.reset(p.x,p.z,p.yaw+angle)
      run.road=locate(car.x,car.z)
      car.speed=car.forwardSpeed=30
      car.vx=-30*Math.sin(car.yaw)
      car.vz=-30*Math.cos(car.yaw)
      car.gear=3
      run.running=true
      run.step({})
      return car.forwardSpeed
    }
    const flat=coast(0,0)
    for(const s of [1390,2770]){
      const delta=9.81*sample(s).grade*stepSize
      assert.ok(Math.abs(coast(s,0)-flat+delta)<.0001)
      assert.ok(Math.abs(coast(s,Math.PI)-flat-delta)<.0001)
      assert.ok(Math.abs(coast(s,Math.PI/2)-flat)<.0001)
    }
  })
  test(spec.id+' unloads at a crest and gains grip in the compression',()=>{
    function turn(s){
      const car=new Vehicle(spec),p=sample(s)
      car.reset(p.x,p.z,p.yaw)
      car.vx=42*p.nz
      car.vz=-42*p.nx
      car.speed=car.forwardSpeed=42
      car.gear=4
      car.suspension.sample(track,car)
      car.steering=.12
      car.step(stepSize,{steer:1})
      return car.ay
    }
    const flat=turn(0)
    assert.ok(turn(7201)<.9*flat)
    assert.ok(turn(1275)>1.1*flat)
  })
  for(const wet of [false,true]){
    test(spec.id+' drives a clean '+(wet?'wet':'dry')+' Eifelring lap',t=>{
      const car=new Vehicle(spec)
      car.wetness=+wet
      const trial=new TimeTrial(car,track),drive=forestDriver(track,wet)
      let peak=0,margin=Infinity
      for(let tick=0;trial.lap===1 && tick<480/stepSize;tick++){
        trial.step(drive(trial))
        const {halfWidth,lateral}=trial.road
        margin=Math.min(margin,halfWidth-Math.abs(lateral)-spec.width/2)
        peak=Math.max(peak,car.speed)
      }
      assert.equal(trial.lap,2)
      assert.ok(margin>0 && trial.ghost.length>0)
      assert.equal(car.damage,0)
      t.diagnostic(trial.best.toFixed(2)+' s, '+Math.round(peak*3.6)+' km/h, min margin '+margin.toFixed(2)+' m')
    })
  }
}
