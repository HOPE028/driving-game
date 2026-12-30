import {Box3,Mesh,Vector3} from 'three'
import {spanDetail} from './gotham-spans.js'
import {treeBed,treeTrunk} from './gotham-avenues.js'
import {freighter} from './gotham-freighters.js'
import {pierAccess} from './gotham-wharves.js'
import {wharfDetail} from './gotham-coast.js'
import {streetView,reflections,detachReflections} from './gotham-visibility.js'
import {skylineReach,tallLandmark} from './gotham-haze.js'
import {landmark,distantLandmark,entrance} from './gotham-landmarks.js'
import {distanceToWater,landmarks,parkOutlook} from './gotham-geography.js'
import {buildingRanges,buildingGroups,groupDistance,buildingFinishes,fadeBuilding,skylineDistance} from './gotham-detail.js'
import {trimBatch} from './gotham-trim.js'
import {parkedFleet} from './gotham-fleet.js'
import {Batch,keepOnGPU} from './scenery.js'
import {exteriors} from './gotham-addresses.js'
import {scenerySections} from './scenery-culling.js'
import {createShadowGround} from './shadow-ground.js'
import {shelter,stopFurniture} from './gotham-shelters.js'
import {dressStreet} from './gotham-sidewalk.js'
import {countyWalks,openPath,thresholdHeight} from './gotham-footpaths.js'
import {seawall} from './gotham-seawall.js'
import {doorstep} from './gotham-fronts.js'
import {terminal} from './gotham-terminal.js'
import {terminalArt} from './gotham-terminal-art.js'
import {surveyBlock,blockSize as size} from './gotham-courts.js'
import {courtyard,parkedRow} from './gotham-courtyard-art.js'
import {shadeEdge} from './gotham-finish.js'
import {parkFeature} from './gotham-gardens.js'
import {parkingTrees} from './gotham-parking.js'
import {gardenTrees} from './gotham-greens.js'
import {parcels,courtPitch} from './gotham-lots.js'
import {parkResidences} from './gotham-profiles.js'
import {recess} from './gotham-retail.js'
import {skyline,frontage,silhouette} from './gotham-skyline.js'
import {paving,furnishings,distantDeck,vacant} from './gotham-pavement.js'

const cell=x=>Math.floor(x/size)
const index=(x,z)=>x+65536*z
const owner=p=>index(cell(p.x),cell(p.z))

const terminalBlocks=new Map()
for(const site of terminal){
  const id=owner(site)
  if(!terminalBlocks.has(id))terminalBlocks.set(id,[])
  terminalBlocks.get(id).push(site)
}

// The station, stadium and long park walks can span more than one
// tile. Only widen the usual road query in cells with a large site.
const spans=new Map()
for(const site of landmarks){
  const {x,z,rx,rz,depth,approach}=site
  const u=cell(x),v=cell(z),cx=(u+.5)*size,cz=(v+.5)*size
  const d=depth/2+approach+1.5
  const corners=site.points.concat([-12,12].map(t=>({x:x+rx*t-rz*d,z:z+rz*t+rx*d})))
  let margin=0
  for(const p of corners)margin=Math.max(margin,Math.abs(p.x-cx)-size/2+9,Math.abs(p.z-cz)-size/2+9)
  if(margin<55)continue
  const radius=Math.ceil(margin/size)
  for(let j=v-radius;j<=v+radius;j++)for(let i=u-radius;i<=u+radius;i++){
    const k=index(i,j)
    spans.set(k,Math.max(spans.get(k)??0,margin))
  }
}
function contactGround(tiles){
  function visit(left,top,right,bottom,cb){
    const pad=spans.get(index(cell(left),cell(top)))??55
    for(let j=cell(top-pad);j<=cell(bottom+pad);j++)for(let i=cell(left-pad);i<=cell(right+pad);i++){
      tiles.get(index(i,j))?.ground?.visit(left,top,right,bottom,cb)
    }
  }
  function heights(points){
    if(!points.length)return
    const x=points[0],z=points[2]
    // Each call projects one car's short, contiguous tyre/contact patch.
    const pad=Math.max(64,spans.get(index(cell(x),cell(z)))??0)
    for(let j=cell(z-pad);j<=cell(z+pad);j++)for(let i=cell(x-pad);i<=cell(x+pad);i++){
      // An adjacent tile can contain only the bridge deck. Never
      // stretch a ground-level contact shadow up to that surface.
      tiles.get(index(i,j))?.ground?.heights(points,.46)
    }
  }
  return {visit,heights}
}

// Street furniture and the moving wheel can leave their original bounds.
// Split only the fixed streetscape, never loose objects or animated meshes.
const fixed=new Set(['relief','metal','props','hardware','coachwork','city','lights','cargo','exterior'])
// Bound each batch once as it arrives. Test a whole group before
// touching individual materials and keep transparent halo margins.
function submit(list,mesh,key){
  const g=mesh.geometry
  // The source and its copies in the paint, road and river cameras
  // share one streamed GPU allocation.
  mesh.userData.countyBlock=true
  if(!g.boundingBox)g.computeBoundingBox()
  if(mesh.material.transparent){
    g.boundingBox.expandByScalar(8)
    g.boundingSphere.radius+=8
  }
  list.culled=false
  list.bounds??=new Box3()
  const box=mesh.userData.streetBounds??g.boundingBox
  list.bounds.union(box)
  list.push({mesh,key,box,sections:fixed.has(key)&&!g.attributes.fixture?scenerySections(mesh):null})
  // Shared by the main camera, water, paint and wet road. Their CPU
  // side needs only these bounds. Moving parts keep their rest positions.
  if(!g.attributes.fixture&&!g.attributes.circuit&&key!=='loose')keepOnGPU(g)
}

// The glow belongs to the longer-range shell. Retain its four corner
// UVs independently of the near mast, even as a detailed block retires.
function setPower(tile,dead){
  const uv=tile.glow
  for(const lamp of tile.poles){
    if(!lamp.id||!!lamp.off===dead.has(lamp.id))continue
    lamp.off=!lamp.off
    if(!uv||lamp.start==null)continue
    const i=lamp.start
    if(lamp.off){
      lamp.corners=uv.array.slice(i,lamp.stop)
      uv.array.fill(0,i,lamp.stop)
    }else{
      uv.array.set(lamp.corners,i)
      lamp.corners=null
    }
    uv.needsUpdate=true
  }
}
function release(meshes){
  for(const item of meshes){
    detachReflections(item)
    item.mesh.removeFromParent()
    item.mesh.geometry.dispose()
  }
  meshes.length=0
  meshes.bounds=null
  meshes.culled=false
}

function advance(job,deadline=Infinity){
  let state
  do state=job.next()
  while(!state.done&&(deadline===Infinity||performance.now()<deadline))
  return state
}

export function countyStream(root,b,layout,max,weather,finish,lights,nodes,spawn,extras=[]){
  const tiles=new Map(),queue=[],far=new Map(),signals=new Map()
  const batches=Object.entries(b).filter(([,v])=>v instanceof Batch)
  const ranges=buildingRanges(max),radius=ranges.shell,detail=max?257:172
  const additions=[],finishes=buildingFinishes(b.relief.mat)
  const fleet=parkedFleet(root,b,ranges,finishes)
  const cars=b.parkingShade?{...b,contact:b.parkingShade}:b
  // The largest civic buildings have over 20,000 small trim quads.
  // Use the same direct vertex writer as the close window joinery.
  // These two layers never write to its scratch buffer at the same time.
  const joinery={...b,relief:trimBatch(b.relief,true,{local:true})}
  const fineBatches=b.ultra?joinery:b
  for(const node of nodes)for(const a of node.approaches??[]){
    if(a.lead&&!a.yield)continue
    const k=owner(a.point)
    if(!signals.has(k))signals.set(k,[])
    signals.get(k).push(a)
  }
  const features=new Map()
  for(const site of [...extras,...landmarks]){
    const id=owner(site)
    if(!features.has(id))features.set(id,[])
    features.get(id).push(site)
  }
  const pools=[]
  const dead=new Set()
  b.solids.outage=id=>{
    if(id)dead.add(id)
    else if(!dead.size)return
    else dead.clear()
    for(const tile of tiles.values())setPower(tile,dead)
    lights.dirty()
  }
  b.spill=([x,,z],r,rgb,gain,seed,beam)=>pools.push({x,z,r,rgb,gain,seed,beam})
  let hereX=Infinity,hereZ=Infinity,shore=0,bankDistance=0,viewX,viewZ
  function pack(batch,key,target,layer){
    const mesh=batch.finish(root)
    if(layer&&key!=='bloom')finishes.apply(mesh,layer)
    submit(target,mesh,key)
    return mesh
  }
  function packRow(row){
    for(const [key,batch] of batches)if(batch.pos.length)pack(batch,key,row.meshes,row.layer)
    row.ready=true
  }
  // Keep each new mesh hidden until the entire block is registered for
  // selection. Packing a large material can take as long as its geometry.
  function* packBlock(target){
    for(const [key,batch] of batches)if(batch.pos.length){
      pack(batch,key,target).visible=false
      yield
    }
  }
  function finishSkyline(meshes){
    for(const key of ['city','metal','lights']){
      const batch=b[key]
      if(batch.pos.length)submit(meshes,batch.finish(root),key)
    }
  }
  // Keep a tiny shell for tall landmarks independently of nearby city
  // tiles. At each camera pass the detailed tile replaces it as a unit.
  const crowns=[]
  for(const site of landmarks)if(tallLandmark(site)){
    const meshes=[]
    distantLandmark(b,site)
    finishSkyline(meshes)
    crowns.push({id:owner(site),meshes})
  }
  // Keep the tall silhouettes across the reservoir even when viewed
  // from a side street with a short ground-level draw distance. Survey
  // just the plots in the skyline, using their actual street orientation.
  // Whole tiles take over at the same boundary as the civic landmarks.
  {
    const groups=new Map()
    for(const {i,j} of parkResidences.values()){
      for(const lot of parcels(layout.network,i*courtPitch,j*courtPitch,2)){
        if(!lot.parkTower)continue
        const id=owner(lot)
        if(!groups.has(id))groups.set(id,[])
        groups.get(id).push(lot)
      }
    }
    for(const [id,lots] of groups){
      const meshes=[]
      for(const lot of lots)silhouette(b,lot)
      finishSkyline(meshes)
      crowns.push({id,meshes})
    }
  }
  // Build a reduced version only for distant plots likely to clear
  // the fog. No collision data, lamp atlas or mirror copies this far out.
  function backdrop(entry){
    const {x,z,id}=entry
    const meshes=[]
    const nearby=layout.network.segments.around(x,z,size/2+45)
    if(nearby.size||features.has(id)){
      for(const site of features.get(id)??[]){
        if(site.kind&&!tallLandmark(site))distantLandmark(b,site)
      }
      for(const seg of nearby)if(owner(seg.mid)===id)distantDeck(b,seg)
      for(const lot of parcels(layout.network,x,z,size)){
        if(lot.height>=19&&!lot.parkTower)silhouette(b,lot)
      }
      finishSkyline(meshes)
    }
    far.set(id,{x,z,meshes})
  }
  function releaseCourts(tile){
    for(const remove of tile.crowns)remove()
    layout.pavement.courtyards.release(tile.courts)
  }
  function plantCourt(tile,site){
    const {x,z}=site,{rx,rz}=site.parking??site
    function plant(u,v,y,h,k,ratio,id){
      const X=x+rx*u+rz*v,Z=z+rz*u-rx*v
      if(k===4&&!b.liveShrubs)return
      if(k!==4){
        if(!vacant(layout.network,X,Z,1.82,0,h+2))return
        tile.boxes.push(treeTrunk(b.solids,X,Z,h))
        if(b.contact){
          const f=b.frame(X,Z,1,0)
          for(const s of [-1,1]){
            shadeEdge(b,f,0,0,h*.85,s*h*.44,.078,.34)
            shadeEdge(b,f,0,0,h*.19,s*h*.12,.08,.76)
          }
        }
      }
      const remove=b.courtPlant(X,y,Z,h,k,ratio,id)
      if(remove)tile.crowns.push(remove)
    }
    if(site.use==='garden')gardenTrees(site,plant)
    else if(site.use==='parking')parkingTrees(site,plant)
  }
  let assembling
  function* build(entry){
    const {x,z,id,distance}=entry
    const tile=assembling={x,z,id,distance,meshes:[],trim:[],poles:[],boxes:[],roads:[],pools:[],crowns:[]}
    for(const seg of layout.network.segments.around(x,z,size/2)){
      if(owner(seg.mid)===id)tile.roads.push(seg)
    }
    b.solid=(...args)=>tile.boxes.push(b.solids.addBox(...args))
    b.poles=tile.poles
    Object.assign(tile,surveyBlock(layout.network,x,z))
    yield
    tile.terminal=terminalBlocks.get(id)
    if(tile.terminal)for(const site of tile.terminal){
      terminalArt(b,site,false)
      yield
    }
    for(const site of tile.courts){
      courtyard(b,site,false)
      if(site.use!=='yard')plantCourt(tile,site)
      yield
    }
    for(const lot of tile.lots){
      const first=tile.boxes.length
      skyline(b,lot)
      if(!lot.inner)tile.boxes[first].verge=lot.service?1.42:4.04
    }
    yield
    for(let i=0;i<tile.roads.length;i++){
      paving(b,layout,tile.roads[i],false)
      if(i%8===7)yield
    }
    for(const a of signals.get(id)??[])if(!a.yield||a.road.level){
      const {point:p,dir}=a
      const [x,,z]=b.frame(p.x,p.z,p.nx*dir,p.nz*dir).at(2.1,0,5)
      b.spill([x,6.6,z],18,0xffe5ba,a.yield?.47:.81)
    }
    for(const site of features.get(id)??[]){
      if(site.kind)landmark(b,site)
      if(site.busStop)shelter(b,site,false)
      if(site.bridgeSection)spanDetail(b,site,layout)
      if(site.esplanade)seawall(b,site,false)
      if(site.dock)pierAccess(b,site,false)
      if(site.ship)freighter(b,site.pier,site.ship,false)
      if(site.trail||site.pathEdge||site.rest)parkFeature(b,site,false)
      if(b.exterior&&exteriors.includes(site.kind)){
        tile.addresses??=[]
        tile.addresses.push(site)
      }
      if(site.kind||site.ship||site.bridgeSection)yield
      if(site.lamp)b.spill(site.lamp,site.lowLamp?9:22,0xffd7a5,site.lowLamp?.52:.88)
    }
    if(b.road.pos.length||b.walk.pos.length)tile.ground=createShadowGround({road:b.road,grass:b.walk})
    tile.pools=pools.splice(0)
    for(const pool of tile.pools)if(typeof pool.seed==='number'&&pool.seed)(tile.aging??=[]).push(pool)
    if(tile.poles.some(p=>p.end>p.first)){
      const ids=new Uint16Array(b.bloom.pos.length/3)
      tile.poles.forEach((p,i)=>{if(p.id)ids.fill(i+1,p.first,p.end)})
      b.bloom.parts={name:'circuit',ids}
    }
    yield* packBlock(tile.meshes)
    for(const {mesh} of tile.meshes){
      const {circuit,uv}=mesh.geometry.attributes
      if(!circuit)continue
      tile.glow=uv
      for(let i=0;i<circuit.count;i++){
        const lamp=tile.poles[circuit.getX(i)-1]
        if(!lamp)continue
        lamp.start??=i*2
        lamp.stop=i*2+2
      }
      mesh.geometry.deleteAttribute('circuit')
      setPower(tile,dead)
    }
    // Hold the skyline substitute through the last material. Only the
    // finished tile participates in the main and reflection cameras.
    if(far.has(id)){
      release(far.get(id).meshes)
      far.delete(id)
    }
    layout.pavement.courtyards.load(tile.courts,tile.lots,x,z)
    tiles.set(id,tile)
    if(distance<645&&tile.pools.length)lights.dirty()
    assembling=null
    reflections(tile,weather,finish)
    return tile
  }
  // Plan each scan from the closest point on its actual rotated walls.
  // A highway can pass within skyline range of the same block twice
  // without ever seeing the detailed model. Keep the lit shell throughout.
  function approachModels(tile,x,z){
    for(let i=tile.addresses.length-1;i>=0;i--){
      const site=tile.addresses[i],dx=x-site.x,dz=z-site.z
      const u=Math.max(0,Math.abs(dx*site.rx+dz*site.rz)-site.width/2)
      const v=Math.max(0,Math.abs(dx*site.rz-dz*site.rx)-site.depth/2)
      if(u*u+v*v>ranges.form.load**2)continue
      tile.addresses.splice(i,1)
      tile.exteriors??=[]
      tile.models??=[]
      tile.models.push(b.exterior(site,mesh=>{
        fadeBuilding(mesh.material,ranges.form,true)
        mesh.visible=false
        root.add(mesh)
        tile.exteriors.culled=false
        submit(tile.exteriors,mesh,'exterior')
      }))
    }
    if(!tile.addresses.length)tile.addresses=null
  }
  function retireModels(tile){
    for(const close of tile.models??[])close()
    tile.models=null
    tile.exteriors=null
  }
  function* decorate(tile){
    for(let i=0;i<tile.roads.length;i++){
      paving(b,layout,tile.roads[i],true)
      if(i%5===4)yield
    }
    yield
    for(const site of features.get(tile.id)??[]){
      if(site.plant)treeBed(b,site)
      if(site.trail||site.pathEdge||site.rest||site.canopy)parkFeature(b,site,true)
      if(site.pier)wharfDetail(b,site.pier,max)
      if(site.esplanade)seawall(b,site,true)
      if(site.dock)pierAccess(b,site,true)
      if(site.ship&&b.ultra)freighter(b,site.pier,site.ship,true)
    }
    yield
    // Each post spans several materials. Keep it out of queries until
    // every mesh in this block is ready, including the countdown UVs.
    const posts=[]
    function post(kind,x,z,size,h,batches,draw){
      const obj=b.solids.fixture(kind,x,z,size,size,h,batches,draw)
      obj.bolted=obj.pending=true
      obj.baseY=0
      obj.streetId=kind+'/'+tile.id+'/'+posts.length
      posts.push(obj)
      return obj
    }
    furnishings({...b,post},layout,tile.poles,signals.get(tile.id)??[],max)
    for(const site of features.get(tile.id)??[])if(site.busStop)stopFurniture(b,site,posts)
    if(posts.length)b.solids.tag()
    yield
    const trim=[]
    yield* packBlock(trim)
    tile.trim=trim
    if(posts.length){
      const moving={}
      for(const {mesh,key,box} of trim)if(mesh.geometry.attributes.fixture){
        moving[key]=mesh
        box.expandByScalar(15)
        trim.bounds.union(box)
      }
      b.solids.bind(moving)
      for(const obj of posts)obj.pending=false
    }
    // Do not suspend between registering breakaway props and binding
    // their vertex ranges. A crash or reset can occur on any tick.
    tile.loose=dressStreet(b,tile,layout.network,features.get(tile.id)??[])
    if(tile.loose.length){
      b.solids.tag()
      const loose=pack(b.loose,'loose',trim)
      b.solids.bind({loose})
      loose.geometry.boundingBox.expandByScalar(6)
      trim.bounds.union(loose.geometry.boundingBox)
    }
    tile.loose.push(...posts)
    reflections(tile,weather,finish,true)
    tile.people=countyWalks(tile,features.get(tile.id)??[],layout,b.solids,b.atStop)
    // Street furniture may be owned by the block across a tile seam.
    // Recheck only the adjacent strips after the last batch arrives.
    for(const neighbor of tiles.values()){
      if(neighbor===tile||!neighbor.people)continue
      if(Math.abs(neighbor.x-tile.x)>size||Math.abs(neighbor.z-tile.z)>size)continue
      neighbor.people=neighbor.people.filter(p=>{
        if(Math.abs(p.x-tile.x)>size*.5+68||Math.abs(p.z-tile.z)>size*.5+68)return true
        if(p.covered||p.role==='wait')return true
        return openPath(b.solids,p.x,p.z,p.dx,p.dz,p.span)
      })
    }
    tile.detailed=true
  }
  // Keep road collisions and loose objects on their original schedule.
  // Building geometry is independent of the 240 m pavement tiles.
  function finishTrim(row,batch,key){
    const mesh=batch.finish(root)
    if(mesh){
      finishes.apply(mesh,row.layer)
      submit(row.meshes,mesh,key)
    }
  }
  // At a bridge start there may be no occupied block on screen yet.
  // Get the actual fading materials now. All three distances share the
  // same programs, with the range supplied as a uniform on each draw.
  function prepareLayers(meshes,add){
    // The courthouse clock, fountain and freight yard surfaces also
    // need the fading variants of their otherwise shared materials.
    const form=['walk','props','relief','lights','signs','posters','hardware',
      'contact','parkingShade','metal','city','ashlar','spray']
    const street=['fascia','panes']
    const fine=['paint','road']
    for(const [keys,layer] of [[form,ranges.form],[street,ranges.street],[fine,ranges.fine]]){
      for(const key of keys){
        const base=meshes[key]
        if(!base)continue
        const sample=new Mesh(base.geometry,base.material)
        finishes.apply(sample,layer)
        add(sample)
      }
    }
  }
  function* finishRow(row){
    const {layer}=row
    if(layer===ranges.form){
      for(const lot of row.lots)frontage(b,lot,max)
      for(const site of row.sites){
        if(site.busStop)shelter(b,site,true)
        else{
          const parts=entrance(joinery,site,max,true)
          if(parts)yield* parts
        }
      }
      for(const site of row.courts)parkedRow(cars,site)
      // Leave the shared batches private until the next frame if a
      // large exterior used the budget. The loading pass is synchronous.
      if(row.sites.length){
        yield
        finishTrim(row,joinery.relief,'relief')
      }
    }else{
      const fine=layer===ranges.fine
      for(const lot of row.lots)doorstep(fine?fineBatches:b,lot,fine?'fine':'street')
      for(const site of row.courts){
        if(max)courtyard(fineBatches,site,true)
        else if(site.fleet?.length)parkedRow(fineBatches,site,true)
      }
      if(fine&&b.ultra)finishTrim(row,fineBatches.relief,'relief')
      if(row.terminal)for(const site of row.terminal)terminalArt(b,site,true)
    }
    packRow(row)
  }
  function planRows(tile,x,z,sx,sz,warm){
    if(tile.addresses)approachModels(tile,x,z)
    if(!tile.groups){
      if(tile.distance>ranges.form.load+(spans.get(tile.id)??55))return
      tile.groups=buildingGroups(tile,ranges,features.get(tile.id),b.ultra&&b.fabric)
    }
    for(const row of tile.groups){
      const d=groupDistance(row,x,z),layer=row.layer
      if(row.ready){
        if(d>layer.drop){
          release(row.meshes)
          row.ready=false
        }
        continue
      }
      if(d>layer.load)continue
      // The loading screen covers the first view. Prepare every layer
      // already visible there, including the rear-view camera.
      if(warm&&d<=layer.outer+16){
        advance(finishRow(row))
        continue
      }
      const ahead=((row.left+row.right)*.5-x)*sx+((row.top+row.bottom)*.5-z)*sz
      // Prioritise whichever walls will be visible first. Leave a
      // reserve behind the driver for the rear camera and sudden turns.
      row.rank=d-layer.outer+Math.max(0,d*.58-ahead)*.27
      additions.push(row)
    }
  }
  const distance=(u,v,x,z)=>Math.hypot(Math.max(0,Math.abs(u-x)-size/2),Math.max(0,Math.abs(v-z)-size/2))
  function schedule(x,z,yaw,reach,warm){
    queue.length=0
    additions.length=0
    hereX=x;hereZ=z
    const sx=-Math.sin(yaw),sz=-Math.cos(yaw)
    for(const [id,tile] of far){
      if(distance(x,z,tile.x,tile.z)<=reach+120)continue
      release(tile.meshes)
      far.delete(id)
    }
    for(const tile of tiles.values()){
      tile.distance=distance(x,z,tile.x,tile.z)
      if(tile.distance>detail+79&&tile.detailed){
        if(tile.loose)b.solids.unloadLoose(tile.loose)
        tile.loose=null
        tile.people=null
        release(tile.trim)
        tile.detailed=false
      }
      if(tile.distance>radius+100){
        for(const row of tile.groups??[])release(row.meshes)
        retireModels(tile)
        release(tile.meshes)
        for(const box of tile.boxes)b.solids.removeBox(box)
        releaseCourts(tile)
        tiles.delete(tile.id)
      }else reflections(tile,weather,finish)
    }
    for(let j=cell(z-reach);j<=cell(z+reach);j++)for(let i=cell(x-reach);i<=cell(x+reach);i++){
      const u=(i+.5)*size,v=(j+.5)*size,id=index(i,j)
      const d=distance(x,z,u,v)
      if(d>reach)continue
      const tile=tiles.get(id)
      if(tile&&(d>detail||tile.detailed)||d>radius&&far.has(id))continue
      const ahead=(u-x)*sx+(v-z)*sz
      const rank=d<=detail?d:d+Math.max(0,d*.52-ahead)*.58
      const entry={x:u,z:v,id,distance:d,rank}
      // Prepare the local surface before the car appears. Only approaching
      // blocks and their secondary detail are built during subsequent frames.
      if(d<=68||warm&&d<=ranges.form.outer+(spans.get(id)??55)+16){
        const ready=tile??advance(build(entry)).value
        if(d<=detail&&!ready.detailed)advance(decorate(ready))
      }else{
        // No gap between the spawn neighbourhood and the horizon while
        // the remaining lit blocks come in over the next few frames.
        if(warm&&!tile&&!far.has(id)&&ahead>d*.54)backdrop(entry)
        if(d<=radius||!far.has(id))queue.push(entry)
      }
    }
    for(const tile of tiles.values())planRows(tile,x,z,sx,sz,warm)
    queue.sort((a,b)=>b.rank-a.rank)
    additions.sort((a,b)=>b.rank-a.rank)
  }
  // One job owns the shared batches between frames. Complete it before
  // changing neighbourhoods or starting another kind of geometry. A jump
  // drains at most one partial tile before the new location is surveyed.
  let pending,rowJob
  function* prepare(entry,x,z,yaw){
    let tile=tiles.get(entry.id)
    if(!tile){
      tile=yield* build(entry)
      const count=additions.length
      planRows(tile,x,z,-Math.sin(yaw),-Math.cos(yaw),false)
      if(count!==additions.length)additions.sort((a,b)=>b.rank-a.rank)
    }
    if(entry.distance<=detail&&!tile.detailed)yield* decorate(tile)
  }
  function stream(x,z,yaw,height=0){
    const started=performance.now()
    // A block survey is spaced 16 m apart. Sample visibility at the
    // actual position so the fog and skyline never step on that grid.
    if(viewX!==x||viewZ!==z){
      viewX=x;viewZ=z
      bankDistance=distanceToWater(x,z)
      shore=Math.max(parkOutlook(x,z),1-bankDistance/920)
    }
    const open=Math.max(shore,Math.min(1,height/16))
    b.horizon.value=skylineDistance(max,open)
    const shift=(hereX-x)**2+(hereZ-z)**2
    if(shift>16**2&&(!pending&&!rowJob||shift>32**2)){
      if(pending||rowJob){
        advance(pending??rowJob)
        pending=rowJob=null
      }
      schedule(x,z,yaw,b.horizon.value,shift>300**2)
    }
    if(!pending&&(rowJob||additions.length)){
      const until=started+1
      do {
        rowJob??=finishRow(additions.pop())
        if(!advance(rowJob,until).done)break
        rowJob=null
      }while(additions.length&&performance.now()<until)
    }
    const next=queue.at(-1)
    if(next&&!rowJob){
      const urgent=next.distance<116
      const deadline=started+2.35
      if(pending||urgent||performance.now()<deadline){
        if(next.distance>radius){
          backdrop(next)
          queue.pop()
        }else{
          pending??=prepare(next,x,z,yaw)
          if(advance(pending,urgent?Infinity:deadline).done){
            queue.pop()
            pending=null
          }
        }
      }
    }
    lights.update(x,z,tiles)
    return shore
  }
  const eye=new Vector3(),view=streetView(),crownBox=new Box3()
  // The same deck can hide a parking row and street-level shop fronts.
  const groundView={hidden:box=>view.hidden(box)||view.underneath(box)}
  const treeView={hiddenCrown:sphere=>view.hidden(sphere.getBoundingBox(crownBox))}
  // Prepare the skyline and decks once for moving traffic, walkers and
  // the static blocks. The mirror and the windscreen have separate eyes.
  let prepared
  const hidden=sphere=>groundView.hidden(sphere.getBoundingBox(crownBox))
  function viewFor(camera){
    prepared=camera
    eye.setFromMatrixPosition(camera.matrixWorld)
    view.begin(eye,camera.near)
    for(const tile of tiles.values()){
      if(Math.abs(tile.x-eye.x)>size/2+300||Math.abs(tile.z-eye.z)>size/2+300)continue
      // The deck can also hide shop fronts and entire parking rows.
      if(eye.y>2.9&&tile.distance<180)for(const seg of tile.roads)view.deck(seg)
      for(const lot of tile.lots){
        const shop=!lot.inner&&(lot.brand!=null||lot.use==='lobby'||lot.use==='freight'||lot.use==='yard')
        view.block(lot,shop?recess(b,lot):0)
      }
    }
    return hidden
  }
  function select(frustum,camera,water,trees,clip){
    if(camera!==prepared)viewFor(camera)
    prepared=null
    // The preload buffer is useful on the CPU only. Submit no triangles
    // for additions still completely outside the camera's blend range.
    function beyond(box,limit){
      const x=Math.max(0,box.min.x-eye.x,eye.x-box.max.x)
      const z=Math.max(0,box.min.z-eye.z,eye.z-box.max.z)
      return x*x+z*z>limit
    }
    function visible(list,layer){
      if(!list.length)return
      // Fine relief and shop interiors are subpixel in the scaled
      // exterior mirrors. The cockpit still uses the full street.
      const limit=layer?(camera.userData.exterior?Math.min(40,layer.outer):layer.outer)**2:Infinity
      const outside=layer&&beyond(list.bounds,limit)||!frustum.intersectsBox(list.bounds)||view.hidden(list.bounds)
      if(outside&&list.culled)return
      list.culled=outside
      const hidden=layer?box=>beyond(box,limit)||groundView.hidden(box):view.hidden
      for(const {mesh,box,sections} of list){
        mesh.visible=!outside&&frustum.intersectsBox(box)&&!hidden(box)
        if(mesh.visible&&sections)clip?.(sections,hidden)
      }
    }
    fleet.begin()
    for(const tile of tiles.values()){
      visible(tile.meshes)
      visible(tile.trim)
      if(tile.exteriors)visible(tile.exteriors,ranges.form)
      if(tile.groups)for(const row of tile.groups)if(row.ready){
        visible(row.meshes,row.layer)
        fleet.collect(row,eye,frustum,groundView)
      }
    }
    fleet.end()
    for(const tile of far.values())visible(tile.meshes)
    for(const {id,meshes} of crowns){
      if(!tiles.has(id)&&!beyond(meshes.bounds,skylineReach**2))visible(meshes)
      else if(!meshes.culled){
        for(const {mesh} of meshes)mesh.visible=false
        meshes.culled=true
      }
    }
    trees?.(frustum,camera,treeView)
    water?.(frustum,eye,view,bankDistance-Math.hypot(eye.x-viewX,eye.z-viewZ))
  }
  // The river sees the same roofs and lit windows as the driver.
  // Leave masonry relief, street furniture and shop interiors out of
  // the low, rippled view. The mirror owns no GPU geometry.
  function reflectShore(frustum,add){
    for(const blocks of [tiles,far,crowns])for(const tile of blocks.values()){
      if(blocks===crowns&&tiles.has(tile.id))continue
      const list=tile.meshes
      if(!list.length||!frustum.intersectsBox(list.bounds))continue
      for(const item of list){
        const {key,mesh}=item
        if(key!=='city'&&key!=='signs'&&key!=='wheel'&&key!=='lights'&&
          !(key==='metal'&&blocks===crowns)&&!((key==='metal'||key==='cargo')&&tile.distance<420))continue
        if(!frustum.intersectsBox(mesh.geometry.boundingBox))continue
        add(item.bank??=new Mesh(mesh.geometry,mesh.material))
      }
    }
  }
  stream(spawn.x,spawn.z,spawn.yaw,spawn.y)
  const sidewalks={height:(x,z)=>thresholdHeight(b.solids,x,z),*nearby(x,z,radius){
    // The owner is the road segment's midpoint. Allow for the longest
    // segment, the street width and half a walk past the tile boundary.
    const reach=radius+size*.5+52
    for(const tile of tiles.values()){
      if(tile.people&&Math.abs(tile.x-x)<reach&&Math.abs(tile.z-z)<reach)yield* tile.people
    }
  }}
  return {stream,select,reflectShore,prepareLayers,sidewalks,viewFor,shadowGround:contactGround(tiles),dispose(){
    delete b.solids.outage
    if(assembling){
      retireModels(assembling)
      releaseCourts(assembling)
    }
    pending=rowJob=null
    finishes.dispose()
    for(const {meshes} of crowns)release(meshes)
    for(const tile of tiles.values()){
      retireModels(tile)
      releaseCourts(tile)
    }
  }}
}
