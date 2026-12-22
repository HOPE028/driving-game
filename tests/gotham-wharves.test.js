import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {county} from '../gotham-county.js'
import {drivewayAt,offset,vacant} from '../gotham-network.js'
import {piers,pierAt,landAt,beachAt} from '../gotham-geography.js'
import {courts} from '../gotham-courts.js'
import {parcels,overlaps} from '../gotham-lots.js'
import {streetEdges} from '../gotham-crossings.js'
import {CityProps} from '../city-props.js'
import {Batch} from '../scenery.js'
import {seawall,railBounds} from '../gotham-seawall.js'
import {quayPlants} from '../gotham-esplanade.js'
import {pierAccess} from '../gotham-wharves.js'
import {feeder} from '../gotham-shipping.js'
import {freighter} from '../gotham-freighters.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {paving,signalMount}=await import('../gotham-pavement.js')
hook.deregister()

const {network,junctions}=county
const {byPier}=network.docks
function scene(){
  const solids=new CityProps()
  const b={max:true,ultra:true,solids,halo(){},spill(){},poles:[],
    solid(...args){solids.addBox(...args)}}
  for(const key of ['props','road','walk','lawn','paint','hardware','metal','relief','lights','contact','posters','city'])
    b[key]=new Batch(key)
  b.frame=streets(b)
  return b
}

test('the dock and terminal driveways interrupt both the physical curb and just their own edge paint',()=>{
  assert.equal(byPier.size,89)
  let cuts=0
  for(const road of network.streets)for(const {s,side} of road.driveways??[]){
    cuts++
    const p=road.sample(s)
    const seg=network.segments.at(p.x,p.z).find(g=>g.road===road&&g.a.s<=s&&g.b.s>=s)
    const visible=streetEdges(network,seg)
    assert.ok(drivewayAt(road,s,side))
    for(const d of [0,-.45]){
      const ranges=visible(seg.a,seg.b,(road.width+d)*side,.56)
      for(let j=0;j<ranges.length;j+=2){
        const k=(s-seg.a.s)/seg.ds
        assert.ok(ranges[j]>k||ranges[j+1]<k,road.name)
      }
    }
    for(const lane of [-3.44,0,3.44])for(let i=-5;i<16;i++){
      const {x,z}=offset(road.sample(s+lane),side*(road.width+i*.04))
      const g=county.locate(x,z,0)
      assert.ok(!g.water&&g.height===0&&g.surface!=='kerb',road.name+' '+s)
    }
  }
  assert.equal(cuts,95)
})

test('a driver can enter and return from every connected pier with full street furniture',()=>{
  const b=scene()
  for(const site of network.docks.walks){
    seawall(b,site,false)
    quayPlants(site,(u,v,h,k)=>{
      if(k===4)return
      b.solid(site.x+u*site.rx+v*site.nx,site.z+u*site.rz+v*site.nz,.53,.53,h)
    })
  }
  const signs=junctions.nodes.flatMap(n=>n.heads??[]).filter(a=>!a.yield)
  for(const a of signs){
    const mount=signalMount(network,b.frame,a)
    if(!mount)continue
    const p=offset(a.point,mount.u*a.dir,mount.anchor*a.dir)
    b.solid(p.x,p.z,.4,.4,6.6)
  }
  const visited=new Set()
  for(const [pier,dock] of byPier){
    const {road,s,plot,half,length}=dock
    const number=piers.indexOf(pier)+1,tag=pier.name+' '+number
    const site={pier,dock,number}
    const nearby=[]
    parcels(network,plot.x,plot.z,120,nearby)
    for(const lot of nearby)assert.ok(!overlaps(lot,plot),tag)
    for(const c of courts(network,plot.x,plot.z,120,nearby))assert.ok(!overlaps(c,plot),tag)
    for(const seg of network.segments.around(plot.x,plot.z,34)){
      if(seg.road.level||visited.has(seg))continue
      visited.add(seg)
      paving(b,county,seg,false)
    }
    for(const {pole} of b.poles.splice(0))b.solid(pole.x,pole.z,.42,.42,7.2)
    pierAccess(b,site,false)
    pierAccess(b,site,true)
    const q=offset(road.sample(s),road.width)
    assert.ok(half>5&&length>9&&length<27)
    for(const dir of [-1,1]){
      const yaw=Math.atan2(-pier.nx*dir,-pier.nz*dir)
      for(let i=-Math.floor(length);i<pier.length-4;i++){
        const t=Math.min(0,i)/length
        const x=pier.x+(pier.x-q.x)*t+Math.max(0,i)*pier.nx-dir*2.61*pier.nz
        const z=pier.z+(pier.z-q.z)*t+Math.max(0,i)*pier.nz+dir*2.61*pier.nx
        const hit=b.solids.contact({x,z,yaw,bottomY:0,spec:{width:2.3,length:5.32,height:1.8}})
        assert.ok(!hit,tag+' at '+i+' lane '+dir+' post '+[hit?.object.x,hit?.object.z])
        const g=county.locate(x,z,0)
        assert.ok(!g.water&&g.height===0&&g.surface!=='kerb',tag+' at '+i+' '+g.name)
      }
    }
  }
})

test('seven working crane berths keep the hull in deep water and the lane free while detail streams in',()=>{
  const ships=[]
  for(const [i,pier] of piers.entries()){
    const ship=feeder(pier,i)
    if(!ship)continue
    assert.ok(byPier.has(pier))
    const {x,z,nx,nz,length,beam,name}=ship
    assert.ok(length>=86&&length<130)
    const footprint={x:x+nx*length*.5,z:z+nz*length*.5,rx:-nz,rz:nx,width:beam,depth:length,name}
    for(const other of ships)assert.ok(!overlaps(footprint,other))
    ships.push(footprint)
    for(let u=0;u<=length;u+=1.5)for(let v=-beam/2;v<=beam/2;v+=.9){
      const X=x+u*nx+v*nz,Z=z+u*nz-v*nx
      assert.ok(!landAt(X,Z)&&!pierAt(X,Z)&&!beachAt(X,Z),name)
      assert.ok(vacant(network,X,Z,1.03,0,33),name)
    }
    const b=scene()
    b.fabric=true
    freighter(b,pier,ship,false)
    assert.ok(b.metal.pos.length>1000&&b.city.pos.length>500&&b.lights.pos.length>100)
    freighter(b,pier,ship,true)
    for(const a of Object.values(b))if(a instanceof Batch){
      assert.ok(a.pos.every(Number.isFinite)&&a.coords.every(Number.isFinite)&&a.tints.every(Number.isFinite))
      for(let k=0;k<a.pos.length;k+=3){
        const X=a.pos[k]-pier.x,Z=a.pos[k+2]-pier.z
        if(a.pos[k+1]<5)assert.ok(Math.abs(X*nz-Z*nx)>7.4,name)
      }
    }
  }
  assert.equal(ships.length,7)
  assert.equal(new Set(ships.map(s=>s.name)).size,7)
})

test('lit waterfront walks stay on land and leave the sandy slips and all pier entrances open',()=>{
  const {walks}=network.docks
  assert.equal(new Set(walks.map(p=>p.name)).size,4)
  assert.ok(walks.reduce((a,w)=>a+w.width,0)>19000)
  const plots=[]
  let trees=0,beds=0,area=0
  for(const site of walks){
    const {x,z,rx,rz,nx,nz,width,reach,seed}=site
    const tagged=network.docks.plots.at(x,z).find(p=>p.walk===site)
    assert.ok(tagged)
    for(const {plot} of byPier.values())assert.ok(!overlaps(tagged,plot),site.name+' at '+seed)
    for(const p of plots)assert.ok(!overlaps(tagged,p))
    plots.push({...tagged,width:width-.002})
    const rail=railBounds(site)
    assert.ok(rail.length<width*.61)
    for(let a=0;a<=Math.ceil(width);a++){
      const u=width*(a/Math.ceil(width)-.5)
      for(const v of [-.52,-reach]){
        const X=x+rx*u+nx*v,Z=z+rz*u+nz*v
        assert.ok(landAt(X,Z)&&!beachAt(X,Z)&&vacant(network,X,Z,3.1,-1,4.4),site.name+' '+seed)
      }
    }
    for(const p of site.beds){
      const g=county.locate(p.x,p.z,0)
      assert.ok(!g.water&&g.surface==='grass'&&g.name===site.name)
      assert.ok(Math.abs(p.u)+p.width*.5<width*.5)
      assert.ok(p.v+p.depth*.5< -3.08&&p.v-p.depth*.5> -reach)
      beds++
      area+=p.width*p.depth
    }
    quayPlants(site,(u,v,h,k)=>{
      const X=x+rx*u+nx*v,Z=z+rz*u+nz*v
      assert.equal(county.locate(X,Z,0).surface,'grass')
      if(k!==4){
        trees++
        assert.ok(vacant(network,X,Z,2.6,0,h+1))
      }
    })
    assert.equal(county.locate(x-nx*2,z-nz*2,0).surface,'paving')
  }
  assert.ok(trees>1200&&beds>900&&area>50000)
})

test('seawall lights, benches and rails keep identical collision boxes at every detail',()=>{
  for(const site of network.docks.walks.filter((_,i)=>i%19===0)){
    const build=ultra=>{
      const b=scene(),boxes=[]
      b.ultra=ultra
      b.solid=(...args)=>boxes.push(args)
      seawall(b,site,false)
      const shell=boxes.length
      seawall(b,site,true)
      assert.equal(boxes.length,shell)
      assert.ok(boxes.every(box=>box.every(Number.isFinite)))
      assert.ok(b.lights.pos.length&&b.walk.pos.length)
      for(const batch of Object.values(b))if(batch instanceof Batch){
        assert.ok(batch.pos.every(Number.isFinite)&&batch.coords.every(Number.isFinite))
      }
      return boxes
    }
    assert.deepEqual(build(true),build(false))
  }
})
