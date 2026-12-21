import assert from 'node:assert/strict'
import {test} from 'node:test'
import {routeRails,circles} from '../city-routes.js'
import {roadBarriers} from '../city-barriers.js'

// Only the texture's Canvas2D brush calls need stubs. Build the real road
// sections and check every panel, including short spans at the ramp joins.
globalThis.document={createElement(){
  const canvas={getContext:()=>ctx}
  const ctx=new Proxy({canvas,createLinearGradient:()=>({addColorStop(){}})},
    {get:(target,key)=>target[key]??(()=>{})})
  return canvas
}}

for(const max of [false,true])test('concrete walls close the ends and match the collision planes at '+(max?'Max':'Performance'),()=>{
  const b={},rails=routeRails(),draw=roadBarriers(b,rails,max)
  const {pos,coords,mat}=b.fence
  assert.equal(mat.map.image.width,max?1024:512)
  const seams=new Map(),islands=new Set()
  const edges=new Map(circles.flatMap(h=>h.inner?h.edges.map(e=>[e.inner,h]):[]))
  const key=p=>p.map(v=>Math.round(v*1e6)).join()
  function seam(a,b){
    const k=[key(a),key(b)].sort().join('/')
    seams.set(k,(seams.get(k)??0)+1)
  }
  let caps=0
  for(const [i,r] of rails.entries()){
    if(r.open)continue
    const first=pos.length
    draw(r,i)
    const {a,b,median}=r,x=b.x-a.x,z=b.z-a.z,d=Math.hypot(x,z)
    const width=median?.28:.23
    for(let j=0;j<2;j++){
      const k=first+j*12
      const point=t=>pos.slice(k+t*3,k+t*3+3)
      const [u,,v]=coords.slice(k/3,k/3+4)
      assert.ok(v>u)
      if(coords[k/3+1]<.5){
        // From the approach these point in the same direction as
        // traffic. Never direct a driver into the open drift pad.
        const island=edges.get(a)
        assert.ok(island&&j===0)
        assert.ok((a.x-island.x)*z-(a.z-island.z)*x>0)
        const metresPerArrow=d*203/(1024*(v-u))
        assert.ok(Math.abs(metresPerArrow-2*Math.PI*island.inner/island.steps)<.002)
        assert.ok(u>.03&&v<.24)
        islands.add(island)
      }
      for(let n=0;n<4;n++){
        const [px,,pz]=point(n)
        const lateral=((pz-a.z)*x-(px-a.x)*z)/d
        assert.ok(Math.abs(lateral-(j?width:-width))<1e-6)
      }
      const [x1,,z1]=point(0),[x2,,z2]=point(1)
      assert.ok((x2-x1)*x+(z2-z1)*z>0)
      seam(point(0),point(3))
      seam(point(1),point(2))
    }
    for(let k=first+36;k<pos.length;k+=12){
      caps++
      seam(pos.slice(k,k+3),pos.slice(k+9,k+12))
      seam(pos.slice(k+3,k+6),pos.slice(k+6,k+9))
    }
  }
  assert.ok(caps>0)
  assert.deepEqual(islands,new Set(circles.filter(h=>h.inner)))
  for(const [edge,count] of seams)assert.equal(count,2,edge)
  mat.map.dispose()
  mat.dispose()
})
