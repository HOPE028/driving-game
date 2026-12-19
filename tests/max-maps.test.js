import test from 'node:test'
import assert from 'node:assert/strict'
import {statSync} from 'node:fs'
import {tracks,driftCourse} from '../tracks.js'
import {layoutFor} from '../layout.js'
import {artwork,sources} from '../max-textures.js'
import {landscape} from '../max-landscape.js'

const venues=[...tracks.filter(t=>t.id!=='monaco'),driftCourse]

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
  const randomSequence=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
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
