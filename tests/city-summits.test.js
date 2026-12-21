import assert from 'node:assert/strict'
import {test} from 'node:test'
import {MeshBasicMaterial,ShaderLib} from '../vendor/three.module.min.js'
import {Batch,randomSequence} from '../scenery.js'
import {routeSurface} from '../city-routes.js'
import {summits,summitHaze} from '../city-summits.js'
import {poster,posterDirectory} from '../city-art.js'

test('neighbouring roofs show eight distinct designs with gutters on every side',()=>{
  const choose=posterDirectory()
  const ids=Array.from({length:8},(_,i)=>choose(i*16,6*(-1)**i,1))
  assert.equal(new Set(ids).size,8)
  assert.equal(choose(0,-15,1),ids.at(-1))
  assert.equal(choose(450,0,1),1)
  const panels=ids.map(poster)
  for(const rect of panels){
    const [u,v,U,V]=rect
    assert.ok(u>64&&v>0&&U<65&&V<1&&U-u>.48&&V-v>.23)
    for(const r of panels)if(r!==rect)
      assert.ok(U<r[0]||V<r[1]||u>r[2]||v>r[3])
  }
})

for(const max of [false,true])test('mountains are watertight above the bay and clear of the roads at '+(max?'Max':'Performance'),()=>{
  const hills=new Batch('peaks')
  let trees=0
  summits(hills,max,(x,y,z,h)=>{
    assert.equal(routeSurface(x,z),null)
    assert.ok(y>=-4&&h<13)
    trees++
  },randomSequence(7443))
  assert.equal(trees>0,max)
  assert.ok(hills.pos.length/12<=(max?5000:1800))
  assert.ok(hills.pos.every(Number.isFinite))
  assert.equal(hills.pos.length,hills.col.length)
  assert.ok(hills.col.every(v=>v>=0&&v<=1.1))
  const {width,height,data}=hills.mat.map.image
  assert.equal(data.length,width*height*4)
  assert.ok(data.slice(0,4*width).every(v=>v===255))
  assert.ok(hills.uv.every((v,i)=>Number.isFinite(v)&&(i%2===0||v>=.06&&v<=1)))
  // Snow breaks up before the summit, with shaded and sunlit rock.
  const band=4*width*Math.floor(height*.68)
  let low=255,high=0
  for(let i=band;i<band+4*width;i+=4){
    low=Math.min(low,data[i])
    high=Math.max(high,data[i])
  }
  assert.ok(high-low>150&&high>215)
  hills.mat.map.dispose()
  hills.mat.dispose()
  const edges=new Map(),rims=[[],[]]
  for(let i=0;i<hills.pos.length;i+=12){
    for(let j=0;j<4;j++){
      const k=i+j*3,l=i+(j+1)%4*3
      const a=hills.pos.slice(k,k+3),b=hills.pos.slice(l,l+3)
      const [x,y,z]=a
      assert.equal(routeSurface(x,z),null)
      const index=x>0?1:0
      if(y>(index?134:175))rims[index].push(y)
      if(y< -4&&b[1]< -4||a.join()===b.join())continue
      const key=[a.join(),b.join()].sort().join(':')
      edges.set(key,(edges.get(key)??0)+1)
    }
  }
  for(const [key,n] of edges)assert.equal(n,2,key)
  for(const rim of rims)assert.ok(Math.max(...rim)-Math.min(...rim)>4)
})

test('altitude haze keeps the existing shader and returns to ordinary fog inside the tile range',()=>{
  for(const reach of [1080,1450]){
    const mat=new MeshBasicMaterial()
    let called=false
    mat.onBeforeCompile=()=>called=true
    const shader={...ShaderLib.basic,uniforms:{}}
    summitHaze(mat,reach)
    mat.onBeforeCompile(shader)
    assert.ok(called)
    const vertex=shader.vertexShader
    assert.ok(vertex.includes('#include <fog_vertex>'))
    assert.ok(vertex.includes(reach+'.0,length(position.xz-cameraPosition.xz)'))
    assert.ok(vertex.indexOf('vFogDepth*=')>vertex.indexOf('#include <fog_vertex>'))
    assert.equal(shader.fragmentShader,ShaderLib.basic.fragmentShader)
    mat.dispose()
  }
})
