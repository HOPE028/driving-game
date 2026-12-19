import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,OrthographicCamera,Vector3} from '../vendor/three.core.min.js'
import {randomSequence} from '../scenery.js'
import {cullScenery} from '../scenery-culling.js'
import {botany,woodland} from '../max-plants.js'
import {createGardens} from '../monaco-gardens.js'

test('each camera can recover the original woodland transforms and tints, including partial crowns',()=>{
  const scene=new Scene(),camera=new OrthographicCamera(-30,30,40,-40,1,500)
  const positions=[75,180,310].map(x=>[x,0,80,1,.75])
  const forest=woodland(scene,{track:{id:'eifel'},map:{title:'Eifelring'}},positions,randomSequence)
  const mesh=scene.children[0]
  assert.equal(mesh.count,3)
  const release=cullScenery(scene,[],forest.select)
  const original=attr=>Array.from({length:3},(_,i)=>
    attr.array.slice(i*attr.itemSize,(i+1)*attr.itemSize))
  const matrices=original(mesh.instanceMatrix),colors=original(mesh.instanceColor)
  function check(x,width,expected){
    camera.left=-width
    camera.right=width
    camera.position.set(x,0,300)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    scene.onBeforeRender(null,scene,camera,null)
    assert.equal(mesh.count,expected.length)
    for(const [i,j] of expected.entries()){
      assert.deepEqual(mesh.instanceMatrix.array.subarray(i*16,i*16+16),matrices[j])
      assert.deepEqual(mesh.instanceColor.array.subarray(i*3,i*3+3),colors[j])
    }
    scene.onAfterRender(null,scene,camera,null)
  }
  check(310,30,[2])
  const version=mesh.instanceMatrix.version
  check(309,30,[2])
  assert.equal(mesh.instanceMatrix.version,version)
  check(115,8,[])
  check(75,30,[0])
  check(149,30,[1])
  check(240,90,[1,2])
  check(190,200,[0,1,2])
  release()
  forest.dispose()
  assert.equal(scene.children.length,0)
})

test('distant groves leave the active set and reappear after a long jump or a change of direction',()=>{
  const scene=new Scene(),eye=new Vector3()
  const gardens=createGardens(scene,{},{randomSequence},botany('eifel','Eifelring'))
  for(const x of [-3000,0,180,8000])gardens.place(0,[x,0,0],1,1)
  gardens.finish()
  function check(x,expected){
    gardens.update(0,false,eye.set(x,0,0))
    gardens.selectTrees({intersectsSphere:()=>true})
    const active=[]
    for(const mesh of scene.children){
      assert.equal(mesh.visible,mesh.count>0)
      for(let i=0;i<mesh.count;i++)active.push(mesh.instanceMatrix.array[i*16+12])
    }
    assert.deepEqual(active.sort((a,b)=>a-b),expected)
    assert.equal(gardens.sunTrees.reduce((n,tree)=>n+tree.count,0),4)
  }
  check(0,[0,180])
  check(31,[0,180])
  check(36,[0,180])
  check(-3000,[-3000])
  check(8000,[8000])
  check(603,[])
  check(602,[180])
  check(0,[0,180])
  gardens.dispose()
  assert.equal(scene.children.length,0)
})
