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
    const speed=clamp(car.speed,2,30)
    trial.step({
      steer:clamp((3.6+speed*.07)*Math.sin(diff)-.057*car.yawRate,-1,1),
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
  if(layout===gotham){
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
