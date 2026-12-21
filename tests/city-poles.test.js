import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,DataTexture} from '../vendor/three.core.min.js'
import {CARS} from '../cars.js'
import {Batch} from '../scenery.js'
import {CityProps} from '../city-props.js'
import {cityDebris} from '../city-debris.js'

const dt=1/120
function rig(kind='lamp',facade=false){
  const ground=(x,z)=>z<-.3?0:.15
  const props=new CityProps(ground),root=new Group()
  const steel=new Batch('joint'),head=new Batch('glass',new DataTexture())
  const post=props.fixture(kind,0,0,.28,.28,7.6,[steel,head],joint=>{
    for(const z of [-.095,.095]){
      for(const [a,b] of [[.15,.7],[.7,1.82],[1.82,7.5]]){
        steel.quad([-.1,a,z],[.1,a,z],[.1,b,z],[-.1,b,z])
      }
    }
    joint()
    for(const z of [-.095,.095]){
      steel.quad([-.1,7.37,z],[2.85,7.37,z],[2.85,7.5,z],[-.1,7.5,z])
      steel.quad([2.1,6.9,z],[3.22,6.9,z],[3.22,7.37,z],[2.1,7.37,z])
    }
    head.quad([2.2,7,-.1],[2.6,7,-.1],[2.6,7.3,-.1],[2.2,7.3,-.1],
      0xffffff,[.01,1.01,.99,1.99])
  })
  props.tag()
  const metal=steel.finish(root),light=head.finish(root)
  props.bind({props:metal,[kind==='signal'?'signals':'lights']:light})
  const original=post.pieces.map(({position})=>position.array.slice())
  const lens=light.geometry.attributes.uv,lit=lens.array.slice()
  if(facade)props.addBox(0,-6.4,42,3,12)
  props.debris=cityDebris(root,true,ground)
  const sounds=[]
  props.debris.onLand=(...args)=>sounds.push(args)
  function hit(speed,skew=0){
    const car={spec:CARS[0],x:skew,z:2,vx:0,vz:-speed}
    return props.strike({object:post,x:0,z:.14,nx:0,nz:-1},car,speed)
  }
  function finish(check){
    for(let i=0;i<1450&&props.moving.size;i++){
      props.step(dt)
      if(i%6===0)check?.()
    }
    assert.ok(!props.moving.size)
  }
  function restore(){
    props.reset()
    post.pieces.forEach(({position},i)=>assert.deepEqual(position.array,original[i]))
    assert.deepEqual(lens.array,lit)
    assert.ok(!post.fallen&&!post.pole&&!props.rubble.size)
  }
  return {post,metal,light,props,sounds,ground,hit,finish,restore}
}

test('the bracket and post have separate packed corners, with power and geometry restored even mid-flight',()=>{
  const {post,hit,finish,restore,props,light,metal}=rig()
  const head=light.geometry.attributes.position
  assert.ok(metal.material.userData.motionMargin>16)
  assert.ok(post.pieces.some(p=>p.arm)&&post.pieces.some(p=>!p.arm))
  assert.equal(hit(.7),Infinity)
  props.step(dt)
  assert.ok(head.getY(0)>6&&!post.fallen)
  finish()
  restore()
  hit(26)
  assert.equal(head.getY(0),-5)
  for(let i=0;i<42;i++)props.step(dt)
  assert.ok(post.pole.detached&&post.pole.bodies.length===2)
  restore()
})

test('a mild knock keeps the arm attached, a hard blow bends the mast and breaks the head free',()=>{
  const {post,hit,finish,restore,props,sounds}=rig('signal')
  assert.equal(hit(4),245)
  finish()
  const {depth,detached}=post.pole
  assert.ok(!detached)
  restore()
  sounds.length=0
  hit(25,-.54)
  let free=false
  finish(()=>{
    const [mast,arm]=post.pole.bodies
    if(arm&&mast.spin.distanceTo(arm.spin)>.2&&mast.velocity.distanceTo(arm.velocity)>1)free=true
  })
  assert.ok(free&&post.pole.detached&&post.pole.depth>depth)
  assert.ok(post.pole.bodies.every(b=>b.rest))
  assert.ok(post.pieces.some(p=>p.lens&&p.lens.getX(p.first)<0))
  assert.ok(sounds.some(([kind])=>kind==='signal'))
  for(const arm of [false,true]){
    const patches=post.pole.patches.filter(p=>p.part.arm===arm)
    assert.ok(patches.some(({p})=>props.bump(p.x,p.z)>.07))
  }
  restore()
})

test('a spinning light bar and mast stop against shop walls and settle across the actual curb',()=>{
  const {post,hit,finish,restore,ground}=rig('signal',true)
  for(const speed of [5.3,13,23,48]){
    hit(speed,.68)
    finish(()=>{
      for(const {position,first,count} of post.pieces){
        for(let i=first;i<first+count;i++){
          const x=position.getX(i),z=position.getZ(i),y=position.getY(i)
          assert.ok(Math.abs(x)<20&&z>-4.92&&z<18)
          assert.ok(y>=ground(x,z)-.025&&y<10)
        }
      }
    })
    for(const body of post.pole.bodies){
      let gap=Infinity
      for(const {pieces} of body.parts)for(const {piece:{position,first,count}} of pieces){
        for(let i=first;i<first+count;i++)gap=Math.min(gap,
          position.getY(i)-ground(position.getX(i),position.getZ(i)))
      }
      assert.ok(gap<.1)
    }
    restore()
  }
})

test('a light propped on the roof drops when the driver pulls away',()=>{
  const {post,props,hit,finish,restore}=rig()
  hit(4)
  const car=post.pole.car={spec:CARS.find(s=>s.id==='raptor'),x:1.5,z:-5,
    yaw:0,vx:0,vz:0,bottomY:.02}
  for(let i=0;i<1400;i++)props.step(dt)
  assert.ok(post.pole.bodies.some(body=>body.mount))
  assert.ok(post.pole.patches.some(({p})=>p.y>car.spec.height))
  car.z-=20
  finish()
  assert.ok(post.pole.patches.every(({p})=>p.y<.9))
  restore()
})

test('the sliding shoe stays outside the approaching hood after the base gives way',()=>{
  for(const spec of CARS.filter(s=>s.id==='r35'||s.id==='raptor')){
    const {post,props,restore}=rig('signal')
    const car={spec,x:0,z:spec.length*.5+.095,yaw:0,bottomY:0,vx:0,vz:-5}
    const result=props.strike({object:post,x:0,z:.095,nx:0,nz:-1},car,5)
    assert.equal(result,245)
    for(let i=0;i<900&&props.moving.size;i++){
      car.z+=car.vz*dt
      car.vz=Math.min(0,car.vz+7*dt)
      props.step(dt)
      for(const {first,count,position} of post.pieces){
        for(let k=first;k<first+count;k++){
          const x=position.getX(k),z=position.getZ(k),y=position.getY(k)
          if(y<.1||y>spec.height*.6)continue
          assert.ok(Math.abs(x)>=spec.width*.5-.04||Math.abs(z-car.z)>=spec.length*.5-.04)
        }
      }
    }
    assert.ok(post.angle>1)
    restore()
  }
})
