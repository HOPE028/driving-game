import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import {allowed} from '../lobby-server.mjs'
import {actors,animate,bodyPoints,boneCount,boneRows,fingers} from '../gotham-skeleton.js'
import {CARS} from '../cars.js'
import {districtsFor} from '../city-starts.js'
import {patrolPlan} from '../gotham-patrols.js'
import {CityTraffic} from '../city-traffic.js'
import {gotham} from '../gotham-layout.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streetLoader}=await import('../gotham-models.js')
const {bindCharacter,crowdShape}=await import('../gotham-characters.js')
const {crowdView}=await import('../gotham-crowd.js')
const {motorModels,motor}=await import('../gotham-motors.js')
const {airframe}=await import('../gotham-airframe.js')
const {projector}=await import('../gotham-signal.js')
const {Group,Texture,Matrix4,PerspectiveCamera,PlaneGeometry,Vector3}=await import('three')
hook.deregister()

// Use the same loader, meshopt decoder and original bytes as the game.
// There is no remote model request, image decode or WebGL in these tests.
globalThis.self=globalThis
const loader=streetLoader()
async function source(name){
  const path='models/gotham/'+name+'.glb'
  assert.ok(allowed.has(path),path)
  const data=await readFile(new URL('../'+path,import.meta.url))
  const bytes=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
  const asset=await loader.parseAsync(bytes,'')
  assert.ok(asset.parser.json.buffers.every(b=>!b.uri))
  assert.ok(!asset.parser.json.images?.some(img=>img.uri))
  return asset
}

test('all twelve characters bind to both arms, both legs, torso and head across distance levels',async()=>{
  assert.equal(actors.length,12)
  assert.equal(actors.filter(a=>!a.detailed).length,10)
  for(const actor of actors){
    const {scene,parser}=await source('people/'+actor.id)
    const {pbrMetallicRoughness:pbr,normalTexture}=parser.json.materials[0]
    assert.ok(pbr.baseColorTexture&&pbr.metallicRoughnessTexture)
    if(actor.detailed)assert.equal(parser.json.nodes[0].extras.license,'CC0-1.0')
    else assert.ok(normalTexture)
    const near=bindCharacter(scene.children[0].geometry,actor)
    let previous=Infinity
    const close=actor.detailed?[near,crowdShape(near,48,true)]:[near]
    for(const geo of [...close,crowdShape(near,21),crowdShape(near,9)]){
      const {position,normal,uv,joints}=geo.attributes
      const used=new Set()
      assert.ok(geo.index.count<previous&&geo.index.count>1000)
      assert.ok(geo.index.array.every(i=>i<position.count))
      previous=geo.index.count
      for(const attr of [position,normal,uv,joints]){
        assert.equal(attr.count,position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      for(let i=0;i<position.count;i++){
        const w=joints.getZ(i),torso=joints.getW(i)
        assert.ok(w>=0&&w<=1&&torso>=0&&torso<=1)
        used.add(torso>.5?0:w>.5?joints.getY(i):joints.getX(i))
      }
      assert.equal(used.size,actor.grip?boneCount:fingers,actor.id)
    }
  }
})

// Apply the GPU weights to the real triangles. A sleeve vertex bound
// to the hip or one leg bound to the other can pass a bone-count check
// yet stretch a single triangle across the width of the body.
function extension(geometry,actor,role){
  const person={height:1,phase:0,role}
  const pose={x:0,y:0,z:0,dx:0,dz:1,stride:.03,pace:role==='hail'?0:1}
  const points=animate(bodyPoints(),actor,person,pose,0,role==='rain')
  const rows=new Float32Array(boneCount*12)
  boneRows(rows,0,actor,points,actor.scale,0,role==='rain')
  const bones=Array.from({length:boneCount},(_,i)=>
    new Matrix4().set(...rows.subarray(i*12,i*12+12),0,0,0,1))
  const {position,joints}=geometry.attributes
  const moved=new Float32Array(3*position.count)
  const a=new Vector3(),b=new Vector3(),origin=new Vector3()
  for(let i=0;i<position.count;i++){
    origin.fromBufferAttribute(position,i)
    a.copy(origin).applyMatrix4(bones[joints.getX(i)])
    b.copy(origin).applyMatrix4(bones[joints.getY(i)])
    a.lerp(b,joints.getZ(i)).lerp(origin.applyMatrix4(bones[0]),joints.getW(i)).toArray(moved,3*i)
  }
  const ids=geometry.index.array
  let worst=0
  for(let i=0;i<ids.length;i++){
    const j=ids[i],k=ids[i%3===2?i-2:i+1]
    const rest=a.fromBufferAttribute(position,j).distanceTo(b.fromBufferAttribute(position,k))
    const length=a.fromArray(moved,3*j).distanceTo(b.fromArray(moved,3*k))
    worst=Math.max(worst,length-rest*actor.scale)
  }
  return worst
}

test('raising an arm, carrying an umbrella and walking do not pull clothing seams apart',async()=>{
  for(const actor of actors){
    const {scene}=await source('people/'+actor.id)
    const geometry=bindCharacter(scene.children[0].geometry,actor)
    for(const role of ['walk','hail','rain']){
      const extra=extension(geometry,actor,role)
      assert.ok(extra<(role==='hail'?.09:.06),actor.id+' '+role+' '+extra)
    }
  }
})

test('street and rear cameras share a pose, cull hidden actors and only show close detail within range',()=>{
  const root=new Group(),reflected=new Group(),camera=new PerspectiveCamera(60,1,.1,250)
  const view=crowdView(root,reflected,[{
    actor:actors.at(-1),map:new Texture({}),portrait:new PlaneGeometry(),
    shapes:[new PlaneGeometry(),new PlaneGeometry(),new PlaneGeometry()]
  }],{map:new Texture(),area:[0,0,1,1]},true)
  const person={role:'walk',height:1,y:0,phase:1,style:.3,coat:.3}
  const pose={x:0,z:0,dx:0,dz:1,stride:.23,pace:1}
  view.add(person,pose,2,25,true,false)
  view.add(person,{...pose,z:53},2,53**2,true,false)
  view.finish({x:0,z:5,yaw:0},true)
  let uploads=0
  const renderer={initTexture(){uploads++}}
  function visible(z,reverse=false,obstructed=false,underDeck=false){
    camera.position.set(0,1.3,z)
    camera.rotation.y=reverse?Math.PI:0
    camera.updateMatrixWorld()
    view.prepare(renderer,camera,{hidesCar:()=>obstructed},()=>underDeck)
    const select=group=>group.children.filter(m=>m.visible&&m.geometry.attributes.outfit)
    const list=select(root)
    for(const mesh of list)assert.equal(mesh.geometry.instanceCount,1)
    return [list.map(m=>m.geometry.attributes.outfit.getW(0)),select(reflected).length]
  }
  assert.deepEqual(visible(5),[[0],1])
  const close=()=>root.children.some(m=>m.visible&&m.name.includes('portrait'))
  assert.ok(close())
  assert.deepEqual(visible(12),[[0],1])
  assert.ok(!close())
  assert.deepEqual(visible(5,true),[[1],1])
  assert.deepEqual(visible(5,true,true),[[],0])
  assert.deepEqual(visible(5,false,false,true),[[],0])
  assert.ok(!root.children.some(m=>m.visible))
  assert.deepEqual(visible(-100),[[],0])
  assert.deepEqual(visible(5),[[0],1])
  assert.ok(close())
  assert.equal(uploads,1)
  view.dispose()
  assert.equal(root.children.length+reflected.children.length,0)
})

test('the six everyday vehicles have four live wheels, lamps, paint and one instanced body per range',async t=>{
  const context=new Proxy({},{get:()=>()=>{}})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>delete globalThis.document)
  const root=new Group()
  assert.equal(motorModels.length,6)
  for(const id of motorModels){
    const {scene,asset}=await source(id)
    assert.match(asset.copyright,/CC0/)
    const {spec,packed}=motor(id,scene)
    assert.ok(CARS.some(c=>c.id===spec.voice))
    assert.ok(spec.wheelbase>2.3&&spec.wheelbase<4)
    assert.ok(spec.trackWidth>1.35&&spec.trackWidth<2)
    assert.equal(spec.lamps.length,2)
    const locations=new Set()
    let triangles
    for(const layer of ['near','middle','far','mirror']){
      const group=packed(root,3,{map:new Texture()},layer)
      const mesh=root.children[0]
      const {wheelHub,finish}=mesh.geometry.attributes
      for(let i=0;i<wheelHub.count;i++){
        if(Math.abs(wheelHub.getW(i))===1)locations.add([wheelHub.getX(i),wheelHub.getZ(i)].join())
      }
      assert.equal(locations.size,4,id)
      assert.ok(finish.array.includes(1)&&finish.array.includes(2),id)
      const count=mesh.geometry.index.count/3
      if(layer==='mirror')assert.equal(count,triangles)
      else if(layer!=='near')assert.ok(count<triangles&&count>100,id)
      triangles=count
      if(layer==='far')assert.ok(count<5000,id)
      group.write(new Matrix4(),spec.palette[0],{steering:.19,braking:true,signal:1},.42,true,1)
      group.finish()
      assert.equal(mesh.count,1)
      assert.ok(mesh.visible)
      assert.deepEqual([...mesh.geometry.attributes.lightState.array.slice(0,4)],[1,0,1,1])
      group.finish()
      assert.ok(!mesh.visible)
      group.dispose()
      locations.clear()
    }
    assert.equal(root.children.length,0)
  }
})

test('the original helicopter keeps both rotor assemblies independent of the fuselage',async()=>{
  const {scene}=await source('light-helicopter')
  const frame=airframe(scene)
  const {part}=frame.attributes
  const counts=[0,0,0]
  for(let i=0;i<part.count;i++)counts[part.getX(i)]++
  assert.ok(counts.every(count=>count>30))
  frame.computeBoundingBox()
  assert.ok(frame.boundingBox.min.z< -7&&frame.boundingBox.max.z>2)
})

test('each district has two continuous flight paths with a moving beam on its own road level',()=>{
  for(const {id,layout,spawn} of districtsFor('trigate')){
    const patrol=patrolPlan(layout,spawn),news=patrolPlan(layout,spawn,true)
    assert.ok(patrol&&news,id)
    let last=patrol(0)
    for(let t=.25;t<96;t+=.25){
      const a=patrol(t),b=news(t)
      assert.ok(Object.values(a).every(Number.isFinite),id)
      assert.ok(a.y-a.aimY>18&&b.y-a.y>20,id)
      assert.ok(Math.hypot(a.x-last.x,a.z-last.z,a.y-last.y)<10,id)
      last=a
    }
    assert.deepEqual(patrol(0),patrolPlan(layout,spawn)(0))
  }
})

test('the cloud projector sweeps in world space and dims before changing direction',()=>{
  const spawn={x:0,z:0,yaw:0}
  const {source,spot,update}=projector(spawn)
  const base=source.clone(),x=spot.x
  update(.1,{x:9,z:-8,yaw:Math.PI})
  assert.deepEqual(source,base)
  assert.notEqual(spot.x,x)
  assert.ok(spot.z<0&&spot.w===1)
  let darkest=1
  for(let i=2;i<41;i++){
    update(i*.1,{x:9,z:-8,yaw:Math.PI})
    darkest=Math.min(darkest,spot.w)
    if(source.z>0)assert.equal(darkest,0)
  }
  assert.ok(spot.z>0&&spot.w>.99)
  update(0,spawn)
  assert.deepEqual(source,base)
})

test('Light retains Midtown’s old Normal population with increasing counts up to Rush hour',()=>{
  const counts=['empty','quiet','normal','rush'].map(density=>
    new CityTraffic(CARS[0],true,density,gotham.spawn,gotham).cars.length)
  assert.equal(counts[0],0)
  assert.equal(counts[1],403)
  assert.ok(counts[2]>counts[1]*1.5&&counts[3]>counts[2]*1.3)
})
