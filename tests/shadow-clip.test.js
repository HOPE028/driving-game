import test from 'node:test'
import assert from 'node:assert/strict'
import {createShadowClipper} from '../shadow-clip.js'

const square=[{x:0,z:0},{x:2,z:0},{x:2,z:2},{x:0,z:2}]

function coverage(clip,[ax,az,bx,bz,cx,cz],polygon){
  const vertices=[]
  clip.triangle({ax,az,bx,bz,cx,cz},polygon,(p,i)=>vertices.push({x:p[i],z:p[i+1]}))
  assert.equal(vertices.length%3,0)
  let area=0
  for(let i=0;i<vertices.length;i+=3){
    const a=vertices[i],b=vertices[i+1],c=vertices[i+2]
    const twice=Math.abs((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x))
    assert.ok(Number.isFinite(twice)&&twice>0)
    area+=twice/2
  }
  return area
}

test('light-space clipping handles either winding, partial overlap and grazing edges',()=>{
  const clip=createShadowClipper()
  for(const polygon of [square,square.slice().reverse()]){
    // The diagonal x + z = 3 removes half a square metre.
    for(const triangle of [[-1,-1,4,-1,-1,4],[-1,-1,-1,4,4,-1]]){
      assert.equal(coverage(clip,triangle,polygon),3.5)
    }
    assert.equal(coverage(clip,[0,0,2,0,2,2],polygon),2)
    assert.equal(coverage(clip,[2,0,2,2,3,0],polygon),0)
    assert.equal(coverage(clip,[0,0,1,0,2,1e-13],polygon),0)
    assert.equal(coverage(clip,[0,0,2,0,2,2],polygon.slice(0,2)),0)
  }
})

test('adjacent receiver triangles conserve silhouette area after scratch buffer growth',()=>{
  const clip=createShadowClipper()
  for(const n of [4,97,3,18]){
    const ring=Array.from({length:n},(_,i)=>({
      x:Math.cos(2*Math.PI*i/n),z:Math.sin(2*Math.PI*i/n)
    }))
    const left=coverage(clip,[-2,-2,-2,2,2,2],ring)
    const right=coverage(clip,[-2,-2,2,-2,2,2],ring)
    assert.ok(Math.abs(left+right-n*Math.sin(2*Math.PI/n)/2)<1e-10)
  }
})
