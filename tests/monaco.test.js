import test from 'node:test'
import assert from 'node:assert/strict'
import {layoutFor} from '../layout.js'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {TimeTrial} from '../session.js'
import {forestDriver} from './eifel-drive.mjs'

const track=layoutFor('monaco')
const {sample,locate,length,centerline}=track

test('Monaco closes at the level grid and has a distinct sequence of 19 turns',()=>{
  assert.equal(track.id,'monaco')
  assert.equal(length,3337)
  assert.equal(track.corners.length,19)
  for(const [s,outside] of track.corners)assert.ok((sample(s+5).yaw-sample(s-5).yaw)*outside>0)
  for(const s of [-70,-.001,0,85]){
    const p=sample(s)
    assert.ok(Math.hypot(p.x,p.z+s)<1e-7&&Math.abs(p.nz)<1e-7)
    assert.equal(p.baseY,0)
  }
  assert.equal(sample(790).baseY,44)
  assert.ok(sample(1300).baseY<sample(1245).baseY)
  assert.ok(sample(1297).yaw-sample(1252).yaw>Math.PI)
  assert.equal(track.barrierMaterial(locate(sample(1600).x,sample(1600).z).index,1),'concrete')
})

test('both barriers stay on their own street, with paved shoulders and no grass or gravel',()=>{
  for(const [i,a] of centerline.entries()){
    const p=sample((a.s+(centerline[(i+1)%centerline.length].s||length))/2)
    for(const side of [-1,1]){
      const wall=side<0?p.left:p.right
      for(const d of [p.halfWidth+.58,wall]){
        const r=locate(p.x+side*d*p.nx,p.z+side*d*p.nz)
        assert.ok(Math.abs(r.s-p.s)<.001,p.s)
        assert.ok(Math.abs(r.baseY-p.baseY)<.004)
        assert.equal(r.surface,d===wall||!track.kerb(a.s,side)?'asphalt':'kerb')
      }
    }
  }
})

for(const spec of CARS)for(const wet of [false,true]){
  test(spec.id+' completes a clean '+(wet?'wet':'dry')+' lap of Monaco',t=>{
    const car=new Vehicle(spec)
    car.wetness=+wet
    const trial=new TimeTrial(car,track),drive=forestDriver(track,wet)
    let margin=Infinity
    for(let i=0;i<270*120&&trial.lap===1;i++){
      trial.step(drive(trial))
      const {lateral,barrier}=trial.road
      margin=Math.min(margin,barrier-Math.abs(lateral)-spec.width/2)
    }
    assert.equal(trial.lap,2)
    assert.ok(trial.ghost.length&&margin>0)
    assert.equal(car.damage,0)
    t.diagnostic(trial.best.toFixed(2)+' s, min margin '+margin.toFixed(2)+' m')
  })
}
