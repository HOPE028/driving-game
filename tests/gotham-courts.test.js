import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Batch} from '../scenery.js'
import {county} from '../gotham-county.js'
import {parcels,overlaps} from '../gotham-lots.js'
import {insideCourt,onWalk,courts,courtSurfaces} from '../gotham-courts.js'
import {gardenTrees} from '../gotham-greens.js'
import {courtyard,parkedRow} from '../gotham-courtyard-art.js'
import {parked,parkedColor,parkedSize,parkedStyles} from '../gotham-parked.js'

const hooks=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {buildingGroups,buildingRanges,buildingFinishes}=await import('../gotham-detail.js')
const {parkedFleet}=await import('../gotham-fleet.js')
const {Color,Group,Matrix4,Vector3}=await import('three')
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

test('all parking distances keep four tyre patches, bumpers and mirrors within stall clearance',()=>{
  for(let i=0;i<parkedStyles;i++){
    const seed=i<<17,[width,length,height]=parkedSize(seed)
    for(const [near,lod,budget] of [[false,'close',2300],[false,'distant',530],[true,'close',3000],[true,'middle',810]]){
      const b=scene(),corners=new Set()
      parked(b,b.frame(0,0,1,0),seed,near,lod)
      const pos=(near?b.relief:b.props).pos
      assert.ok(pos.length>0&&pos.length/6<=budget)
      for(let j=0;j<pos.length;j+=3){
        const x=pos[j],y=pos[j+1],z=pos[j+2]
        assert.ok(Math.abs(x)<=width/2+(near?.21:.01)&&Math.abs(z)<=length/2+.03)
        assert.ok(y>=.0139&&y<=height+(near?.22:.01))
        if(y<.0141&&Math.abs(x)>width/4&&Math.abs(z)>length/5)corners.add(Math.sign(x)+Math.sign(z)*2)
      }
      if(!near)assert.equal(corners.size,4)
    }
  }
})

test('only metered cabs and service vans have local lettering on the shared parking models',()=>{
  for(let i=0;i<parkedStyles;i++)for(const taxi of [false,true]){
    const b=scene(),base=i<<17
    const seed=base+9-base%9+(taxi?0:1)
    b.boards=new Batch('boards')
    b.sharedCars=true
    b.fleetMarks=Array.from({length:8},(_,i)=>[i/8,0,(i+1)/8,1])
    parked(b,b.frame(0,0,1,0),seed,true)
    const cab=taxi&&[0,2,5].includes(i)
    assert.equal(parkedColor(seed)===0xffb211,cab)
    assert.equal(b.boards.pos.length/12,cab?4:i===1?2:0)
    assert.ok(b.boards.pos.every(Number.isFinite))
    assert.ok(b.boards.coords.every(t=>t>=0&&t<=1))
  }
})

const all={intersectsBox:()=>true,hidden:()=>false}

test('shared parking preserves all six shapes, body paints, glass, plates and contact patches',()=>{
  const root=new Group(),b=scene(),ranges=buildingRanges(true),finishes=buildingFinishes()
  b.coachwork=new Batch('parked')
  const fleet=parkedFleet(root,b,ranges,finishes)
  const eye={x:-7378,z:5231}
  const site={rx:.6,rz:.8,fleet:[]}
  for(let i=0;i<parkedStyles;i++){
    const car={...eye,dir:i%2?-1:1,k:(i<<17)+(i<<9)}
    const {x,z,dir,k}=car
    site.fleet=[car]
    fleet.begin()
    for(const layer of [ranges.form,ranges.fine])fleet.collect({layer,courts:[site]},eye,all,all)
    fleet.end()
    const visible=root.children.filter(m=>m.visible)
    assert.equal(visible.length,2)
    const mesh=visible.find(m=>m.material.userData.buildingBand===ranges.form)
    assert.ok(mesh.isInstancedMesh)
    const {position,color,bodyPaint}=mesh.geometry.attributes
    const world=new Matrix4(),rgb=new Color(),p=new Vector3()
    mesh.getMatrixAt(0,world)
    mesh.getColorAt(0,rgb)
    assert.equal(rgb.getHex(),parkedColor(k))
    const check=scene(),frame=check.frame(x,z,site.rx*dir,site.rz*dir)
    parked(check,frame,k,false)
    const shell=scene()
    parked(shell,frame,k,false,true)
    // Highlights on a shared shell are baked in its local frame.
    const local=scene()
    parked(local,local.frame(0,0,1,0),k,false,true)
    const original=shell.props.pos,tints=local.props.col
    assert.equal(position.count,original.length/3)
    assert.ok(bodyPaint.array.includes(0)&&bodyPaint.array.includes(1))
    for(let j=0;j<position.count;j++){
      p.fromBufferAttribute(position,j).applyMatrix4(world)
      assert.ok(Math.hypot(p.x-original[j*3],p.y-original[j*3+1],p.z-original[j*3+2])<.00001)
      for(let c=0;c<3;c++){
        assert.ok(Math.abs(color.array[j*3+c]-tints[j*3+c])<.000001)
      }
    }
    const shared=scene()
    shared.sharedCars=true
    parkedRow(shared,site)
    assert.deepEqual(shared.contact.pos,check.contact.pos)
    assert.equal(shared.props.pos.length,0)
    parkedRow(shared,site,true)
    assert.ok(shared.panes.pos.length&&shared.posters.pos.length)
  }
  finishes.dispose()
})

test('a parking row can span multiple instance buffers and leave the mirror completely on the next pass',()=>{
  const root=new Group(),b=scene(),ranges=buildingRanges(true),finishes=buildingFinishes()
  b.coachwork=new Batch('fleet')
  const fleet=parkedFleet(root,b,ranges,finishes)
  const site={rx:1,rz:0,fleet:Array.from({length:267},(_,i)=>({x:i,z:0,k:12345,dir:1}))}
  const draw=(d,view)=>{
    fleet.begin()
    fleet.collect({layer:ranges.form,courts:[site]},{x:d,z:0},all,view)
    fleet.end()
    return root.children.filter(m=>m.visible)
  }
  const shown=draw(0,all)
  assert.equal(shown.reduce((n,m)=>n+m.count,0),267)
  const templates=new Set(shown.map(m=>m.geometry))
  assert.equal(templates.size,2)
  assert.ok(shown.length>templates.size)
  assert.ok([...templates].some(g=>g.index.count/3<530))
  assert.equal(shown.filter(m=>m.geometry.index.count/3<530).reduce((n,m)=>n+m.count,0),95)
  assert.equal(draw(0,{hidden:()=>true}).length,0)
  assert.equal(draw(1200,all).length,0)
  assert.deepEqual(draw(0,all),shown)
  finishes.dispose()
})
