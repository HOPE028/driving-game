import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Scene,Group,ShaderLib} from '../vendor/three.module.min.js'
import {CityProps} from '../city-props.js'
import {react,sidewalks,stepAside,strideAt} from '../city-sidewalks.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {cityPeople}=await import('../city-people.js')
hook.deregister()

const plan=()=>{
  const paths=sidewalks()
  paths.street(0,-8,1,0,130,5,true,false)
  paths.street(8,0,0,1,130,5,true,false)
  return paths
}

test('walkers turn inside the ends of the sidewalk, stop smoothly and advance one stride per gait cycle',()=>{
  const paths=plan()
  assert.deepEqual(plan().people,paths.people)
  const p=paths.people[0]
  const period=2*(p.span/p.speed+.48+p.pause)
  let forward=false,backward=false,standing=false
  const positions=[]
  for(let i=0;i<period*60;i++){
    const now=strideAt(p,i/60),last=positions.at(-1)
    assert.ok(Math.abs(now.x-p.x)<=p.span/2+.00001)
    assert.equal(now.z,p.z)
    assert.ok(Math.abs(Math.hypot(now.dx,now.dz)-1)<1e-6)
    if(last){
      const distance=Math.abs(now.x-last.x)
      assert.ok(distance<p.speed/60+1e-6)
      if(now.pace===1&&last.pace===1){
        assert.ok(Math.abs(distance-(now.stride-last.stride)*1.26*p.height)<1e-6)
        forward||=now.x>last.x
        backward||=now.x<last.x
      }
      if(!now.pace&&!last.pace){standing=true;assert.ok(distance<1e-6)}
    }
    positions.push(now)
  }
  assert.ok(forward&&backward&&standing)
})

test('someone in a skidding car’s path steps away from the wall, then returns as it clears',()=>{
  const actor={x:0,z:0,dx:1,dz:0,span:0,height:1}
  const car={x:-12,z:0,vx:13,vz:0,yaw:0,spec:{width:2,length:4}}
  const props=new CityProps()
  props.addBox(0,2,10,2)
  let pose
  for(let i=0;i<60;i++){
    pose=strideAt(actor,0)
    stepAside(actor,pose,car,props,i/60)
    react(actor,pose,i/60,1/60)
    car.x+=car.vx/60
    assert.ok(pose.z<=0)
  }
  assert.ok(pose.z< -2.5)
  for(let i=60;i<260;i++){
    pose=strideAt(actor,0)
    react(actor,pose,i/60,1/60)
  }
  assert.ok(Math.abs(pose.z)<.001)
  car.x=-1;car.z=-4
  stepAside(actor,pose,car,props,5)
  assert.equal(actor.move,null)
})

test('a pair stays together, turns to a close call and eventually resumes talking',()=>{
  const friends=[-1,1].map(sign=>({x:sign*.52,z:0,dx:-sign,dz:0,span:0,height:1,
    partner:{x:-sign*1.04,z:0}}))
  const car={x:-1,z:4,vx:0,vz:-8,yaw:0,spec:{width:2,length:4}}
  const props=new CityProps()
  for(let i=0;i<310;i++){
    const time=i/60
    if(i===22)car.vz=0
    const [a,b]=friends.map(p=>{
      const pose=strideAt(p,time)
      stepAside(p,pose,car,props,time)
      react(p,pose,time,1/60)
      return pose
    })
    assert.ok(Math.abs(b.x-a.x-1.04)<.001)
    if(i===90){
      assert.ok(a.x>.91&&b.x>1.95)
      assert.ok(a.dx<-.8&&b.dx<-.8&&a.dz>0&&b.dz>0)
      assert.ok(a.moving&&b.moving)
      car.z=12
    }
    if(i===309){
      assert.ok(Math.abs(a.x+.52)<.001&&Math.abs(b.x-.52)<.001)
      assert.ok(a.dx>.99&&b.dx<-.99)
      assert.ok(!a.moving&&!b.moving)
    }
    car.z+=car.vz/60
  }
})

test('a gantry near the end of a path diverts umbrellas, a blocked corridor is left empty',()=>{
  const paths=plan(),props=new CityProps()
  const [p,q]=paths.people
  const z=p.z
  props.addBox(p.x+.48*p.span,z+.74,.2,.2,3.5)
  props.addBox(q.x,q.z,1,4,4)
  paths.clearPaths(props)
  assert.ok(paths.people.includes(p))
  assert.ok(p.z<z-.21)
  assert.ok(!paths.people.includes(q))
})

test('wet and dry pedestrians, detail levels and mirror share poses and release their buffers',()=>{
  const root=new Group(),reflected=new Scene(),paths=plan()
  const wet={value:1},traffic={loose:new Set()}
  const b={sidewalks:paths,solids:new CityProps()}
  const people=cityPeople(root,b,{streetPlan:{value:null},wet},reflected,true)
  const player={x:0,z:0,vx:0,vz:-15,yaw:0,spec:{width:2,length:4}}
  const members=root.children.filter(m=>m.name.startsWith('Hikari · pedestrians'))
  assert.equal(members.length,4)
  assert.ok(members.every(m=>m.material.defines.CITY_WALK))
  const shader={...ShaderLib.basic,uniforms:{}}
  members[0].material.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/walkAt\(/)
  assert.match(shader.fragmentShader,/streetPlan/)
  people.update(1,player,traffic,true,true,false)
  assert.equal(members.reduce((v,m)=>v+m.geometry.instanceCount,0),paths.people.length)
  for(const o of reflected.children)assert.equal(o.geometry,root.getObjectByName(o.name).geometry)
  const flags=()=>members.flatMap(m=>Array.from({length:m.geometry.instanceCount},(_,i)=>
    m.geometry.attributes.canopy.getW(i)))
  assert.ok(flags().some(Boolean))
  wet.value=0
  people.update(1,player,traffic,false,false,true)
  assert.ok(!reflected.children.some(o=>o.visible))
  assert.ok(!flags().some(Boolean))
  assert.ok(flags().length<paths.people.length)
  people.update(5,{...player,x:890},traffic,false,true,false)
  assert.equal(flags().length,0)
  people.dispose()
  assert.equal(root.children.length,0)
  assert.equal(reflected.children.length,0)
})
