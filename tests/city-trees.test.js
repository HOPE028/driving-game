import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from '../vendor/three.core.min.js'
import {Batch} from '../scenery.js'
import {plant} from '../city-trees.js'
import {CityProps} from '../city-props.js'
import {cityDebris} from '../city-debris.js'

function tree({detailed=true,h=6,type=3,x=0,z=0}={}){
  const b={props:new Batch('base'),relief:new Batch('wood'),crowns:new Batch('leaves'),
    solids:new CityProps(),detailed}
  const props=b.solids,root=new Group()
  const obj=plant(b,x,z,h,type)
  props.tag()
  const meshes={}
  for(const key of ['props','relief','crowns'])meshes[key]=b[key].finish(root)
  props.bind(meshes)
  const original=obj.pieces.map(p=>p.position.array.slice())
  function strike(speed,nx=1,nz=0,massKg=1500){
    const car={x:x-2*nx,z:z-2*nz,vx:speed*nx,vz:speed*nz,spec:{massKg,width:1.9}}
    return props.strike({x,z,nx,nz,object:obj},car,speed)
  }
  function settle(check){
    for(let i=0;i<1200&&props.moving.size;i++){
      props.step(1/120)
      if(i%5===0)check?.(i)
    }
    assert.equal(props.moving.size,0)
  }
  function checkReset(){
    props.reset()
    assert.equal(obj.fallen,false)
    assert.equal(obj.split,0)
    assert.equal(props.rubble.size,0)
    obj.pieces.forEach((p,i)=>{
      assert.deepEqual(p.position.array,original[i])
      assert.ok(!p.rest&&!p.travel)
    })
  }
  return {props,obj,original,strike,settle,checkReset}
}

test('a light nudge rebounds, a shove uproots, a hard strike leaves a stationary splintered stump',()=>{
  const {obj,original,strike,props,settle,checkReset}=tree()
  assert.equal(strike(.94),Infinity)
  props.step(.01)
  assert.ok(obj.angle>0&&!obj.fallen)
  settle()
  checkReset()
  const resistance=strike(6.4)
  assert.ok(Number.isFinite(resistance)&&obj.fallen&&!obj.split)
  settle()
  const stump=obj.pieces.findIndex(p=>p.stump)
  assert.notDeepEqual(obj.pieces[stump].position.array,original[stump])
  checkReset()
  const debris=[]
  props.debris={burst(...args){debris.push(args)},step(){},reset(){}}
  assert.ok(strike(26)<resistance)
  assert.ok(obj.split>.2&&obj.split<.7)
  settle()
  assert.deepEqual(obj.pieces[stump].position.array,original[stump])
  assert.ok(obj.slide.travel>1)
  assert.ok(props.bump(0,0)>.09)
  assert.ok(props.bump(obj.slide.x,obj.slide.z)>.09)
  assert.equal(props.bump(obj.slide.x+30,obj.slide.z),0)
  assert.deepEqual(debris.map(e=>e[0]),['wood','tree','tree'])
  assert.ok(debris[2][7])
  assert.ok(Math.abs(debris[2][2]-obj.landing.height)<.0001)
  checkReset()
})

test('the same strike behaves identically at both detail levels, canopy and impact angle change the outcome',()=>{
  const angles=new Set()
  for(const type of [0,3])for(const [nx,nz] of [[-1,0],[0,1],[.8,.6]]){
    const trials=[true,false].map(detailed=>{
      const {obj,strike,settle}=tree({detailed,type,z:4})
      const mass=strike(24,nx,nz)
      settle()
      angles.add(Math.round(obj.angle*100))
      return [mass,obj.angle,obj.slide.travel,obj.split,obj.landing]
    })
    assert.deepEqual(trials[0],trials[1])
  }
  assert.ok(angles.size>=4)
  const oak=tree({h:15})
  assert.equal(oak.strike(8),Infinity)
  oak.settle()
  assert.ok(oak.strike(49)>tree().strike(49)*2)
})

test('the entire falling tree stays above ground and outside the shop facade throughout motion',()=>{
  const {obj,strike,props,settle,checkReset}=tree({x:30.5,z:-237.1,h:7.2})
  const wall=obj.z-3.52
  props.addBox(obj.x,wall-3,45,6,16)
  strike(25,0,-1)
  let wallContact=false
  settle(()=>{
    for(const {position,first,count} of obj.pieces)for(let i=first;i<first+count;i++){
      assert.ok(position.getY(i)>.10)
      assert.ok(position.getZ(i)>=wall+.08)
      if(position.getZ(i)<wall+.46)wallContact=true
    }
  })
  assert.ok(obj.fallen&&obj.landed)
  assert.ok(wallContact)
  checkReset()
})

test('wood and leaves have separate fragments, contact shadows span a curb and clear on reset',()=>{
  const {strike,props,settle,checkReset}=tree()
  const root=new Group()
  const debris=props.debris=cityDebris(root,true,x=>x<1?0:.15)
  const shadow=root.getObjectByName('Hikari · fallen object shadows')
  const fragments=root.getObjectByName('Hikari · fragments')
  strike(22)
  debris.draw(props,0,0)
  assert.equal(fragments.geometry.drawRange.count,12*3+48*6)
  settle()
  debris.draw(props,0,0)
  assert.ok(shadow.visible)
  const {position}=shadow.geometry.attributes
  const y=Array.from({length:shadow.geometry.drawRange.count},(_,i)=>position.getY(i))
  assert.ok(Math.min(...y)<.03&&Math.max(...y)>.16)
  debris.draw(props,260,0)
  assert.ok(!shadow.visible)
  debris.draw(props,0,0)
  assert.ok(shadow.visible)
  checkReset()
  assert.ok(!shadow.visible&&!fragments.visible)
})
