import test from 'node:test'
import assert from 'node:assert/strict'
import {statSync} from 'node:fs'
import {tracks,driftCourse} from '../tracks.js'
import {layoutFor} from '../layout.js'
import {artwork,sources} from '../max-textures.js'
import {landscape,terrainCover} from '../max-landscape.js'
import {PerspectiveCamera,Scene,Vector3} from '../vendor/three.core.min.js'
import {createGardens} from '../monaco-gardens.js'
import {randomSequence} from '../scenery.js'
import {cullScenery} from '../scenery-culling.js'

const venues=[...tracks.filter(t=>t.id!=='monaco'),driftCourse]

test('a ridge must cover the whole cone to the treetops and clear the near plane',()=>{
  const camera=new PerspectiveCamera(62,16/9,.1,3400)
  const cols=19,heights=new Float32Array(cols*13)
  // A wall of high grid vertices between the eye and the far crowns.
  for(let v=0;v<13;v++)heights.fill(24,v*cols+7,v*cols+11)
  const at=(x,y,z,field=heights,jitter=0)=>{
    camera.position.set(x,y,z)
    camera.updateMatrixWorld()
    const vertices=Array.from(field,(h,i)=>[
      20*(i%cols)+jitter*Math.abs(Math.sin(i)),h,20*Math.floor(i/cols)+jitter*Math.abs(Math.cos(i))
    ])
    return terrainCover(vertices,cols,0,0,20)(camera)
  }
  const hidden=at(56,3,135)
  assert.ok(hidden(296,135,12,15))
  // The cone to a 49 m tree hits the front slope even when its peak
  // rises above the ridge. A taller one can peek over the crest.
  assert.ok(hidden(296,135,12,49))
  assert.ok(!hidden(296,135,12,80))
  for(let slice=1;slice<16;slice++){
    const prior=Uint8Array.of(slice)
    assert.ok(hidden(296,135,12,49,prior,0))
    assert.ok(!hidden(296,135,12,80,prior,0))
    assert.ok(!hidden(296,135,72,15,prior,0))
  }
  assert.ok(!hidden(296,135,72,15))
  assert.ok(!hidden(80,135,12,15))
  const gap=heights.slice()
  gap.fill(0,6*cols,8*cols)
  for(const jitter of [0,7.6]){
    assert.ok(!at(56,3,135,gap,jitter)(296,135,12,15))
    const edge=heights.slice()
    edge.fill(0,8*cols)
    const blocked=at(56,3,135,edge,jitter)
    assert.ok(blocked(296,135,12,15))
    assert.ok(!blocked(296,135,72,15))
  }
  assert.equal(at(56,.2,135),undefined)
  assert.equal(at(1,3,135),undefined)
  camera.scale.setScalar(2)
  assert.equal(at(56,3,135),undefined)
  camera.scale.setScalar(1)
  camera.setViewOffset(1920,1080,100,0,960,1080)
  assert.equal(at(56,3,135),undefined)
})

test('the road and mirrors draw their own trees, retaining colours and independent shadow casters',()=>{
  const scene=new Scene(),eye=new Vector3(0,4,0),camera=new PerspectiveCamera(55,1,.1,1000)
  const gardens=createGardens(scene,{},{randomSequence})
  for(const z of [-20,25,-30,40])gardens.place(3,[0,0,z],1,1)
  gardens.finish()
  const release=cullScenery(scene,[],gardens.selectTrees)
  const [near,middle,far]=scene.children
  const shadows=gardens.sunTrees.map(tree=>tree.instanceMatrix.array.slice())
  function view(yaw){
    camera.position.copy(eye)
    camera.rotation.y=yaw
    camera.updateMatrixWorld()
    scene.onBeforeRender(null,scene,camera)
    scene.onAfterRender()
    return scene.children.flatMap(mesh=>mesh.visible?
      Array.from({length:mesh.count},(_,i)=>mesh.instanceMatrix.array[16*i+14]):[])
  }
  gardens.update(0,false,eye)
  assert.deepEqual(view(0),[-20,-30])
  const colours=near.instanceColor.array.slice(0,6),version=near.instanceMatrix.version
  gardens.update(.1,false,eye)
  assert.deepEqual(view(0),[-20,-30])
  assert.equal(near.instanceMatrix.version,version,'no upload for an unchanged view')
  assert.deepEqual(view(Math.PI),[25,40])
  assert.notDeepEqual(near.instanceColor.array.slice(0,6),colours)
  assert.deepEqual(view(Math.PI/2),[])
  assert.deepEqual(view(0),[-20,-30])
  assert.deepEqual(near.instanceColor.array.slice(0,6),colours)
  for(const [z,layer,positions] of [
    [110,middle,[-20,25,-30,40]],[350,far,[-20,25,-30,40]],[800,undefined,[]],[0,near,[-20,-30]]
  ]){
    eye.z=z
    gardens.update(.2,true,eye)
    assert.deepEqual(view(0),positions)
    assert.equal(scene.children.find(mesh=>mesh.visible),layer)
  }
  assert.deepEqual(gardens.sunTrees.map(tree=>tree.instanceMatrix.array),shadows)
  release()
  gardens.dispose()
  assert.equal(scene.children.length,0)
})

test('each new Max scene requests only its own sky and ground material',()=>{
  const used=new Set()
  for(const {id,surface} of venues){
    const pack=sources(id)
    assert.equal(pack.sky.split('/').at(-1),id==='mesa'||id==='tsukuba'||id==='eifel'||id==='monza'
      ?'kloofendal_48d_partly_cloudy.jpg':id==='bahrain'?artwork.dusk:artwork.mist)
    if(surface==='snow'||surface==='dirt'){
      assert.equal(pack.asphalt,undefined)
      assert.equal(pack.aggregate,'tracks/'+(id==='kelo'?artwork.snowRelief:artwork.redRelief))
    }else assert.ok(pack.asphalt)
    assert.ok(pack.field)
    for(const file of Object.values(pack)){
      assert.ok(statSync(new URL('../textures/'+file,import.meta.url)).size>1024,file)
      if(file.startsWith('tracks/'))used.add(file.slice(7))
    }
  }
  assert.deepEqual(used,new Set(Object.values(artwork)))
})

// Index the actual terrain triangles, including their irregular diagonal,
// so a tall ridge cannot bridge across a hairpin or bury a narrow shoulder.
function terrainIndex(){
  const bins=new Map(),key=(x,z)=>x+4096*z,cell=v=>Math.floor(v/40)
  function triangle(a,b,c){
    const x=[a[0],b[0],c[0]],z=[a[2],b[2],c[2]]
    for(let i=cell(Math.min(...x));i<=cell(Math.max(...x));i++){
      for(let j=cell(Math.min(...z));j<=cell(Math.max(...z));j++){
        const k=key(i,j)
        if(!bins.has(k))bins.set(k,[])
        bins.get(k).push([a,b,c])
      }
    }
  }
  return {
    quad(a,b,c,d){
      triangle(a,b,c)
      triangle(a,c,d)
    },
    height(x,z){
      let h=-Infinity
      for(const [a,b,c] of bins.get(key(cell(x),cell(z)))??[]){
        const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2]
        const det=dx*ez-dz*ex
        const v=((x-a[0])*ez-(z-a[2])*ex)/det,w=(dx*(z-a[2])-dz*(x-a[0]))/det
        if(v>=-1e-7&&w>=-1e-7&&v+w<=1.0000001)h=Math.max(h,a[1]*(1-v-w)+b[1]*v+c[1]*w)
      }
      return h
    }
  }
}

test('hidden treetops lie behind the actual Max terrain triangles, including the edges of a grove',()=>{
  const camera=new PerspectiveCamera(65,16/9,.08,3200)
  for(const id of ['tsukuba','monza','eifel','kelo','drift']){
    const track=layoutFor(id),terrain=terrainIndex()
    const {groves,cover}=landscape({track,terrain,plant(){}},{id,randomSequence})
    let checked=0
    for(let n=0;n<8;n++){
      const {x,z,baseY=0}=track.sample(track.length*n/8),y=baseY+2
      camera.position.set(x,y,z)
      camera.updateMatrixWorld()
      const hidden=cover(camera)
      if(!hidden)continue
      for(let i=n;i<groves.length;i+=23){
        const [tx,ty,tz,scale]=groves[i],peak=ty+13*scale,r=12*scale
        if(!hidden(tx,tz,r,peak))continue
        checked++
        for(let k=0;k<8;k++){
          const dx=tx-x+r*Math.cos(k*Math.PI/4),dz=tz-z+r*Math.sin(k*Math.PI/4)
          let behind=false
          for(let j=1;j<32;j++){
            const t=j/32
            if(terrain.height(x+t*dx,z+t*dz)>y+t*(peak-y)){behind=true;break}
          }
          assert.ok(behind,id+' exposed edge at '+n+' / '+i)
        }
      }
    }
    assert.ok(checked>0,id+' exercised hill occlusion')
  }
})

for(const {id,name} of venues)test(name+' · the Max landscape clears the entire driving corridor',()=>{
  const track=layoutFor(id),terrain=terrainIndex()
  const plant=(position,k,h)=>{
    assert.ok(Number.isInteger(k)&&k>=0&&k<4&&h>0&&position.every(Number.isFinite))
  }
  landscape({track,terrain,plant},{id,randomSequence})
  for(const p of track.centerline){
    const steps=Math.ceil((p.left+p.right)/2)
    for(let j=0;j<=steps;j++){
      const u=(p.left+p.right)*j/steps-p.left
      const height=terrain.height(p.x+u*p.nx,p.z+u*p.nz)
      assert.ok(Number.isFinite(height)&&height<(p.baseY??0)-.02,'road at '+p.s+' m, offset '+u)
    }
  }
})
