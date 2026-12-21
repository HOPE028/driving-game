import assert from 'node:assert/strict'
import test from 'node:test'
import {RivalMotion,crashPose,followRival} from '../rival-motion.js'
import {CARS} from '../cars.js'
import {Suspension} from '../suspension.js'
import * as track from '../layout.js'

function pose(t,overrides={}){
  return {x:0,z:-30*t,yaw:0,vx:0,vz:-30,speed:30,yawRate:0,
    steering:0,braking:false,elapsed:t,distance:30*t,...overrides}
}
const near=(actual,expected,limit=1e-6)=>
  assert.ok(Math.abs(actual-expected)<limit,`${actual} should be within ${limit} of ${expected}`)

test('bursty delivery does not change constant-speed motion or rewind the car',()=>{
  for(const fps of [30,60,144]){
    const m=new RivalMotion(pose(0))
    let last=0,delivered=0
    for(let frame=1;frame<=fps*6;frame++){
      const t=frame/fps
      // Four samples arrive back-to-back every 200 ms.
      while(delivered+4<=Math.floor((t-.045)*20)){
        for(let n=0;n<4;n++)m.receive(pose(++delivered/20),t)
      }
      const p=m.sample(t)
      if(t>.1)near((last-p.z)*fps,30,.5)
      near(p.z,-30*m.time)
      last=p.z
      assert.ok(m.samples.length<=12)
    }
    assert.equal(m.receive(pose(.5),6),false)
    assert.equal(m.receive(pose(m.last.elapsed),6),false)
  }
})

test('jitter at 20 Hz does not cause sudden speed changes between rendered frames',()=>{
  const speed=38
  const car=t=>pose(t,{z:-speed*t,speed,vz:-speed,distance:t*speed})
  for(const fps of [20,24,30,60,120,144]){
    const motion=new RivalMotion(car(0)),changes=[]
    // Vary latency by 0–32 ms. Add a sustained delay to ensure that
    // smoothing small fluctuations still lets the buffer grow and recover.
    const arrival=i=>i/20+(i>170&&i<=325 ? .136 : .048)+(17*i%33)/1000
    let next=1,z=0,previous=0
    for(let frame=1;frame<=fps*26;frame++){
      const now=frame/fps
      while(arrival(next)<=now){
        motion.receive(car(next/20),arrival(next))
        next++
      }
      const p=motion.sample(now),v=(z-p.z)*fps
      if(now>=3){
        changes.push(Math.abs(v-previous))
        assert.ok(Math.abs(v-speed)<=speed*.015+1e-6)
      }
      // The extra 88 ms of latency adds about 19 ms to the display buffer.
      if(now===7)near(motion.delay,.052,.003)
      if(now===16)near(motion.delay,.071,.003)
      z=p.z
      previous=v
    }
    near(motion.delay,.052,.003)
    changes.sort((a,b)=>a-b)
    assert.ok(changes[Math.floor(changes.length*.95)]<.12,'Speed changes at '+fps+' FPS')
  }
})

test('rival reverse lights follow gear changes independently of braking and motion',()=>{
  const m=new RivalMotion(pose(0))
  m.receive(pose(.1,{reversing:true,braking:true,vz:0,speed:0}),.15)
  m.receive(pose(.2,{reversing:true,vz:3,speed:3}),.25)
  const p={}
  m.target(.08,p)
  assert.ok(p.braking&&p.reversing)
  m.target(.25,p)
  assert.ok(!p.braking&&p.reversing)
  m.receive(pose(.3),.35)
  m.target(.4,p)
  assert.ok(!p.reversing)
})

test('prediction in a drift uses actual direction while the car rotates',()=>{
  const slide=t=>pose(t,{yaw:.65+1.6*t,yawRate:1.6})
  const m=new RivalMotion(slide(0))
  m.receive(slide(.05),.1)
  const p=m.sample(.32)
  near(p.x,0)
  near(p.z,-30*m.time)
  near(p.yaw,.65+1.6*m.time)
})

test('turn prediction follows the curved path rather than a straight tangent',()=>{
  const turn=t=>pose(t,{x:50*(Math.cos(.6*t)-1),z:-50*Math.sin(.6*t),
    vx:-30*Math.sin(.6*t),vz:-30*Math.cos(.6*t),yaw:.6*t,yawRate:.6})
  const m=new RivalMotion(turn(0))
  m.receive(turn(.05),.1)
  m.receive(turn(.1),.15)
  const p=m.sample(.37),truth=turn(m.time)
  near(p.x,truth.x,.015)
  near(p.z,truth.z,.015)
  near(p.yaw,truth.yaw,.001)
})

test('heading interpolation crosses the angle wrap along the short arc',()=>{
  const m=new RivalMotion(pose(0,{yaw:Math.PI-.05,yawRate:1}))
  m.receive(pose(.1,{yaw:-Math.PI+.05,yawRate:1}),.1)
  const p=m.sample(.095)
  near(Math.cos(p.yaw),-1,.001)
})

test('late correction blends out without a jump and hard braking cannot reverse travel',()=>{
  const m=new RivalMotion(pose(0))
  m.receive(pose(.05),.1)
  const before=m.sample(.29).z
  m.receive(pose(.25,{z:-6,vz:-17,speed:17,braking:true}),.30)
  const after=m.sample(.30).z
  assert.ok(after<before && before-after<.4)
  const stop=new RivalMotion(pose(0,{vz:-3,speed:3}))
  stop.receive(pose(.1,{vz:-1,speed:1,z:-.2}),.1)
  const stopped=stop.sample(.36)
  near(stopped.z,-.225,.01)
  near(stopped.speed,0,.01)
})

test('long silence comes to a bounded hold and a fresh update restores motion',()=>{
  const m=new RivalMotion(pose(0))
  m.receive(pose(.05),.09)
  const hold=m.sample(.75)
  near(hold.z,-13.5)
  near(hold.speed,0)
  near(m.sample(4).z,-13.5)
  m.receive(pose(4),4.05)
  near(m.sample(4.06).z,-30*m.time)
})

test('only an actual finish ends prediction and rematches have no residual velocity',()=>{
  const m=new RivalMotion(pose(0))
  m.receive(pose(.1),.13)
  m.sample(.35)
  assert.ok(!m.last.finished)
  m.receive(pose(.25,{finished:true}),.37)
  assert.equal(m.receive(pose(.45),.5),false)
  for(let i=23;i<=120;i++)m.sample(i/60)
  near(m.pose.z,-7.5)
  near(m.pose.speed,0)
  assert.equal(m.last.elapsed,.25)
  const next=new RivalMotion(pose(0,{speed:0,vz:0}))
  near(next.sample(.1).speed,0)
})

test('prior clients without vector data can still show reversing and sliding',()=>{
  const m=new RivalMotion(pose(0,{vx:0,vz:30}))
  m.receive({elapsed:.1,x:0,z:3,speed:30,distance:-3,yaw:.3,steering:.1},.15)
  const p=m.sample(.3)
  near(p.z,m.time*30)
  near(p.x,0)
})

test('crash motion crosses the roll wrap, advances between packets and stops on silence or finish',()=>{
  const flip=t=>pose(t,{crash:[1+2*t,.4*t,Math.atan2(Math.sin(3+4*t),Math.cos(3+4*t)),2,.4,4]})
  const m=new RivalMotion(flip(0))
  m.receive(flip(.1),.14)
  for(const t of [.09,.12,.17,.26]){
    const p=m.sample(t)
    near(p.lift,1+2*m.time)
    near(p.pitch,.4*m.time)
    near(Math.cos(p.roll),Math.cos(3+4*m.time))
  }
  const hold={...m.sample(.8)}
  near(hold.wr,0)
  near(hold.vy,0)
  near(m.sample(2).lift,hold.lift)
  m.receive({...flip(.4),finished:true},2)
  const finish=m.sample(3)
  near(finish.lift,1.8)
  near(finish.pitch,.16)
  near(Math.cos(finish.roll),Math.cos(4.6))
  near(finish.wr,0)
})

test('a fast flip continues in the same direction after several dropped updates',()=>{
  const m=new RivalMotion(pose(0,{crash:[3,0,0,0,0,17]}))
  m.receive(pose(.2,{crash:[3,0,3.4-2*Math.PI,0,0,17]}),.24)
  const p=m.sample(.15)
  near(p.roll,17*m.time)
})

test('Mesa jump clearance is sent once, relative to the slope, and old peers still reconstruct it',()=>{
  const mesa=track.layoutFor('mesa'),p=mesa.sample(mesa.jumps[1].s+4)
  const ride=new Suspension(CARS[0]),remote=new Suspension(CARS[0])
  const car={...pose(0),x:p.x,z:p.z,yaw:p.yaw,vx:48*p.nz,vz:-48*p.nx,speed:48}
  ride.follow(mesa,car,1/60)
  assert.ok(ride.airborne)
  const crash=crashPose({...car,suspension:ride})
  near(crash[3],ride.vy-48*ride.road.grade)
  for(const extension of [undefined,crash]){
    followRival(remote,mesa,new RivalMotion({...car,crash:extension}).pose,1/60)
    near(remote.frame.baseY,ride.frame.baseY)
    near(remote.frame.grade,ride.frame.grade)
    assert.ok(remote.airborne)
  }
  const flip=new RivalMotion({...car,crash:[2,.2,.7,1,2,3]})
  followRival(remote,mesa,flip.pose,1/60)
  near(remote.frame.baseY,ride.road.baseY+2)
  near(remote.frame.grade,ride.road.grade)
  near(remote.crashRoll,.7)
})

test('pass-through rivals use the owner’s road-relative pose and clear it on a normal packet',()=>{
  const ride=new Suspension(CARS[0])
  const car={suspension:ride}
  assert.equal(crashPose(car),undefined)
  car.body={vy:1,wp:-.2,wr:3}
  Object.assign(ride,{clearance:1.25,crashPitch:.2,crashRoll:Math.PI*2-.7})
  const m=new RivalMotion(pose(0,{crash:crashPose(car)}))
  const remote=new Suspension(CARS[0])
  followRival(remote,track,m.pose,1/60)
  near(remote.frame.baseY,1.25)
  near(remote.crashPitch,.2)
  near(remote.crashRoll,-.7)
  assert.ok(remote.airborne)
  m.receive(pose(.1),.15)
  followRival(remote,track,m.sample(1),1/60)
  near(remote.clearance,0)
  near(remote.crashPitch,0)
  near(remote.crashRoll,0)
  assert.ok(!remote.airborne)
})
