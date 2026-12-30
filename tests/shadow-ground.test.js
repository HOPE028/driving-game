import test from 'node:test'
import assert from 'node:assert/strict'
import {layoutFor} from '../layout.js'
import {createShadowGround} from '../shadow-ground.js'

// Minimal Batch data. Use the same winding and diagonal as scenery.Batch.quad.
function batch(){
  return {pos:[],idx:[],quad(a,b,c,d){
    const n=this.pos.length/3
    this.pos.push(...a,...b,...c,...d)
    this.idx.push(n,n+1,n+2,n,n+2,n+3)
  }}
}

function square(b,y,span=2){
  b.quad([-span,y,-span],[span,y,-span],[span,y,span],[-span,y,span])
}

function close(y,expected){
  assert.ok(Math.abs(y-expected)<.0001,`expected ${expected}, received ${y}`)
}

test('top paint, gravel and grass stay on the selected deck, even below sea level',()=>{
  const road=batch(),paint=batch(),grass=batch(),grit=batch()
  square(road,-21)
  square(road,-13)
  square(paint,-20.997,1)
  square(grit,-21.01,3)
  square(grass,-21.032,100)
  const ground=createShadowGround({road,paint,grass,grit})
  for(const z of [0,-.8,.8]){
    close(ground.height(0,z,-13),-13)
    close(ground.height(0,z,-21),-20.997)
    close(ground.height(1.5,z,-21),-21)
    close(ground.height(-2.6,z,-21),-21.01)
    close(ground.height(-84,z,-21),-21.032)
  }
  assert.equal(ground.height(-120,0,7),7)
  assert.ok(ground.stats.references<100,'broad infield tiles must not fill the fine road grid')
})

test('separate streamed tiles keep each contact shadow on its own side of an overpass',()=>{
  const bridge=batch(),sidewalk=batch()
  square(bridge,23.35)
  square(sidewalk,.105,4)
  const elevated=createShadowGround({road:bridge}),street=createShadowGround({road:sidewalk})
  for(const order of [[street,elevated],[elevated,street]]){
    const points=new Float64Array([1,0,1, 2.5,0,1, 1,23.31,1, 0,-1.35,0])
    for(const tile of order)tile.heights(points,.46)
    close(points[1],.105)
    close(points[4],.105)
    close(points[7],23.35)
    close(points[10],-1.35)
  }
})

test('broad tiles still win when higher, sloped or closer to the requested deck',()=>{
  const road=batch(),grass=batch()
  square(road,1)
  square(grass,1.05,100)
  close(createShadowGround({road,grass}).height(0,0,1),1.05)
  const bridge=batch()
  square(bridge,9)
  close(createShadowGround({road:bridge,grass}).height(0,0,1),1.05)
  const bank=batch()
  bank.quad([-100,0,-100],[100,2,-100],[100,2,100],[-100,0,100])
  const ground=createShadowGround({road,grass:bank})
  close(ground.height(-1,0,1),1)
  close(ground.height(1,0,1),1.01)
})

test('batched heights reuse a cell without reusing a deck, paint or fallback height',()=>{
  const road=batch(),paint=batch(),grass=batch()
  square(road,-18,4)
  square(road,6,4)
  square(paint,-17.997,1)
  square(grass,-18.032,100)
  const ground=createShadowGround({road,paint,grass})
  const points=new Float64Array([
    .25,-18,.25, .25,6,.25, 2,-18,1, 4.5,-18,2, 12,-18,1,
    111,-22,1, 111,8,2, .25,-18,.25,
  ])
  const expected=points.slice()
  for(let i=0;i<points.length;i+=3)
    expected[i+1]=ground.height(points[i],points[i+2],points[i+1])
  ground.heights(points)
  assert.deepEqual(points,expected)
  assert.deepEqual(Array.from(points.filter((_,i)=>i%3===1),y=>+y.toFixed(3)),
    [-17.997,6,-18,-18.032,-18.032,-22,8,-17.997])
})

test('local visits emit each source triangle once across cells and ignore vertical faces',()=>{
  const road=batch(),paint=batch()
  square(road,1,8)
  square(road,2,110)
  paint.quad([0,0,0],[0,0,1],[0,2,1],[0,2,0])
  const ground=createShadowGround({road,paint})
  for(let i=0;i<2;i++){
    const hits=[]
    ground.visit(-7,-7,7,7,(data,j)=>hits.push([...data.subarray(j,j+9)]))
    assert.equal(hits.length,4)
    assert.equal(new Set(hits.map(v=>v.join(','))).size,4)
    assert.deepEqual(hits.map(v=>v[1]).sort(),[1,1,2,2])
    assert.ok(hits.every(v=>v.length===9&&v.every(Number.isFinite)))
  }
  assert.equal(ground.stats.triangles,4)
  assert.equal(createShadowGround({}).height(0,0,-7),-7)
})

// Reproduce the graded asphalt geometry with four lateral spans. The
// expected world heights come from intersections with the visible planes.
for(const [id,index,offset,expected] of [
  ['drift',606,-13.6,16.4354634771],
  ['eifel',218,4.7318432461,-17.0914829696]
]){
  test(id+' shadow lands on twisted asphalt where the old tangent was buried',()=>{
    const {centerline:line,verge}=layoutFor(id)
    const road=batch(),p=line[index]
    const at=(a,i)=>{
      const d=(a.halfWidth+verge.shoulder)*(i/2-1)
      return [a.x+d*a.nx,a.baseY,a.z+d*a.nz]
    }
    for(let i=index-4;i<=index+4;i++){
      const a=line[i],b=line[i+1]
      for(let k=0;k<4;k++)road.quad(at(a,k),at(a,k+1),at(b,k+1),at(b,k))
    }
    const dx=2.5*Math.cos(Math.PI/6),dz=1.25
    const x=p.x+offset*p.nx+dx,z=p.z+offset*p.nz+dz
    const tangent=p.baseY+p.grade*(dx*p.nz-dz*p.nx)
    assert.ok(expected>tangent+.012+.02)
    close(createShadowGround({road}).height(x,z,tangent),expected)
  })
}

test('raised crown and bevel follow the Eifel paint triangles independently of tire load',()=>{
  const track=layoutFor('eifel'),p=track.sample(3970)
  const {index}=track.locate(p.x,p.z)
  const {start,end}=track.kerbStrip(index,-1)
  const lift=(row,i)=>row.map(([x,y,z])=>[x,y+track.centerline[i].baseY,z])
  const a=lift(start,index),b=lift(end,index+1)
  const paint=batch()
  for(let i=0;i<4;i++)paint.quad(a[i],b[i],b[i+1],a[i+1])
  const {height}=createShadowGround({paint})
  for(let i=0;i<paint.idx.length;i+=3){
    const [x,y,z]=[0,1,2].map(k=>paint.idx.slice(i,i+3)
      .reduce((sum,index)=>sum+paint.pos[3*index+k]/3,0))
    close(height(x,z,p.baseY),y)
  }
})
