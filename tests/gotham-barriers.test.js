import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'
import {CityTour} from '../city-tour.js'
import {cityDebris} from '../city-debris.js'
import {gotham} from '../gotham-layout.js'
import {county} from '../gotham-county.js'
import {BarrierDamage,castPanel} from '../gotham-barriers.js'
import {Batch} from '../scenery.js'
import {Group} from '../vendor/three.core.min.js'

const spec=CARS.find(c=>c.id==='batmobile')
function run(layout,road,fraction,speed,side=5,direction=1,yaw){
  const p=road.sample(road.length*fraction)
  const spawn={x:p.x+p.nx*side,z:p.z+p.nz*side,yaw:yaw??Math.atan2(-p.nx*direction,-p.nz*direction),level:road.level}
  const tour=new CityTour([spec],null,{layout,spawn,traffic:'empty'})
  const trial=new TimeTrial(new Vehicle(spec),{...layout,spawn,tour})
  const {car}=trial,hits=[]
  trial.onContact=(x,z,v,kind)=>hits.push({x,z,v,kind})
  car.vx=-Math.sin(spawn.yaw)*speed
  car.vz=-Math.cos(spawn.yaw)*speed
  car.speed=car.forwardSpeed=speed
  car.gear=3
  car.rpm=car.roadRpm(3)
  const step=n=>{
    for(let i=0;i<n;i++)trial.step({throttle:0,brake:0,steer:0})
  }
  const lateral=()=>(car.x-p.x)*p.nx+(car.z-p.z)*p.nz
  return {tour,trial,car,hits,step,lateral}
}

test('a scrape stays solid, but enough energy perpendicular to the casting shears the bolts',()=>{
  const damage=new BarrierDamage()
  const rail={a:{x:-3,y:9,z:0},b:{x:3,y:9,z:0},breakable:true}
  const contact={nx:0,nz:1,x:0,z:0}
  const car={vx:87,vz:3,yaw:0,spec}
  assert.equal(damage.strike(rail,contact,car,1),undefined)
  car.vz=18
  car.spec=CARS.find(s=>s.id==='s13')
  assert.equal(damage.strike(rail,contact,car,2),undefined)
  car.spec=spec
  assert.ok(damage.strike(rail,contact,car,3))
  assert.equal(car.vx,87)
  assert.ok(car.vz>0&&car.vz<18)
  assert.ok(damage.missing(rail))
  assert.equal(damage.strike(rail,contact,car,3.1),undefined)
})

test('an angled Trigate breach clears the whole car across panel ends and seams',()=>{
  const h=county.highway
  for(const [s,speed,angle] of [[3388,61,.422],[3300,54,.397],[3388,69,.29]]){
    const p=h.sample(s)
    const yaw=Math.atan2(p.nz,-p.nx)+angle
    const cross=run(county,h,s/h.length,speed,-11.46,1,yaw)
    cross.step(Math.round(.89/stepSize))
    assert.ok(cross.tour.barriers.open.size>=2)
    assert.ok(cross.hits.every(h=>h.kind==='rail'),s+' should not catch the next panel end')
    assert.ok(cross.car.speed>speed*.75)
    assert.ok(cross.lateral()>2)
  }
})

test('only connected panels share damage until the original crossing clears',()=>{
  const damage=new BarrierDamage()
  const rail=(x,y=9)=>({a:{x,y,z:0},b:{x:x+7,y,z:0},breakable:true,median:true})
  const car={vx:62,vz:21,yaw:-1.9,spec}
  const end={x:7,z:0,nx:1,nz:0}
  assert.equal(damage.strike(rail(7),end,car,.98),undefined)
  assert.ok(damage.strike(rail(0),{x:.8,z:0,nx:0,nz:1},car,1))
  assert.equal(damage.strike(rail(7,16),end,car,1.1),undefined)
  assert.equal(damage.strike(rail(7.75),end,car,1.1),undefined)
  assert.ok(damage.strike(rail(7),end,car,1.1)?.adjacent)
  assert.ok(damage.strike(rail(14),{...end,x:14},car,1.2)?.adjacent)
  assert.equal(damage.strike(rail(21),{...end,x:21},car,1.5),undefined)
})

test('tumbling divider pieces stay in one bounded draw and settle on their own deck',()=>{
  const root=new Group()
  const debris=cityDebris(root,true,(x,z,level)=>level===5?19:0)
  const {geometry}=root.getObjectByName('Hikari · fragments')
  for(let i=0;i<20;i++)debris.burst('barrier',i,19.45,0,0,1,32,false,null,5)
  debris.step(.02)
  debris.draw()
  const {position,color}=geometry.attributes
  const count=geometry.drawRange.count
  assert.ok(count>0&&count<=position.count)
  assert.equal(count%3,0)
  assert.ok(position.array.every(Number.isFinite)&&color.array.every(Number.isFinite))
  for(let i=0;i<140;i++)debris.step(1/60)
  debris.draw()
  assert.ok(geometry.drawRange.count>0)
  for(let i=0;i<geometry.drawRange.count;i++)assert.ok(position.getY(i)>=19)
  debris.reset()
  assert.equal(geometry.drawRange.count,0)
})

test('a gap removes the matching lamp and metal faces, survives unloading, and resets on a new drive',()=>{
  const damage=new BarrierDamage()
  const b={solids:{barriers:damage},metal:new Batch('metal'),lights:new Batch('lamp')}
  const rail={a:{x:-3,y:9,z:0},b:{x:3,y:9,z:0},breakable:true}
  const emit=()=>{
    const face=batch=>batch.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0])
    face(b.metal)
    castPanel(b,structuredClone(rail),()=>{face(b.metal);face(b.lights)})
    return [b.metal,b.lights].map(batch=>batch.finish(new Group()).geometry)
  }
  const meshes=emit()
  const original=meshes.map(g=>g.index.array.slice())
  damage.strike(rail,{nx:0,nz:1,x:0,z:0},{vx:0,vz:34,yaw:0,spec},1)
  assert.deepEqual(meshes[0].index.array.slice(0,6),original[0].slice(0,6))
  for(const g of meshes){
    assert.ok(g.index.array.slice(-6).every(x=>x===0))
    g.dispose()
  }
  assert.equal(damage.pieces.size,0)
  for(const g of meshes)g.dispose()
  const reload=emit()
  for(const g of reload)assert.ok(g.index.array.slice(-6).every(x=>x===0))
  damage.reset()
  reload.forEach((g,i)=>assert.deepEqual(g.index.array,original[i]))
})

test('a low speed impact stays on Trigate, a hard median impact reaches the oncoming lanes',()=>{
  const slow=run(county,county.highway,.22,9)
  slow.step(150)
  assert.equal(slow.tour.barriers.open.size,0)
  assert.ok(slow.hits.some(h=>h.kind==='concrete'))
  assert.equal(slow.trial.water,null)
  const cross=run(county,county.highway,.4,34,5,-1)
  cross.step(39)
  assert.ok(cross.lateral()<-3)
  assert.equal(cross.trial.water,null)
  assert.ok(cross.hits.some(h=>h.kind==='rail'&&h.v>9))
  assert.ok([...cross.tour.barriers.open.values()].every(gap=>gap.median))
  assert.ok(cross.car.groundY>15)
})

test('falls from both maps follow gravity, distinguish water from land and end the drive',()=>{
  for(const [layout,road,k,land] of [[county,county.highway,.22,false],[county,county.highway,.4,true],
    [gotham,gotham.bay.bridges[1],.4,false]]){
    const {tour,trial,hits,step,car}=run(layout,road,k,40)
    for(let j=0;j<80&&!trial.water;j++)step(1)
    assert.ok(trial.water?.fall)
    const top=car.groundY,cityTime=tour.traffic.time
    step(60)
    assert.ok(Math.abs(tour.traffic.time-cityTime-60*stepSize)<.00001)
    assert.ok(Math.abs(top-car.groundY-4.905*(60*stepSize)**2)<.02)
    step(460)
    assert.ok(trial.water.ended)
    assert.equal(trial.water.land,land)
    assert.equal(hits.filter(h=>h.kind===(land?'concrete':'water')).length,1)
    assert.equal(!!trial.water.splash,!land)
    if(!land)assert.ok(trial.water.splash.speed>25)
    assert.equal(car.speed,0)
    const ended=tour.traffic.time
    step(60)
    assert.equal(tour.traffic.time,ended)
    assert.ok(tour.barriers.open.size>0)
    trial.reset()
    assert.equal(tour.barriers.open.size,0)
    assert.equal(trial.water,null)
  }
})

test('front and rear tyres catch the West River Drive curb even at boost speed, with a gentler crossing',()=>{
  void county.junctions
  const road=county.network.streets.find(r=>r.name==='West River Drive')
  for(const s of [32,9830])for(const speed of [10,60,90]){
    const {trial,hits,car}=run(county,road,s/road.length,speed,0)
    const p=road.sample(s)
    let pulse=0
    for(let d=0;d<9;d+=speed*stepSize){
      car.x=p.x+p.nx*d
      car.z=p.z+p.nz*d
      trial.road=county.locate(car.x,car.z,0)
      trial.sampleTires(stepSize)
      pulse=Math.max(pulse,car.kerbLoad)
    }
    const bumps=hits.filter(h=>h.kind==='kerb')
    assert.ok(bumps.some(h=>h.z<0)&&bumps.some(h=>h.z>0),JSON.stringify({s,speed,bumps}))
    assert.ok(pulse>0&&car.speed<speed)
    assert.ok(bumps.every(h=>s===32?h.v>=9:h.v<4))
    assert.ok(!car.damage)
  }
})
