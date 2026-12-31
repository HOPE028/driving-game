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
import {identifyVehicles} from '../gotham-local.js'
import {heavyVehicles,tractor} from '../gotham-trucks.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streetLoader}=await import('../gotham-models.js')
const {bindCharacter,crowdShape}=await import('../gotham-characters.js')
const {crowdView}=await import('../gotham-crowd.js')
const {motorModels,motor}=await import('../gotham-motors.js')
const {truckGeometry,truckModels}=await import('../gotham-haulage.js')
const {carrier}=await import('../gotham-carrier.js')
const {interceptor,medic,engine}=await import('../gotham-responders.js')
const {workVans}=await import('../gotham-work-vans.js')
const {parkedSize}=await import('../gotham-parked.js')
const {trafficSpill}=await import('../gotham-running-lights.js')
const {explosionView}=await import('../gotham-burst.js')
const {tankParts}=await import('../gotham-tanker.js')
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

test('the signal sweeps at a lower elevation from one fixed rooftop through turns and restarts',()=>{
  for(const site of [undefined,{x:21,y:51,z:-41}]){
    const {source,spot,update}=projector(site)
    const base=source.clone(),start=spot.clone()
    if(!site){
      assert.ok(Math.abs(source.x+1478.59)<.1&&Math.abs(source.z-3650.41)<.1)
      assert.equal(source.y,62.64)
    }
    const witness=projector(site)
    for(let i=0;i<180;i++){
      update(i,{x:70*i,z:-44*i,yaw:Math.PI*i/8,groundY:i%32})
      witness.update(i,{x:0,z:0,yaw:0})
      assert.deepEqual(source,base)
      assert.deepEqual(spot,witness.spot)
      assert.equal(spot.w,1)
      assert.ok(spot.y<346&&spot.y>215)
    }
    assert.notDeepEqual(spot,start)
    update(0)
    assert.deepEqual(spot,start)
  }
})

test('Light retains Midtown’s old Normal population with increasing counts up to Rush hour',()=>{
  const counts=['empty','quiet','normal','rush'].map(density=>
    new CityTraffic(CARS[0],true,density,gotham.spawn,gotham).cars.length)
  assert.equal(counts[0],0)
  assert.equal(counts[1],403)
  assert.ok(counts[2]>counts[1]*1.5&&counts[3]>counts[2]*1.3)
})

test('traffic shadows and lamp pools are batched and reset between cameras',()=>{
  const root=new Group(),batch=trafficSpill(root,4)
  const truck=heavyVehicles.find(s=>s.freight==='tanker')
  const car={spec:truck,braking:true,groundPitch:.07,groundRoll:0,prevYaw:0,yaw:.8}
  const draw=batch.contact(truck),pose=new Matrix4().makeTranslation(0,3,-6)
  draw(pose,0)
  draw(pose,1)
  batch.write(car,0,3,-6,.5,.75)
  batch.finish(true)
  assert.equal(root.children.length,2)
  const [shade,light]=root.children
  assert.equal(shade.count,2)
  const {body,axles}=shade.geometry.attributes
  assert.ok(body.getW(1)<body.getW(0))
  assert.ok(axles.getX(0)>0&&axles.getZ(0)<axles.getY(0)&&axles.getY(0)<0)
  assert.equal(light.count,1)
  assert.equal(light.geometry.attributes.lamps.getW(0),1)
  assert.equal(light.material.uniforms.rain.value,1)
  light.getMatrixAt(0,pose)
  assert.ok(Math.abs(pose.elements[0]-Math.cos(.4))<1e-5)
  batch.finish(false)
  assert.ok(root.children.every(m=>!m.visible&&m.count===0))
})

test('every triangle of a torn tanker belongs to just one independently animated part',()=>{
  const models=truckModels()
  const root=new Group(),wet=new Group()
  const rupturable=models.filter(m=>m.broken)
  assert.deepEqual(rupturable.map(m=>m.spec.id),['fuel-tanker'])
  const fleet=rupturable[0].broken(root,wet,{map:new Texture()})
  fleet.finish(true)
  assert.equal(root.children.length,1)
  const {geometry}=root.children[0]
  assert.equal(wet.children[0].geometry,geometry)
  assert.equal(geometry.drawRange.count,0)
  const {position,section}=geometry.attributes
  assert.equal(position.count,section.count)
  assert.equal(new Set(section.array).size,tankParts.length+1)
  const {array}=geometry.index
  for(let i=0;i<array.length;i+=3){
    const part=section.getX(array[i])
    assert.equal(part,section.getX(array[i+1]))
    assert.equal(part,section.getX(array[i+2]))
  }
  fleet.finish(false)
  assert.ok(!root.children[0].visible&&!wet.children[0].visible)
  fleet.dispose()
  assert.equal(wet.children.length,0)
})

test('ordinary impacts never light a fire or leave a flame in the wet reflection',()=>{
  const root=new Group(),wet=new Group(),map=new Texture()
  const events={full:true,traffic:{loose:new Set()},blasts:[],contacts:[]}
  const view=explosionView(root,wet,{map},events,false)
  const car={x:2,z:1}
  view.warm(true)
  assert.ok(root.children.filter(m=>m.visible).every(m=>m.geometry.drawRange.count===0))
  view.warm(false)
  events.contacts.push({x:1,y:.6,z:2,time:3,power:.93,vx:12,vz:5,slide:7})
  view.update(3.1,car,true)
  assert.equal(map.userData.patrol.blastLight.value.w,0)
  for(const group of [root,wet]){
    const visible=group.children.filter(m=>m.visible)
    assert.equal(visible.length,1)
    assert.ok(visible[0].name.includes('impact spray'))
  }
  events.contacts.length=0
  events.blasts.push({x:1,y:2,z:2,time:4,power:1.7,id:1,fuel:true})
  view.update(4.05,car,false)
  assert.ok(map.userData.patrol.blastLight.value.w>1)
  assert.ok(!wet.children.some(m=>m.visible))
  view.dispose()
  assert.equal(map.userData.patrol.blastLight.value.w,0)
})

test('freight and rescue bodies keep the same footprint and wheel pivots at all three levels',()=>{
  for(const spec of [...heavyVehicles,tractor()]){
    let previous=0
    for(const level of [0,1,2]){
      const mesh=truckGeometry(spec,level)
      const {wheelHub,position}=mesh.attributes
      assert.ok(mesh.index.count>previous)
      previous=mesh.index.count
      assert.ok(mesh.index.array.every(i=>i<position.count))
      for(const attr of Object.values(mesh.attributes)){
        assert.equal(attr.count,position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      mesh.computeBoundingBox()
      const {min,max}=mesh.boundingBox
      for(const end of [-min.z,max.z])assert.ok(Math.abs(end-spec.length/2)<.32,spec.id)
      assert.ok(Math.abs(min.y)<.065)
      assert.ok(Math.abs(max.y-spec.height)<.33)
      const pivots=new Set()
      for(let i=0;i<wheelHub.count;i++){
        if(!wheelHub.getW(i))continue
        const x=wheelHub.getX(i),y=wheelHub.getY(i),z=wheelHub.getZ(i)
        const axle=spec.hubs.findIndex(([u,r,d])=>Math.abs(Math.abs(x)-u)+Math.abs(y-r)+Math.abs(Math.abs(z)-d)<1e-5)
        assert.ok(axle>=0)
        assert.equal(wheelHub.getW(i),axle===0?1:-1)
        assert.equal(Math.sign(z),axle===0?-1:1)
        pivots.add(axle+':'+Math.sign(x))
      }
      assert.equal(pivots.size,spec.hubs.length*2)
      mesh.dispose()
    }
  }
})

async function coaches(name){
  const {scene,parser}=await source(name)
  const {author,license,source:url}=parser.json.asset.extras
  assert.ok(author&&url.startsWith('https://sketchfab.com/3d-models/'))
  assert.match(license,/CC-BY-4\.0/)
  const parts=[]
  scene.updateMatrixWorld(true)
  scene.traverse(node=>{if(node.isMesh)parts.push(node)})
  return parts
}

function checkCoach(spec,g){
  const {position:p,wheelHub:hub}=g.attributes
  for(const attr of Object.values(g.attributes)){
    assert.equal(attr.count,p.count)
    assert.ok(attr.array.every(Number.isFinite),spec.id)
  }
  assert.ok(g.index.array.every(i=>i<p.count))
  const bearings=new Set()
  for(let i=0;i<hub.count;i++){
    if(!hub.getW(i))continue
    const x=hub.getX(i),y=hub.getY(i),z=hub.getZ(i)
    const index=spec.hubs.findIndex(([u,r,d])=>Math.abs(Math.abs(x)-u)+Math.abs(y-r)+Math.abs(Math.abs(z)-d)<.001)
    assert.ok(index>=0,spec.id)
    assert.equal(Math.sign(hub.getW(i)),index?-1:1)
    assert.equal(Math.sign(z),index?1:-1)
    assert.ok(Math.hypot(p.getY(i)-y,p.getZ(i)-z)<y+.109,spec.id+' rotating trim')
    bearings.add(index+':'+Math.sign(x))
  }
  assert.equal(bearings.size,2*spec.hubs.length,spec.id)
  g.computeBoundingBox()
  const {min,max}=g.boundingBox
  assert.ok(Math.abs(min.y)<.102,spec.id+' contact')
  assert.ok(Math.abs(min.z+spec.length/2)<.25&&Math.abs(max.z-spec.length/2)<.25,spec.id+' length')
  assert.ok(Math.max(Math.abs(min.x),Math.abs(max.x))<spec.width/2+.34,spec.id+' breadth')
  assert.ok(Math.abs(max.y-spec.height)<.25,spec.id+' roof')
}

const palette={map:new Texture(),at:()=>0xefefef}
test('the three emergency sources stay rigged and correctly scaled across all three traffic distances',async()=>{
  for(const [name,build] of [['patrol-sedan',interceptor],['ambulance',medic],['fire-engine',engine]]){
    const {spec,levels}=build(await coaches(name),palette,palette,palette)
    assert.ok(spec.patrol||spec.service)
    assert.equal(spec.id,name)
    assert.equal(levels.length,3)
    let previous=Infinity
    for(const g of levels){
      checkCoach(spec,g)
      assert.ok(g.index.count<previous)
      previous=g.index.count
      for(const code of [3,4,12])assert.ok(g.attributes.finish.array.includes(code))
    }
  }
})

test('the work pack splits into six distinct vehicles and only short vans occupy ordinary stalls',async()=>{
  const nodes=await coaches('utility-vans')
  // Supply both source paint swatches in lieu of a browser image decoder.
  const models=workVans(nodes,{...palette,at:(u,v)=>u<.98?0:v>.91?0xefefef:v>.647&&v<.67?0xa8a8a8:0})
  assert.equal(new Set(models.map(m=>m.spec.id)).size,6)
  assert.deepEqual(models.filter(m=>m.parking).map(m=>m.spec.id),['panel-van','bank-van'])
  for(const {spec,parking,levels} of models){
    for(const g of levels)checkCoach(spec,g)
    if(!parking)continue
    const [width,length,height]=parkedSize(parking.type<<17)
    for(const g of parking.bodies){
      g.computeBoundingBox()
      const size=g.boundingBox.getSize(new Vector3())
      assert.ok(size.x<width+.42&&Math.abs(size.z-length)<.13&&Math.abs(size.y-height)<.115)
      assert.ok(g.attributes.bodyPaint.array.includes(1))
      assert.ok(g.boundingBox.min.y>=.049&&g.boundingBox.min.y<.12)
    }
  }
})

test('the articulated gas carrier fits the rigid frame and the split tank has no intact vessel underneath',async()=>{
  const fittings=carrier(await coaches('gas-carrier'))
  const model=truckModels(fittings).find(m=>m.broken)
  for(const level of [0,1,2])checkCoach(model.spec,truckGeometry(model.spec,level,fittings))
  const root=new Group()
  model.broken(root,null,{map:new Texture()}).finish(true)
  const g=root.children[0].geometry
  const {section,position:p}=g.attributes
  assert.equal(new Set(section.array).size,tankParts.length+1)
  for(let i=0;i<p.count;i++){
    if(section.getX(i)===0&&p.getZ(i)>-.7)assert.ok(p.getY(i)<2.05)
  }
  const ix=g.index.array
  for(let i=0;i<ix.length;i+=3){
    assert.equal(section.getX(ix[i]),section.getX(ix[i+1]))
    assert.equal(section.getX(ix[i]),section.getX(ix[i+2]))
  }
})

test('unrelated or altered local models are ignored and the LAN server never serves the private packs',async()=>{
  const files=await identifyVehicles([{size:6,arrayBuffer(){assert.fail('unrecognized length')}},
    {size:34556452,async arrayBuffer(){return new ArrayBuffer(50)}}])
  assert.equal(files.size,0)
  for(const file of allowed)assert.doesNotMatch(file,/caterpillar|ct680|pack_2\.glb/i)
})
