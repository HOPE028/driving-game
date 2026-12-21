// Optional longer drive without a WebGL context. Feed only steering and
// pedals to the actual 120 Hz game. The centreline is a target for the
// driver, never assigned to the car once the trip has started.
import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'
import {CityTour} from '../city-tour.js'
import {city} from '../city-layout.js'
import {gotham} from '../gotham-layout.js'
import {county} from '../gotham-county.js'
import {roadSample} from '../gotham-expressway.js'
import {nextLight} from '../city-hud.js'
import {districtFor} from '../city-starts.js'
import {cityDriver} from './city-driver.js'
import {coastLoop,valleyLoop} from '../city-routes.js'

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi))
function drive(route,id,rain,layout=city){
  const spec=CARS.find(c=>c.id===id)
  const track={...layout,spawn:route.sample(0),tour:new CityTour([],null,{traffic:'empty',layout})}
  const trial=new TimeTrial(new Vehicle(spec),track),car=trial.car
  car.wetness=rain?1:0
  let s=0,contact=0,worst=0,highest=0,covered=0
  trial.onContact=(x,z,speed)=>{contact=Math.max(contact,speed)}
  for(let i=0;i<1600/stepSize&&s<route.length;i++){
    const point=route.sample(s)
    const dx=point.x-car.x,dz=point.z-car.z
    const along=-dx*Math.sin(point.yaw)-dz*Math.cos(point.yaw)
    const lateral=Math.abs(dx*Math.cos(point.yaw)-dz*Math.sin(point.yaw))
    const reach=clamp(4+car.speed*.54,5,17)
    const aim=route.sample(s+reach),turn=route.sample(s+reach*1.7)
    const diff=Math.atan2(car.x-aim.x,car.z-aim.z)-car.yaw
    const angle=turn.yaw-point.yaw
    const bend=Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))
    const target=Math.min(point.speed,turn.speed+1,Math.sqrt(6*reach*1.7/Math.max(.015,bend)))
    const speed=Math.max(2,car.speed)
    trial.step({
      steer:clamp((3.6+Math.min(30,speed)*.07)*Math.sin(diff)-.057*car.yawRate,-1,1),
      throttle:clamp(.12+(target-speed)*.43,0,1),
      brake:clamp((speed-target-.26)*.19,0,1)
    })
    s+=clamp(car.speed*stepSize-along*.15,-.12,.46)
    worst=Math.max(worst,lateral)
    highest=Math.max(highest,car.groundY)
    covered+=layout.tunnelShade(car)*stepSize
  }
  assert.ok(s>=route.length)
  assert.ok(Math.abs(trial.distance-route.length)<route.length*.01)
  assert.equal(trial.elapsed,0)
  assert.equal(car.damage,0)
  assert.equal(contact,0)
  assert.ok(worst<2)
  if(layout===gotham&&!route.bay){
    assert.ok(highest>26)
    assert.ok(covered>6)
  }
  if(route===valleyLoop){
    assert.ok(highest>48)
    assert.ok(covered>14)
  }
}

for(const [id,rain] of [['r35',false],['raptor',true]]){
  test(id+' completes the mountain and seaside loops in '+(rain?'rain':'the dry'),()=>{
    drive(valleyLoop,id,rain)
    drive(coastLoop,id,rain)
  })
}

for(const direction of [1,-1]){
  test('Batmobile drives the wet Gotham expressway from '+(direction===1?'the park':'52nd Street'),()=>{
    const {length,sample}=gotham.highway
    drive({length,sample(s){
      const p=sample(direction===1?s:length-s)
      return {x:p.x+direction*2*p.nx,z:p.z+direction*2*p.nz,
        yaw:Math.atan2(-direction*p.nz,direction*p.nx),speed:30}
    }},'batmobile',true,gotham)
  })
}

for(const direction of [1,-1]){
  test('Batmobile drives the whole harbor road '+(direction>0?'eastbound':'westbound')+' in rain',()=>{
    const {length,sample}=gotham.bay.artery
    drive({bay:true,length,sample(s){
      const p=sample(direction===1?s:length-s)
      return {x:p.x+direction*6*p.nx,z:p.z+direction*6*p.nz,
        yaw:Math.atan2(-direction*p.nz,direction*p.nx),speed:37}
    }},'batmobile',true,gotham)
  })
}

// Include both merging lanes. A clear centreline alone would miss
// barriers or steps across a fork, especially on a bank or a flyover.
for(const d of gotham.bay.ramps){
  test('Batmobile clears '+d.name+' connector '+(d.from.number??'return')+' in rain',()=>{
    const path=[...d.from.path.slice(0,-1),...d.line,...d.to.path.slice(1)]
    let length=0
    const line=path.map(({x,z,y},i)=>{
      const a=path[Math.max(0,i-1)],b=path[Math.min(i+1,path.length-1)]
      const ds=Math.hypot(b.x-a.x,b.z-a.z)
      length+=Math.hypot(x-a.x,z-a.z)
      return {x,y,z,s:length,nx:(a.z-b.z)/ds,nz:(b.x-a.x)/ds}
    })
    drive({bay:true,length,sample(s){
      const p=roadSample(line,s)
      return {x:p.x,z:p.z,yaw:Math.atan2(-p.nz,p.nx),level:d.access?.exit?4:undefined,speed:18}
    }},'batmobile',true,gotham)
  })
}

test('the benchmark driver makes room for an oncoming turn before entering the junction',()=>{
  const car={spec:CARS[0],x:-2,z:0,yaw:0,speed:13.2}
  const lane={dx:0,dz:1,length:100,offset:2,end:{node:{x:0,z:-40}}}
  const other={x:2,z:-62,vx:0,vz:10,speed:10,lane,s:87.5,path:{turn:-1}}
  const tour={options:{layout:city},traffic:{cars:[other]}}
  const drive=cityDriver({spawn:car,tour},()=>({green:true}))
  assert.ok(drive({car}).brake)
  other.speed=other.vz=0
  assert.ok(!drive({car}).brake)
  other.crossing=true
  assert.ok(drive({car}).brake)
  car.z=-35
  assert.ok(!drive({car}).brake)
})

test('the Hikari benchmark joins the curb lane and follows through traffic before turning left',()=>{
  const traffic={cars:[]},tour={options:{layout:city},traffic}
  const car={spec:CARS[0],speed:6,groundY:0}
  const drive=cityDriver({spawn:city.spawn,tour},()=>({green:true}))
  function at(x,z,yaw){
    Object.assign(car,{x,z,yaw})
    return drive({car})
  }
  const start=at(-2,0,0)
  assert.ok(start.steer>0&&start.steer<.5)
  assert.ok(Math.abs(at(-6,-100,0).steer)<.01)
  // Follow the outside lane around the north and west boulevards.
  at(-6,-691,0)
  at(-614,-691,Math.PI/2)
  at(-614,622,Math.PI)
  const approach=()=>at(-25,622,-Math.PI/2)
  assert.ok(Math.abs(approach().steer)<.01)
  assert.ok(!approach().brake)
  traffic.cars.push({spec:CARS.find(c=>c.id==='raptor'),x:-17,z:622,groundY:0,vx:0,vz:0})
  assert.ok(approach().brake)
  traffic.cars[0].z=626
  assert.ok(!approach().brake)
})

test('the Hikari benchmark follows a queue around a left turn',()=>{
  const car={spec:CARS[0],x:-6,z:-684,yaw:0,speed:4,groundY:0}
  const traffic={cars:[]},tour={options:{layout:city},traffic}
  const drive=cityDriver({spawn:city.spawn,tour},()=>null)
  assert.ok(!drive({car}).brake)
  // The leader has just turned west and the rest of the queue has stopped.
  const lead={spec:CARS.find(c=>c.id==='s13'),x:-9,z:-691,groundY:0,vx:0,vz:0}
  traffic.cars.push(lead)
  assert.ok(drive({car}).brake)
  lead.vx=-7
  assert.ok(!drive({car}).brake)
})

test('the Aparo benchmark yields to through traffic before turning left onto the Crosstown ramp',()=>{
  const road=gotham.bay.artery,traffic={cars:[]}
  const drive=cityDriver({tour:{options:{layout:gotham},traffic}},()=>null,{},true)
  const car={spec:CARS[8],yaw:0,yawRate:0,speed:4}
  function follow(x,z){
    car.x=x;car.z=z
    return drive({car})
  }
  // Follow the route to the last junction without waiting for a signal.
  for(let s=road.crossLength+590;s<road.length;s+=5){
    const p=road.sample(s)
    follow(p.x+2*p.nx,p.z+2*p.nz)
  }
  const ramp=gotham.bay.ramps.find(r=>r.access?.name==='Seventh Avenue'&&
    !r.access.exit&&r.access.side===1)
  const east=road.sample(road.length),turn=ramp.access.at.z
  // A right turn from the median lane would cut across a car
  // travelling straight in the curb lane when both get green.
  car.yaw=Math.PI/2
  for(let x=east.x;x>2;x-=5){
    const keys=follow(x,east.z-6)
    if(x>20)assert.ok(Math.abs(keys.steer)<.01)
  }
  car.yaw=0
  for(let z=east.z-6;z>turn+10;z-=5)follow(2,z)
  assert.ok(!follow(2,turn+10).brake)
  traffic.cars.push({x:-2,z:turn-15,vx:0,vz:12})
  assert.ok(follow(2,turn+10).brake)
  traffic.cars[0].z=turn+5
  assert.ok(!follow(2,turn+10).brake)
})

// Measure progress through real traffic independent of the signal phase.
for(const [layout,start] of [[city,'central'],[gotham,'narrows'],[gotham,'aparo']]){
  test(layout.id+' benchmark leaves '+start+' in wet traffic',()=>{
    const fleet=['sti','s13','r35','raptor','gt3rs','countach','aventador','laferrari'].map(id=>CARS.find(c=>c.id===id))
    const {spawn}=districtFor(start)
    const track={...layout,spawn,tour:new CityTour(fleet,null,{layout,spawn,traffic:'normal'})}
    const trial=new TimeTrial(new Vehicle(CARS[0]),track)
    trial.car.wetness=1
    const route={}
    const drive=cityDriver(track,nextLight,route,start==='aparo')
    let keys
    for(let tick=0;tick<60/stepSize;tick++){
      if(tick%8===0)keys=drive(trial)
      trial.step(keys)
    }
    assert.ok(trial.distance>300)
    assert.equal(route.lap,1)
    assert.ok(Math.abs(route.metres-trial.distance)<12)
    assert.equal(trial.car.damage,0)
  })
}

test('the county benchmark returns to Trigate past four motorway junctions in rain',()=>{
  const spawn=county.spawn,tour=new CityTour([],null,{layout:county,spawn,traffic:'empty'})
  const track={...county,spawn,tour}
  const car=new Vehicle(CARS[0])
  car.wetness=1
  const trial=new TimeTrial(car,track),route={},roads=new Set()
  const drive=cityDriver(track,nextLight,route)
  let keys,contacts=0
  trial.onContact=()=>{contacts++}
  for(let tick=0;tick<1350/stepSize&&(route.lap??1)<2;tick++){
    if(tick%8===0){
      keys=drive(trial)
      roads.add(trial.road.name)
    }
    trial.step(keys)
  }
  assert.equal(route.lap,2)
  assert.ok(trial.distance>24000)
  assert.ok(Math.hypot(car.x-spawn.x,car.z-spawn.z)<12)
  for(const id of ['trigate','aparo','brown','west'])assert.ok(roads.has(county.network.main.get(id).name))
  assert.equal(contacts,0)
  assert.equal(car.damage,0)
})
