import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {city} from '../city-layout.js'
import {Vehicle} from '../physics.js'
import {TimeTrial} from '../session.js'
import {CityTour} from '../city-tour.js'
import {Group} from '../vendor/three.core.min.js'
import {cityDebris} from '../city-debris.js'

const spec=CARS.find(c=>c.id==='r35')
function hitTraffic(model,speed,angle=0,enabled=true){
  const touring=new CityTour([model],null,{traffic:'quiet'})
  const trial=new TimeTrial(new Vehicle(spec),{...city,tour:touring})
  const {traffic}=touring,{car}=trial
  const target=traffic.cars[0]
  traffic.dislodge(target)
  traffic.cars=[target]
  const x=965,z=431,level=city.locate(x,z).baseY
  Object.assign(target,{x,z,yaw:angle,yawRate:0,groundY:level,bottomY:level,
    vx:0,vz:0,speed:0,roll:0,pitch:0,lift:0,groundPitch:0,groundRoll:0})
  const reach=Math.abs(Math.sin(angle))*model.width+Math.abs(Math.cos(angle))*model.length
  trial.setDamageEnabled(enabled)
  car.reset(x,z+(spec.length+reach)/2+.01)
  car.speed=car.forwardSpeed=speed
  car.vz=-speed
  trial.road=city.locate(car.x,car.z)
  trial.sampleTires()
  for(let i=0;i<8;i++)trial.step({})
  return {car,target,trial,touring}
}

const fleet=['sti','s13','r35','raptor','gt3rs','countach','aventador','laferrari']
for(const id of fleet)test(id+' traffic dents follow the hit around the car and scale with the impulse',()=>{
  const model=CARS.find(c=>c.id===id)
  for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const tap=hitTraffic(model,1.5,angle)
    assert.ok(tap.target.speed>0&&!tap.target.dents)
    const bump=hitTraffic(model,11,angle)
    const {target,trial}=hitTraffic(model,42,angle)
    const [dent]=target.dents
    assert.equal(target.dents.length,1)
    assert.ok(dent.energy>bump.target.dents[0].energy&&dent.energy<=1)
    assert.ok(Math.abs(dent.nx-dent.energy*Math.sin(angle))<.01)
    assert.ok(Math.abs(dent.nz+dent.energy*Math.cos(angle))<.01)
    assert.ok(Math.abs(dent.x+Math.sin(angle)*model.width*.5)<.09)
    assert.ok(Math.abs(dent.z-Math.cos(angle)*model.length*.5)<.09)
    trial.setDamageEnabled(false)
    assert.ok(!target.dents)
    const clean=hitTraffic(model,42,angle,false)
    assert.ok(!clean.target.dents)
    assert.equal(clean.car.damage,0)
    assert.ok(Math.abs(clean.target.speed-target.speed)<.01)
  }
})

test('a second impact on another panel stays visible while weaker contact noise leaves both alone',()=>{
  const {target,trial,touring}=hitTraffic(spec,22)
  const first=target.dents[0]
  function strike(x,z,vx,vz){
    const hit={x:target.x+x,z:target.z+z,closing:Math.hypot(vx,vz),slide:0}
    touring.trafficImpact(trial,target,hit,target.vx-vx,target.vz-vz)
    return target.dents
  }
  const both=strike(-.9,0,21,0)
  assert.equal(both[1],first)
  assert.equal(strike(-.9,.01,9,0),both)
  assert.equal(strike(0,-2.3,0,4),both)
  assert.ok(Math.abs(strike(0,-2.3,0,20)[1].z+2.3)<1e-6)
  assert.equal(target.dents.length,2)
  trial.reset()
  assert.ok(touring.traffic.cars.every(c=>!c.dents))
})

test('fragments settle on the struck road deck even when a lower road shares its coordinates',()=>{
  const root=new Group(),level=4
  const debris=cityDebris(root,true,(x,z,deck)=>deck===level?24+x*.03:0)
  debris.burst('car',0,24.5,0,1,0,18,false,null,level)
  for(let i=0;i<280;i++)debris.step(1/120)
  debris.draw()
  const mesh=root.children[0],points=mesh.geometry.attributes.position
  assert.ok(mesh.visible)
  for(let i=0;i<mesh.geometry.drawRange.count;i++)
    assert.ok(Math.abs(points.getY(i)-24-.03*points.getX(i))<.04)
})
