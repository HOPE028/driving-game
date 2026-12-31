import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,OrthographicCamera,Vector3} from '../vendor/three.core.min.js'
import {randomSequence} from '../scenery.js'
import {cullScenery} from '../scenery-culling.js'
import {botany,woodland} from '../max-plants.js'
import {createGardens} from '../monaco-gardens.js'
import {gardenCells} from '../gotham-visibility.js'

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

test('nearby cameras reuse open terrain but immediately recover any newly visible trees',()=>{
  const scene=new Scene(),camera=new OrthographicCamera()
  let checks=0,blocked=true
  const cover=()=>()=>{checks++;return blocked}
  const forest=woodland(scene,{track:{id:'eifel'},map:{title:'Hills'}},[[0,0,35,1,.8]],randomSequence,cover)
  const all={planes:[],intersectsSphere:()=>true}
  function draw(x,y,wall=false){
    camera.position.set(x,y,0)
    camera.updateMatrixWorld()
    forest.select(all,camera,{hiddenCrown:()=>wall})
    return [scene.children[0].count,checks]
  }
  assert.deepEqual(draw(0,2),[0,1])
  blocked=false
  assert.deepEqual(draw(.1,2),[1,2])
  blocked=true
  assert.deepEqual(draw(1,2),[1,2])
  assert.deepEqual(draw(2,2,true),[0,2],'a wall still hides the crown')
  assert.deepEqual(draw(8.1,2),[0,3])
  blocked=false
  assert.deepEqual(draw(8,2),[1,4])
  blocked=true
  assert.deepEqual(draw(8,3.1),[0,5])
  forest.dispose()
})

test('lighter woods preserve tree positions and tops and recover their full detail',()=>{
  for(const id of ['eifel','monza']){
    const scene=new Scene(),b={track:{id},map:{title:id}}
    const forest=woodland(scene,b,[[0,0,35,1,.6],[50,0,55,1,.8]],randomSequence)
    const mesh=scene.children[0],geo=mesh.geometry
    const original=mesh.instanceMatrix.array.slice(),index=geo.index
    const full=geo.drawRange.count
    const all={planes:[],intersectsSphere:()=>true}
    forest.select(all,null,{hiddenCrown:s=>s.center.x<25},.7)
    assert.equal(mesh.count,1)
    assert.equal(mesh.instanceMatrix.array[12],50)
    const {start,count}=geo.drawRange
    assert.equal(start,full)
    assert.equal(start+count,index.count)
    assert.equal(count%3,0)
    assert.ok(count<full*.6)
    assert.ok(index.array.every(i=>i<geo.attributes.position.count))
    const vertices=new Set(index.array.subarray(start))
    const stride=geo.attributes.position.count/7
    for(let i=0;i<7;i++){
      assert.ok(vertices.has(i*stride),'each crown keeps its peak')
      assert.ok(vertices.has(i*stride+1),'each crown keeps its base')
    }
    forest.select(all)
    assert.equal(geo.index,index)
    assert.deepEqual(geo.drawRange,{start:0,count:full})
    assert.equal(mesh.count,2)
    assert.deepEqual(mesh.instanceMatrix.array,original)
    forest.dispose()
  }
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

test('night gardens preserve detail across blocks and select crowns independently per camera',()=>{
  const scene=new Scene(),eye=new Vector3()
  const helpers={randomSequence,indexPlants:gardenCells,sunCopies:false}
  const gardens=createGardens(scene,{},helpers,botany('monza','Gotham'))
  for(const x of [-4800,-32,220,6000])gardens.place(1,[x,0,0],1,1)
  gardens.finish()
  assert.equal(gardens.sunTrees.length,0)
  for(const mesh of scene.children)assert.ok(mesh.instanceMatrix.count<4)
  function draw(x,hidden){
    gardens.update(0,false,eye.set(x,0,0))
    gardens.selectTrees({intersectsSphere:()=>true},null,{hiddenCrown:hidden})
    return scene.children.map(mesh=>Array.from({length:mesh.count},(_,i)=>mesh.instanceMatrix.array[16*i+12]))
  }
  assert.deepEqual(draw(-3),[[-32],[],[220]])
  assert.deepEqual(draw(1),[[-32],[],[220]])
  assert.deepEqual(draw(1,s=>s.center.x>0),[[-32],[],[]])
  assert.deepEqual(draw(1,s=>s.center.x<0),[[],[],[220]])
  assert.deepEqual(draw(-4800),[[-4800],[],[]])
  assert.deepEqual(draw(1),[[],[-32],[220]])
  assert.deepEqual(draw(643),[[],[],[]])
  assert.deepEqual(draw(642),[[],[],[220]])
  gardens.dispose()
  assert.equal(scene.children.length,0)
})

test('plant and shadow vertices read the same exact wind and texture values at every distance',()=>{
  const scene=new Scene(),rows=[]
  const flora={names:['Canopy'],small:new Set(),build(kind,level,{vertex,indices}){
    const source=rows[level]=[]
    for(let i=0;i<300;i++){
      const j=level===1?i:i%3
      const u=j===0?-0:j===1?0:j/7,v=j>1?-j/11:0
      const part=j>1?j%5:4,sway=j>1?j/31:.35
      source.push([u,v,part,sway].map(Math.fround))
      indices.push(vertex([i%3,i%3===2?1:0,Math.floor(i/3)],0xffffff,1,sway,part,u,v))
    }
  }}
  const plants=createGardens(scene,{},{randomSequence},flora)
  plants.place(0,[0,0,0],1,1)
  plants.finish()
  const table=plants.records.value
  const {data,width}=table.image
  assert.equal(width,256)
  assert.equal(plants.sunTrees[0].geometry,scene.children[2].geometry)
  for(const [level,mesh] of scene.children.entries()){
    const key=mesh.geometry.attributes.botany
    assert.equal(key.normalized,false)
    assert.equal(key.array.constructor,level===1?Uint16Array:Uint8Array)
    assert.equal(key.count,rows[level].length)
    for(const [i,row] of rows[level].entries()){
      const slot=key.getX(i)*4
      assert.deepEqual([...data.subarray(slot,slot+4)],row)
    }
  }
  let disposed=0
  table.addEventListener('dispose',()=>disposed++)
  plants.dispose()
  assert.equal(disposed,1)
})
