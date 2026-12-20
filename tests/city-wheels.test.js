// Exercise the three actual traffic GLBs and the camera-specific instance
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
const {trafficView}=await import('../city-vehicles.js')
hook.deregister()
globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1})
globalThis.document={createElement:()=>({getContext:()=>({beginPath(){},roundRect(){},ellipse(){},fill(){}})})}
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`)

for(const [id,expected] of Object.entries({sti:10,s13:6,r35:18})){
  test(id+' traffic keeps tires, rims and brakes on their own hubs through steering, spin and roll',async()=>{
    const file=await readFile(new URL('../models/phone/'+id+'.glb',import.meta.url))
    const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')
    scene.updateMatrixWorld(true)
    const spec=CARS.find(s=>s.id===id)
    const moving={spec,x:0,z:-15,prevX:0,prevZ:-15,prevYaw:0,yaw:0,groundY:1,prevGroundY:1,
      lift:0,prevLift:0,pitch:0,prevPitch:0,groundPitch:0,groundRoll:0,prevRoll:0,roll:0,
      wheelAngle:-Math.PI,prevWheelAngle:0,steering:.2}
    const flipped={...moving,prevRoll:Math.PI,roll:Math.PI,lift:2,prevLift:2,steering:0,wheelAngle:0}
    const traffic={cars:[moving,flipped]},root=new Group(),camera=new PerspectiveCamera()
    const prepare=trafficView(root,[{spec,scene}],traffic)
    prepare(camera,traffic,.5,'quality',false)
    const rolling=new Set(),calipers=new Set(),v=new Vector3(),mat=new Matrix4()
    let count=0,pose
    assert.equal(root.children.length,scene.children.length+1)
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
      const shader={vertexShader:ShaderLib.physical.vertexShader}
      material.onBeforeCompile(shader)
      assert.equal(shader.vertexShader.includes('wheelBasis'),!!wheelHub)
      if(!wheelHub)continue
      count++
      pose??=wheelPose
      assert.equal(wheelPose,pose)
      for(let i=0;i<position.count;i++){
        const hub=v.fromBufferAttribute(wheelHub,i).applyMatrix4(source.matrixWorld)
        const flag=wheelHub.getW(i)
        assert.equal(flag>0,hub.z<0)
        assert.ok(Math.abs(Math.abs(hub.x)-spec.trackWidth/2)<.005)
        assert.ok(Math.abs(Math.abs(hub.z)-spec.wheelbase/2)<.005)
        assert.ok(Math.abs(hub.y-spec.wheelRadius)<.01)
        const corner=Math.sign(hub.x)+','+Math.sign(hub.z)
        ;(Math.abs(flag)===1?rolling:calipers).add(corner)
      }
    }
    assert.equal(count,expected)
    assert.equal(rolling.size,4)
    assert.deepEqual(calipers,rolling)
    near(pose.getX(0),0);near(pose.getY(0),-1)
    near(pose.getZ(0),Math.cos(.2));near(pose.getW(0),Math.sin(.2))
    // A different camera pass can cull the first car. Slot 0 must now
    // match the second car's stopped wheels, including its steering.
    moving.x=moving.prevX=1000
    prepare(camera,traffic,.5,'quality',false)
    assert.equal(root.children[0].count,1)
    assert.deepEqual([...pose.array.slice(0,4)],[1,0,1,0])
  })
}
