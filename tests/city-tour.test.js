import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {city} from '../city-layout.js'
import {CityTour} from '../city-tour.js'
import {nextLight} from '../city-hud.js'
import {green,stopLine} from '../city-traffic.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'
import {layoutFor} from '../layout.js'
import {navigationPath,trackInfo,mapStart} from '../tracks.js'

const spec=CARS[0]
const drive=()=>new TimeTrial(new Vehicle(spec),{...city,tour:new CityTour([spec])})

test('touring stays untimed while parked, moving, reversing and resetting',()=>{
  assert.equal(layoutFor('city'),city)
  assert.equal(trackInfo('city'),undefined)
  assert.deepEqual(mapStart(city,20),[])
  const trial=drive(),{car,track}=trial
  assert.equal(car.x,city.spawn.x)
  assert.equal(trial.countdown,null)
  const before=track.tour.traffic.cars[0].z
  for(let i=0;i<60;i++)trial.step({})
  assert.ok(track.tour.traffic.time>.49)
  assert.ok(track.tour.traffic.cars[0].z!==before||track.tour.traffic.cars[0].vx!==0)
  assert.equal(trial.distance,0)
  for(let i=0;i<120;i++)trial.step({throttle:1})
  assert.ok(car.z< -1)
  const first=trial.distance
  car.reset(-2,0,Math.PI)
  for(let i=0;i<120;i++)trial.step({throttle:1})
  assert.ok(car.z>1&&trial.distance>first)
  assert.ok(!trial.invalid&&!trial.wrong&&!trial.pace&&!trial.canReplay&&!trial.records)
  assert.equal(trial.frames.length,0)
  assert.equal(trial.elapsed,0)
  trial.reset()
  assert.equal(track.tour.traffic.time,0)
  assert.equal(trial.distance,0)
  trial.setTrack(layoutFor('tsukuba'))
  trial.startFlyingLap()
  assert.ok(!trial.touring&&trial.records&&trial.pace)
  assert.equal(trial.countdown,3)
})

test('a traffic impact transfers momentum and lets the other car roll away, with optional damage',()=>{
  for(const enabled of [false,true]){
    const trial=drive(),{car,track}=trial
    trial.onLapStart=trial.onLapFinish=()=>assert.fail('Touring opened a timed lap')
    trial.setDamageEnabled(enabled)
    const other=track.tour.traffic.cars.find(c=>c.z===-35&&c.x===-2)
    car.reset(other.x,other.z+spec.length+.02)
    car.vz=-24
    car.speed=car.forwardSpeed=24
    trial.step({})
    assert.ok(car.speed<23)
    assert.ok(other.speed>other.cruise&&car.speed>0)
    assert.ok(other.braking&&other.loose&&!other.lane)
    const {z,wheelAngle}=other
    for(let i=0;i<.5/stepSize;i++)trial.step({})
    assert.ok(other.z<z-5&&other.wheelAngle<wheelAngle)
    assert.equal(car.damage>0,enabled)
    assert.equal(trial.worldInvalidReason,null)
    assert.equal(trial.records,undefined)
    assert.equal(trial.frames.length,0)
  }
})

test('the HUD uses the correct signal and distance to the stop bar on every approach',()=>{
  for(const [x,z,yaw,axis] of [[-2,0,0,'z'],[2,-168,Math.PI,'z'],[-84,-86,-Math.PI/2,'x'],[84,-82,Math.PI/2,'x']]){
    for(const time of [0,13,16,27]){
      const light=nextLight({x,z,yaw,spec},time)
      assert.equal(light.node.x,0)
      assert.equal(light.node.z,-84)
      assert.equal(light.green,green(light.node,axis,time))
      assert.equal(light.distance,Math.round(84-stopLine-spec.length/2))
    }
  }
  assert.equal(nextLight({x:0,z:-80,yaw:0,spec},0),null)
})

test('dashboard street strokes stay disconnected across solid blocks',t=>{
  const saved=globalThis.Path2D
  globalThis.Path2D=class {
    points=[]
    moveTo(x,z){this.points.push(['M',x,z])}
    lineTo(x,z){this.points.push(['L',x,z])}
    closePath(){this.points.push(['Z'])}
  }
  t.after(()=>{if(saved)globalThis.Path2D=saved;else delete globalThis.Path2D})
  const route=navigationPath(city,p=>[-p.z,p.x])
  const grid=city.roads.flatMap(({a,b})=>[['M',-a.z,a.x],['L',-b.z,b.x]])
  const coast=city.routes.flatMap(line=>line.map(({x,z},i)=>[i?'L':'M',-z,x]))
  assert.deepEqual(route.points,[...grid,...coast])
  assert.deepEqual(navigationPath(layoutFor('monaco')).points.at(-1),['Z'])
})

test('both ramp approaches show a city light only while driving into the junction',()=>{
  for(const [x,z,yaw,axis] of [[2,-764,Math.PI,'z'],[685,-82,Math.PI/2,'x']]){
    for(const time of [0,13,16,27]){
      const light=nextLight({x,z,yaw,spec},time)
      assert.equal(light.node.x,axis==='z'?0:612)
      assert.equal(light.node.z,axis==='z'?-697:-84)
      assert.equal(light.green,green(light.node,axis,time))
      assert.equal(nextLight({x,z,yaw:yaw+Math.PI,spec},time),null)
    }
  }
})
