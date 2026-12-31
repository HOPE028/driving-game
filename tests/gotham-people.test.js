import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {CityProps} from '../city-props.js'
import {strideAt} from '../city-sidewalks.js'
import {actors,animate,bodyPoints,boneRows,boneCount,headTurn,fingers,handsUp} from '../gotham-skeleton.js'
import {openPath,midtownWalks,countyWalks,thresholdHeight} from '../gotham-footpaths.js'
import {pedestrianHit,fallFrom,advanceFall} from '../gotham-falls.js'
import {streetActivity} from '../gotham-walking.js'
import {StreetIncidents} from '../gotham-incidents.js'
import {gotham} from '../gotham-layout.js'
import {countyStarts} from '../gotham-county.js'
import {vacant} from '../gotham-network.js'
import {landAt} from '../gotham-geography.js'
import {stepSize} from '../session.js'

const human=()=>({x:0,z:0,y:.15,dx:1,dz:0,role:'walk',height:1,phase:.2,span:0,style:.51,coat:.4})
const car=()=>({x:0,z:2.4,yaw:0,groundY:.15,spec:{width:1.9,length:4.5,height:1.33},vx:0,vz:-24})
const ground=()=>.15

test('walking corridors avoid rotated objects including the far end of a path',()=>{
  const props=new CityProps(ground)
  const u=Math.SQRT1_2
  props.addBox(6,6,2,.3,2,-Math.PI/4)
  assert.equal(openPath(props,0,0,u,u,18),false)
  assert.equal(openPath(props,0,0,u,u,11),true)
  assert.equal(openPath(props,2,-2,u,u,20),true)
  props.addBox(1,2,7,9,18,-Math.PI/2).verge=4.04
  assert.equal(thresholdHeight(props,-5,2),.081)
  assert.equal(thresholdHeight(props,7,2),0)
})

test('Midtown, River Drive and East End use stable sidewalk routes with friends and solo activity',()=>{
  const paths=midtownWalks(gotham,new CityProps(ground))
  const {people}=paths
  assert.deepEqual(midtownWalks(gotham,new CityProps(ground)),paths)
  const near=people.filter(p=>Math.hypot(p.x-gotham.spawn.x,p.z-gotham.spawn.z)<75)
  assert.ok(near.length>=20)
  for(const role of ['talk','phone','hail','walk'])assert.ok(people.some(p=>p.role===role))
  assert.ok(people.some(p=>p.x>1050))
  assert.ok(people.some(p=>Math.abs(p.x-gotham.river.west)<2))
  for(const p of near){
    for(const t of [0,1,3,7,12,21]){
      const v=strideAt(p,t)
      assert.equal(gotham.locate(v.x,v.z,0).surface,'paving')
    }
  }
})

test('County walkers are on land outside traffic and regenerate in any survey order',()=>{
  const {spawn,layout}=countyStarts.find(s=>s.id==='county-neon')
  const roads=[...layout.network.segments.around(spawn.x,spawn.z,160)]
  const props=new CityProps(ground)
  const build=roads=>countyWalks({roads},[],layout,props,()=>false)
  const paths=build(roads)
  assert.ok(paths.length>35)
  assert.deepEqual(build(roads.reverse()).sort((a,b)=>a.x-b.x),paths.sort((a,b)=>a.x-b.x))
  for(const p of paths)for(const u of [-.5,-.25,0,.25,.5]){
    const x=p.x+p.dx*p.span*u,z=p.z+p.dz*p.span*u
    assert.ok(landAt(x,z)&&vacant(layout.network,x,z,1.28,0,2.2))
  }
  assert.deepEqual(build(roads.filter(s=>s.road.level||s.water)),[])
})

test('the planted shoe follows the ground across the forward step and every rig has a stable pose',()=>{
  const p={...human(),dx:0,dz:1,span:8,start:0,speed:1.26,pause:1}
  const points=bodyPoints(),rows=new Float32Array(boneCount*12)
  for(const actor of actors){
    // Once up to speed, a heel stays planted in world space until
    // toe-off, regardless of the actor's proportions.
    for(const [foot,t] of [[7,1.26],[14,1.76]]){
      const heel=animate(points,actor,p,strideAt(p,t),t)[foot].clone()
      animate(points,actor,p,strideAt(p,t+.46),t+.46)
      assert.ok(heel.distanceTo(points[foot])<1e-6,actor.id)
    }
    for(const t of [0,.12,.62,1,1.23,2.74,6.77,7.41]){
      const pose=strideAt(p,t)
      animate(points,actor,p,pose,t,t>2)
      boneRows(rows,0,actor,points,actor.scale)
      assert.ok(rows.every(Number.isFinite))
      const planted=pose.stride%1<.5?7:14
      assert.ok(Math.abs(points[planted].y-p.y-.09*actor.scale)<1e-6)
      assert.ok(points[1].y>1.51)
    }
  }
})

test('only a closing surface on the same deck causes an impact, including reverse and lateral skids',()=>{
  const p=human(),pose=strideAt(p,0)
  const hit=other=>pedestrianHit(p,pose,{...car(),...other},stepSize)
  assert.ok(hit({}).vz<0)
  assert.ok(hit({z:-2.4,vz:14}).vz>0)
  assert.ok(hit({x:1,z:0,vx:-12,vz:0}).vx<0)
  assert.ok(Math.abs(hit({x:.92}).vz)<Math.abs(hit({}).vz))
  for(const other of [{vx:0,vz:0},{vz:2},{x:1.3},{z:2.6},{z:0,x:3},{groundY:8},{bottomY:3}]){
    assert.equal(hit(other),undefined)
  }
})

test('a pedestrian already beside the car can watch it pull away or pass without falling',()=>{
  const p=human(),pose=strideAt(p,0)
  const hit=other=>pedestrianHit(p,pose,{...car(),...other},stepSize)
  for(const sign of [-1,1]){
    // Inside the contact margin behind a departing car, beside a
    // receding door, or next to a door moving parallel to the curb.
    assert.equal(hit({z:2.4*sign,vz:24*sign}),undefined)
    assert.equal(hit({x:1.1*sign,z:0,vx:14*sign,vz:0}),undefined)
    assert.equal(hit({x:1.1*sign,z:0}),undefined)
    assert.equal(hit({x:1.1*sign,z:0,vx:-1*sign}),undefined)
    assert.ok(hit({x:1.1*sign,z:0,vx:-12*sign}))
    // The front corner has just crossed the walking line, even if
    // the door is now the nearest surface.
    assert.ok(hit({x:1.14*sign,z:2.36}))
  }
})

test('all four corners deflect outwards and turning the street turns the impulse with it',()=>{
  const p=human(),pose=strideAt(p,0)
  const hit=vehicle=>pedestrianHit(p,pose,vehicle,stepSize)
  for(const s of [-1,1]){
    for(const d of [-1,1]){
      const end=hit({...car(),x:-.86*s,z:2.4*d,vz:-24*d})
      const side=hit({...car(),x:d,z:-1.85*s,vx:-24*d,vz:0})
      assert.ok(s*end.vx>0&&end.vz*d<0)
      assert.ok(s*side.vz>0&&side.vx*d<0)
    }
  }
  const a=hit({...car(),x:.7})
  const b=hit({...car(),x:2.4,z:-.7,yaw:Math.PI/2,vx:-24,vz:0})
  const first=fallFrom(p,pose,actors[0],0,false,a)
  const turned=fallFrom(p,{...pose,dx:pose.dz,dz:-pose.dx},actors[0],0,false,b)
  for(const [i,v] of first.velocity.entries()){
    const w=turned.velocity[i]
    assert.ok(Math.hypot(v.z-w.x,v.y-w.y,v.x+w.z)<1e-6)
  }
})

test('a slow brush or a sustained side skid releases each rig before it can be dragged down the block',()=>{
  const p=human(),pose=strideAt(p,0),props=new CityProps(ground)
  for(const actor of actors){
    for(const [vehicle,range] of [
      [{...car(),x:.86,vz:-3.5},5],
      [{...car(),x:-1,z:0,vx:3.5,vz:.2},6],
      [{...car(),x:-1,z:0,vx:19,vz:.3},42],
      [{...car(),spec:CARS.find(c=>c.id==='raptor'),x:-1.21,z:0,vx:42,vz:1.1},75]
    ]){
      const hit=pedestrianHit(p,pose,vehicle,stepSize)
      const body=fallFrom(p,pose,actor,0,false,hit)
      for(let i=0;i<6/stepSize&&!body.asleep;i++){
        vehicle.x+=vehicle.vx*stepSize
        vehicle.z+=vehicle.vz*stepSize
        advanceFall(body,stepSize,ground,props,[vehicle])
        const {x,z}=body.points[0]
        assert.ok(Math.hypot(x,z)<range,actor.id+' exceeded '+range+' m')
        if(body.age>2.5)assert.ok(Math.hypot(vehicle.x-x,vehicle.z-z)>3,actor.id)
      }
      assert.ok(body.asleep,actor.id)
    }
  }
})

test('contact starts in the walking pose and a constrained fall lands, slides and settles',()=>{
  const p=human(),pose=strideAt(p,0),props=new CityProps(ground)
  const vehicle=car(),hit=pedestrianHit(p,pose,vehicle,stepSize)
  for(const actor of actors){
    const fall=fallFrom(p,pose,actor,0,false,hit)
    assert.deepEqual(fall.points,animate(bodyPoints(),actor,p,pose,0))
    let peak=0
    for(let i=0;i<1200&&!fall.asleep;i++){
      advanceFall(fall,stepSize,ground,props,[])
      const {points}=fall
      peak=Math.max(peak,points[0].y)
      for(const v of points)assert.ok(Number.isFinite(v.x+v.y+v.z)&&v.y>=.15)
    }
    assert.ok(fall.asleep)
    assert.ok(peak>1.9&&peak<4.1)
    assert.ok(fall.points[0].z< -3)
    for(const {i,j,min,max} of fall.links){
      const length=fall.points[i].distanceTo(fall.points[j])
      assert.ok(length<max+.075&&length>min-.075,actor.id+' '+i+'-'+j)
    }
  }
})

test('a fall spanning the curb rests on both the sidewalk and the lower street',()=>{
  const curb=(x,z)=>z< -2.2?0:.15
  const p=human(),pose=strideAt(p,0),props=new CityProps(curb)
  const hit=pedestrianHit(p,pose,{...car(),vz:-3.5},stepSize)
  const body=fallFrom(p,pose,actors[0],0,true,hit)
  for(let i=0;i<480;i++){
    advanceFall(body,stepSize,curb,props,[])
    for(const {x,y,z} of body.points)assert.ok(y>=curb(x,z))
  }
  assert.ok(body.asleep&&body.item.asleep)
  const [chest]=body.points
  assert.equal(curb(chest.x,chest.z),.15)
  for(const i of [8,15]){
    const toe=body.points[i]
    assert.equal(curb(toe.x,toe.z),0)
    assert.ok(toe.y<.10)
  }
})

test('a released phone or umbrella leaves the hand, keeps its length and settles separately',()=>{
  const p={...human(),role:'phone'},pose=strideAt(p,0),props=new CityProps(ground)
  const hit=pedestrianHit(p,pose,car(),stepSize)
  for(const rain of [false,true]){
    const fall=fallFrom(p,pose,actors.at(-1),0,rain,hit)
    const {item}=fall,[a,b]=item.points
    assert.equal(item.umbrella,rain)
    assert.ok(a.distanceTo(fall.points[4])<.1)
    const length=a.distanceTo(b)
    for(let i=0;i<600;i++)advanceFall(fall,1/60,ground,props,[])
    assert.ok(item.asleep&&fall.asleep)
    assert.ok(a.distanceTo(fall.points[4])>.4)
    assert.ok(Math.abs(a.distanceTo(b)-length)<.005)
    assert.ok(a.y>=ground()&&b.y>=ground())
    assert.ok(Math.abs(Math.min(a.y,b.y)-ground())<.05)
  }
  assert.equal(fallFrom({...p,role:'walk'},pose,actors[0],0,false,hit).item,null)
})

test('slow approach allows time to move and a fast contact resets cleanly with a tour',()=>{
  for(const speed of [4,26]){
    const p=human(),vehicle={...car(),z:14,vz:-speed}
    const sim=streetActivity({people:[p]},new CityProps(ground),ground,()=>actors[1])
    const traffic={time:0,cars:[]}
    const incidents=new StreetIncidents(gotham,[],'full','empty')
    incidents.reset(traffic)
    for(let i=0;i<480;i++){
      vehicle.z-=speed*stepSize
      traffic.time+=stepSize
      sim.step(stepSize,vehicle,traffic)
    }
    assert.equal(sim.fallen.size,speed===4?0:1)
    assert.deepEqual(incidents.cues.map(c=>c.kind),speed===4?[]:['scream','hurt'])
    if(speed===26){
      const [impact,landing]=incidents.cues
      assert.equal(impact.voice,actors[1].id)
      assert.equal(landing.voice,impact.voice)
      assert.ok(landing.time>impact.time+.8&&landing.y<ground()+.4)
      assert.ok(landing.z<impact.z)
    }
    sim.reset()
    assert.equal(sim.fallen.size,0)
    assert.ok(!p.fall&&!p.look&&!p.move&&!p.pose)
  }
})

test('a horn turns nearby heads once without derailing walks or reaching a flyover',()=>{
  const p={...human(),speed:1.2,span:9,pause:1,start:4}
  const far={...p,x:31},above={...p,y:9}
  const sim=streetActivity({people:[p,above,far]},new CityProps(ground),ground,()=>actors[0])
  const vehicle={...car(),z:10,vz:0},traffic={time:0,cars:[]}
  for(let i=0;i<360;i++){
    traffic.time+=stepSize
    sim.step(stepSize,vehicle,traffic,true)
    if(i===63){
      assert.ok(headTurn(p,traffic.time)<-.92)
      assert.equal(p.pose.x,strideAt(p,traffic.time).x)
      assert.ok(!above.glance&&!far.glance)
    }
  }
  assert.ok(!p.glance)
  sim.step(stepSize,vehicle,traffic,false)
  sim.step(stepSize,vehicle,traffic,true)
  assert.ok(p.glance)
  sim.reset()
  assert.ok(!p.glance)
})

test('witnesses stop and follow the fall while people on a different deck keep walking',()=>{
  const subject=human(),witness={...human(),x:4},above={...human(),x:4,y:8}
  const sim=streetActivity({people:[subject,witness,above]},new CityProps(ground),ground,()=>actors[0])
  const vehicle=car(),traffic={time:0,cars:[]}
  const incidents=new StreetIncidents(gotham,[],'full','empty')
  incidents.reset(traffic)
  for(let i=0;i<44;i++){
    vehicle.z-=stepSize*24
    traffic.time+=stepSize
    sim.step(stepSize,vehicle,traffic)
  }
  assert.equal(sim.fallen.size,1)
  assert.equal(witness.watch.fall,subject.fall)
  assert.ok(witness.look.z<0&&witness.delay>0)
  assert.ok(!above.watch&&!above.look)
  for(let i=0;i<58;i++){
    vehicle.z-=stepSize*24
    traffic.time+=stepSize
    sim.step(stepSize,vehicle,traffic)
  }
  assert.deepEqual(incidents.cues.map(c=>c.kind),['scream','alarm'])
  assert.equal(incidents.cues[1].x,witness.x)
  sim.reset()
  assert.ok(!witness.watch&&!witness.look)
})

test('a nearby shot causes one delayed alarm on this street, without an injury or repeated panic',()=>{
  const p=human(),friend={...p,x:3},above={...p,y:8},far={...p,x:45}
  const sim=streetActivity({people:[p,friend,above,far]},new CityProps(ground),ground,()=>actors[0])
  const traffic={time:0,cars:[]},vehicle={...car(),z:10,vz:0}
  const incidents=new StreetIncidents(gotham,[],'full','normal')
  incidents.reset(traffic)
  incidents.shot=incidents.cue('shot',0,1.1,5,1)
  for(let i=0;i<480;i++){
    traffic.time+=stepSize
    sim.step(stepSize,vehicle,traffic)
    if(i===3)assert.ok(p.alarm&&!p.look)
    if(i===60){
      assert.ok(p.alarm.acted&&friend.alarm.acted&&p.look)
      assert.ok(!above.alarm&&!far.alarm)
    }
  }
  assert.equal(sim.fallen.size,0)
  assert.deepEqual(incidents.cues.map(c=>c.kind),['shot','alarm'])
  assert.ok(!p.alarm&&!friend.alarm)
  sim.reset()
  assert.ok(!p.heard)
})

test('a light contact has one short reaction even if a witness just cried out',()=>{
  for(const mode of ['full','chases','off']){
    const p=human(),sim=streetActivity({people:[p]},new CityProps(ground),ground,()=>actors[0])
    const traffic={time:0,cars:[]},vehicle={...car(),vz:-4}
    const incidents=new StreetIncidents(gotham,[],mode,'empty')
    incidents.reset(traffic)
    incidents.cry(p,1.5,actors[1].id,.55,true)
    for(let i=0;i<240;i++){
      vehicle.z-=stepSize*4
      traffic.time+=stepSize
      sim.step(stepSize,vehicle,traffic)
    }
    assert.equal(sim.fallen.size,1)
    assert.deepEqual(incidents.cues.map(c=>c.kind),mode==='full'?['alarm','hurt']:[])
  }
})

test('witnesses flinch at a hard crash but ignore cones, remote streets and other decks',()=>{
  const person={...human(),style:.74},beyond={...human(),x:25},above={...human(),y:8}
  const sim=streetActivity({people:[person,beyond,above]},new CityProps(ground),ground,()=>actors[1])
  const traffic={time:0,cars:[]},vehicle={...car(),z:14,vz:0}
  const incidents=new StreetIncidents(gotham,[],'full','empty')
  incidents.reset(traffic)
  incidents.impact({x:0,z:4,closing:20},0,{kind:'pylon'})
  incidents.impact({x:0,z:4,closing:2},0,{kind:'lamp',bolted:true})
  assert.ok(!incidents.warning())
  incidents.impact({x:0,z:4,closing:20},0,{kind:'lamp',bolted:true})
  for(let i=0;i<120;i++){
    traffic.time+=stepSize
    sim.step(stepSize,vehicle,traffic)
  }
  assert.ok(person.alarm.acted&&!above.alarm&&!beyond.alarm)
  assert.deepEqual(incidents.cues.map(c=>c.kind),['alarm'])
  assert.ok(!incidents.warning())
  assert.equal(sim.fallen.size,0)
})

function streetPair(roll,mode='full'){
  const a={...human(),x:-.8,role:'talk',partner:{x:1.6,z:0}}
  const b={...human(),x:.8,dx:-1,role:'talk',partner:{x:-1.6,z:0}}
  const witness={...human(),x:3.6,z:2.5,role:'phone'}
  const activity=streetActivity({people:[a,b,witness]},new CityProps(ground),ground,()=>actors[0])
  const traffic={time:3.18,cars:[]},vehicle={...car(),z:16,vz:0}
  const events=new StreetIncidents(gotham,[],mode,'normal',()=>roll)
  events.reset(traffic)
  const tick=(dt,horn=false)=>{
    for(let n=0;n<Math.round(dt/stepSize);n++){
      traffic.time+=stepSize
      activity.step(stepSize,vehicle,traffic,horn)
    }
  }
  tick(.08)
  return {a,b,witness,activity,events,tick}
}

test('a hold-up raises two open palms with bent elbows across the full range of character builds',()=>{
  const p={...human(),role:'talk',dx:0,dz:1}
  p.crime={victim:p,offender:{},kind:'hold-up',start:2}
  const pose={x:p.x,y:p.y,z:p.z,dx:0,dz:1,pace:0,stride:0}
  assert.equal(handsUp(p,2.3),0)
  const raised=handsUp(p,3.3)
  assert.equal(raised,1)
  const rows=new Float32Array(boneCount*12)
  for(const actor of actors){
    const {scale,lengths}=actor
    const points=animate(bodyPoints(),actor,p,pose,3.3)
    // An accidental grip request must not close either raised hand.
    boneRows(rows,0,actor,points,scale,0,true,raised)
    for(const [i,side,forearm] of [[2,1,3],[9,-1,8]]){
      const [shoulder,elbow,wrist]=points.slice(i,i+3)
      assert.ok(elbow.y<shoulder.y&&elbow.x*side>wrist.x*side)
      assert.ok(wrist.y>shoulder.y+.14&&wrist.x*side>.19)
      assert.ok(Math.abs(elbow.distanceTo(shoulder)-lengths[i+1]*scale)<1e-6)
      assert.ok(Math.abs(wrist.distanceTo(elbow)-lengths[i+2]*scale)<1e-6)
      // The inner face of each palm points forward after the twist.
      assert.ok(-side*rows[forearm*12+8]>.72,actor.id)
    }
    if(actor.grip)for(const bone of [fingers,fingers+1]){
      for(let j=0;j<12;j++)assert.ok(Math.abs(rows[bone*12+j]-rows[3*12+j])<1e-5)
    }
  }
  p.crime.fled=2.66
  const interrupted=handsUp(p,2.66)
  assert.ok(interrupted>0&&interrupted<1)
  assert.ok(handsUp(p,2.81)<interrupted)
  assert.equal(handsUp(p,3.7),0)
})

test('the masked figure keeps both hands on the prop and the flash follows its tip',()=>{
  const {activity,events,tick}=streetPair(.9)
  const scene=activity.crimes.scene
  const {offender,victim}=scene
  assert.ok(offender.hooded&&!victim.hooded)
  tick(1.22)
  const actor=actors[0],points=bodyPoints()
  animate(points,actor,offender,offender.pose,scene.start+1.28)
  assert.ok(points[4].distanceTo(points[11])<.11)
  assert.equal(handsUp(offender,scene.start+1.28),0)
  tick(.34)
  const shot=events.shot
  assert.ok(shot)
  animate(points,actor,offender,offender.pose,shot.time)
  const hand=points[4]
  assert.ok(shot.x>hand.x+.17&&shot.x<hand.x+.22)
  assert.ok(shot.y>hand.y&&shot.y<hand.y+.09)
  assert.ok(Math.abs(shot.z-hand.z)<.02)
  tick(6.25)
  assert.ok(!offender.crime&&offender.hooded)
  activity.reset()
  assert.equal(offender.hooded,false)
})

test('all three sidewalk incidents involve an existing pair, alert witnesses and release both actors',()=>{
  for(const [roll,kind] of [[.1,'snatch'],[.43,'fight'],[.94,'hold-up']]){
    const {a,b,witness,activity,events,tick}=streetPair(roll)
    const scene=activity.crimes.scene
    assert.equal(scene.kind,kind)
    assert.equal(a.crime,b.crime)
    assert.equal(a.pose.x,a.x)
    const p=scene.offender
    tick(.81)
    assert.ok(Math.abs(p.pose.x-p.x)>.14)
    tick(1.3)
    assert.ok(witness.alarm?.acted)
    assert.ok(events.cues.some(c=>c.kind==='scream'))
    assert.equal(events.cues.filter(c=>c.kind==='shot').length,kind==='hold-up'?1:0)
    assert.equal(!!scene.counter,kind==='fight')
    tick(1.62)
    assert.ok(scene.running&&Math.abs(p.pose.x-p.x)>2.5)
    assert.equal(activity.fallen.size,0)
    tick(5)
    assert.ok(!a.crime&&!b.crime&&!activity.crimes.scene)
    activity.reset()
    assert.ok(!a.move&&!b.look)
  }
})

test('a horn interrupts a hold-up before a shot, and quiet modes leave the conversation alone',()=>{
  const {activity,events,tick}=streetPair(.9)
  tick(.6)
  tick(.1,true)
  tick(2)
  assert.ok(activity.crimes.scene.running)
  assert.ok(!events.shot&&!events.cues.length)
  for(const mode of ['off','chases']){
    const {activity,a,b,tick}=streetPair(.9,mode)
    tick(6)
    assert.ok(!activity.crimes.scene&&!a.move&&!b.move)
  }
})
