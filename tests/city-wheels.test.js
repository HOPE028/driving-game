// Exercise the supplied traffic GLBs and the camera-specific instance
// buffers. Only image decoding and painting the contact patch need stubs.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import {CARS} from '../cars.js'
import {Group,Matrix4,PerspectiveCamera,Vector3,ShaderLib} from '../vendor/three.module.min.js'
import {MeshoptDecoder} from '../vendor/utils/meshopt_decoder.module.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {GLTFLoader}=await import('../vendor/loaders/GLTFLoader.js')
const {trafficModels,trafficView}=await import('../city-vehicles.js')
hook.deregister()
globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1})
globalThis.document={createElement:()=>({getContext:()=>({beginPath(){},roundRect(){},ellipse(){},fill(){}})})}
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`)

test('Hikari switches between road and instanced beams without changing tyre shadows',async()=>{
  const file=await readFile(new URL('../models/phone/r35.glb',import.meta.url))
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')
  scene.updateMatrixWorld(true)
  const spec=CARS.find(s=>s.id==='r35'),grade=Math.atan(.08)
  const car={spec,x:0,z:-14,prevX:0,prevZ:-16,groundY:2,prevGroundY:1,prevYaw:0,yaw:0,
    lift:0,prevLift:0,pitch:.18,prevPitch:.17,groundPitch:grade,groundRoll:0,prevRoll:0,roll:.12,
    wheelAngle:0,prevWheelAngle:0,steering:0,braking:true}
  const traffic={cars:[car]},root=new Group(),camera=new PerspectiveCamera()
  let shade=0
  const prepare=trafficView(root,[{spec,scene}],traffic,null,null,{id:'city',tunnelShade:()=>shade})
  const draw=(night,enhanced=false,wet=false)=>prepare(camera,traffic,.5,'quality',false,night,false,wet,null,enhanced)
  const pool=root.children.find(m=>m.geometry.attributes.lamps)
  const shadow=root.children.find(m=>m.geometry.attributes.contactFade)
  assert.equal(root.children.length,scene.children.length+2)
  draw(true)
  assert.equal(shadow.count,1)
  assert.equal(pool.count,1)
  const {lamps}=pool.geometry.attributes
  near(lamps.getX(0),.631)
  near(lamps.getW(0),1)
  const matrix=new Matrix4()
  pool.getMatrixAt(0,matrix)
  const ahead=new Vector3(0,0,-10).applyMatrix4(matrix)
  near(ahead.y,1.5+10*Math.sin(grade))
  near(ahead.z,-15-10*Math.cos(grade))
  draw(true,true,true)
  assert.ok(!pool.visible&&!pool.count)
  assert.equal(shadow.count,1)
  draw(false)
  assert.ok(!pool.visible)
  shade=.6
  draw(false,true)
  near(lamps.getZ(0),.6)
  shade=0
  draw(false,false,true)
  near(lamps.getZ(0),.23)
  assert.equal(pool.material.uniforms.rain.value,1)
  car.x=car.prevX=12
  draw(true)
  assert.ok(!shadow.visible&&pool.visible,'an approaching car can light the road before entering the picture')
  car.overturned=true
  draw(true)
  assert.ok(!pool.visible)
  prepare.dispose()
})

const counts={sti:10,s13:6,r35:18,gt3rs:2,countach:6,aventador:6,laferrari:6,raptor:5}
for(const id of trafficModels){
  const expected=counts[id]
  test(id+' traffic keeps tires, rims and brakes on their own hubs through steering, spin and roll',async()=>{
    const file=await readFile(new URL('../models/phone/'+id+'.glb',import.meta.url))
    const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')
    scene.updateMatrixWorld(true)
    const spec=CARS.find(s=>s.id===id)
    // For cars with different tire sizes, use the imported front/rear
    // hubs from the full garage model as the independent reference.
    const pivots={}
    if(['gt3rs','countach','aventador','laferrari'].includes(id)){
      const file=await readFile(new URL('../'+spec.model,import.meta.url))
      const {nodes}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)))
      for(const axle of ['F','R'])pivots[axle]=nodes.find(n=>n.name==='Hub'+axle+'L').translation
    }
    const moving={spec,x:0,z:-15,prevX:0,prevZ:-15,prevYaw:0,yaw:0,groundY:1,prevGroundY:1,
      lift:0,prevLift:0,pitch:0,prevPitch:0,groundPitch:0,groundRoll:0,prevRoll:0,roll:0,
      wheelAngle:-Math.PI,prevWheelAngle:0,steering:.2}
    const flipped={...moving,prevRoll:Math.PI,roll:Math.PI,lift:2,prevLift:2,steering:0,wheelAngle:0}
    const traffic={cars:[moving,flipped]},root=new Group(),camera=new PerspectiveCamera()
    const mirror=new Group()
    let portal=false
    const layout={tunnelShade:car=>portal&&car===moving?1:0}
    const prepare=trafficView(root,[{spec,scene}],traffic,null,mirror,layout)
    prepare(camera,traffic,.5,'quality',false)
    const rolling=new Set(),calipers=new Set(),v=new Vector3(),mat=new Matrix4()
    let count=0,pose,front,running
    assert.equal(root.children.length,scene.children.length+1)
    assert.equal(mirror.children.length,0)
    for(const mesh of root.children){
      const {geometry,material}=mesh
      const {wheelHub,wheelPose,contactFade,position}=geometry.attributes
      assert.equal(mesh.count,2)
      if(contactFade){
        mesh.getMatrixAt(1,mat)
        near(mat.elements[13],1.013)
        assert.ok(contactFade.getX(1)<contactFade.getX(0))
        continue
      }
      const source=scene.children.find(child=>child.geometry===geometry)
      mesh.getMatrixAt(1,mat)
      mat.multiply(source.matrixWorld.clone().invert())
      near(mat.elements[5],-1)
      near(mat.elements[13],3.003+2*spec.cgHeight)
      const shader={...ShaderLib.physical,uniforms:{}}
      material.onBeforeCompile(shader)
      if(geometry.attributes.dentA){
        const {x,y,z,w}=shader.uniforms.shellSpace.value
        const matrix=new Matrix4().makeScale(w,w,w).setPosition(x,y,z)
        source.matrixWorld.elements.forEach((v,i)=>near(matrix.elements[i],v))
        near(shader.uniforms.shellSize.value.z,spec.height)
        assert.ok(shader.vertexShader.includes('foldImpact'))
        assert.equal(shader.fragmentShader.includes('float wearNoise('),material.name==='Paint')
        if(wheelHub)assert.ok(shader.vertexShader.includes('wheelHub.w==0.'))
      }else assert.ok(wheelHub,'Only separate wheels can omit bodywork')
      if(material.name==='Headlight'||id==='countach'&&material.name==='Source5')front=()=>material.emissiveIntensity
      if(shader.uniforms.lampLevel)front=()=>shader.uniforms.lampLevel.value
      if(shader.uniforms.runningLights)running=shader.uniforms.runningLights
      assert.equal(shader.vertexShader.includes('wheelBasis'),!!wheelHub)
      if(!wheelHub)continue
      count++
      pose??=wheelPose
      assert.equal(wheelPose,pose)
      // A triangle crossing a moving/fixed boundary tears when spinning.
      const indices=geometry.index.array
      for(let i=0;i<indices.length;i+=3){
        const role=wheelHub.getW(indices[i])
        assert.equal(wheelHub.getW(indices[i+1]),role)
        assert.equal(wheelHub.getW(indices[i+2]),role)
      }
      for(let i=0;i<position.count;i++){
        const hub=v.fromBufferAttribute(wheelHub,i).applyMatrix4(source.matrixWorld)
        const flag=wheelHub.getW(i)
        if(!flag)continue
        assert.equal(flag>0,hub.z<0)
        const imported=pivots[flag>0?'F':'R']
        if(imported){
          near(Math.abs(hub.x),imported[0]);near(hub.y,imported[1]);near(hub.z,-imported[2])
        }else{
          assert.ok(Math.abs(Math.abs(hub.x)-spec.trackWidth/2)<.005)
          assert.ok(Math.abs(Math.abs(hub.z)-spec.wheelbase/2)<.005)
          assert.ok(Math.abs(hub.y-(id==='raptor'?.436:spec.wheelRadius))<.01)
        }
        const corner=Math.sign(hub.x)+','+Math.sign(hub.z)
        ;(Math.abs(flag)===1?rolling:calipers).add(corner)
      }
    }
    assert.equal(count,expected)
    assert.equal(rolling.size,4)
    assert.deepEqual(calipers,rolling)
    const low=front(),glow=root.getObjectByName('Lamp glow')
    const paint=root.children.find(m=>m.material.name==='Paint').geometry.attributes
    assert.equal(paint.dentA.version,0)
    flipped.dents=[{x:.2,z:2,nx:0,nz:-.85},{x:.83,z:-.1,nx:-.23,nz:0}]
    prepare(camera,traffic,.5,'quality',false,false,true)
    const reflected=mirror.children[0]
    for(const a of [paint,reflected.geometry.attributes]){
      near(a.dentA.getW(1),-.85)
      near(a.dentA.getW(0),0)
      near(a.dentB.getZ(1),-.23)
    }
    const version=paint.dentA.version
    assert.equal(reflected.count,2)
    assert.ok(reflected.material.isMeshBasicMaterial)
    const unlit={...ShaderLib.basic,uniforms:{}}
    reflected.material.onBeforeCompile(unlit)
    const vertex=unlit.vertexShader
    assert.ok(vertex.indexOf('mat3 wheelBasis')>=0&&vertex.indexOf('mat3 wheelBasis')<vertex.indexOf('USE_ENVMAP'))
    near(reflected.geometry.attributes.wheelPose.getY(0),-1)
    assert.equal(glow.visible,false)
    assert.equal(glow.geometry.attributes.trafficPose,glow.parent.instanceMatrix)
    prepare(camera,traffic,.5,'quality',false,true)
    assert.equal(reflected.visible,false)
    assert.ok(glow.visible&&glow.geometry.instanceCount===2)
    assert.ok(front()>low&&running.value===1)
    prepare(camera,traffic,.5,'quality',false,false)
    assert.equal(glow.visible,false)
    assert.equal(front(),low)
    assert.equal(running.value,0)
    portal=true
    prepare(camera,traffic,.5,'quality',false,false)
    const states=glow.geometry.attributes.lightState
    assert.ok(glow.visible)
    assert.equal(states.getW(0),1)
    assert.equal(states.getW(1),0)
    portal=false
    prepare(camera,traffic,.5,'quality',false,false,false,true)
    assert.ok(glow.visible&&front()>low)
    near(states.getW(0),.8)
    near(states.getW(1),.8)
    assert.equal(running.value,0)
    near(pose.getX(0),0);near(pose.getY(0),-1)
    near(pose.getZ(0),Math.cos(.2));near(pose.getW(0),Math.sin(.2))
    assert.equal(paint.dentA.version,version)
    // A different camera pass can cull the first car. Slot 0 must now
    // match the second car's stopped wheels, including its steering.
    moving.x=moving.prevX=1000
    prepare(camera,traffic,.5,'quality',false)
    assert.equal(root.children[0].count,1)
    near(paint.dentA.getW(0),-.85)
    // A shorter render pass must not drop the original pending row
    // before the GPU has uploaded it.
    assert.deepEqual(paint.dentA.updateRanges,[{start:0,count:8}])
    assert.deepEqual(paint.dentB.updateRanges,[{start:0,count:8}])
    assert.deepEqual([...pose.array.slice(0,4)],[1,0,1,0])
    // Turning indicators and brake lights belong to the supplied lenses.
    // A distant car should use one combined exterior plus its shadow.
    flipped.signal=1
    flipped.braking=true
    prepare(camera,traffic,.5,'quality',false,true)
    const lens=root.children.find(m=>m.geometry.attributes.lightState)
    assert.equal(glow.geometry.instanceCount,1)
    assert.equal(glow.geometry.attributes.lightState,lens.geometry.attributes.lightState)
    assert.deepEqual([...lens.geometry.attributes.lightState.array.slice(0,3)],[1,0,1])
    flipped.z=flipped.prevZ=-135
    prepare(camera,traffic,.5,'quality',false)
    const distant=root.children.find(m=>m.name.includes('distant'))
    near(distant.geometry.attributes.dentA.getW(0),-.85)
    assert.equal(distant.count,1)
    assert.equal(root.children.filter(m=>m.visible).length,2)
    const {wheelPose,wheelHub,lightState,finish}=distant.geometry.attributes
    const reflection=mirror.children.find(m=>m.name.includes('wet reflection'))
    assert.equal(reflection.geometry.index,distant.geometry.index)
    assert.equal(reflection.geometry.attributes.position,distant.geometry.attributes.position)
    assert.notEqual(reflection.geometry.attributes.wheelPose,wheelPose)
    assert.notEqual(reflection.geometry.attributes.lightState,lightState)
    assert.deepEqual([...lightState.array.slice(0,3)],[1,0,1])
    assert.deepEqual([...wheelPose.array.slice(0,4)],[1,0,1,0])
    assert.ok(wheelHub.array.every(Number.isFinite))
    assert.deepEqual(new Set(finish.array),new Set([0,1,2]))
    const source=scene.children.reduce((n,o)=>n+o.geometry.index.count,0)
    assert.ok(distant.geometry.index.count<source*.5)
    const shader={...ShaderLib.lambert,uniforms:{}}
    distant.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.runningLights,running)
    const farGlow=distant.getObjectByName('Lamp glow')
    assert.equal(farGlow.visible,false)
    assert.equal(farGlow.geometry.attributes.trafficPose,distant.instanceMatrix)
    assert.equal(farGlow.geometry.attributes.lightState,lightState)
    assert.match(shader.vertexShader,/wheelBasis/)
    assert.match(shader.vertexShader,/lensColor\(position.x\)/)
    traffic.time=.32
    flipped.loose=true
    flipped.dents=undefined
    prepare(camera,traffic,.5,'quality',false)
    near(distant.geometry.attributes.dentA.getW(0),0)
    near(distant.geometry.attributes.dentB.getZ(0),0)
    assert.deepEqual([...lightState.array.slice(0,3)],[0,0,1])
    traffic.time=.76
    prepare(camera,traffic,.5,'quality',false,true)
    assert.deepEqual([...lightState.array.slice(0,3)],[1,1,1])
    assert.ok(!glow.visible&&farGlow.visible&&farGlow.geometry.instanceCount===1)
    flipped.x=flipped.prevX=1000
    prepare(camera,traffic,.5,'quality',false,true)
    assert.ok(!glow.visible&&!farGlow.visible&&farGlow.geometry.instanceCount===0)
    // The loading pass needs one of every exterior, even for a make
    // completely outside the starting view. Never move a simulation car.
    const before=traffic.cars.map(c=>[c.x,c.z,c.yaw,c.wheelAngle])
    prepare.warming=true
    prepare(camera,traffic,.5,'quality',false,true,true,true)
    assert.ok(root.children.every(m=>m.visible&&m.count===1))
    assert.equal(reflection.count,1)
    prepare.warming=false
    prepare(camera,traffic,.5,'quality',false,true,true,true)
    assert.ok(root.children.every(m=>!m.visible&&!m.count))
    assert.equal(reflection.count,0)
    assert.deepEqual(traffic.cars.map(c=>[c.x,c.z,c.yaw,c.wheelAngle]),before)
    prepare.dispose()
    assert.equal(mirror.children.length,0)
  })
}
