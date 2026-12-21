import test from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Group} from '../vendor/three.core.min.js'
import {CARS} from '../cars.js'
import {Batch} from '../scenery.js'
import {CityProps} from '../city-props.js'
import {cityDebris} from '../city-debris.js'
import {Suspension} from '../suspension.js'
import {city} from '../city-layout.js'

const dt=1/120
const spec=CARS.find(c=>c.id==='sti')
const dimensions={lamp:[.18,.18,7.6],signal:[.28,.28,6.3],planter:[1.51,.95,1.15],
  tree:[.27,.27,6],vending:[1,.8,2.16],rail:[6.08,.08,1.02]}
const car=(x,z,v=0)=>({x,z,vx:0,vz:-v,speed:v,yaw:0,yawRate:0,spec})

function fixture(kind,x=0,z=0){
  const props=new CityProps(),[w,d,h]=dimensions[kind]
  const batch=new Batch(kind,new DataTexture())
  props.fixture(kind,x,z,w,d,h,[batch],()=>{
    for(let i=0;i<2;i++){
      const lo=.15+i*(h-.15)/2,hi=.15+(i+1)*(h-.15)/2
      batch.quad([x-w/2,lo,z],[x+w/2,lo,z],[x+w/2,hi,z],[x-w/2,hi,z],
        0xffffff,[.01,2.01,.99,2.99])
    }
  })
  props.tag()
  const mesh=batch.finish(new Group())
  props.bind(kind==='signal'?{signals:mesh}:{mesh})
  const {position,uv}=mesh.geometry.attributes
  const original=position.array.slice()
  function hit(speed,offset=0){
    const driver=car(x+offset,z+2,speed),contact=props.contact(driver)
    props.strike(contact,driver,speed)
    return contact.object
  }
  function finish(){
    for(let i=0;i<720&&props.moving.size;i++)props.step(dt)
    assert.equal(props.moving.size,0)
    assert.ok(position.array.every(Number.isFinite))
  }
  return {props,position,original,uv,hit,finish}
}

test('a tap flexes the anchor and rebounds without dropping a signal or switching off its lights',()=>{
  const {props,hit,original,position,uv,finish}=fixture('signal')
  const lit=uv.array.slice()
  const signal=hit(1.6)
  for(let i=0;i<9;i++)props.step(dt)
  assert.equal(signal.fallen,false)
  assert.ok(position.getZ(6)<0)
  assert.deepEqual(uv.array,lit)
  assert.ok(props.contact(car(0,2)))
  finish()
  assert.deepEqual(position.array,original)
  for(let i=0;i<3;i++){
    hit(16)
    assert.ok(uv.getX(0)<0)
    props.step(dt)
    props.reset()
    assert.deepEqual(position.array,original)
    assert.deepEqual(uv.array,lit)
  }
})

test('a sliding cabinet that rocks upright is solid again in a different grid cell and can take a second blow',()=>{
  const {props,hit,original,position,finish}=fixture('vending',2,.04)
  const cabinet=hit(3)
  finish()
  assert.equal(cabinet.angle,0)
  assert.ok(cabinet.z<-.1)
  assert.equal(props.contact(car(2,.04+spec.length/2+.38)),null)
  assert.equal(props.contact(car(2,cabinet.z+spec.length/2+.38)).object,cabinet)
  assert.ok(Math.abs(position.getZ(6)-cabinet.z)<1e-5)
  hit(1)
  finish()
  assert.ok(Math.abs(position.getZ(6)-cabinet.z)<1e-5)
  hit(14)
  finish()
  assert.ok(cabinet.angle>1.4)
  assert.equal(props.broken.length,1)
  props.reset()
  assert.deepEqual(position.array,original)
  assert.equal(cabinet.z,.04)
  assert.equal(props.contact(car(2,2)).object,cabinet)
})

test('a shop wall prevents a pinned cabinet being pushed through the wall',()=>{
  const {props,hit,original,position,finish}=fixture('vending')
  props.addBox(0,-1.5,8,2)
  const pinned=hit(24)
  finish()
  assert.ok(!pinned.fallen)
  assert.deepEqual(position.array,original)
  assert.equal(props.contact(car(0,2)).object,pinned)
})

test('glass and a local dent persist after a wall-backed vending machine stops rocking and reset cleanly',()=>{
  const props=new CityProps(),batch=new Batch('door',new DataTexture())
  const obj=props.fixture('vending',0,0,1,.8,2.16,[batch],()=>{
    for(const x of [-.5,0])batch.quad([x,.15,.41],[x+.5,.15,.41],[x+.5,.79,.41],[x,.79,.41],
      0xffffff,[.01,0,.12,.2])
  })
  obj.panel={nx:0,nz:-1}
  props.addBox(0,-1.42,8,2)
  props.tag()
  const city=batch.finish(new Group())
  props.bind({city})
  const {position,uv}=city.geometry.attributes
  const rest=position.array.slice(),intact=uv.array.slice()
  function strike(speed,x){
    const driver=car(x,2,speed),hit=props.contact(driver)
    assert.equal(hit.object,obj)
    assert.equal(props.strike({...hit,x},driver,speed),Infinity)
    for(let i=0;i<720&&props.moving.size;i++)props.step(dt)
    assert.equal(props.moving.size,0)
    assert.ok(!obj.fallen)
  }
  strike(1,0)
  assert.equal(props.broken.length,0)
  assert.deepEqual(uv.array,intact)
  strike(9,-.25)
  assert.equal(obj.dent.along,-.25)
  assert.ok(obj.dent.depth>.05)
  assert.ok(uv.getX(0)>.25&&uv.getX(0)<.5)
  let inset=0
  for(let i=0;i<position.count;i++){
    const depth=rest[i*3+2]-position.getZ(i)
    if(Math.abs(position.getX(i))===.5)assert.equal(depth,0)
    inset=Math.max(inset,depth)
  }
  assert.ok(inset>.04&&inset<.15)
  const damaged=position.array.slice()
  strike(2,0)
  assert.deepEqual(position.array,damaged)
  strike(24,.27)
  assert.equal(props.broken.length,1)
  assert.ok(uv.getX(0)>.75&&uv.getX(0)<1)
  assert.ok(obj.dent.depth<=.145)
  props.reset()
  assert.deepEqual(position.array,rest)
  assert.deepEqual(uv.array,intact)
  assert.equal(props.broken.length,0)
  assert.equal(obj.dent,null)
})

test('a rail folds around the contact point and the tree crown trails the falling pole',()=>{
  const rail=fixture('rail')
  const a=rail.hit(6,2.5)
  const post=fixture('lamp'),b=post.hit(11)
  const tree=fixture('tree'),c=tree.hit(11)
  for(let i=0;i<42;i++)for(const f of [rail,post,tree])f.props.step(dt)
  assert.ok(rail.position.getY(6)<rail.position.getY(7)-.2)
  assert.ok(b.angle>c.angle+.15)
  assert.ok(Math.abs(c.flex)>.00001)
  for(const f of [rail,post,tree])f.finish()
  assert.ok(a.angle<c.angle&&c.angle<b.angle)
})

test('opposite glancing hits skid in opposite directions, with a bounded bump under an individual wheel',()=>{
  for(const side of [-1,1]){
    const {props,hit,finish}=fixture('lamp')
    const obj=hit(13,.72*side)
    finish()
    assert.ok(obj.slide.x*side<0)
    const x=obj.slide.x+obj.dx*3,z=obj.slide.z+obj.dz*3
    const lift=props.bump(x,z)
    assert.ok(lift>.05&&lift<.11)
    const suspension=new Suspension(spec)
    const {across,along}=suspension.centers[0]
    const driver=car(x-across,z+along)
    const track={...city,tour:{props}}
    const road=track.locate(driver.x,driver.z)
    suspension.sample(track,driver,road,dt)
    const heights=suspension.roadInput.slice()
    props.reset()
    suspension.sample(track,driver,road,dt)
    assert.ok(Math.abs(heights[0]-suspension.roadInput[0]-lift)<1e-6)
    assert.equal(heights[1],suspension.roadInput[1])
    assert.equal(props.bump(x,z),0)
  }
})

test('fragment count is bounded, debris lands on local surfaces and the batch goes idle',()=>{
  const root=new Group()
  let groundChecks=0
  const particles=cityDebris(root,true,()=>{groundChecks++;return .15})
  const sounds=[]
  particles.onLand=(...args)=>sounds.push(args)
  const mesh=root.children[0]
  assert.ok(!mesh.visible)
  for(let j=0;j<80;j++)particles.burst(j%2?'tree':'lamp',2,.6,1,1,0,20)
  assert.equal(sounds.length,0)
  particles.draw()
  assert.equal(mesh.geometry.drawRange.count,480*3)
  const start=mesh.geometry.attributes.position.array.slice()
  for(let i=0;i<130;i++)particles.step(dt)
  particles.draw()
  assert.ok(groundChecks>0)
  assert.notDeepEqual(mesh.geometry.attributes.position.array,start)
  assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
  for(let i=0;i<730;i++)particles.step(dt)
  particles.draw()
  assert.equal(mesh.geometry.drawRange.count,0)
  assert.ok(!mesh.visible)
  particles.burst('planter',0,.5,0,0,1,4,true)
  assert.deepEqual(sounds,[['planter',0,.5,0,4]])
  particles.draw()
  assert.ok(mesh.visible)
  particles.reset()
  assert.ok(!mesh.visible)
})
