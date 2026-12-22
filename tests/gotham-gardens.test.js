import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {planTrip} from '../city-guide.js'
import {county} from '../gotham-county.js'
import {parks,lakes,landAt,parkAt,beachAt,pavedCourt} from '../gotham-geography.js'
import {offset,vacant} from '../gotham-network.js'
import {parkPlan,parkPlanting} from '../gotham-trails.js'
import {parkPoster} from '../gotham-posters.js'
import {kerbSlabs,thresholdSlabs,courtSlabs,courtApron,parkGravel} from '../gotham-stone.js'
import {CityProps} from '../city-props.js'
import {streetTrees,treeTrunk,treeBed} from '../gotham-avenues.js'
import {parkFeature} from '../gotham-gardens.js'
import {Batch} from '../scenery.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {parkShade}=await import('../gotham-parks.js')
hook.deregister()

const {network}=county
const plan=parkPlan(network)
const {paths,fronts,walkAt,border}=plan
const gates=fronts.filter(f=>f.entry)
const {trees,fixtures}=parkPlanting(network,plan)

test('the same park survey guides grip and paving and preserves the road through each crossing',()=>{
  assert.equal(parkPlan(network),plan)
  assert.equal(new Set(gates.map(g=>g.park)).size,parks.length)
  assert.ok(gates.length>240&&gates.filter(f=>f.court).length>38)
  assert.ok(gates.every(f=>f.axis>0&&walkAt(f.x,f.z)))
  let grass=0,crossings=0,trimmed=0
  for(const link of paths){
    const {a,b,style,w}=link
    for(const t of [.05,.5,.95]){
      const x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t
      assert.ok(landAt(x,z)&&!beachAt(x,z)&&walkAt(x,z))
      const {surface,water}=county.locate(x,z,0)
      assert.ok(!water)
      if(vacant(network,x,z,6,0,1))assert.equal(surface,'paving')
      if(surface==='asphalt')crossings++
    }
    if(style==='circle')continue
    for(const sign of [-1,1]){
      const spans=border(link,sign)
      if(!spans.length||spans[0][0]!==0||spans[0][1]!==1)trimmed++
      let end=0
      for(const [l,r] of spans){
        assert.ok(l>=end&&l<r&&r<=1)
        end=r
      }
      const d=(w+1)*sign,x=link.x+a.nx*d,z=link.z+a.nz*d
      if(!walkAt(x,z)&&parkAt(x,z)&&!pavedCourt(x,z)&&county.locate(x,z,0).surface==='grass')grass++
    }
  }
  assert.ok(grass>7000&&trimmed>2100&&crossings>300)
})

test('clear walking routes extend to the curbside tree line and between the flower beds',()=>{
  assert.ok(trees.filter(t=>t.k!==4).length>4600)
  assert.ok(fixtures.filter(f=>f.bed).length>300)
  for(const {x,z} of streetTrees(county))assert.ok(!walkAt(x,z,.96))
  for(const {x,z,h,k} of trees){
    assert.ok(h>0&&landAt(x,z)&&parkAt(x,z)&&!walkAt(x,z,.2))
    if(k!==4)assert.ok(vacant(network,x,z,5,0,h))
  }
  for(const {x,z,rx,rz,bed} of fixtures){
    assert.ok(!walkAt(x,z,.12))
    assert.ok(Math.abs(Math.hypot(rx,rz)-1)<1e-7)
    if(bed)for(const d of [-2.38,2.38])for(const v of [-.88,.88])
      assert.ok(!walkAt(x+rx*d+rz*v,z+rz*d-rx*v,.21))
  }
})

function scene(){
  const solids=[]
  const b={ultra:true,liveShrubs:true,halo(){},spill(){},pathBorder:border,solids,
    solid(...box){solids.push(box)}}
  for(const key of ['walk','props','metal','posters','lights','relief','contact'])b[key]=new Batch(key)
  b.frame=streets(b)
  return b
}

test('a gate has an open centre, luminous posts and a separate enamel name for each park',()=>{
  const labels=new Set()
  for(const park of parks){
    const uv=parkPoster(park)
    assert.ok(uv.every(s=>s>0&&s<1)&&uv[2]>uv[0]&&uv[3]>uv[1])
    labels.add(uv.join())
    const gate=gates.find(f=>f.park===park&&f.len>13)
    const b=scene()
    parkFeature(b,gate,false)
    assert.ok(b.lights.pos.length&&b.posters.pos.length)
    assert.equal(b.solids.length,4)
    for(const [x,z,w] of b.solids)assert.ok(Math.hypot(x-gate.x,z-gate.z)-w/2>2.93)
    parkFeature(b,gate,true)
    assert.equal(b.solids.length,4)
    assert.ok(b.relief.pos.length>b.props.pos.length)
    for(const batch of [b.relief,b.walk,b.props,b.posters,b.lights])assert.ok(batch.pos.every(Number.isFinite))
  }
  assert.equal(labels.size,parks.length)
  for(const sample of [fixtures.find(f=>f.bed),fixtures.find(f=>f.seat),fixtures.find(f=>!f.bed&&!f.seat)]){
    const b=scene()
    parkFeature(b,sample,false)
    parkFeature(b,sample,true)
    assert.ok(b.relief.pos.length>0&&b.relief.pos.every(Number.isFinite))
    assert.equal(b.solids.length,1)
  }
})

test('the three lake walks close at both curbs and connect to dry park paths',()=>{
  const links=paths.filter(p=>p.style==='spur')
  for(const [i,lake] of lakes.entries()){
    const loop=paths.filter(p=>p.bank?.pond===i)
    assert.ok(loop.length>=100,lake.name)
    for(const [j,p] of loop.entries()){
      assert.deepEqual(p.b,loop[(j+1)%loop.length].a)
      const {a,b,nx,nz}=p.bank,x=(a.x+b.x)/2,z=(a.z+b.z)/2
      assert.ok(county.locate(x-nx*.5,z-nz*.5,0).water)
      assert.ok(!county.locate(x+nx*.5,z+nz*.5,0).water)
    }
    assert.ok(links.some(p=>loop.some(q=>q.x===p.a.x&&q.z===p.a.z)))
  }
  for(const p of paths)if(p.bank||p.style==='spur'){
    for(const q of [p.a,p.b])for(const s of [-1,1]){
      const {x,z}=offset(q,s*p.w)
      assert.ok(landAt(x,z)&&parkAt(x,z)&&vacant(network,x,z,2,0,4))
      const pt=offset(q,s*(p.w-.01))
      assert.ok(walkAt(pt.x,pt.z))
    }
  }
})

test('only the reservoir rails block the bank and all close detail leaves the walk open',()=>{
  for(const p of paths)if(p.bank){
    const b=scene()
    parkFeature(b,p,false)
    const count=b.solids.length
    assert.equal(count,p.bank.pond===0&&p.bank.part%9<7?1:0)
    if(count){
      const [x,z,w,d,h]=b.solids[0]
      assert.ok(!walkAt(x,z,d)&&w>7&&h>1)
    }
    parkFeature(b,p,true)
    assert.equal(b.solids.length,count)
    for(const batch of [b.metal,b.relief]){
      assert.ok(batch.pos.length>0&&batch.pos.every(Number.isFinite))
    }
    assert.ok((b.metal.pos.length+b.relief.pos.length)/6<3550)
  }
})

test('each lake pin leads to a signed gate and a clear approach to its walk',()=>{
  const {lakeGates,byGate}=plan
  assert.equal(lakeGates.length,lakes.length)
  const trunks=streetTrees(county)
  assert.ok(trunks.every(t=>!byGate(t.x,t.z)))
  for(const [i,lake] of lakes.entries()){
    const gate=lakeGates[i],b=scene(),props=new CityProps()
    const captions=[]
    b.caption=(f,site,y)=>captions.push([site.name,y])
    b.solid=(...box)=>props.addBox(...box)
    parkFeature(b,gate,false)
    parkFeature(b,gate,true)
    assert.deepEqual(captions.map(a=>a[0]),[lake.name,lake.name])
    assert.ok(captions.every(([,y])=>y>4))
    const {mark,spawn}=county.places.find(q=>q.name===lake.name)
    assert.ok(county.locate(mark.x,mark.z,0).water)
    assert.equal(county.locate(spawn.x,spawn.z,0).surface,'asphalt')
    assert.ok(Math.hypot(gate.x-spawn.x,gate.z-spawn.z)<13)
    const {curve}=gate.lake
    assert.ok(paths.some(q=>q.bank?.pond===i&&Math.hypot(q.x-curve.at(-1).x,q.z-curve.at(-1).z)<.01))
    for(const t of fixtures)if(Math.hypot(t.x-gate.x,t.z-gate.z)<155)parkFeature(b,t,false)
    for(const t of [...trees,...trunks]){
      if(t.k!==4&&Math.hypot(t.x-gate.x,t.z-gate.z)<155)treeTrunk(props,t.x,t.z,t.h)
    }
    const car={spec:{length:5.34,width:2.36,height:1.74},bottomY:0}
    const line=[gate,...curve]
    for(let j=1;j<line.length;j++){
      const a=line[j-1],c=line[j]
      car.yaw=Math.atan2(a.x-c.x,a.z-c.z)
      for(let t=0;t<=10;t++){
        car.x=a.x+(c.x-a.x)*t/10
        car.z=a.z+(c.z-a.z)*t/10
        assert.equal(county.locate(car.x,car.z,0).surface,'paving',lake.name)
        assert.ok(!props.contact(car),lake.name+' segment '+j)
      }
    }
  }
})

test('Park lights approaches the arch head on and follows the reservoir on public streets',()=>{
  const {stops}=county.drives.find(t=>t.name==='Park lights')
  assert.equal(stops[1].name,'Robinson Arch')
  const arch=paths.find(p=>p.memorial)
  let length=0
  for(let i=1;i<stops.length;i++){
    const a=stops[i-1],b=stops[i]
    const leg=planTrip(b.spawn,b.name,county).route(a.spawn)
    assert.ok(leg.legs.length)
    for(const p of leg.points){
      // The first point can be a flat projection of the starting car.
      const road=county.locate(p.x,p.z,0)
      assert.equal(road.surface,'asphalt')
      assert.ok(!road.water&&Math.abs(road.baseY)<.1&&Math.abs(p.y??0)<.1)
    }
    if(i===1){
      const [p,q]=leg.points.slice(-2)
      const dx=arch.x-q.x
      assert.ok(dx>69&&dx<123&&p.x<q.x)
      assert.ok(Math.abs(q.z+dx*(q.z-p.z)/(q.x-p.x)-arch.z)<2.6)
    }
    if(i===2)assert.ok(leg.legs.some(l=>l.name==='Lake Terrace'))
    length+=leg.length
  }
  assert.ok(length>8250&&length<9350)
})

test('the vault at Lake Terrace fits a wide car on both sides of the path and both piers stay solid',()=>{
  const arch=paths.find(t=>t.memorial)
  assert.ok(arch&&arch.style==='circle')
  const b=scene(),props=new CityProps()
  b.max=true
  b.solid=(...box)=>props.addBox(...box)
  parkFeature(b,arch,false)
  const links=paths.filter(p=>p.style==='terrace')
  assert.ok(links.length>25)
  for(const site of fixtures)if(Math.hypot(site.x-arch.x,site.z-arch.z)<123)parkFeature(b,site,false)
  for(const t of trees)if(t.k!==4&&Math.hypot(t.x-arch.x,t.z-arch.z)<123)treeTrunk(props,t.x,t.z,t.h)
  for(const side of [-1,1]){
    const car={spec:{length:5.34,width:2.36,height:1.74},bottomY:0,yaw:side*Math.PI/2}
    for(let i=-22;i<=26;i+=.5){
      car.x=arch.x+i
      car.z=arch.z+side*1.83
      assert.equal(county.locate(car.x,car.z,0).surface,'paving')
      assert.equal(props.contact(car),null)
    }
    car.x=arch.x
    car.z=arch.z+side*7.91
    assert.ok(props.contact(car)?.object.height>=14)
    for(const path of links){
      const {a,b,w}=path
      if(w<3)continue
      car.yaw=Math.atan2(a.x-b.x,a.z-b.z)
      for(const t of [0,.5,1]){
        car.x=a.x+(b.x-a.x)*t+side*a.nx*1.74
        car.z=a.z+(b.z-a.z)*t+side*a.nz*1.74
        assert.equal(county.locate(car.x,car.z,0).surface,'paving')
        assert.equal(props.contact(car),null)
      }
    }
  }
  b.solid=()=>assert.fail('the close pass must not add collision boxes')
  parkFeature(b,arch,true)
  assert.ok(b.posters.pos.length>=24&&b.relief.pos.length>2200)
  assert.ok(b.walk.uv.some(t=>t>512))
  for(const batch of [b.props,b.relief,b.walk,b.lights,b.posters]){
    assert.ok(batch.pos.every(Number.isFinite)&&batch.coords.every(Number.isFinite))
  }
})

test('each park has a second line of canopy, with clear paths and room for the roots',()=>{
  const wood=trees.filter(t=>t.wood)
  assert.ok(wood.length>4100&&wood.length<5400)
  assert.equal(new Set(wood.map(t=>parkAt(t.x,t.z))).size,parks.length)
  const plan=parkPlanting(network)
  const shade=parkShade()
  for(const {x,z,width,h} of wood){
    assert.ok(width>.39&&width<.62&&h>7&&h<22)
    assert.ok(!walkAt(x,z,1.64)&&vacant(network,x,z,5,0,h+.45))
    assert.ok(!plan.claim({x:x+.91,z},2.5,h))
    shade.add(x,z,h,width)
  }
  const b=scene()
  let count=0
  for(const group of shade.groups.values()){
    assert.equal(group.canopy.length%3,0)
    count+=group.canopy.length/3
    for(let i=0;i<group.canopy.length;i+=3){
      assert.ok(Math.abs(group.canopy[i]-group.x)<=60&&Math.abs(group.canopy[i+1]-group.z)<=60)
    }
    parkFeature(b,group,true)
  }
  assert.equal(count,wood.length)
  assert.equal(b.solids.length,0)
  assert.equal(b.contact.pos.length,count*24)
  assert.ok(b.contact.pos.every(Number.isFinite))
})

test('walks meet at shared stations and the dressed forecourt follows a rotated tapered plot',()=>{
  const b=scene()
  const f=b.frame(727.5,-4880,.6,.8)
  const a=kerbSlabs({s:104.5},{s:122.6}),c=kerbSlabs({s:122.6},{s:145})
  assert.equal(a[3],c[1])
  assert.ok(parkGravel[2]<a[0]&&a[2]<thresholdSlabs(43,4.09)[0])
  const street=paths.find(q=>q.trail&&q.style!=='circle')
  parkFeature(b,street,false)
  const path=b.walk.uv.slice(0,8)
  assert.deepEqual(path,[8,0,9,0,9,1,8,1])
  f.strip(b.walk,0,8,28,16,.018,0xffffff,courtSlabs(0,8,28,16))
  courtApron(b.walk,f.at,14,9.75,13.75,0xffffff,true)
  assert.deepEqual(b.walk.uv.slice(-16,-12),b.walk.uv.slice(-8,-4))
  assert.deepEqual(b.walk.uv.slice(-4),[1033.75,1010.25,1014.25,1010.25])
  assert.deepEqual(b.walk.uv.slice(0,8),path)
  assert.equal(b.walk.pos.length/3,b.walk.uv.length/2)
})

test('close iron tree guards stay on the pavement and reuse the solid trunk',()=>{
  const b=scene()
  b.max=true
  treeBed(b,{x:0,z:0,h:9.1,rx:1,rz:0})
  assert.ok(b.relief.pos.length>1200)
  assert.ok(b.relief.pos.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<[.71,.86,.99][i%3]))
  assert.equal(b.solids.length,0)
})
