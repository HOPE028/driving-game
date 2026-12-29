import {test} from 'node:test'
import assert from 'node:assert/strict'
import {county} from '../gotham-county.js'
import {bridgeSupport,offset,vacant} from '../gotham-network.js'
import {courts,insideCourt} from '../gotham-courts.js'
import {overlaps,parcels} from '../gotham-lots.js'
import {buildCover,beamStations,coverSize,crossTies} from '../gotham-underpass.js'
import {barrierDrain,bridgeMetal,dividerFace,viaductPier,plateGirders} from '../gotham-viaduct.js'
import {Batch} from '../scenery.js'
import {registerHooks} from 'node:module'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {rainRoof}=await import('../gotham-rain.js')
hook.deregister()
const network=county.network

test('both faces of a cut rail end at the opening and read towards the driver',()=>{
  assert.equal(bridgeMetal(false).mat.map,null)
  for(const len of [.031,1.9,5,7.4,11.2,16,37]){
    for(const side of [-1,1]){
      const b={metal:new Batch('rail')}
      const at=(t,h)=>[len*t,h,side*.22]
      dividerFace(b,at,{x:-830,z:124},len,side,0xffffff,1.12)
      const {pos,coords}=b.metal
      assert.equal(pos[0],0)
      assert.equal(pos.at(-6),len)
      if(len>5)barrierDrain(b.metal,at,.25/Math.max(1,Math.round(len/7.8)),len)
      for(let i=0;i<pos.length;i+=3)assert.ok(pos[i]>=0&&pos[i]<=len)
      assert.ok(coords.every(v=>v>=0&&v<=1))
      assert.equal(Math.sign(coords[2]-coords[0]),side)
    }
  }
})

test('court clipping follows real pier footprints and leaves the roadway open across the interchanges',()=>{
  let columns=0,sheltered=0,areas=0
  for(const ramp of network.ramps.filter(r=>r.lanes===2)){
    const {x,z}=ramp.sample(.5*ramp.length)
    const nearby=[]
    parcels(network,x,z,240,nearby)
    const lots=courts(network,x,z,240,nearby).filter(l=>l.deck)
    const points=[]
    for(const seg of network.segments.around(x,z,172)){
      if(seg.road.level===0||seg.water)continue
      const p=bridgeSupport(network,seg)
      if(!p)continue
      assert.ok(vacant(network,p.x,p.z,3,0,(seg.a.y+seg.b.y)/2-2,seg.road))
      points.push(p)
    }
    columns+=points.length
    for(const lot of lots){
      for(const p of points){
        assert.ok(!overlaps(lot,p))
        for(const u of [-1,1])for(const v of [-1,1]){
          const dx=p.x+u*2.64*p.rx+v*2.93*p.rz-lot.x,dz=p.z+u*2.64*p.rz-v*2.93*p.rx-lot.z
          assert.ok(!insideCourt(lot,dx,dz),[ramp.number,lot.id,p.x,p.z])
        }
      }
      if(lot.use==='parking')sheltered++
      areas+=lot.area
    }
  }
  assert.ok(columns>250&&sheltered>200&&areas>400000)
})

test('service furniture is on land, outside the lane, under the flared pier cap',()=>{
  for(const height of [4.03,6.59,8.3,12,41])for(const foot of [0,-2.5]){
    const b={spill(){},halo(){}}
    for(const key of ['metal','posters','paint','lights'])b[key]=new Batch(key)
    const p=streets(b)(0,0,1,0)
    viaductPier(b,p,{x:56,z:-110,y:height},13.65,foot)
    for(const batch of [b.metal,b.posters,b.paint,b.lights]){
      for(let i=0;i<batch.pos.length;i+=3){
        const [x,y,z]=batch.pos.slice(i,i+3)
        assert.ok(y>=foot&&y<height-1&&Math.abs(x)<13.65&&Math.abs(z)<3.01)
      }
      assert.ok(batch.coords.every(Number.isFinite))
    }
    assert.equal(b.paint.pos.length===0,foot<0)
    assert.equal(b.lights.pos.length>0,height>8.2&&foot===0)
  }
})

test('the same lamp stations light the pavement on both short ramps and long straight spans',()=>{
  let fixtures=0,longChords=0
  for(const road of [...network.highways,...network.ramps]){
    let previous
    for(let i=1;i<road.line.length;i++){
      const a=road.line[i-1],b=road.line[i],seg={a,b,road}
      if(Math.min(a.y,b.y)<8.22)previous=undefined
      const metal=[],sources=[]
      beamStations(seg,(p,left,right,lit)=>{
        if(!lit)return
        assert.ok(p.s>=a.s&&p.s<b.s&&p.y-2.026>=6)
        assert.ok(left>3&&right>3)
        if(previous!=null)assert.equal(p.s-previous,27)
        previous=p.s
        metal.push(p.s)
      })
      beamStations(seg,p=>sources.push(p.s),true)
      assert.deepEqual(metal,sources)
      if(metal.length>1)longChords++
      fixtures+=metal.length
    }
  }
  assert.ok(fixtures>7500&&longChords>50)
})

test('all three presets place the same lights under a widening deck and leave low ramps clear',()=>{
  const sample=s=>({x:0,y:8.22,z:s,s,nx:1,nz:0,left:9+s/12,right:13})
  const road={sample,kind:'highway',width:13}
  function draw(max,ultra){
    const lamps=[],metal=new Batch('steel'),lights=new Batch('lenses')
    const b={metal,lights,max,ultra,halo:([x,y,z])=>lamps.push([x,z])}
    b.frame=streets(b)
    // A joint exactly at a lamp belongs to just one of its two spans.
    for(const [start,end] of [[0,31.5],[31.5,63]]){
      crossTies(b,{road,a:sample(start),b:sample(end)})
    }
    assert.deepEqual(lamps,[4.5,31.5,58.5].flatMap(s=>[[-sample(s).left*.66,s],[13*.66,s]]))
    for(const batch of [metal,lights]){
      for(let i=1;i<batch.pos.length;i+=3)assert.ok(batch.pos[i]>=6&&batch.pos[i]<=8.22-1.1)
    }
    const size=metal.pos.length+lights.pos.length
    crossTies(b,{road,a:{...sample(0),y:7.95},b:sample(63)})
    assert.equal(metal.pos.length+lights.pos.length,size)
    return size
  }
  const light=draw(false,false),max=draw(true,false),plus=draw(true,true)
  assert.ok(light>0&&light<max&&max<plus)
})

test('the flange and the service lines meet at a joint with unequal, widening shoulders',()=>{
  const point=(z,left,right,ny=0)=>({x:-12,y:10+z*.03,z,nx:-Math.cos(ny),nz:Math.sin(ny),left,right})
  const a=point(0,9.45,13.65),b=point(33,13.65,17.2,.14),c=point(59,13.65,21,.2)
  const road={kind:'highway',width:13.65}
  function ends(p,q,compact){
    const batch=new Batch('girders'),common=[]
    plateGirders(batch,{road,a:p,b:q},compact)
    for(let i=0;i<batch.pos.length;i+=3){
      const [x,y,z]=batch.pos.slice(i,i+3)
      const along=(x-b.x)*b.nz-(z-b.z)*b.nx
      if(Math.abs(along)<1e-6)common.push([x,y,z])
    }
    if(compact)assert.equal(common.length,16)
    else assert.ok(common.length>30)
    assert.ok(batch.coords.every(Number.isFinite))
    return common.sort()
  }
  for(const compact of [false,true])assert.deepEqual(ends(a,b,compact),ends(b,c,compact))
})

test('cover follows the real shoulder, stores separate fixture heights and stays still on a map step',async()=>{
  const point=s=>({x:2,z:s,y:18,nx:-1,nz:0,s,left:21,right:9.45})
  const road={line:[point(0),point(31),point(65)],sample:point}
  const copy=await buildCover({highways:[road],ramps:[]})
  const data=new Uint8Array(coverSize*coverSize*8)
  const read=(x,z,origin=0)=>{
    const k=4*((coverSize/2+(z-2)/4)*coverSize+coverSize/2+(x-origin-2)/4)
    return data.slice(k,k+4)
  }
  copy(data,0,0)
  const left=read(18,30),right=read(-14,30),off=read(70,30)
  assert.ok(left[0]>right[0]&&left[0]>160)
  assert.ok(left[2]>100)
  assert.ok(Math.abs(48*left[1]/left[0]-18)<.25)
  assert.ok(Math.abs(48*left[3]/left[2]-15.99)<.25)
  assert.deepEqual([...off],[0,0,0,0])
  copy(data,128,0)
  assert.deepEqual(read(18,30,128),left)
  assert.deepEqual(read(-14,30,128),right)
  copy(data,2048,0)
  assert.equal(data.some(Boolean),false)
})

test('a low flyover cannot hide a higher, fainter downlight at the same junction',async()=>{
  function bridge(y,width){
    const point=s=>({x:2,z:s,y,nx:-1,nz:0,s})
    return {width,line:[point(0),point(64)],sample:point}
  }
  const low=bridge(9,13.65),high=bridge(18,13.65)
  const plane=coverSize*coverSize*4,bytes=new Uint8Array(plane*2)
  const k=4*((coverSize/2+7)*coverSize+coverSize/2+2)
  for(const highways of [[low,high],[high,low]]){
    const copy=await buildCover({highways,ramps:[]})
    copy(bytes,0,0)
    for(const [i,h] of [[k,9],[k+plane,18]]){
      assert.ok(bytes[i]>150&&bytes[i+2]>90)
      assert.ok(Math.abs(48*bytes[i+1]/bytes[i]-h)<.26)
      assert.ok(Math.abs(48*bytes[i+3]/bytes[i+2]-h+2.01)<.26)
    }
  }
})

test('rain stops below the crossing on the Parkway and lands on the upper span',()=>{
  const roof=rainRoof(network)
  const {rainCeiling,rainCenter}=roof.uniforms
  const map=rainCeiling.value,{data,width}=map.image,center=rainCenter.value
  const lane=s=>offset(network.main.get('eastern').sample(s),-6.4)
  const read=({x,z})=>data[Math.floor((z-center.y)*2+width/2)*width+Math.floor((x-center.x)*2+width/2)]/5
  const p=lane(369)
  roof.update(p.x,p.z)
  const version=map.version
  assert.equal(data.byteLength,36*1024)
  assert.equal(p.y,9)
  assert.equal(read(p),27)
  for(const s of [394,352,330]){
    const q=lane(s)
    roof.update(q.x,q.z)
    assert.equal(read(q),s===352?27:q.y)
  }
  assert.ok(map.version>version)
  const end=map.version
  roof.update(center.x+7,center.y-2)
  assert.equal(map.version,end)
  roof.update(1e5,1e5)
  assert.ok(!data.some(Boolean))
  let released=false
  map.addEventListener('dispose',()=>{released=true})
  roof.dispose()
  assert.ok(released)
})

test('a ramp shelters only its footprint through a taper, in either drawing order',()=>{
  const point=(z,y,left,right)=>({x:-4,z,y,nx:-1,nz:0,left,right})
  const upper={road:{level:1},a:point(-30,20,6,4),b:point(30,26,18,4)}
  const lower={road:{level:1,width:14},a:point(-30,9),b:point(30,9)}
  for(const order of [[upper,lower],[lower,upper]]){
    const roof=rainRoof({segments:{around:()=>order}})
    roof.update(0,0)
    const {data,width}=roof.uniforms.rainCeiling.value.image
    const at=(x,z)=>data[(width/2+z*2)*width+width/2+x*2]/5
    assert.equal(at(-9,0),9)
    assert.equal(at(-4,0),23)
    assert.equal(at(8,-20),9)
    assert.equal(at(8,20),25)
    assert.equal(at(19,20),0)
    roof.dispose()
  }
})
