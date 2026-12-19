import test from 'node:test'
import assert from 'node:assert/strict'
import {statSync} from 'node:fs'
import {tracks,driftCourse} from '../tracks.js'
import {layoutFor} from '../layout.js'
import {artwork,sources} from '../max-textures.js'
import {landscape} from '../max-landscape.js'
import {PerspectiveCamera,Scene,Vector3} from '../vendor/three.core.min.js'
import {createGardens} from '../monaco-gardens.js'
import {randomSequence} from '../scenery.js'
import {cullScenery} from '../scenery-culling.js'

const venues=[...tracks.filter(t=>t.id!=='monaco'),driftCourse]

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
