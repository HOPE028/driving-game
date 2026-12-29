import {courtSites} from './gotham-nodes.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {decodeBuildings} from '../gotham-buildings.js'
import {clockFace,storefront} from '../gotham-art.js'
import {Batch} from '../scenery.js'
import {CityProps} from '../city-props.js'
import {streetTrees,treeTrunk} from '../gotham-avenues.js'
import {county} from '../gotham-county.js'
import {parkResidences} from '../gotham-profiles.js'
import {overlaps,parcels,courtPitch} from '../gotham-lots.js'
import {courts,courtSurfaces,insideCourt,onWalk} from '../gotham-courts.js'
import {courtyard} from '../gotham-courtyard-art.js'
import {beachAt,landAt,landmarks,parkAt,reserved,parkOutlook,position} from '../gotham-geography.js'
import {landmark} from '../gotham-landmarks.js'
import {vacant} from '../gotham-network.js'
import {businessAt,design} from '../gotham-design.js'
import {skyline,frontage,silhouette} from '../gotham-skyline.js'
import {finishFor,wallMap,roomMap,openings,floorHeight} from '../gotham-facades.js'
import {joinery} from '../gotham-joinery.js'
import {doorstep} from '../gotham-fronts.js'
import {recess,interior} from '../gotham-retail.js'

const hooks=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {architecture}=await import('../gotham-architecture.js')
hooks.deregister()

test('Midtown keeps its skyline, signs and lit rooms when rooftop detail changes',()=>{
  const data=readFileSync(new URL('../models/gotham.bin',import.meta.url))
  const survey=decodeBuildings(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  function build(max){
    const ignore={quad(){}},city=new Batch('walls')
    const b={city,props:ignore,relief:ignore,signs:new Batch('screens'),lights:ignore,
      panes:max?ignore:null,solids:{addBox(){}},halo(){},spill(){}}
    b.frame=streets(b)
    architecture(b,survey,max)
    return city
  }
  const full=build(true),fast=build(false)
  assert.deepEqual(fast.pos,full.pos)
  assert.deepEqual(fast.coords,full.coords)
  assert.deepEqual(fast.tints,full.tints)
  const labels=new Set()
  for(let j=0;j<full.coords.length;j+=4){
    const [u,v,U,V]=full.coords.slice(j,j+4)
    if(v<32||v>=64||V-v>.06)continue
    assert.ok(U-u<.5&&Math.floor(u*2)===Math.floor(U*2))
    assert.equal(Math.floor(v*16),Math.floor(V*16))
    labels.add(u+','+v)
  }
  assert.equal(labels.size,32)
})

test('street glass fits the display below each sign and clears parking shutters',()=>{
  const frame=streets({})(0,0,1,0)
  const city=new Batch('shops'),panes=new Batch('glass'),relief=new Batch('frames')
  const pools=[]
  storefront({city,panes,relief,spill:pos=>pools.push(pos)},frame,0,2.68,0,24,5.36,4)
  // One hotel and one garage share a 24 m frontage.
  assert.equal(pools.length,1)
  assert.equal(pools[0][0],-6)
  assert.equal(city.pos.length,4*12)
  assert.equal(panes.pos.length,3*12)
  for(let i=0;i<panes.pos.length;i+=12){
    assert.ok(panes.pos[i]>-12&&panes.pos[i+3]<0)
    assert.ok(panes.pos[i+1]>0&&panes.pos[i+7]<city.pos[13])
    assert.ok(panes.pos[i+2]>city.pos[2])
  }
  // Both cases project in front of the central door.
  assert.ok(panes.pos[14]>panes.pos[2]&&panes.pos[26]>panes.pos[2])
  for(const x of [0,2]){
    assert.equal(city.pos[9+x],city.pos[12+x])
    assert.equal(city.pos[6+x],city.pos[15+x])
  }
  assert.ok(Math.abs(city.pos[10]-city.pos[13])<1e-8)
  assert.ok(city.coords[3]<city.coords[5])
})

test('county displays keep each trade when the glass, shelves and rooms stream in',()=>{
  const lot=design({x:0,z:0,rx:1,rz:0,width:9,depth:16,seed:71,street:'Canal'},'night')
  Object.assign(lot,{use:'store',billboard:false})
  function display(draw,ultra){
    const b={ultra,solid(){},spill(){}}
    for(const key of ['city','metal','lights','props','relief','fascia'])b[key]=new Batch(key)
    b.frame=streets(b)
    draw(b,lot)
    return b.city.coords.slice(-4)
  }
  const samples=new Set()
  for(let id=0;id<16;id++){
    lot.brand=id
    const target=display(silhouette,false)
    assert.deepEqual(display(skyline,false),target)
    assert.deepEqual(display(silhouette,true),target)
    assert.deepEqual(display(skyline,true),target)
    samples.add(target.join(','))
  }
  assert.ok(samples.size>=6)
})

test('the dial and bezel share their rim and stay separated from the clock tower at cockpit depth',()=>{
  const signs=new Batch('clock'),body=new Batch('case'),f=streets({})(0,0,1,0)
  // Adjacent square signs may already use the same compact batch.
  f.wall(signs,0,0,0,2,1,[1,2,3,4])
  clockFace(f,signs,body,0,0,0,12.86)
  assert.deepEqual(signs.uv.slice(0,8),[1,2,3,2,3,4,1,4])
  assert.equal(signs.uv.length*3,signs.pos.length*2)
  const rim=new Set()
  for(let i=12;i<signs.pos.length;i+=3){
    const [x,y,z]=signs.pos.slice(i,i+3)
    // Four quantisation steps of a 24-bit depth buffer at 316 m.
    assert.ok(z>4*316**2/(.035*2**24))
    const u=signs.uv[i*2/3]-64.5,v=signs.uv[i*2/3+1]-32.5
    assert.ok(Math.abs(u-x/12.86)<1e-7&&Math.abs(v-y/12.86)<1e-7)
    if(x||y)rim.add([x,y,z].join())
  }
  for(let j=0;j<body.pos.length;j+=3)rim.delete(body.pos.slice(j,j+3).join())
  assert.equal(rim.size,0)
})

test('county tree trunks stay on the verge and remain solid when hit at speed',()=>{
  const trees=streetTrees(county)
  assert.ok(trees.length>5000)
  for(const {x,z,h} of trees)assert.ok(vacant(county.network,x,z,1,0,h))
  const props=new CityProps(),tree=treeTrunk(props,0,0,13)
  const car={x:0,z:2,vx:0,vz:-80,spec:{massKg:2100,width:2,length:5},yaw:0,bottomY:0}
  const hit=props.contact(car)
  assert.equal(hit.object,tree)
  assert.equal(props.strike(hit,car,80),Infinity)
  assert.equal(props.contact(car).object,tree)
  assert.equal(props.broken.length,0)
})

test('a retail block varies in both directions and has physical display depth at Plus',()=>{
  const ids=new Set()
  for(let i=0;i<16;i++)for(let j=0;j<16;j++)ids.add(businessAt(i*10,j*10))
  assert.equal(ids.size,256)
  const lot={use:'store',depth:18}
  assert.ok(recess({ultra:true},lot)>3)
  assert.equal(recess({ultra:false},lot),.76)
  assert.equal(interior({brand:6}),'diner')
  assert.equal(interior({brand:4}),'florist')
  assert.equal(interior({brand:10}),'books')
})

test('Plus adds local glass and relief with identical solid footprints in all architectural families',()=>{
  function batch(ultra){
    const solids=[],b={max:true,ultra,fabric:ultra,solid(...args){solids.push(args)},spill(){}}
    for(const key of ['walk','city','metal','props','lights','relief','posters','signs','fascia','contact'])b[key]=new Batch(key)
    if(ultra)b.panes=new Batch('panes')
    b.frame=streets(b)
    return {b,solids}
  }
  const families=new Set(),surfaces=new Set()
  for(const zone of ['central','night','industrial','garden','village','coast'])for(let i=0;i<480;i++){
    const lot=design({x:0,z:0,rx:.8,rz:.6,depth:17,width:20,seed:(i*0x1f123bb5)>>>0,street:'Canal'},zone)
    if(families.has(lot.family))continue
    families.add(lot.family)
    const id=finishFor(lot)
    surfaces.add(id)
    const levels=(lot.baseHeight-4.85)/floorHeight(lot)
    assert.ok(Math.abs(levels-Math.round(levels))<1e-6)
    if(['store','cafe'].includes(lot.use))lot.brand=i%256
    const modes=[batch(false),batch(true)]
    for(const {b} of modes){
      skyline(b,lot)
      if(b.fabric){
        const uv=wallMap(id,lot.columns,Math.round(levels),lot.seed)
        assert.deepEqual(b.city.coords.slice(0,4),uv)
        const [u,v,U,V]=uv
        assert.ok(u>=128&&Number.isInteger(u*8)&&Number.isInteger(v*8))
        assert.equal(Math.floor(u/32),Math.floor(U/32))
        assert.equal(Math.floor(v/32),Math.floor(V/32))
        assert.equal(Math.floor(u/32)-4+(3-Math.floor(v/32))*4,id)
        assert.equal((U-u)*8,lot.columns)
        assert.equal((V-v)*8,Math.round(levels))
      }
      frontage(b,lot,true)
      doorstep(b,lot)
      for(const group of Object.values(b))if(group instanceof Batch){
        assert.ok(group.pos.every(Number.isFinite)&&group.tints.every(Number.isFinite)&&group.coords.every(Number.isFinite),lot.style)
      }
    }
    assert.deepEqual(modes[1].solids,modes[0].solids)
    if(lot.brand!=null)assert.ok(modes[1].b.panes.pos.length>0)
  }
  assert.equal(families.size,40)
  assert.equal(surfaces.size,16)
  for(const id of surfaces){
    const [x,y,X,Y]=openings[id]
    assert.ok(x>0&&y>0&&X>x&&X<1&&Y>y&&Y<1)
  }
})

test('the same sixty towers face the park from a distant survey and their live city blocks',()=>{
  const net=county.network
  const types=new Set()
  let glass=0
  for(const [address,{i,j,plan}] of parkResidences){
    const x=i*courtPitch,z=j*courtPitch
    const tile=v=>Math.floor(v/240)*240+120
    const [lot]=parcels(net,x,z,2)
    assert.ok(lot?.parkTower&&lot.address===address&&lot.towerPlan===plan,address)
    assert.ok(lot.inner&&lot.height>110&&lot.height<290&&lot.baseHeight<16)
    assert.deepEqual(parcels(net,tile(x),tile(z),240,[]).find(p=>p.address===address),lot)
    types.add(plan)
    function model(draw){
      const b={max:true,ultra:true,fabric:true,solid(){},spill(){}}
      for(const layer of ['city','lights','metal','props'])b[layer]=new Batch(layer)
      b.frame=streets(b)
      draw(b,{...lot,x:0,z:0,rx:1,rz:0})
      for(const batch of [b.city,b.lights,b.metal]){
        assert.ok(batch.coords.every(Number.isFinite)&&batch.tints.every(Number.isFinite))
        const p=batch.pos
        for(let k=0;k<p.length;k+=3){
          assert.ok(Math.abs(p[k])<=lot.width/2+.001&&Math.abs(p[k+2])<=lot.depth/2+.001,address)
          assert.ok(p[k+1]>=-.1&&p[k+1]<=lot.height+28,address)
        }
      }
      return b
    }
    const near=model(skyline),distant=model(silhouette)
    assert.deepEqual(near.city.pos,distant.city.pos)
    assert.deepEqual(near.city.coords,distant.city.coords)
    assert.equal(distant.props.pos.length,0)
    glass+=distant.city.pos.length/6
  }
  assert.equal(parkResidences.size,60)
  assert.equal(types.size,9)
  assert.ok(glass<5000)
})

test('the Robinson skyline extends smoothly past the gates without changing the view downtown',()=>{
  const look=(u,v)=>{const {x,z}=position(u,v);return parkOutlook(x,z)}
  assert.equal(look(299,474),1)
  assert.equal(look(345,505),1)
  // Grand Circus is still in the transition, the Times Square steps are downtown.
  assert.ok(look(405,579)>0&&look(405,579)<1)
  assert.equal(look(364.6642,620.862),0)
  assert.equal(look(285,180),0)
  let last=0
  for(let x=271;x<=301;x+=.25){
    const value=look(x,474)
    assert.ok(value>=last&&value<=1&&value-last<.021)
    last=value
  }
})

test('high rises behind Rogers have distinct roofs with stable walls and lit windows across the stream boundary',()=>{
  const club=landmarks.find(site=>site.kind==='yacht')
  const rows=parcels(county.network,club.x,club.z,800)
    .filter(q=>q.inner&&q.z>club.z&&q.z<club.z+340&&Math.abs(q.x-club.x)<300&&q.height>90)
  assert.ok(rows.length>=5)
  assert.ok(new Set(rows.map(q=>q.towerPlan)).size>=5)
  assert.ok(new Set(rows.map(q=>Math.round(q.height))).size>=5)
  const examples=new Map()
  for(let seed=0;seed<2500;seed++){
    const lot=design({seed,x:0,z:0,rx:1,rz:0,width:29,depth:25,inner:true},'coast')
    if(lot.profile?.group==='round')examples.set(lot.towerPlan+':'+lot.profile.stories,lot)
  }
  assert.equal(examples.size,14)
  for(const lot of examples.values()){
    const build=(far,plus)=>{
      const b={max:plus,ultra:plus,fabric:plus,solid(){},spill(){}}
      for(const name of ['city','metal','lights','props'])b[name]=new Batch(name)
      b.frame=streets(b)
      if(far)silhouette(b,lot)
      else skyline(b,lot)
      if(far)assert.equal(b.props.pos.length,0)
      for(const group of [b.city,b.metal,b.lights,b.props]){
        assert.ok(group.coords.every(Number.isFinite)&&group.tints.every(Number.isFinite))
        const p=group.pos
        for(let i=0;i<p.length;i+=3){
          assert.ok(Math.abs(p[i])<=lot.width*.5+.001&&Math.abs(p[i+2])<=lot.depth*.5+.001)
          assert.ok(p[i+1]>=-.1&&p[i+1]<=lot.height+28)
        }
      }
      return b
    }
    for(const plus of [true,false]){
      const live=build(false,plus),far=build(true,plus)
      assert.deepEqual(live.city.pos,far.city.pos)
      assert.deepEqual(live.city.coords,far.city.coords)
      assert.deepEqual(live.city.tints,far.city.tints)
      assert.ok(far.metal.pos.length+far.city.pos.length+far.lights.pos.length<240*6)
      if(!lot.towerPlan||!plus)continue
      const {pos,coords}=live.city
      for(let j=48;j<pos.length;j+=12){
        // The signed normal faces outwards and the UVs span whole floors.
        const dx=pos[j+3]-pos[j],dz=pos[j+5]-pos[j+2]
        assert.ok(dx*pos[j+2]-dz*pos[j]>0)
        const levels=(pos[j+7]-pos[j+1])/lot.profile.pitch
        assert.ok(Math.abs(levels-(coords[j/3+3]-coords[j/3+1])*8)<1e-6)
      }
    }
  }
})

test('the three lantern towers above Trigate have distinct crowns that survive streaming and preset changes',()=>{
  const profiles=new Set()
  for(const [i,j] of [[-37,-79],[-33,-83],[-33,-84]]){
    const [lot]=parcels(county.network,i*courtPitch,j*courtPitch,2)
    assert.equal(lot.towerPlan,'lantern')
    function draw(build,fabric,ultra){
      const b={max:fabric,fabric,ultra,solid(){},spill(){}}
      for(const key of ['city','lights','metal','props'])b[key]=new Batch(key)
      b.frame=streets(b)
      build(b,lot)
      return b
    }
    const distant=draw(silhouette,false,false)
    const top=Math.max(...distant.lights.pos.filter((_,k)=>k%3===1))
    profiles.add((top-lot.height).toFixed(2))
    for(const [fabric,ultra] of [[false,false],[true,false],[true,true]]){
      const far=draw(silhouette,fabric,ultra),near=draw(skyline,fabric,ultra)
      assert.deepEqual(far.city.pos,distant.city.pos)
      assert.deepEqual(near.city.pos,far.city.pos)
      assert.deepEqual(near.city.coords,far.city.coords)
      for(const b of [far,near]){
        assert.deepEqual(b.lights.pos,distant.lights.pos)
        assert.deepEqual(b.lights.tints,distant.lights.tints)
      }
    }
  }
  assert.equal(profiles.size,3)
})

test('Performance wraps a continuous row of rooms around each round tower with a distinct starting window',()=>{
  const starts=new Set()
  for(let seed=0;seed<500;seed++){
    const lot=design({seed,x:0,z:0,rx:1,rz:0,width:29,depth:25,inner:true},'coast')
    if(lot.profile?.group!=='round'||lot.towerPlan)continue
    const build=draw=>{
      const b={solid(){},spill(){}}
      for(const key of ['city','metal','lights','props'])b[key]=new Batch(key)
      b.frame=streets(b)
      draw(b,lot)
      return b.city.coords
    }
    const near=build(skyline),far=build(silhouette)
    assert.deepEqual(near,far)
    const count=lot.profile.plant?32:24
    const row=near.slice(-count*4)
    starts.add(row[0]+'/'+row[1])
    for(let j=0;j<count;j++){
      const [u,v,U,V]=row.slice(j*4,j*4+4)
      assert.equal(u,row[0]+j/8)
      assert.equal(v,row[1])
      assert.equal(U-u,1/8)
      assert.equal((V-v)*8,lot.profile.stories-lot.profile.podium)
      assert.ok(u>=32&&U<64&&v>=64&&V<96)
    }
  }
  assert.ok(starts.size>6)
})

test('setback towers leave all four upper walls exposed and keep their silhouette when streamed',()=>{
  for(let i=0;i<300;i++){
    const lot=design({x:0,z:0,rx:1,rz:0,width:35,depth:23,seed:i,street:'Grand'},'central')
    if(lot.profile?.group!=='setback')continue
    const build=far=>{
      const b={max:true,ultra:true,fabric:true,solid(){},spill(){}}
      for(const name of ['city','metal','lights','props','relief','fascia'])b[name]=new Batch(name)
      b.frame=streets(b)
      if(far)silhouette(b,lot)
      else skyline(b,lot)
      return b
    }
    const live=build(false),far=build(true)
    assert.deepEqual(live.city.pos.slice(48,144),far.city.pos.slice(48,144))
    assert.deepEqual(live.city.coords.slice(16,48),far.city.coords.slice(16,48))
    const step=lot.profile.pitch
    for(const i of [1,2]){
      const y=lot.baseHeight+step*(i===1?1:lot.profile.middle+1)
      const {pos}=live.metal
      for(let j=0;j<pos.length;j+=12){
        const Y=[pos[j+1],pos[j+4],pos[j+7],pos[j+10]]
        if(Math.min(...Y)>=y||Math.max(...Y)<=y)continue
        // A continuous metal wall must not cover a floor of windows.
        assert.ok(Math.hypot(pos[j]-pos[j+6],pos[j+2]-pos[j+8])<1)
      }
    }
    return
  }
  assert.fail('Missing setback sample')
})

test('the near pass dresses each side and rear, even when signage covers the entire front',()=>{
  const b={relief:new Batch('trim'),lights:new Batch('lamp'),panes:new Batch('glass')}
  b.frame=streets(b)
  const lot=design({x:0,z:0,rx:1,rz:0,width:28,depth:19,seed:566,street:'Times Square'},'central')
  lot.billboard=true
  joinery(b,lot)
  for(const mesh of [b.relief,b.lights,b.panes]){
    const sides=new Set()
    for(let i=0;i<mesh.pos.length;i+=3){
      const [x,y,z]=mesh.pos.slice(i,i+3)
      if(x>14)sides.add('right')
      if(x< -14)sides.add('left')
      if(z< -9.5)sides.add('back')
      assert.ok(Math.abs(x)<14.75&&Math.abs(z)<10.25&&y>=0&&y<=lot.height+.05)
    }
    assert.equal(sides.size,3,mesh.name)
  }
})

test('infill respects tile edges, buildings, road clearance, parks and reserved approaches',()=>{
  const {network}=county
  function build(x,z,size){
    const vicinity=[],lots=parcels(network,x,z,size,vicinity)
    // The wider court grid can reach the origin from either side
    // (Math.ceil rounds a small negative value to -0).
    const building=lot=>({...lot,x:lot.x+0,z:lot.z+0})
    assert.deepEqual(parcels(network,x,z,size).map(building),lots.map(building),
      'Distant and detailed blocks must agree on every building and storefront')
    return {lots,sites:courts(network,x,z,size,vicinity)}
  }
  const kinds=new Map()
  for(const node of [...courtSites,...county.starts.map(s=>s.spawn)]){
    const x=Math.round(node.x/240)*240,z=Math.round(node.z/240)*240
    const {lots,sites}=build(x,z,480)
    const split=[]
    for(const i of [-120,120])for(const j of [-120,120])split.push(...build(x+i,z+j,240).sites)
    const ids=list=>list.map(l=>[l.id,l.use,l.width,l.depth,l.x,l.z,l.area].map(v=>typeof v==='number'?v.toFixed(6):v).join('/')).sort()
    assert.deepEqual(ids(sites),ids(split))
    for(const site of sites){
      const {x,z,width:w,depth:d,rx,rz}=site
      // The paved and planted boundaries can now touch the edge of
      // their cell. Check the actual polygon and the furnishing rectangle.
      const X0=Math.round(x/32)*32,Z0=Math.round(z/32)*32
      assert.equal(site.id,X0/32+65536*(Z0/32))
      assert.ok(site.area>=w*d-.001&&site.area<=1024.001)
      for(const [dx,dz] of site.outline??[[-16,-16],[-16,16],[16,-16],[16,16]]){
        const X=x+dx,Z=z+dz
        assert.ok(Math.abs(X-X0)<=16.00001&&Math.abs(Z-Z0)<=16.00001)
        assert.ok(landAt(X,Z)&&!parkAt(X,Z)&&!beachAt(X,Z)&&!reserved(X,Z,0))
        assert.ok(vacant(network,X,Z,.5,0,4.4),[X,Z,site.id])
        assert.ok(!lots.some(l=>overlaps({x:X,z:Z,rx:1,rz:0,width:.1,depth:.1},l)))
      }
      assert.ok(!lots.some(l=>overlaps(site,l)))
      // A disc around an oblique plot can reach the street even
      // when every part of the actual plot is clear of the entrance.
      for(const [dx,dz] of site.outline??[]){
        for(const t of [.25,.5,.75])assert.ok(!reserved(x+dx*t,z+dz*t,0))
      }
      for(const u of [-w/2,0,w/2])for(const v of [-d/2,0,d/2]){
        const X=x+u*rx+v*rz,Z=z+u*rz-v*rx
        assert.ok(insideCourt(site,X-x,Z-z))
        assert.ok(landAt(X,Z)&&!parkAt(X,Z)&&!beachAt(X,Z)&&!reserved(X,Z,0))
        assert.ok(vacant(network,X,Z,.5,0,4.4))
      }
      kinds.set(site.use,site)
    }
  }
  assert.equal(kinds.size,3)
  for(const [kind,site] of kinds){
    const surfaces=courtSurfaces()
    const [dx,dz]=[-2,0,2].flatMap(u=>[-2,0,2].map(v=>[u*site.rx+v*site.rz,u*site.rz-v*site.rx]))
      .find(([x,z])=>!onWalk(site,x,z))
    const x=site.x+dx,z=site.z+dz
    const surface=()=>surfaces.patch(x,z,{surface:'paving'}).surface
    surfaces.load([site])
    assert.equal(surface(),{garden:'grass',parking:'asphalt',yard:site.hardstand||site.block?'asphalt':'gravel'}[kind])
    assert.equal(surfaces.patch(x,z,{water:true,surface:'open'}).surface,'open')
    surfaces.release([site])
    assert.equal(surface(),'paving')
    const boxes=[]
    const b={ultra:true,solid(...args){boxes.push(args)},spill(){},halo(){}}
    for(const key of ['walk','road','props','sand','paint','lawn','relief','lights','posters'])b[key]=new Batch(key)
    b.frame=streets(b)
    courtyard(b,site,false)
    assert.ok(boxes.length)
    const count=boxes.length
    courtyard(b,site,true)
    assert.equal(boxes.length,count)
    for(const group of Object.values(b))if(group instanceof Batch){
      assert.ok(group.pos.every(Number.isFinite)&&group.tints.every(Number.isFinite)&&group.coords.every(Number.isFinite),kind)
    }
  }
})

test('historic civic wings keep dressed stone or brick on both returns and the back at street distance',()=>{
  for(const kind of ['hall','courthouse','library','bank']){
    const site=landmarks.find(s=>s.kind===kind)
    const {x,z,rx,rz,depth:d,width:w}=site
    const b={max:true,solid(){},spill(){},halo(){},caption(f,plot){assert.equal(plot,site)}}
    for(const k of ['walk','lights','props','city','ashlar','posters','signs'])b[k]=new Batch(k)
    b.frame=streets(b)
    landmark(b,site)
    // Inspect actual world vertices in the shell, before nearby trim streams in.
    const sides=[0,0,0],p=b.ashlar.pos
    for(let i=0;i<p.length;i+=3){
      const u=(p[i]-x)*rx+(p[i+2]-z)*rz,v=(p[i]-x)*rz-(p[i+2]-z)*rx
      if(Math.abs(v)<d/2-1&&Math.abs(u)>w/2-.1)sides[Number(u>0)]++
      if(Math.abs(u)<w/2-1&&v>d/2-.1)sides[2]++
    }
    assert.ok(sides.every(count=>count>=8),site.name+' has an unbuilt elevation')
  }
})

test('the gate admits a wide car both ways from Fourth Street to Fourth Avenue',()=>{
  const site=landmarks.find(s=>s.kind==='gate')
  const props=new CityProps()
  const b={max:true,solid:(...args)=>props.addBox(...args),spill(){},halo(){}}
  for(const k of ['walk','lights','props','posters'])b[k]=new Batch(k)
  b.frame=streets(b)
  landmark(b,site)
  const {x,z,rx,rz}=site
  const path=[[0,-24],[0,2]]
  for(let i=1;i<=16;i++){
    const a=i*Math.PI/32
    path.push([11*(1-Math.cos(a)),2+11*Math.sin(a)])
  }
  path.push([15,13],[24,16])
  for(const sign of [1,-1]){
    if(sign<0)path.reverse()
    for(let i=1;i<path.length;i++){
      const [a,c]=path[i-1],[u,v]=path[i]
      const dx=(u-a)*rx+(v-c)*rz,dz=(u-a)*rz-(v-c)*rx
      const yaw=Math.atan2(-dx,-dz)
      for(let j=0;j<=12;j++){
        const X=x+a*rx+(c-8)*rz+j*dx/12,Z=z+a*rz-(c-8)*rx+j*dz/12
        const car={x:X,z:Z,yaw,bottomY:0,spec:{width:2.3,length:5.2,height:1.55}}
        assert.equal(props.contact(car),null)
        assert.ok(!county.locate(X,Z,0).water)
        if(i===1&&j===0)assert.equal(county.locate(X,Z,0).name,sign>0?'Chinatown 4 St':'Chinatown 4 Ave')
      }
    }
  }
})

test('Grand Circus keeps a paved lap around the pool and grass in its gardens',()=>{
  const site=landmarks.find(s=>s.kind==='circus')
  const props=new CityProps()
  const b={max:true,solid:(...args)=>props.addBox(...args),spill(){},halo(){}}
  for(const k of ['walk','lawn','lights','props'])b[k]=new Batch(k)
  b.frame=streets(b)
  landmark(b,site)
  for(let i=0;i<180;i++){
    const a=i*Math.PI/90
    function hit(r){
      const x=site.x+r*Math.sin(a),z=site.z+r*Math.cos(a)
      assert.equal(county.locate(x,z,0).surface,'paving')
      return props.contact({x,z,yaw:a-Math.PI/2,bottomY:0,spec:{width:2.2,length:5.2,height:1.6}})
    }
    assert.equal(hit(21),null)
    assert.ok(hit(15.8))
  }
  assert.equal(county.locate(site.x-62,site.z,0).surface,'paving')
  assert.equal(county.locate(site.x-33,site.z-33,0).surface,'grass')
})

test('hand-built windows keep one stable room each without sampling a second wall frame',()=>{
  const keys=new Set()
  for(let seed=-2100;seed<=2100;seed+=5){
    const uv=roomMap(seed).map(Math.fround)
    const [x,y,X,Y]=uv
    assert.ok(x>=256&&X<288&&x<X&&y<Y)
    assert.equal(Math.floor(x*8),Math.floor(X*8))
    assert.equal(Math.floor(y*8),Math.floor(Y*8))
    assert.deepEqual(uv,roomMap(seed).map(Math.fround))
    keys.add(x+' '+y)
  }
  assert.ok(keys.size>550)
})
