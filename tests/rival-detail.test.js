import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from '../vendor/three.core.min.js'
import {RivalDetail,normalizeRivalDetail} from '../rival-detail.js'
import {layoutFor} from '../layout.js'

const position=(x,z,y=0)=>new Vector3(x,y,z)
const track=layoutFor('tsukuba')
function view(tier,course=track){
  const camera=new PerspectiveCamera(60,16/9,.1,1150)
  camera.position.y=.8
  const detail=new RivalDetail()
  const refresh=()=>detail.begin(camera,course,tier)
  refresh()
  return {detail,camera,refresh}
}

test('invalid and missing rival preferences use the middle tier',()=>{
  for(const value of [null,undefined,7,['quality'],'constructor','__proto__','high']){
    assert.equal(normalizeRivalDetail(value),'balanced')
  }
  for(const value of ['performance','balanced','quality'])assert.equal(normalizeRivalDetail(value),value)
})

test('each tier favors the screen for AI and remote cars, including beyond 340 m',()=>{
  for(const [tier,ai,remote] of [['performance','near','far'],['balanced','full','full'],['quality','full','full']]){
    const {detail}=view(tier)
    assert.equal(detail.select({},position(0,-26)),ai)
    assert.equal(detail.select({},position(0,-65),true),remote)
    for(const online of [false,true]){
      const state={}
      assert.equal(detail.select(state,position(0,-950),online),tier==='quality'?'full':'far')
      assert.equal(detail.select(state,position(0,950),online),'hidden')
      assert.equal(detail.select(state,position(0,8),online),'full')
    }
    if(tier!=='quality'){
      assert.equal(detail.select({},position(0,26)),'far')
      assert.notEqual(detail.select({},position(0,65),true),'full')
    }
  }
})

test('quality requires both substantial map separation and lost visibility',()=>{
  const {detail}=view('quality')
  for(const z of [40,160,390])assert.equal(detail.select({},position(0,z)),'full')
  assert.equal(detail.select({},position(0,510)),'hidden')
  detail.begin(new PerspectiveCamera(60,16/9,.1,1150),layoutFor('monza'),'quality')
  assert.equal(detail.select({},position(0,850)),'full')
  assert.equal(detail.select({},position(0,1500)),'hidden')
  // A corner of a wide screen can see beyond the lens's axial far distance.
  assert.equal(detail.select({},position(930,-1000)),'full')
})

test('pre-promote approaching bodywork, hold on exit, and respond immediately to camera cuts',()=>{
  const {detail,camera,refresh}=view('quality')
  const state={}
  const at=x=>detail.select(state,position(x,-500))
  assert.equal(at(750),'hidden')
  assert.equal(at(550),'full') // screen edge is at 513 m
  assert.equal(at(512),'full')
  assert.equal(at(600),'full')
  assert.equal(at(750),'hidden')
  camera.aspect=2.8
  camera.updateProjectionMatrix()
  refresh()
  assert.equal(at(750),'full')
  camera.rotation.y=Math.PI
  refresh()
  assert.equal(at(0),'hidden')
  assert.equal(detail.select(state,position(0,510)),'full')
  camera.rotation.y=0
  camera.position.y=300
  refresh()
  assert.equal(detail.select(state,position(0,-500,300)),'full')
  assert.equal(detail.select(state,position(0,-500,-200)),'hidden')
})

test('fully blocked cars can be skipped, partial cover, nearby cars and gaps cannot',()=>{
  // Actual dimensions and orientation of a Tsukuba pit garage.
  const garage={x:26.42,y:3.32,z:5,nx:1,nz:0,w:6.5,h:3.35,d:3.75}
  const {detail,camera,refresh}=view('quality',{...track,occluders:[garage]})
  camera.position.set(0,2,5)
  camera.rotation.y=-Math.PI/2
  refresh()
  const state={}
  assert.equal(detail.select(state,position(500,5)),'hidden')
  assert.equal(detail.select(state,position(500,80)),'full')
  assert.equal(detail.select(state,position(100,5)),'full')
  assert.equal(detail.select(state,position(500,5,105)),'full')
  camera.position.x=40
  refresh()
  assert.equal(detail.select(state,position(550,5)),'full')
})

test('wheel, full model and culling boundaries have independent hysteresis',()=>{
  const {detail}=view('balanced')
  const a={},b={}
  const at=(state,z)=>detail.select(state,position(0,z))
  assert.equal(at(a,-35),'full')
  assert.equal(at(a,-38),'full')
  assert.equal(at(b,-38),'near')
  assert.equal(at(a,-42),'near')
  assert.equal(at(a,-117),'near')
  assert.equal(at(a,-125),'far')
  assert.equal(at(a,-117),'far')
  assert.equal(at(a,72),'far')
  assert.equal(at(a,85),'hidden')
  assert.equal(at(a,72),'hidden')
  assert.equal(at(a,-72),'near')
})
