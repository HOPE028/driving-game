import {courtSites} from './gotham-nodes.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Batch} from '../scenery.js'
import {county} from '../gotham-county.js'
import {parcels,overlaps} from '../gotham-lots.js'
import {insideCourt,onWalk,courts,courtSurfaces} from '../gotham-courts.js'
import {busStops,routes} from '../gotham-stops.js'
import {shelter,stopFurniture} from '../gotham-shelters.js'
import {CityProps} from '../city-props.js'
import {streetTrees} from '../gotham-avenues.js'
import {drivewayAt,vacant} from '../gotham-network.js'
import {dressStreet} from '../gotham-sidewalk.js'
import {parkingPlan,parkingTrees,stallWidth} from '../gotham-parking.js'
import {beds,inBed} from '../gotham-borders.js'
import {gardenTrees} from '../gotham-greens.js'
import {poster,headlamp,rearLens} from '../gotham-posters.js'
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

test('Diamond Street gets lit garden entrances with an open path through the stone piers',()=>{
  const s=sites(448,4055).find(s=>s.id===14+127*65536)
  const b=scene()
  courtyard(b,s,false)
  const gates=s.beds.filter(p=>p.gate)
  assert.equal(gates.length,2)
  assert.equal(gates[0].gate,-gates[1].gate)
  assert.ok(b.lights.pos.length&&b.contact.pos.length)
  const piers=b.objects.filter(o=>o.height===2.14)
  assert.equal(piers.length,2)
  assert.ok(Math.hypot(piers[1].x-piers[0].x,piers[1].z-piers[0].z)>3.6)
  const count=b.objects.length
  courtyard(b,s,true)
  assert.equal(b.objects.length,count)
  assert.ok(b.relief.pos.length>5000&&b.relief.pos.every(Number.isFinite))
})

test('planting strips follow sidewalk cuts and leave the whole path clear',()=>{
  let gardens=0,piers=0
  for(const pt of county.starts.map(s=>s.spawn)){
    for(const s of sites(Math.round(pt.x/240)*240,Math.round(pt.z/240)*240,480)){
      if(!s.fronts?.length)continue
      assert.equal(s.use,'garden')
      assert.ok(!s.deck&&s.outline)
      s.beds=beds(s)
      for(const bed of s.beds){
        gardens++
        if(bed.gate)piers++
        const {x,z,rx,rz,w}=bed
        for(let i=0;i<=16;i++)for(const v of [.19,.8,1.69]){
          const u=w*(i/16-.5)
          const a=x+u*rx+v*rz,b=z+u*rz-v*rx
          assert.ok(insideCourt(s,a,b)&&!onWalk(s,a,b,.31),[s.id,u,v])
        }
      }
      gardenTrees(s,(u,v,y,h,k)=>{
        assert.ok(!inBed(s.beds,u*s.rx+v*s.rz,u*s.rz-v*s.rx,k===4?.54:.83))
      })
    }
  }
  assert.ok(gardens>300&&piers>130)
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

test('clipped parking keeps whole stalls, planted medians and space to reverse',()=>{
  let lots=0,broad=0,paired=0,machines=0,access=0
  const {starts}=county
  for(const pt of [...courtSites,...starts.map(s=>s.spawn)]){
    for(const site of sites(Math.round(pt.x/240)*240,Math.round(pt.z/240)*240,480)){
      if(site.use!=='parking')continue
      const plan=site.parking=parkingPlan(site)
      const {rows,rx,rz}=plan
      lots++
      if(site.area>700){
        broad++
        if(rows.length===2)paired++
      }
      assert.ok(rows.length&&rows.length<=2)
      const inside=(u,v)=>assert.ok(insideCourt(site,rx*u+rz*v,rz*u-rx*v),[site.id,u,v])
      const counts=[0,0,0,0,0]
      for(const {bed,start,count,side,back,v,reserved} of rows){
        assert.ok(count>=2)
        if(reserved){
          if(reserved.access){
            assert.equal(Math.abs(reserved.i-reserved.hatch),1)
            assert.ok(reserved.hatch>=0&&reserved.hatch<count)
            access++
          }else machines++
        }
        for(const s of [-1,1]){
          const u=start+(s<0?-.5:count-.5)*stallWidth
          inside(u,back)
          inside(u,back-side*(5.48+5.6))
          if(plan.grid){
            assert.ok(Math.abs(site.z-v-Math.round(site.z/32)*32+8.03*side)<.001)
            assert.ok(Math.abs(site.x+u-Math.round(site.x/32)*32)<=12.43)
          }
          for(const t of [-1,1])inside(bed.x+bed.w*s/2,bed.v+bed.d*t/2)
        }
      }
      parkingTrees(site,(u,v,y,h,k)=>{
        assert.ok(!site.deck)
        assert.ok(rows.some(({bed:b})=>Math.abs(u-b.x)<b.w/2&&Math.abs(v-b.v)<b.d/2))
        assert.ok(++counts[k]<=(k===4?8:3))
      })
    }
  }
  assert.ok(lots>550&&broad>300&&paired/broad>.93)
  assert.ok(access>50&&machines>100)
})

test('Theatre Row has two aligned pairs of bays and a clear crossing between blocks',()=>{
  const lots=sites(960,3424).filter(s=>s.use==='parking')
  const a=lots.find(s=>s.id===30+107*65536)
  const b=lots.find(s=>s.id===31+107*65536)
  for(const site of [a,b]){
    const batch=scene()
    courtyard(batch,site,false)
    assert.ok(site.parking.grid)
    assert.ok(site.fleet.length>=3)
    for(const o of batch.objects)assert.ok(Math.abs(o.x-976)-o.width/2>3.5)
    for(const {x,z} of site.fleet){
      const row=site.parking.rows.find(r=>Math.abs(site.z-z-r.v)<.3)
      const slot=Math.round((x-site.x-row.start)/stallWidth)
      assert.notEqual(slot,row.reserved?.i)
      assert.notEqual(slot,row.reserved?.hatch)
    }
  }
  assert.equal(a.parking.rows.length,2)
  assert.equal(a.parking.rows[0].count+a.parking.rows[1].count,18)
  assert.equal(a.z-a.parking.aisle,b.z-b.parking.aisle)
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
    const front=b.props.pos.length,ground=b.contact.pos.length
    parkedRow(b,site)
    const shade=b.contact.pos.slice(ground)
    assert.equal(b.props.pos.length,front,'No per-stall copies of the bodywork')
    assert.equal(shade.length,site.fleet.length*12*12)
    assert.ok(shade.every(Number.isFinite))
    courtyard(b,site,true)
    assert.equal(b.objects.length,count)
    assert.ok(b.panes.pos.length>0&&b.posters.coords.every(Number.isFinite))
    const again=scene()
    parkedRow(again,site)
    assert.deepEqual(again.contact.pos,shade)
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
    const levels=[[false,'close',2300],[false,'middle',1520],[false,'distant',530],
      [true,'close',3000],[true,'cabin',940],[true,'middle',810]]
    for(const [near,lod,budget] of levels){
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

test('parking optics run from the grille to each outer indicator and keep separate rear patterns',()=>{
  const rear=[]
  for(let i=0;i<parkedStyles;i++){
    const b=scene()
    parked(b,b.frame(0,0,1,0),i<<17,true)
    const lamp=rearLens(i)
    for(const [u,v,U,V] of rear)assert.ok(lamp[0]>U||lamp[2]<u||lamp[1]>V||lamp[3]<v)
    rear.push(lamp)
    for(const rect of [poster(headlamp(i)),lamp]){
      let sections=0
      const {coords,pos}=b.posters
      for(let j=0;j<coords.length;j+=4){
        if(coords[j+1]!==rect[1]||coords[j+3]!==rect[3])continue
        if(coords[j]<rect[0]||coords[j+2]>rect[2])continue
        assert.ok(coords[j]<coords[j+2]&&Math.abs(pos[j*3])<Math.abs(pos[j*3+3]))
        sections++
      }
      assert.equal(sections,8)
    }
  }
})

test('each curved windscreen spans six sealed panels with a continuous byte-sized UV range',()=>{
  for(let i=0;i<parkedStyles;i++){
    const b=scene()
    parked(b,b.frame(0,0,1,0),i<<17,true)
    const {coords,pos}=b.panes
    assert.ok(coords.every(v=>Number.isInteger(v)&&v>=0&&v<=255))
    const panels=[0,0]
    for(let j=0;j<coords.length;j+=4){
      const u=coords[j],U=coords[j+2]
      if(u===2){
        assert.equal(U,3)
        continue
      }
      const rear=Number(u>=128),start=rear?128:8
      if(panels[rear]++){
        assert.equal(u,coords[j-2])
        assert.deepEqual(pos.slice(j*3,j*3+3),pos.slice(j*3-9,j*3-6))
        assert.deepEqual(pos.slice(j*3+9,j*3+12),pos.slice(j*3-6,j*3-3))
      }else assert.equal(u,start)
      if(panels[rear]===6)assert.equal(U,start+100)
    }
    assert.deepEqual(panels,[6,i===1?0:6])
  }
})

test('only metered cabs and service vans have local lettering on the shared parking models',()=>{
  for(let i=0;i<parkedStyles;i++)for(const taxi of [false,true]){
    const b=scene(),base=i<<17
    const seed=base+9-base%9+(taxi?0:1)
    b.boards=new Batch('boards')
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

test('Performance and Max keep the same six parked cars across approach, mirror and cabin distances',()=>{
  for(const max of [false,true]){
    const root=new Group(),ranges=buildingRanges(max),finishes=buildingFinishes()
    const b={...scene(),coachwork:new Batch('fleet'),max,ultra:false}
    const fleet=parkedFleet(root,b,ranges,finishes)
    const site={rx:1,rz:0,fleet:Array.from({length:parkedStyles},(_,i)=>({x:0,z:0,k:i<<17,dir:1}))}
    const draw=(distance,view=all)=>{
      fleet.begin()
      for(const layer of [ranges.form,ranges.fine])fleet.collect({layer,courts:[site]},{x:distance,z:0},all,view)
      fleet.end()
      const meshes=layer=>root.children.filter(m=>m.visible&&m.material.userData.buildingBand===layer)
      return {shells:meshes(ranges.form),details:meshes(ranges.fine)}
    }
    const far=draw(ranges.fine.outer+4),mid=draw(50),near=draw(39)
    assert.equal(far.details.length,0)
    assert.equal(far.shells.length,parkedStyles)
    assert.deepEqual(mid.shells,near.shells)
    assert.equal(near.details.length,parkedStyles)
    for(let i=0;i<parkedStyles;i++){
      const outer=far.shells[i],shell=near.shells[i]
      assert.ok(outer.geometry.index.count<shell.geometry.index.count)
      assert.equal(outer.material,shell.material)
      for(const m of [outer,shell]){
        const attr=m.geometry.attributes
        assert.ok(attr.bodyPaint.array.includes(1)&&attr.bodyPaint.array.includes(2))
        assert.equal(attr.bodyPaint.count,attr.normal.count)
        const rgb=new Color()
        m.getColorAt(0,rgb)
        assert.equal(rgb.getHex(),parkedColor(i<<17))
      }
      if(max)assert.ok(near.details[i].geometry.index.count>mid.details[i].geometry.index.count)
      else assert.equal(near.details[i],mid.details[i])
    }
    assert.deepEqual(draw(27,{hidden:()=>true}),{shells:[],details:[]})
    assert.deepEqual(draw(39),near)
    finishes.dispose()
  }
})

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
  const beyondHubs=site.fleet.filter(car=>car.x>ranges.fine.outer+3).length
  assert.equal(shown.filter(m=>m.geometry.index.count/3<530).reduce((n,m)=>n+m.count,0),beyondHubs)
  assert.equal(draw(0,{hidden:()=>true}).length,0)
  assert.equal(draw(1200,all).length,0)
  assert.deepEqual(draw(0,all),shown)
  finishes.dispose()
})

test('night routes use their surveyed cross streets and keep straight boarding space on each side',()=>{
  const trees=streetTrees(county)
  const {stops,occupied}=busStops(county,trees)
  assert.deepEqual(stops,busStops(county,trees.slice().reverse()).stops)
  assert.equal(new Set(stops.map(s=>s.route)).size,routes.length)
  assert.ok(stops.length>=520)
  const roads=new Map(county.network.streets.map(s=>[s.name,s])),gaps=new Map()
  for(const stop of stops){
    const {x,z,rx,rz,s,street,cross,route,dir}=stop
    const road=roads.get(street)
    const key=route+'/'+dir
    assert.equal(routes[Number(route.slice(1))-1],street)
    assert.ok(road.cuts.some(c=>Math.abs(c.s-s)<92&&c.node.arms.some(a=>a.road.name===cross)))
    assert.ok(road.cuts.every(c=>Math.abs(c.s-s)>=26))
    assert.ok((road.controls??[]).every(c=>!c.zebra||Math.abs(c.bar+2.39*c.dir-s)>=10))
    assert.ok(!drivewayAt(road,s,dir,10))
    assert.ok(!gaps.has(key)||s-gaps.get(key)>=318)
    gaps.set(key,s)
    assert.ok(occupied(x,z,.6))
    const p=road.sample(s)
    assert.ok(!occupied(p.x,p.z,1))
    for(let u=-4;u<=4;u+=.4)for(const v of [-1.04,1.04]){
      assert.ok(vacant(county.network,x+u*rx+v*rz,z+u*rz-v*rx,.26,0,3.7))
    }
    const lots=[]
    parcels(county.network,x,z,52,lots)
    for(const lot of lots)assert.ok(!overlaps(stop,lot))
  }
  const ranges=buildingRanges(true)
  const rows=buildingGroups({lots:[],courts:[]},ranges,stops)
  assert.equal(rows.reduce((n,r)=>n+r.sites.length,0),stops.length)
  assert.ok(rows.every(r=>r.layer===ranges.form&&Number.isFinite(r.left+r.right+r.top+r.bottom)))
})

test('a stop keeps its support collisions at all detail levels and excludes loose props from adjacent tiles',()=>{
  const {stops,occupied}=busStops(county,streetTrees(county))
  const chosen=[stops.find(s=>s.local),stops.find(s=>s.long),stops.find(s=>!s.long&&!s.local)]
  const uv=[.2,.3,.6,.7]
  for(const site of chosen){
    let base
    for(const ultra of [false,true]){
      const b=scene()
      b.hardware=new Batch('metal')
      b.boards=new Batch('boards')
      b.stopArt={bus:uv,map:uv,name:uv,card:uv,numbers:Object.fromEntries([...site.route].map(c=>[c,uv]))}
      b.stopName=(f,u,y,v,w,h,text)=>assert.equal(text,site.cross)
      b.ultra=ultra
      if(!ultra)b.panes=null
      shelter(b,site,false)
      const fixtures=[]
      b.solids=new CityProps()
      stopFurniture(b,site,fixtures)
      assert.deepEqual(fixtures.slice(0,2).map(p=>p.kind),['sign','bench'])
      assert.equal(fixtures.filter(p=>p.kind==='pane').length,site.local?0:site.long?5:4)
      const boxes=b.objects.concat(fixtures.map(p=>({x:p.x,z:p.z,width:p.spec.width,
        depth:p.spec.length,height:p.height,rx:p.cos,rz:-p.sin})))
      assert.equal(b.objects.length,site.local?0:site.long?7:6)
      if(base)assert.deepEqual(boxes,base)
      base=boxes
      shelter(b,site,true)
      assert.deepEqual(b.objects,base.slice(0,b.objects.length))
      assert.ok(b.boards.coords.length>=48&&b.boards.coords.every(Number.isFinite))
      for(const batch of [b.props,b.hardware,b.boards,b.panes,b.posters].filter(Boolean)){
        assert.ok(batch.pos.every(Number.isFinite))
      }
      for(const box of boxes)assert.ok(occupied(box.x,box.z,.01))
      // Address corner at the centre of a shelter, but owned by
      // another street tile. The hit box must never spawn inside it.
      b.atStop=occupied
      const lot={x:site.x+5.62*site.rz,z:site.z-5.62*site.rx,rx:site.rx,rz:site.rz,
        width:2,depth:6,address:'Shop',seed:1}
      assert.deepEqual(dressStreet(b,{lots:[lot],roads:[],courts:[]},county.network,[]),[])
    }
  }
})
