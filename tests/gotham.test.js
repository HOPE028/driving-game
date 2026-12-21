import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {citySettings,citySetup,gothamDistricts,trafficChoices,validCitySetup} from '../city-starts.js'
import {gotham as g} from '../gotham-layout.js'
import {buildingFaces,decodeBuildings} from '../gotham-buildings.js'
import {CityProps} from '../city-props.js'
import {CityTraffic,green} from '../city-traffic.js'
import {CrashRecovery} from '../crash-recovery.js'
import {CityTour} from '../city-tour.js'
import {nextLight} from '../city-hud.js'
import {layoutFor} from '../layout.js'
import {mapStart,trackInfo,tourCourse} from '../tracks.js'
import {stepSize,TimeTrial} from '../session.js'
import {Vehicle} from '../physics.js'
import {CARS} from '../cars.js'

const data=readFileSync(new URL('../models/gotham.bin',import.meta.url))
const buildings=decodeBuildings(data.buffer)
const spec=CARS.find(c=>c.id==='batmobile')
const large={length:5.2,width:2.3}
const offsets=[-6,-2,2,6]

test('Gotham locks night without changing the Hikari time or race preferences',()=>{
  const prefs={night:false,cityDrive:{district:'gotham',night:false}}
  const launch=citySettings(prefs)
  assert.ok(launch.night)
  assert.equal(prefs.night,false)
  assert.equal(prefs.cityDrive.night,false)
  assert.equal(citySettings({...prefs,cityDrive:{...prefs.cityDrive,district:'central'}}).night,false)
  assert.ok(validCitySetup(citySetup(prefs.cityDrive)))
  assert.ok(!validCitySetup({...citySetup(prefs.cityDrive),district:'unknown'}))
})

for(const {name,spawn} of gothamDistricts)test(name+' starts on a clear lane at every traffic density',()=>{
  const truck=CARS.find(c=>c.id==='raptor')
  let prior=-1
  for(const [traffic] of trafficChoices){
    const tour=new CityTour([truck],null,{layout:g,traffic,spawn})
    const trial=new TimeTrial(new Vehicle(truck),{...g,spawn,tour})
    const {car,road}=trial
    assert.equal(road.surface,'asphalt')
    assert.equal(g.wallContact(car),null)
    assert.ok(Math.abs(car.groundY-road.baseY)<.02)
    const cars=tour.traffic.cars
    if(traffic==='empty')assert.equal(cars.length,0)
    assert.ok(cars.length>prior)
    prior=cars.length
    for(const other of cars)assert.ok(Math.hypot(other.x-car.x,other.z-car.z)>18)
    for(let i=0;i<24;i++)trial.step({throttle:.7})
    assert.ok(!car.damage&&trial.distance>0)
  }
})

test('the packed Midtown district keeps the survey outlines inside the trimmed lots',()=>{
  assert.ok(data.length<100000)
  assert.ok(buildings.length>1300)
  const occupied=new Set()
  for(const {lot,height,ring} of buildings){
    assert.ok(height>=4&&ring.length>=3)
    if(lot<0)continue
    occupied.add(lot)
    const block=g.blocks[lot]
    for(const [x,z] of ring)for(const edge of block.edges){
      const setback=(z-edge.z)*edge.dx-(x-edge.x)*edge.dz
      assert.ok(setback>=3.72)
    }
  }
  assert.ok(occupied.size>=80)
  for(const bad of [new ArrayBuffer(0),new ArrayBuffer(24),data.buffer.slice(0,-1)]){
    assert.throws(()=>decodeBuildings(bad),/Invalid Gotham/)
  }
})

test('all four lanes across the grid and both sides of Broadway clear building shells',()=>{
  const props=new CityProps()
  for(const building of buildings)buildingFaces(building,building.height,props)
  const visited=new Set([g.nodes[0]])
  let distance=0
  for(const {a,b} of g.roads){
    const len=Math.hypot(b.x-a.x,b.z-a.z)
    distance+=len
    const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len,yaw=Math.atan2(-dx,-dz)
    for(const offset of offsets)for(let d=0;d<len;d+=2.5){
      const x=a.x+d*dx-offset*dz,z=a.z+d*dz+offset*dx
      const car={x,z,yaw,spec:large}
      assert.equal(g.locate(x,z).surface,'asphalt')
      assert.equal(props.contact(car),null)
      assert.equal(g.wallContact(car),null)
    }
  }
  assert.ok(distance>27000)
  for(const node of visited)for(const {a,b} of g.roads){
    if(a===node)visited.add(b)
    if(b===node)visited.add(a)
  }
  for(const node of [...g.nodes,...g.broadway])assert.ok(visited.has(node))
  const edge=g.blocks.find(b=>b.side===1&&b.j===2).edges.find(e=>Math.abs(e.dx*e.dz)>.1&&e.len>17)
  const x=edge.x+edge.dx*8,z=edge.z+edge.dz*8
  assert.equal(g.heightNear(x+edge.dz,z-edge.dx),0)
  assert.equal(g.heightNear(x-edge.dz,z+edge.dx),.15)
})

test('diagonal walls block the camera on their face and leave both side alleys clear',()=>{
  const props=new CityProps()
  props.addBox(0,0,32,1,20,-Math.PI/4)
  assert.equal(props.contact({x:6,z:-6,yaw:0,spec:large}),null)
  assert.ok(props.contact({x:6,z:6,yaw:0,spec:large}))
  const clear=props.clipCamera({x:1,z:-6},{x:9,z:2})
  assert.deepEqual(clear,{x:9,z:2})
  const blocked=props.clipCamera({x:5,z:-5},{x:-5,z:5})
  assert.ok(Math.abs(blocked.x-.88/Math.SQRT2)<1e-6)
})

test('both ends of the divided highway meet the grid and the entire deck supports all lanes',()=>{
  const {highway}=g
  assert.ok(highway.length>5000)
  assert.equal(highway.route[0],highway.a)
  assert.equal(highway.route.at(-1),highway.b)
  let lastHeight=0
  for(let i=0;i<highway.length;i+=2){
    const p=highway.sample(i),yaw=Math.atan2(-p.nz,p.nx)
    assert.ok(Math.abs(p.y-lastHeight)<.18)
    lastHeight=p.y
    for(const offset of offsets){
      const x=p.x+offset*p.nx,z=p.z+offset*p.nz
      const level=highway.levelAt(i)
      assert.equal(g.locate(x,z,level).surface,'asphalt')
      assert.ok(Math.abs(g.heightNear(x,z,level)-p.y)<.02)
      assert.equal(g.wallContact({x,z,yaw,spec:large,groundY:p.y}),null)
    }
  }
  assert.equal(lastHeight,0)
  // The deck query extends past the rail. Keep the outside sidewalk
  // raised and leave the actual ramp entrance level with the street.
  assert.equal(g.heightNear(17,highway.north.z-2),.15)
  assert.equal(g.heightNear(highway.east.x+2,17),.15)
  const p=highway.sample(1360)
  assert.ok(g.wallContact({...p,spec:large,yaw:-Math.PI/2}))
  assert.equal(g.district(p.x,p.z),'Narrows Bridge')
  assert.equal(g.district(900,1),'East Tunnel')
  assert.equal(g.locate(900,1).covered,true)
  assert.equal(g.locate(1040,1).covered,false)
  for(const {x,z} of [highway.north,highway.east]){
    assert.equal(g.heightNear(x,z),0)
    assert.equal(g.wallContact({x,z,yaw:0,spec:large}),null)
  }
})

test('traffic drives on the right, follows grade, respects lights and transitions at each ramp',()=>{
  const sim=new CityTraffic(spec,false,'normal',g.spawn,g)
  const deck=sim.cars.filter(c=>c.lane.deck)
  for(const road of [g.highway,g.bay.artery]){
    assert.equal(new Set(deck.filter(c=>c.lane.deck===road).map(c=>c.lane)).size,4)
  }
  const from=new Map(deck.map(c=>[c,c.lane.reverse]))
  const seen=new Set()
  for(let i=0;i<60/stepSize;i++){
    sim.step(stepSize)
    if(i%60)continue
    for(const car of sim.cars){
      assert.ok(Number.isFinite(car.yaw)&&car.lane.offset<0)
      assert.ok(Math.abs(g.heightNear(car.x,car.z,g.trafficLevel(car))-car.groundY)<.05)
      assert.equal(g.wallContact(car),null)
    }
    for(const car of deck)if(!car.lane.deck)seen.add(from.get(car))
  }
  assert.equal(seen.size,2)
  const light=nextLight({...g.spawn,spec},0,g)
  assert.equal(light.green,green(light.node,'z',0))
  assert.equal(light.node.cross,'48th St')
  assert.equal(nextLight({...g.spawn,spec,yaw:Math.PI/2},0,g),null)
})

test('a reset on the bridge keeps the driver on the right facing along traffic',()=>{
  const car=new Vehicle(spec)
  const trial=new TimeTrial(car,g)
  const span=g.highway.sample(1660)
  for(const direction of [1,-1]){
    car.reset(span.x,span.z+direction*6,-direction*Math.PI/2)
    const recovery=new CrashRecovery(trial)
    assert.equal(recovery.recover(trial),true)
    assert.ok(trial.road.lateral*direction>0)
    assert.ok(-Math.sin(car.yaw)*direction>.99)
    assert.ok(Math.abs(car.x-span.x)<15)
    assert.equal(trial.road.baseY,27)
    assert.equal(g.wallContact(car),null)
  }
})

test('expressway traffic can rejoin its own lane via legal city turns',()=>{
  const traffic=new CityTraffic(spec,false,'normal',g.spawn,g)
  for(const start of traffic.lanes.filter(l=>l.deck)){
    const visited=new Set()
    let lane=start
    do{
      assert.ok(!visited.has(lane))
      visited.add(lane)
      assert.ok(lane.returnPath)
      assert.ok([lane.bend,lane.straight].includes(lane.returnPath))
      lane=lane.returnPath.exit
    }while(lane!==start)
    assert.ok(visited.size>10)
  }
})

test('Gotham is an untimed night drive and changing back to a circuit restores lap timing',()=>{
  assert.equal(layoutFor('gotham'),g)
  assert.equal(trackInfo('gotham'),undefined)
  assert.equal(tourCourse(g.id).name,'Gotham City')
  assert.deepEqual(mapStart(g,20),[])
  const trial=new TimeTrial(new Vehicle(spec),{...g,tour:new CityTour([spec],null,{layout:g,spawn:g.spawn})})
  assert.ok(trial.track.night&&trial.touring)
  assert.equal(g.district(trial.car.x,trial.car.z),'Times Square')
  for(let i=0;i<180;i++)trial.step({throttle:1})
  assert.ok(trial.distance>2&&trial.car.z<g.spawn.z)
  assert.ok(!trial.records&&!trial.canReplay)
  trial.reset()
  assert.equal(trial.distance,0)
  trial.setTrack(layoutFor('tsukuba'))
  assert.ok(!trial.touring&&trial.records)
})
