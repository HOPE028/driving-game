import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Batch} from '../scenery.js'
import {county} from '../gotham-county.js'
import {parcels,overlaps} from '../gotham-lots.js'
import {insideCourt,onWalk,courts,courtSurfaces} from '../gotham-courts.js'
import {gardenTrees} from '../gotham-greens.js'
import {courtyard,parkedRow} from '../gotham-courtyard-art.js'
import {parkedSize} from '../gotham-parked.js'

const hooks=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {buildingGroups,buildingRanges}=await import('../gotham-detail.js')
hooks.deregister()

function sites(x,z,size=240){
  const nearby=[]
  parcels(county.network,x,z,size,nearby)
  return courts(county.network,x,z,size,nearby)
}

function scene(){
  const objects=[]
  const b={ultra:true,objects,spill(){},halo(){},solid(x,z,width,depth,height,angle){
    objects.push({x,z,width,depth,height,rx:Math.cos(angle),rz:-Math.sin(angle)})
  }}
  for(const key of ['walk','road','props','lawn','sand','paint','relief','lights','posters','panes','contact']){
    b[key]=new Batch(key)
  }
  b.frame=streets(b)
  return b
}

test('Diamond promenade continues across lot lines with a continuous tyre surface',()=>{
  const gardens=sites(448,4000).filter(c=>c.use==='garden')
  const south=gardens.find(s=>s.id===14+125*65536)
  const north=gardens.find(s=>s.id===14+126*65536)
  const walk=(site,x,z)=>onWalk(site,x-site.x,z-site.z)
  const surface=courtSurfaces()
  surface.load([south,north])
  let through=0
  for(let x=432.03;x<464;x+=.05){
    const z=4016
    assert.equal(!!walk(south,x,z),!!walk(north,x,z))
    if(!walk(south,x,z))continue
    through++
    for(const offset of [-.00001,.00001]){
      const patch=surface.patch(x,z+offset,{surface:'paving'})
      assert.equal(patch.surface,'paving')
    }
  }
  assert.ok(through>=44)
  const grass=()=>surface.patch(436,4020,{surface:'paving'}).surface
  assert.equal(grass(),'grass')
  const replacement={...north}
  const plots=[replacement],lots=[]
  surface.load(plots,lots,448,4000)
  assert.equal(surface.blocks.get(plots).lots,lots)
  surface.release([south,north])
  assert.equal(grass(),'grass')
  surface.release(plots)
  assert.equal(surface.blocks.size,0)
  assert.equal(grass(),'paving')
})

test('walks, seats and tree trunks stay separate within the streamed planting budget',()=>{
  const gardens=sites(448,4000,480).filter(c=>c.use==='garden')
  const b=scene()
  let trees=0,seats=0,shrubs=0
  for(const site of gardens){
    courtyard(b,site,false)
    const count=[0,0,0,0,0]
    for(const seat of site.furniture){
      assert.ok(insideCourt(site,seat.x,seat.z)&&!onWalk(site,seat.x,seat.z))
      if(!seat.lamp)seats++
    }
    gardenTrees(site,(u,v,y,h,k)=>{
      const x=u*site.rx+v*site.rz,z=u*site.rz-v*site.rx
      assert.ok(insideCourt(site,x,z)&&!onWalk(site,x,z,.51))
      assert.ok(h>0&&y>=.017)
      if(k===4)shrubs++
      else{
        trees++
        for(const item of site.furniture)assert.ok(Math.hypot(item.x-x,item.z-z)>1)
      }
      count[k]++
    })
    assert.ok(count[4]<=8&&Math.max(...count.slice(1,4))<=3)
  }
  assert.ok(seats>5&&trees>gardens.length&&shrubs>gardens.length)
})

test('parking geometry streams separately from its contacts and leaves the drive aisle open',()=>{
  const lots=sites(-1056,4064,480).filter(s=>s.use==='parking')
  const styles=new Set()
  let rows=0
  for(const site of lots){
    const b=scene()
    courtyard(b,site,false)
    const count=b.objects.length
    const bands=buildingRanges(true)
    const groups=buildingGroups({courts:[site],lots:[]},bands)
    assert.deepEqual(groups.map(g=>g.layer),[bands.form,bands.fine])
    const front=b.props.pos.length
    parkedRow(b,site)
    const body=b.props.pos.slice(front)
    assert.ok(body.length>500&&body.every(Number.isFinite))
    let bottom=Infinity
    for(let i=1;i<body.length;i+=3)bottom=Math.min(bottom,body[i])
    assert.ok(Math.abs(bottom-.014)<.0001)
    courtyard(b,site,true)
    assert.equal(b.objects.length,count)
    assert.ok(b.panes.pos.length>0&&b.posters.coords.every(Number.isFinite))
    const again=scene()
    parkedRow(again,site)
    assert.deepEqual(again.props.pos,body)
    assert.equal(again.objects.length,0)
    for(const {x,z,k} of site.fleet){
      styles.add((k>>>17)%6)
      const [width,depth,height]=parkedSize(k)
      const car=b.objects.find(o=>Math.hypot(o.x-x,o.z-z)<.001)
      assert.deepEqual([car.width,car.depth,car.height],[width,depth,height])
      for(const other of b.objects)if(other!==car)assert.ok(!overlaps(car,other))
      if(site.block){
        assert.ok(Math.abs(z-site.z)-depth/2>4.95)
        rows++
      }
    }
  }
  assert.ok(rows>=12)
  assert.equal(styles.size,6)
})
