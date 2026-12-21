import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {city} from '../city-layout.js'
import {Vehicle} from '../physics.js'
import {TimeTrial} from '../session.js'
import {CityTour} from '../city-tour.js'
import {citySetup,citySettings,chartBox,districts,districtFor,trafficChoices,cityForMap} from '../city-starts.js'

test('map selections use shared conditions and only retain a district in the chosen city',()=>{
  const cityDrive={district:'oldtown',traffic:'quiet',night:true,rain:true,ultra:true}
  const prefs={cityDrive,rain:false,night:false,mapDetail:'performance'}
  const hikari={district:'oldtown',traffic:'quiet',rain:false,night:false,ultra:false}
  assert.deepEqual(cityForMap(prefs,'city'),hikari)
  assert.deepEqual(cityForMap(prefs,'gotham'),{...hikari,district:'trigate'})
  const updated={...prefs,soloMap:'city',mapDetail:'max',rain:true}
  assert.deepEqual(cityForMap(updated),{...hikari,rain:true,ultra:true})
  const gotham=cityForMap(updated,'gotham')
  assert.equal(citySettings({...updated,cityDrive:gotham}).night,true)
  assert.equal(gotham.night,false)
  assert.equal(cityForMap({...updated,cityDrive:gotham},'city').district,'central')
  assert.equal(cityForMap({...updated,mapDetail:'performance'}).ultra,false)
  assert.equal(cityForMap({...updated,soloMap:'drift'}).ultra,false)
})

test('explicit city session choices can override defaults and display settings',()=>{
  const prefs={track:'monaco',night:true,rain:true,graphics:'performance',headlights:'auto'}
  const first={district:'central',traffic:'normal',night:true,rain:true,ultra:false}
  assert.deepEqual(citySetup(null,prefs),first)
  assert.deepEqual(citySetup({district:'not-a-place',traffic:2,rain:'no'},prefs),first)
  assert.equal(districtFor('central').spawn,city.spawn)
  const cityDrive={district:'market',traffic:'quiet',night:false,rain:false,ultra:false}
  const launch=citySettings({...prefs,cityDrive})
  assert.deepEqual(launch,{...prefs,night:false,rain:false,cityDrive})
  const saved={...prefs,mapDetail:'performance',rivalDetail:'balanced',cityDrive:{...cityDrive,ultra:true}}
  const enhanced=citySettings(saved)
  assert.equal(enhanced.mapDetail,'max')
  assert.equal(enhanced.graphics,'max')
  assert.equal(enhanced.rivalDetail,'quality')
  assert.equal(citySettings(saved,{graphics:'adaptive'}).graphics,'adaptive')
  assert.equal(saved.graphics,'performance')
  assert.equal(saved.mapDetail,'performance')
  assert.equal(prefs.rain,true)
  assert.equal(prefs.night,true)
  assert.equal(new Set(districts.map(d=>d.id)).size,11)
  assert.deepEqual(trafficChoices.map(([id])=>id),['empty','quiet','normal','rush'])
})

test('the Old Town launch lane has room to accelerate under the lanterns at every density',()=>{
  const {spawn}=districtFor('oldtown')
  const fleet=['sti','s13','r35','raptor','gt3rs','countach','aventador','laferrari']
    .map(id=>CARS.find(spec=>spec.id===id))
  for(const [traffic] of trafficChoices){
    const tour=new CityTour(fleet,null,{spawn,traffic})
    const trial=new TimeTrial(new Vehicle(fleet.at(-1)),{...city,spawn,tour})
    for(let i=0;i<600&&trial.distance<44;i++)trial.step({throttle:.96})
    assert.ok(trial.distance>=44,traffic)
    assert.equal(trial.car.damage,0,traffic)
    assert.equal(trial.elapsed,0)
  }
})

for(const {name,spawn,id} of districts)test(name+' starts clear of walls and rush hour traffic, including on reset',()=>{
  const [left,top,w,h]=chartBox
  assert.ok(spawn.x>left&&spawn.x<left+w&&spawn.z>top&&spawn.z<top+h)
  const spec=CARS.find(spec=>spec.id==='raptor')
  for(const car of CARS)assert.equal(city.wallContact({...spawn,spec:car}),null)
  const tour=new CityTour([spec],null,{spawn,traffic:'rush'})
  const trial=new TimeTrial(new Vehicle(spec),{...city,spawn,tour})
  for(let rep=0;rep<2;rep++){
    if(rep)trial.reset()
    const {car,road}=trial
    assert.equal(road.surface,'asphalt')
    if(id==='oldtown'){
      assert.equal(city.district(car.x,car.z),name)
      for(let d=0;d<=44;d++){
        assert.equal(city.locate(car.x,car.z-d).surface,'asphalt')
        assert.equal(city.district(car.x,car.z-d),name)
      }
    }else if(id!=='central')assert.equal(road.name,name)
    if(id!=='central'&&id!=='oldtown'&&id!=='pier'){
      assert.ok(Math.abs(road.lateral+2)<.02)
      assert.ok(road.nx*Math.cos(car.yaw)-road.nz*Math.sin(car.yaw)>.99)
      for(let d=1;d<=44;d++){
        const ahead=city.locate(car.x-d*Math.sin(car.yaw),car.z-d*Math.cos(car.yaw))
        assert.equal(ahead.name,name)
        assert.ok(Math.abs(ahead.lateral+2)<.5,`${name} leaves its starting lane after ${d} m`)
      }
    }
    assert.equal(car.groundY,road.baseY)
    assert.equal(car.x,spawn.x)
    assert.equal(car.z,spawn.z)
    assert.ok(tour.traffic.cars.length>1400)
    for(const other of tour.traffic.cars)assert.ok(Math.hypot(other.x-car.x,other.z-car.z)>12)
    for(let t=0;t<32;t++)trial.step({throttle:.7})
    assert.equal(car.damage,0)
    assert.equal(trial.elapsed,0)
    assert.ok(trial.distance>0)
  }
})
