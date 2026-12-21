import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {CityProps} from '../city-props.js'
import {collide} from '../impact-physics.js'
import {Batch} from '../scenery.js'
import {Group} from '../vendor/three.core.min.js'

const car=(x,z)=>({x,z,vx:0,vz:-16,yaw:0,yawRate:0,spec:CARS[0]})

test('sidewalk clearance ends at the building face, including for the chase camera',()=>{
  const props=new CityProps()
  props.addBox(-20,0,14,33,10)
  const driver=car(-11,0)
  assert.equal(props.contact(driver),null)
  const eye=props.clipCamera(driver,{x:-17,y:2,z:2})
  assert.equal(eye.x,-12.62)
  assert.ok(Math.abs(eye.z-.54)<1e-8)
  driver.x=-12.5
  const hit=props.contact(driver)
  assert.equal(hit.object.kind,'building')
  assert.equal(hit.nx,-1)
  assert.ok(Math.abs(hit.depth-(driver.spec.width/2-.5))<1e-8)
  assert.equal(props.strike(hit,driver,57),Infinity)
  assert.ok(props.contact(driver))
  // Pass through a corner even though both ends of the camera arm are clear.
  const clip=props.clipCamera(car(-11,15),{x:-17,z:19})
  assert.equal(clip.x,-12.62)
  const bridge=props.clipCamera({...driver,x:-11,groundY:12.5},{x:-17,y:15,z:2})
  assert.equal(bridge.x,-17)
})

test('the signal column and lens topple together, stay down in reflections and restore on reset',()=>{
  const props=new CityProps(),root=new Group()
  const metal=new Batch('steel'),glass=new Batch('lens')
  const quad=(batch,y,h)=>batch.quad([-.1,y,0],[.1,y,0],[.1,h,0],[-.1,h,0])
  quad(metal,.15,6)
  props.fixture('signal',0,0,.2,.2,6,[metal,glass],()=>{
    // Same vertex positions as a fixed surface must remain independently movable.
    quad(metal,.15,6)
    quad(glass,5,6)
  })
  props.tag()
  const meshes={metal:metal.finish(root),glass:glass.finish(root)}
  const reflected=meshes.metal.clone()
  props.bind(meshes)
  const column=meshes.metal.geometry.attributes.position,lens=meshes.glass.geometry.attributes.position
  const start=column.array.slice(),light=lens.array.slice()
  const driver=car(0,2)
  const hit=props.contact(driver)
  assert.equal(hit.object.kind,'signal')
  assert.equal(props.strike(hit,driver,1),Infinity)
  assert.ok(props.contact(driver))
  assert.equal(props.strike(hit,driver,16),245)
  assert.equal(props.contact(driver),null)
  assert.deepEqual(column.array,start)
  props.step(1/120)
  assert.ok(column.getZ(4)<0)
  assert.ok(lens.getZ(2)<column.getZ(4)&&lens.getZ(2)>-.4)
  for(let i=0;i<480;i++)props.step(1/120)
  assert.equal(props.moving.size,0)
  assert.ok(lens.getZ(2)<-5&&lens.getY(2)<.4)
  assert.equal(reflected.geometry.attributes.position.getZ(6),lens.getZ(2))
  assert.deepEqual(column.array.slice(0,12),start.slice(0,12))
  assert.deepEqual(column.updateRanges,[{start:12,count:12}])
  props.reset()
  assert.deepEqual(column.array,start)
  assert.deepEqual(lens.array,light)
  assert.ok(props.contact(driver))
})

test('a low guard rail can be vaulted or knocked down across its long axis',()=>{
  const props=new CityProps()
  props.fixture('rail',12,12,6,.08,1,[],()=>{})
  const driver=car(12,14)
  driver.bottomY=1.1
  assert.equal(props.contact(driver),null)
  driver.bottomY=.9
  const hit=props.contact(driver)
  assert.equal(props.strike(hit,driver,7),52)
  assert.equal(hit.object.dx,0)
  assert.equal(hit.object.dz,-1)
  props.step(1/120)
  props.reset()
  assert.equal(props.moving.size,0)
  assert.ok(props.contact(driver))
})

test('a lamp struck head-on skids clear of the roof, swings along the shop row and rebounds',()=>{
  const props=new CityProps(),metal=new Batch('steel')
  const x=8.66,z=-26.5
  props.fixture('lamp',x,z,.18,.18,7.6,[metal],()=>{
    metal.quad([x,.15,z-.07],[x,.15,z+.07],[x,7.6,z+.07],[x,7.6,z-.07])
  })
  props.addBox(20,z,14,26)
  props.tag()
  const mesh=metal.finish(new Group()),post=mesh.geometry.attributes.position
  props.bind({mesh})
  const before=post.array.slice()
  const driver={...car(6.25,z),vx:10,vz:0,yaw:-Math.PI/2}
  const hit=props.contact(driver)
  assert.equal(collide(driver,null,hit,props).breaks,true)
  let landed=false,rebounded=false
  for(let i=1;i<=240;i++){
    props.step(1/120)
    const cx=Math.min(13-driver.spec.length/2,driver.x+driver.vx*i/120)
    assert.ok(post.getX(2)<13)
    assert.ok(Math.abs(post.getZ(0)-z)>driver.spec.width/2||post.getX(0)>cx+1)
    if(i===60){
      assert.ok(post.getX(0)>x+2)
      assert.ok(Math.abs(post.getZ(2)-z)>5)
    }
    if(post.getY(2)<.22)landed=true
    if(landed&&post.getY(2)>.35)rebounded=true
  }
  assert.ok(rebounded)
  assert.equal(props.moving.size,0)
  assert.ok(post.getY(2)<.22)
  props.reset()
  assert.deepEqual(post.array,before)
})

test('a glancing strike transfers momentum to a post and yaws the car, while a wall rebounds it',()=>{
  const props=new CityProps()
  props.fixture('lamp',.75,0,.14,.14,7.6,[],()=>{})
  props.addBox(10,-1,6,2)
  const passing=car(0,2.3),headOn=car(10,2.3)
  const strike=driver=>collide(driver,null,props.contact(driver),props)
  assert.ok(strike(passing).breaks)
  assert.ok(passing.vz> -16&&passing.vz< -10)
  assert.ok(Math.abs(passing.yawRate)>.1)
  assert.equal(props.contact(passing),null)
  assert.ok(!strike(headOn).breaks)
  assert.ok(headOn.vz>0)
  assert.equal(props.contact(headOn),null)
})
