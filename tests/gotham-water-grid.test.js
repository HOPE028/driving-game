import test from 'node:test'
import assert from 'node:assert/strict'
import {waveGrid} from '../gotham-water-grid.js'

for(const max of [true,false])test('harbour grid preserves visible waves across camera cuts at '+(max?'Max':'Performance'),()=>{
  const {positions,indices,groups,select}=waveGrid(max)
  const n=max?176:100,eye={x:6408.7,y:2,z:-8382.7}
  const view={hidden:()=>false},full={intersectsBox:()=>true}
  const cells=new Set()
  for(let i=0;i<indices.length;i+=6){
    const a=indices[i],b=a+n+1
    assert.ok(!cells.has(a)&&a%(n+1)<n&&b+1<positions.length/3)
    assert.ok(indices[i+1]===b&&indices[i+2]===a+1&&indices[i+3]===b&&indices[i+4]===b+1&&indices[i+5]===a+1)
    cells.add(a)
  }
  assert.equal(cells.size,n*n)
  const drawn=new Uint8Array(indices.length/6)
  for(const side of [1,-1]){
    const frustum={intersectsBox:({min,max})=>side===1?max.x>=eye.x:min.x<=eye.x}
    select(frustum,eye,view,245)
    drawn.fill(0)
    let count=0
    for(const group of groups){
      assert.equal(group.materialIndex,0)
      assert.ok(group.start>=0&&group.start+group.count<=indices.length)
      drawn.fill(1,group.start/6,(group.start+group.count)/6)
      count+=group.count
    }
    assert.ok(count<indices.length*.72)
    for(let i=0;i<indices.length;i+=6){
      const a=indices[i],b=indices[i+4]
      const x=positions[a*3],z=positions[a*3+1],r=positions[b*3],s=positions[b*3+1]
      const outer=Math.max(x*x,r*r)+Math.max(z*z,s*s)
      if(outer>=245*245&&(side===1?r>=0:x<=0))assert.equal(drawn[i/6],1)
    }
  }
  select(full,eye,{hidden:()=>true},0)
  assert.equal(groups.length,0)
  select(full,eye,view,0)
  assert.equal(groups.length,1)
  assert.equal(groups[0].start,0)
  assert.equal(groups[0].count,indices.length)
})
