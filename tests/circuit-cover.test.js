import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3,Frustum,Matrix4,PerspectiveCamera,Sphere,Texture,Box3} from '../vendor/three.core.min.js'
import {Batch,packScenery} from '../scenery.js'
import {circuitCover} from '../circuit-cover.js'

const ball=(x,y,z,r=.5)=>new Sphere(new Vector3(x,y,z),r)
function view(camera){
  camera.updateMatrixWorld()
  return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
}

function wall({side=false,gap=0,facade=false,cutout=false}={}){
  const scene=new Scene(),camera=new PerspectiveCamera(85,2,.1,400)
  camera.position.set(0,2,0)
  const face=new Batch('wall',facade?new Texture():null,{alphaTest:facade?.38:0})
  const point=(x,y)=>side?[-10,y,x]:[x,y,-10]
  if(side)camera.lookAt(-10,2,0)
  for(const [l,r] of gap?[[-20,-gap],[gap,20]]:[[-20,20]]){
    face.quad(point(l,0),point(r,0),point(r,5),point(l,5),0xffffff,cutout?[0,0,1,1]:[0,32,1,33])
  }
  const mesh=face.finish(scene)
  packScenery(mesh)
  const choose=circuitCover(scene,{[facade?'city':'props']:mesh})
  return {mesh,scene,camera,select:()=>choose(camera,view(camera))}
}

test('a wall can hide a low row but never its top, ends or near edge alone',()=>{
  const hidden=wall().select()
  const row=(x,y,z)=>new Box3(new Vector3(-x,0,z-1),new Vector3(x,y,z+1))
  assert.equal(hidden.box(row(11,2,-40)),true)
  assert.equal(hidden.box(row(11,15,-40)),false)
  assert.equal(hidden.box(row(24,2,-11)),false)
  assert.equal(hidden.box(row(1,2,-10.1)),false)
  assert.equal(wall({gap:.3}).select().box(row(11,2,-40)),false)
})

test('the complete animated bound must clear a solid wall in depth, height and width',()=>{
  const hidden=wall().select()
  assert.equal(hidden(ball(0,2,-40)),true)
  assert.equal(hidden(ball(0,2,-10.3)),false)
  assert.equal(hidden(ball(0,2,-9)),false)
  assert.equal(hidden(ball(0,2,-40,11)),false)
  assert.equal(hidden(ball(0,14,-40)),false)
  assert.equal(hidden(ball(0,-6,-40)),false)
  assert.equal(hidden(ball(80,2,-40)),false)
  assert.equal(hidden(ball(-80,2,-40)),false)
  assert.equal(hidden(ball(0,2,40)),false)
  assert.equal(hidden(ball(0,2,0)),false)
})

test('the seam behind the negative X axis is covered, without covering a narrow door',()=>{
  const sealed=wall({side:true}).select(),open=wall({side:true,gap:.04}).select()
  assert.ok(sealed(ball(-55,2,0)))
  assert.ok(!open(ball(-55,2,0)))
  assert.ok(open(ball(-55,2,7)))
})

test('a mirror, raised camera, clip plane or hidden material cannot inherit the driver’s mask',()=>{
  const {mesh,scene,camera,select}=wall()
  assert.ok(select())
  camera.lookAt(0,2,3)
  assert.equal(select(),undefined)
  camera.lookAt(0,2,-10)
  camera.position.y=6
  assert.equal(select(),undefined)
  camera.position.y=2
  mesh.layers.disableAll()
  assert.equal(select(),undefined)
  mesh.layers.enable(0)
  for(const [key,value] of Object.entries({depthWrite:false,wireframe:true,transparent:true,alphaTest:.5,visible:false})){
    const before=mesh.material[key]
    mesh.material[key]=value
    assert.equal(select(),undefined)
    mesh.material[key]=before
  }
  scene.overrideMaterial=mesh.material
  assert.equal(select(),undefined)
  scene.overrideMaterial=null
  assert.ok(select())
  camera.projectionMatrix.elements[2]=.01
  assert.equal(select(),undefined)
})

test('use painted facade cells only and keep the wall after the source arrays are released',()=>{
  assert.equal(wall({facade:true,cutout:true}).select(),undefined)
  const {select,mesh}=wall({facade:true})
  mesh.geometry.attributes.position.array=new Float32Array(0)
  mesh.geometry.index.array=new Uint16Array(0)
  assert.equal(select()(ball(0,2,-55)),true)
})
