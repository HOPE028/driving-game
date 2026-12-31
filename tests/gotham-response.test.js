import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {CityTour} from '../city-tour.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'
import {gothamDistricts} from '../city-starts.js'
import {countyStarts} from '../gotham-county.js'
import {StreetIncidents} from '../gotham-incidents.js'
import {heavyVehicles} from '../gotham-trucks.js'
import {stepWreck,tank,tankParts} from '../gotham-tanker.js'
import {initialize} from '../city-traffic.js'
import {vehicleHit} from '../impact-physics.js'
import {makeRoom,safeEntry} from '../gotham-dispatch.js'
import {chasePoint,chaseRoute,extendRoute} from '../gotham-chase-route.js'

const spec=CARS.find(c=>c.id==='r35')
const civilian=['family-sedan','estate-car','suv','delivery-van','family-minivan'].map(id=>({...spec,id}))
const fleet=[...civilian,...CARS,...heavyVehicles]
const starts=[...gothamDistricts,...countyStarts]
const tanker=heavyVehicles.find(s=>s.freight==='tanker')

function setup(id='county-neon',mode='full',density='normal'){
  const {layout,spawn}=starts.find(d=>d.id===id)
  let seed=2
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const tour=new CityTour(fleet,null,{layout,spawn,traffic:density})
  const events=tour.incidents=new StreetIncidents(layout,fleet,mode,density,random)
  const trial=new TimeTrial(new Vehicle(spec),{...layout,spawn,tour})
  const {traffic}=tour
  const player=trial.car
  function run(seconds){
    for(let i=0;i<Math.round(seconds/stepSize);i++)trial.step({})
  }
  return {tour,events,traffic,trial,player,run}
}

test('freight starts on highways, leaves a gap ahead and never uses an emergency vehicle as traffic',()=>{
  for(const id of ['trigate','brown','narrows','county-neon','gotham']){
    const {traffic,player}=setup(id,'off','rush')
    const trucks=traffic.cars.filter(c=>c.spec.freight)
    assert.ok(traffic.cars.every(c=>!c.spec.service),id)
    for(const car of trucks){
      assert.ok(car.road?.kind==='highway'||car.lane?.deck,id)
      assert.ok(!vehicleHit(car,player))
      assert.ok(car.spec.massKg>=9000)
    }
    if(id==='narrows')assert.ok(trucks.some(c=>Math.hypot(player.x-c.x,player.z-c.z)<180))
    if(id==='trigate'||id==='brown'){
      const visible=trucks.filter(c=>{
        const ahead=(player.x-c.x)*Math.sin(player.yaw)+(player.z-c.z)*Math.cos(player.yaw)
        return ahead>60&&Math.hypot(player.x-c.x,player.z-c.z)<184&&Math.abs(c.groundY-player.groundY)<8
      })
      assert.deepEqual(new Set(visible.map(c=>c.spec.freight)),new Set(['box','tanker']),id)
    }
  }
})

test('truck contact checks reach the bumpers and still separate the bridge from the street',()=>{
  const a={spec:tanker,x:0,z:0,yaw:0,groundY:0}
  const b={...a,z:9.36}
  assert.ok(vehicleHit(a,b))
  assert.ok(!vehicleHit(a,{...b,z:9.6}))
  assert.ok(!vehicleHit(a,{...b,groundY:4}))
})

test('successive dispatches change getaway model, formation and route without exceeding model reserves',()=>{
  const {events,traffic,player}=setup()
  traffic.cars.length=0
  const sizes=new Set(),models=new Set(),styles=new Set()
  for(let n=0;n<26;n++){
    for(let attempt=0;attempt<20&&!events.route;attempt++)events.dispatch(player)
    assert.ok(events.route)
    sizes.add(events.units.length-1)
    models.add(events.units[0].spec.id)
    styles.add(events.route.style)
    for(const car of events.units){
      assert.ok(events.units.filter(c=>c.spec===car.spec).length<=events.capacity(car.spec))
      assert.ok(Math.hypot(player.x-car.x,player.z-car.z)>54)
    }
    events.clear()
    assert.equal(traffic.cars.length,0)
  }
  assert.deepEqual(sizes,new Set([1,2,3]))
  assert.ok(models.size>=5)
  assert.ok(styles.size>=3)
})

test('cruisers brake at the actual wreck, even when the suspect slides ahead after the hit',()=>{
  const {events,traffic,player,run}=setup()
  traffic.cars.length=0
  for(let i=0;i<15&&!events.route;i++)events.dispatch(player)
  const [suspect,...patrols]=events.units
  assert.ok(patrols.length)
  traffic.dislodge(suspect)
  const dx=-Math.sin(suspect.yaw),dz=-Math.cos(suspect.yaw)
  Object.assign(suspect,{vx:dx*5,vz:dz*5,speed:5,forwardSpeed:5,yawRate:0})
  run(7)
  assert.ok(events.stop.at>suspect.s+1)
  assert.ok(!events.cues.some(c=>c.kind==='shot'))
  for(const cop of patrols){
    assert.ok(!cop.loose)
    assert.ok(cop.s<=events.stop.at-5)
    assert.ok(cop.speed<.5)
    assert.equal(cop.siren,0)
  }
})

test('a crushed tanker ignites once and calls for both crews, with no blasts in Off or Chases',()=>{
  const tankerCar={spec:tanker}
  const hit={x:3,z:8,closing:16}
  for(const mode of ['full','chaos','chases','off']){
    const {traffic,events,player}=setup('county-neon',mode)
    events.impact({...hit,closing:11},0,null,player,tankerCar)
    assert.equal(events.blasts.length,0)
    events.impact(hit,0,null,player,tankerCar)
    if(!events.full){
      assert.equal(events.blasts.length,0)
      assert.ok(!events.responders)
      continue
    }
    assert.deepEqual(new Set(events.responders.calls.keys()),new Set(['fire','medic']))
    const [blast]=events.blasts
    assert.ok(blast.power>1.4)
    assert.equal(events.warning(),blast)
    traffic.time+=4
    events.impact(hit,0,null,player,tankerCar)
    assert.equal(events.blasts.length,1)
    assert.equal(events.cues.filter(c=>c.kind==='blast').length,1)
  }
})

test('a hard crash produces debris and a medical call without setting ordinary vehicles on fire',()=>{
  for(const mode of ['chaos','full','chases','off']){
    const {player,traffic,events}=setup('county-neon',mode)
    const hit={x:player.x,z:player.z,closing:67,slide:4}
    const suspect={spec:civilian[0],response:'suspect',vx:7,vz:-4}
    events.impact(hit,0,null,player,suspect)
    events.impact(hit,0,null,suspect,player)
    assert.equal(events.contacts.length,1)
    assert.equal(events.contacts[0].power,1)
    assert.equal(events.contacts[0].vx,3.5)
    if(events.full)assert.deepEqual([...events.responders.calls.keys()],['medic'])
    for(const object of [{kind:'pole',bolted:true},{kind:'rail'},null]){
      traffic.time+=.25
      events.impact(hit,0,object,player)
    }
    assert.equal(events.blasts.length,0)
    assert.ok(!events.cues.some(c=>c.kind==='blast'))
    events.reset(traffic)
    assert.equal(events.contacts.length,0)
  }
})

test('a sliding scrape can spark, a parking nudge stays quiet and the effect pool expires',()=>{
  const {events,traffic,player}=setup('county-neon','off')
  events.impact({x:0,z:0,closing:2,slide:.5},0,null,player)
  assert.equal(events.contacts.length,0)
  for(let i=0;i<12;i++)events.impact({x:4*i,z:0,closing:2,slide:14},0,null,player)
  assert.equal(events.contacts.length,6)
  assert.equal(events.contacts.at(-1).slide,14)
  assert.equal(events.contacts.at(-1).power,0)
  traffic.time+=2
  events.step(stepSize,player)
  assert.equal(events.contacts.length,0)
})

test('the tank separates at its real pose and the lighter chassis stays in the collision solver',()=>{
  const {traffic,events,player,run}=setup('trigate','chaos','rush')
  events.next=200
  const truck=traffic.cars.find(c=>c.spec===tanker)
  assert.ok(truck)
  traffic.cars=[truck]
  const {x,z,yaw,groundY,vx,vz}=truck
  const hit=along=>({x:x+along*Math.sin(yaw),z:z+along*Math.cos(yaw),closing:19})
  events.impact(hit(-4),groundY,null,player,truck)
  assert.equal(events.blasts.length,0)
  events.impact(hit(1),groundY,null,player,truck)
  assert.ok(truck.loose&&traffic.loose.has(truck))
  assert.equal(truck.spec,truck.wreck.chassis)
  assert.equal(truck.wreck.loaded,tanker)
  assert.ok(truck.spec.massKg<tanker.massKg&&truck.spec.height<tanker.height)
  assert.equal(truck.spec.length,tanker.length)
  assert.ok(truck.body.vy>3&&Math.abs(truck.body.wr)>1)
  assert.ok(Math.hypot(truck.vx-vx,truck.vz-vz)>2)
  const [blast]=events.blasts
  assert.ok(blast.fuel)
  assert.ok(Math.abs(Math.hypot(blast.x-x,blast.z-z)-(tank.front+tank.rear)/2)<.1)
  const {pieces,source}=truck.wreck
  assert.equal(pieces.length,tankParts.length)
  assert.equal(pieces.filter(p=>p.piece.kind==='shell').length,9)
  assert.equal(pieces.filter(p=>p.piece.kind==='cap').length,2)
  const start=pieces.map(p=>p.pos.clone())
  const origin=source.clone()
  events.impact({...hit(1),closing:59},groundY,null,player,truck)
  assert.equal(events.blasts.length,1)
  run(.64)
  assert.ok(source.distanceTo(origin)>1)
  assert.ok(truck.wreck.trail[0].distanceTo(truck.wreck.trail.at(-1))>1)
  assert.ok(pieces.every((p,i)=>p.pos.distanceTo(start[i])>1&&Math.abs(p.rot.length()-1)<1e-5))
  assert.ok(pieces.some(p=>p.pos.y>groundY+6))
  run(9)
  assert.ok(pieces.every(p=>Number.isFinite(p.pos.length())&&p.asleep))
  assert.ok(pieces.some(p=>p.bounces>0))
  assert.equal(truck.wreck.moving,false)
  initialize(truck)
  assert.equal(truck.spec,tanker)
  assert.equal(truck.wreck,null)
})

// Start a controlled group in the same lanes that the live rush-hour
// simulation uses. Only the initial positions and speeds are staged.
function bridgeCrash(){
  const sim=setup('trigate','chaos','rush')
  const {events,traffic,player}=sim
  events.next=events.responders.next=200
  const truck=traffic.cars.find(c=>c.spec===tanker)
  const {road,direction,s}=truck
  const pool=traffic.cars.filter(c=>!c.spec.freight)
  traffic.cars=[]
  function place(along,side,speed,car=pool.pop(),type=spec){
    const station=s+along*direction,p=road.sample(station)
    const yaw=Math.atan2(-p.nz*direction,p.nx*direction)
    Object.assign(car,{road,direction,s:station,level:road.level,path:null,side:side*direction,
      spec:type,yaw,speed,goal:speed,cruise:speed,pace:.6,x:p.x+p.nx*direction*side,z:p.z+p.nz*direction*side,
      forwardSpeed:speed,vx:-speed*Math.sin(yaw),vz:-speed*Math.cos(yaw)})
    initialize(car)
    car.groundY=car.bottomY=p.y
    traffic.cars.push(car)
    return car
  }
  place(0,6.4,0,truck,tanker)
  function ignite(){
    const {x,z,yaw,groundY}=truck
    events.impact({x:x+Math.sin(yaw),z:z+Math.cos(yaw),closing:36},groundY,null,player,truck)
  }
  return {...sim,truck,place,ignite}
}

// Same road, two moving vehicles. Only their starting velocities
// and clearance are staged. CityTour resolves the impact and landing.
function sideStrike(side,across,model=CARS.find(c=>c.id==='batmobile')){
  const sim=bridgeCrash()
  const {truck,place,trial}=sim
  const {x,z,yaw}=truck
  const c=Math.cos(yaw),s=Math.sin(yaw)
  truck.vx=-21*s
  truck.vz=-21*c
  truck.speed=truck.forwardSpeed=truck.goal=truck.cruise=21
  const forward=33,angle=Math.atan2(across,forward)
  const gap=.5*(truck.spec.width+model.width*Math.cos(angle)+model.length*Math.sin(angle))+.36
  const car=place(-1,6.4-gap*side,Math.hypot(across,forward),undefined,model)
  car.yaw=yaw-angle*side
  car.vx=side*across*c-forward*s
  car.vz=-side*across*s-forward*c
  sim.traffic.dislodge(car)
  trial.car.wetness=1
  const slide=()=>((truck.x-x)*c-(truck.z-z)*s)*side
  return {...sim,car,slide}
}

test('each tanker flank slides intact then hits the deck before one rupture at its new position',()=>{
  for(const side of [-1,1]){
    const {events,truck,car,run,slide,traffic}=sideStrike(side,45)
    const {x,z}=truck
    run(.25)
    assert.ok(truck.loose&&events.rolling.has(truck))
    assert.equal(truck.spec,tanker)
    assert.ok(slide()>.76&&Math.abs(truck.roll)<.4)
    assert.equal(events.blasts.length,0)
    const first=events.rolling.get(truck)
    events.impact({x:truck.x,z:truck.z,closing:48},truck.groundY,null,car,truck)
    assert.equal(events.rolling.get(truck),first,'a pileup cannot restart or bypass the slide')
    run(.53)
    assert.ok(-side*truck.roll>1.1)
    assert.ok(!truck.wreck)
    assert.equal(events.blasts.length,0)
    run(.62)
    assert.ok(truck.wreck&&events.burned.has(truck))
    assert.equal(events.rolling.size,0)
    const [blast]=events.blasts
    assert.ok(first.landed>first.time+.6)
    assert.ok(blast.time-first.landed>=.18)
    assert.ok(events.cues.some(c=>c.kind==='collision'&&c.time===first.landed))
    assert.ok(events.contacts.some(c=>c.time===first.landed&&c.slide>5))
    assert.ok(Math.hypot(blast.x-x,blast.z-z)>12)
    assert.ok(truck.wreck.trail.at(-1).distanceTo(blast)<.01)
    assert.ok(traffic.loose.has(truck)&&!car.wreck)
    run(1.8)
    assert.equal(events.blasts.length,1)
    assert.ok(truck.wreck.pieces.every(p=>Number.isFinite(p.v.lengthSq()+p.pos.lengthSq())))
  }
})

test('a light sideswipe can settle upright and a restarted drive cancels an unfinished rollover',()=>{
  const {events,truck,run}=sideStrike(1,21)
  run(3.2)
  assert.ok(truck.loose&&!truck.wreck)
  assert.equal(events.rolling.size,0)
  assert.equal(events.blasts.length,0)
  const heavy=sideStrike(1,21,heavyVehicles.find(c=>c.freight==='box'))
  heavy.run(.19)
  assert.ok(heavy.events.rolling.has(heavy.truck),'more striking mass transfers more energy')
  heavy.events.reset(heavy.traffic)
  heavy.run(3.2)
  assert.equal(heavy.events.rolling.size,0)
  assert.equal(heavy.events.blasts.length,0)
})

test('a fuel blast can roll a passing car without throwing a heavy truck or traffic across the median or below',()=>{
  const {truck,place,ignite,traffic,run}=bridgeCrash()
  const side=place(-1,10.6,19)
  const heavy=place(-1,2.5,18,undefined,heavyVehicles.find(s=>s.freight==='box'))
  const beneath=place(-4,10.6,22)
  beneath.groundY-=10
  const opposite=place(0,-2.5,24)
  opposite.direction*=-1
  const far=place(34,10.6,24)
  ignite()
  assert.ok(side.loose&&side.body.vy>2&&Math.abs(side.body.wr)>3)
  assert.ok((heavy.body?.vy??0)<side.body.vy*.4)
  assert.ok(side.forwardSpeed>17,'blast preserves traffic momentum')
  assert.ok(!beneath.loose&&!opposite.loose&&!far.loose)
  traffic.cars=[side,heavy,truck]
  run(.44)
  assert.ok(side.overturned)
  assert.ok(!heavy.overturned)
  run(8)
  assert.ok(side.speed<.1&&Math.abs(side.body.vy)<.3)
})

test('a Trigate tanker wreck takes successive real hits from the queue without detonating the cars',()=>{
  const {place,ignite,events,traffic,run}=bridgeCrash()
  const first=place(-23,6.4,27),next=place(-35,6.4,27),last=place(-48,6.4,27)
  ignite()
  run(.4)
  assert.ok(first.speed>26&&!first.loose&&first.reactAt>traffic.time)
  const deadline=next.reactAt
  traffic.alertDrivers(first.x,first.groundY,first.z)
  assert.equal(next.reactAt,deadline)
  run(2.1)
  assert.ok(first.loose&&next.loose)
  assert.ok(last.speed<27)
  assert.ok(events.cues.filter(c=>c.kind==='collision').length>=2)
  assert.equal(events.blasts.length,1)
  assert.ok([first,next,last].every(c=>!c.wreck&&Number.isFinite(c.speed+c.yaw+c.lift)))
})

test('a driver too close to a new motorway queue hits it while a driver with room brakes safely',()=>{
  for(const speed of [12,31]){
    const {traffic,truck,place,run}=bridgeCrash()
    const follower=place(-29,6.4,speed)
    traffic.alertDrivers(truck.x,truck.groundY,truck.z)
    run(1.3)
    if(speed===31){
      assert.ok(follower.loose&&truck.loose)
      assert.ok(truck.speed>1,'momentum reaches the stopped truck')
    }else{
      assert.ok(!follower.loose&&!truck.loose)
      assert.ok(follower.speed<speed)
    }
  }
})

test('separate tanks can rupture in one impact and fragments disappear at the water surface',()=>{
  const {traffic,events}=setup('trigate','full','rush')
  const a=traffic.cars.find(c=>c.spec===tanker)
  const b={...a,index:400,body:null}
  traffic.cars.push(b)
  events.impact({x:a.x,z:a.z,closing:38},a.groundY,null,a,b)
  assert.equal(events.blasts.length,2)
  assert.notEqual(a.wreck.pieces[0].pos,b.wreck.pieces[0].pos)
  const sea={locate:()=>({water:true,tide:.04})}
  for(let i=0;i<9/stepSize;i++)stepWreck(a,stepSize,sea)
  assert.ok(a.wreck.pieces.every(p=>p.lost&&p.asleep&&p.pos.y<2))
  a.spec=spec
  initialize(a)
  assert.equal(a.spec,spec)
  assert.equal(a.wreck,null)
})

test('a service run starts outside the camera, attends its call and leaves with the siren off',()=>{
  for(const kind of ['fire','medic']){
    const {traffic,player,events,run}=setup()
    traffic.cars.length=0
    events.next=200
    const rescue=events.responders
    rescue.next=200
    rescue.request(kind,{x:player.x,y:player.groundY,z:player.z,yaw:player.yaw})
    events.inView=()=>true
    // With every approach in shot it can only enter beyond the draw limit.
    run(stepSize)
    for(const c of rescue.units)assert.ok(Math.hypot(player.x-c.x,player.z-c.z)>440)
    events.inView=()=>false
    for(let i=0;i<10&&!rescue.units.length;i++)run(1)
    const [car]=rescue.units
    assert.equal(car?.response,kind)
    run(1)
    assert.ok(car.siren>.5)
    for(let i=0;i<30&&car.attending==null;i++)run(1)
    assert.ok(car.attending!=null,kind)
    assert.ok(car.speed<1)
    const at=car.s
    run(14)
    assert.ok(car.returning&&car.s>at)
    assert.equal(car.siren,0)
    traffic.dislodge(car)
    events.reset(traffic)
    assert.equal(rescue.units.length,0)
    assert.ok(!traffic.cars.includes(car)&&!traffic.loose.has(car))
    assert.equal(rescue.calls.size,0)
  }
})

test('response vehicles wait for crossing traffic before entering but ignore the lower street',()=>{
  const spec=heavyVehicles.find(s=>s.service==='fire')
  const engine={spec,x:0,z:100,vx:0,vz:-17,yaw:0,groundY:12}
  const player={x:0,z:0}
  const crossing={spec,x:-21,z:74.5,vx:14,vz:0,yaw:-Math.PI/2,groundY:12}
  assert.equal(safeEntry(engine,player,{cars:[crossing]}),false)
  assert.equal(safeEntry(engine,player,{cars:[{...crossing,groundY:0}]}),true)
  assert.equal(safeEntry(engine,{x:1,z:99},{cars:[]}),false)
})

test('a service call avoids a head-on pursuit corridor but can use the other deck',()=>{
  const spec=heavyVehicles.find(s=>s.service==='fire')
  const path=(dir,y)=>Array.from({length:91},(_,i)=>({s:i*3,x:0,y,z:dir*(i*3-135),dx:0,dz:dir}))
  const route={path:path(1,0)}
  const player={x:32,z:7}
  const unit={spec,x:0,z:-135,vx:0,vz:16,yaw:Math.PI,groundY:0,s:0,route}
  const suspect={spec:tanker,x:0,z:135,vx:0,vz:-23,yaw:0,s:0,response:'suspect',groundY:0}
  const traffic={cars:[suspect],incidents:{route:{path:path(-1,0)}}}
  assert.equal(safeEntry(unit,player,traffic),false)
  // A crew stopping before the overlap will continue after the call.
  unit.at=37
  suspect.at=52
  assert.equal(safeEntry(unit,player,traffic),false)
  traffic.incidents.route.path=path(-1,12)
  assert.equal(safeEntry(unit,player,traffic),true)
})

test('an oncoming fire engine across the median cannot cancel a pull-over for an ambulance',()=>{
  const car={spec,x:2,z:0,yaw:0,speed:0,groundY:1,lane:{deck:true,offset:-2}}
  const traffic={cars:[car],time:4}
  function approach(kind,x,dir,s,speed){
    const z=dir*(s-100)
    const unit={response:kind,spec:heavyVehicles.find(v=>v.service===kind),x,z,yaw:dir>0?Math.PI:0,s,speed,groundY:1}
    const path=Array.from({length:201},(_,s)=>({s,x,z:dir*(s-100),y:1,dx:0,dz:dir}))
    makeRoom(traffic,[unit],{path,deck:true},{})
  }
  approach('medic',4,-1,80,16)
  assert.ok(car.pull<0)
  const pull=car.pull
  assert.ok(car.yieldUntil>traffic.time)
  approach('fire',-3.2,1,78,0)
  assert.equal(car.pull,pull)
})

test('a driver yielding space to a convoy waits before overtaking a stopped car',()=>{
  const {traffic,player}=setup('narrows','off')
  const car=traffic.cars.find(c=>c.lane.deck&&c.lane.adjacent&&c.s>90&&c.lane.length-c.s>170)
  assert.ok(car)
  const {lane}=car
  traffic.cars=[car]
  car.ahead=lane.adjacent.last=null
  lane.last=car
  car.speed=13
  Object.assign(player,{x:car.x-45*Math.sin(car.yaw),z:car.z-45*Math.cos(car.yaw),yaw:car.yaw,groundY:car.groundY})
  car.giveWay=9
  car.pull=.6
  car.yieldUntil=traffic.time+1
  traffic.step(stepSize,player)
  assert.equal(car.lane,lane)
  traffic.time+=2
  traffic.step(stepSize,player)
  assert.equal(car.lane===lane.adjacent,true)
})

test('a pursuit can be followed past the planning distance and out of East Tunnel onto the street',()=>{
  const {spawn,layout}=starts.find(s=>s.id==='narrows')
  const route=chaseRoute(layout,spawn,'pass',()=>.42)
  const plan=route.length
  const leader={s:plan-305,loose:true}
  extendRoute(layout,route,leader)
  assert.equal(route.length,plan)
  const before=chasePoint(route,leader.s)
  leader.loose=false
  extendRoute(layout,route,leader)
  assert.deepEqual(chasePoint(route,leader.s),before)
  assert.ok(route.length>plan+1500)
  assert.ok(chasePoint(route,plan).limit>18)
  for(let i=0;i<4&&!route.streetAt;i++){
    leader.s=route.length-315
    extendRoute(layout,route,leader)
  }
  assert.ok(route.streetAt>plan+1700)
  for(let s=plan-24;s<route.streetAt+260;s+=3){
    const p=chasePoint(route,s)
    const road=layout.locate(p.x,p.z,p.level)
    assert.equal(road.surface,'asphalt')
    assert.ok(Math.abs(road.baseY-p.y)<.42)
    assert.ok(p.limit>3)
    assert.equal(!!layout.wallContact({...p,yaw:Math.atan2(-p.dx,-p.dz),groundY:p.y,spec}),false)
  }
})

test('a siren stuck behind the driver releases a distant junction and reserves it on approach',()=>{
  const front={x:0,z:0,groundY:0,s:0,spec,speed:0,response:'police'}
  const path=Array.from({length:141},(_,s)=>({x:0,y:0,z:-s,dx:0,dz:-1,s}))
  const end={node:{x:0,z:-84}}
  const traffic={time:7,cars:[{spec,x:-20,z:-84,groundY:0,speed:0,yaw:-Math.PI/2,lane:{end}}]}
  makeRoom(traffic,[front],{path},{})
  assert.equal(end.yieldUntil,undefined)
  Object.assign(front,{s:48,z:-48,speed:15})
  makeRoom(traffic,[front],{path},{})
  assert.ok(end.yieldUntil>traffic.time)
  Object.assign(front,{s:76,z:-76,stopped:traffic.time,speed:0})
  traffic.time+=3
  makeRoom(traffic,[front],{path},{})
  assert.ok(end.yieldUntil<traffic.time)
})

test('a convoy eases around a stopped oncoming bumper and follows a wide car in its own lane',()=>{
  const front={x:0,z:0,groundY:0,s:0,spec,speed:11,response:'police'}
  const player={x:2,z:-40,yaw:Math.PI,spec:CARS.find(c=>c.id==='batmobile'),speed:0,groundY:0}
  const traffic={cars:[front],time:3}
  for(const [x,yaw] of [[2,Math.PI],[2,0],[0,Math.PI]]){
    player.x=x
    player.yaw=yaw
    const route={path:Array.from({length:101},(_,s)=>({x:0,z:-s,y:0,s,dx:0,dz:-1,grade:0,limit:20}))}
    makeRoom(traffic,[front],route,player)
    makeRoom(traffic,[front],route,player)
    assert.equal(route.path[0].x,0)
    assert.equal(route.path[80].x,0)
    if(x&&yaw){
      assert.equal(front.hold,Infinity)
      for(let s=34;s<=46;s+=.5){
        const p=chasePoint(route,s)
        assert.ok(p.x<-.14&&p.x>-.68)
        assert.ok(!vehicleHit({...front,...p,yaw:Math.atan2(-p.dx,-p.dz)},player))
      }
    }else{
      assert.ok(front.hold<36)
      assert.equal(route.path[40].x,0)
    }
  }
})

test('a convoy reaching the end of Town Hall continues on the paved fork',()=>{
  const {layout}=starts.find(s=>s.id==='county-neon')
  const road=layout.network.streets.find(r=>r.name==='Town Hall')
  const path=Array.from({length:141},(_,i)=>{
    const q=road.sample(road.length-429+i*3)
    return {x:q.x,z:q.z,y:q.y,s:i*3,dx:q.nz,dz:-q.nx,level:0,limit:16}
  })
  const route={path,length:420,exit:{road,s:road.length-9,dir:1,ahead:9}}
  const first=path[0],join=path.at(-1)
  extendRoute(layout,route,{s:160})
  assert.equal(path[0],first)
  assert.ok(route.length>join.s+100)
  assert.notEqual(route.exit.road,road)
  for(let i=141;i<161;i++){
    const a=path[i-1],b=path[i]
    assert.ok(b.s>a.s&&b.s-a.s<4)
    assert.equal(layout.locate(b.x,b.z,b.level).surface,'asphalt')
  }
})

test('an attending fire engine releases the next crossing and still protects its own lane',()=>{
  const spec=heavyVehicles.find(c=>c.service==='fire')
  const engine={spec,response:'fire',s:90,x:0,z:10,yaw:0,speed:0,groundY:0}
  const path=Array.from({length:170},(_,s)=>({x:0,z:100-s,s,y:0,dx:0,dz:-1}))
  const crossing={spec:civilian[0],x:-24,z:-19,yaw:-Math.PI/2,speed:8,groundY:0}
  const traffic={time:5,cars:[crossing]}
  makeRoom(traffic,[engine],{path},{})
  assert.ok(crossing.yieldUntil>traffic.time)
  engine.attending=traffic.time
  traffic.time+=2
  makeRoom(traffic,[engine],{path},{})
  assert.ok(crossing.yieldUntil<traffic.time)
  crossing.z=9
  makeRoom(traffic,[engine],{path},{})
  assert.ok(crossing.yieldUntil>traffic.time)
})

test('a pursuit leaves room for an oncoming turn to finish before moving off',()=>{
  const unit={spec,response:'suspect',s:90,x:0,z:10,yaw:0,speed:0,groundY:0}
  const path=Array.from({length:170},(_,s)=>({x:0,z:100-s,s,y:0,dx:0,dz:-1}))
  const other={spec:civilian[0],x:1,z:-2,yaw:Math.PI-.55,speed:0,groundY:0,
    road:{},path:{progress:12,road:{}},nearby:[]}
  const traffic={time:9,cars:[other]}
  makeRoom(traffic,[unit],{path},{})
  assert.equal(unit.hold,unit.s)
  assert.ok(other.clearUntil>traffic.time)
  other.x=5
  traffic.time++
  makeRoom(traffic,[unit],{path},{})
  assert.equal(unit.hold,Infinity)
})

test('a slip turning short of the emergency lane can proceed while a crossing turn yields',()=>{
  const unit={spec,response:'police',s:90,x:0,z:10,yaw:0,speed:7,groundY:0}
  const path=Array.from({length:170},(_,s)=>({x:0,z:100-s,s,y:0,dx:0,dz:-1}))
  const points=[{x:-25,z:2},{x:-12,z:1},{x:-8,z:-6}]
  const car={spec:civilian[1],x:-30,z:2,yaw:-Math.PI/2,speed:6,groundY:0,
    direction:1,road:{},s:0,path:{road:{},start:5,progress:0,length:22,points}}
  const traffic={time:6,cars:[car]}
  makeRoom(traffic,[unit],{path},{})
  assert.ok(!car.yieldUntil)
  points.push({x:2,z:-6})
  makeRoom(traffic,[unit],{path},{})
  assert.ok(car.yieldUntil>traffic.time)
})

test('a straight crossing holds its lateral clearance until the fire engine has passed',()=>{
  const spec=heavyVehicles.find(c=>c.service==='fire')
  const engine={spec,response:'fire',s:90,x:0,z:10,yaw:0,speed:0,groundY:0}
  const path=Array.from({length:170},(_,s)=>({x:0,z:100-s,s,y:0,dx:0,dz:-1}))
  const car={spec:civilian[2],x:2,z:-11,yaw:Math.PI,speed:10,groundY:0,crossing:true,path:{turn:0}}
  const traffic={time:5,cars:[car]}
  makeRoom(traffic,[engine],{path},{})
  assert.ok(car.yieldUntil>traffic.time&&car.pull<-.5)
  traffic.time+=1
  car.path.turn=1
  makeRoom(traffic,[engine],{path},{})
  assert.ok(car.yieldUntil<traffic.time)
})

test('imported cruisers only appear on dispatch and lead every marked formation',()=>{
  const {spawn,layout}=starts.find(d=>d.id==='county-neon')
  const patrol={...spec,id:'patrol-sedan',patrol:true}
  const models=[...fleet,patrol]
  const tour=new CityTour(models,null,{layout,spawn,traffic:'rush'})
  const events=tour.incidents=new StreetIncidents(layout,models,'chaos','rush',()=>.55)
  const trial=new TimeTrial(new Vehicle(spec),{...layout,spawn,tour})
  assert.ok(tour.traffic.cars.every(c=>c.spec!==patrol&&c.passenger!==patrol))
  assert.equal(events.capacity(patrol),1)
  tour.traffic.cars.length=0
  for(let i=0;i<10&&!events.route;i++)events.dispatch(trial.car)
  assert.equal(events.units[1]?.spec,patrol)
  assert.equal(events.units.filter(c=>c.spec===patrol).length,1)
})

test('a tanker carries the strike into its flame direction and lands without balancing on a bumper',()=>{
  const {truck,events,player,run}=bridgeCrash()
  const {x,z,yaw,groundY}=truck
  events.impact({x:x-2*Math.sin(yaw),z:z-2*Math.cos(yaw),closing:54},groundY,null,player,truck)
  const blast=events.blasts[0]
  assert.ok(blast.fuel)
  assert.equal(blast.yaw,yaw)
  assert.equal(blast.origin,-1)
  run(.52)
  assert.ok(truck.lift>.55)
  run(4)
  assert.ok(Math.abs(truck.lift)<1)
  assert.ok(Math.abs(Math.sin(truck.pitch))<.25)
})
