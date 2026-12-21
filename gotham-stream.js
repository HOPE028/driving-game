import {Box3,Vector3} from 'three'
import {wharfDetail} from './gotham-coast.js'
import {streetView} from './gotham-visibility.js'
import {landmark,distantLandmark,entrance} from './gotham-landmarks.js'
import {distanceToWater,landmarks} from './gotham-geography.js'
import {Batch} from './scenery.js'
import {createShadowGround} from './shadow-ground.js'
import {parcels} from './gotham-lots.js'
import {skyline,frontage,silhouette} from './gotham-skyline.js'
import {paving,furnishings,distantDeck} from './gotham-pavement.js'

const size=240
const cell=x=>Math.floor(x/size)
const index=(x,z)=>x+65536*z
const owner=p=>index(cell(p.x),cell(p.z))
const reflectedKeys=new Set(['city','props','signs','metal','lights','signals','trees','hardware','bloom','wheel'])
const paintKeys=new Set(['road','city','props','signs','metal','lights','walk','wheel'])

// A segment belongs to its midpoint. Allow for its other end and an
// adjacent lane when the car straddles a tile boundary on two decks.
function contactGround(tiles){
  function visit(left,top,right,bottom,cb){
    for(let j=cell(top-55);j<=cell(bottom+55);j++)for(let i=cell(left-55);i<=cell(right+55);i++){
      tiles.get(index(i,j))?.ground?.visit(left,top,right,bottom,cb)
    }
  }
  function heights(points){
    if(!points.length)return
    const x=points[0],z=points[2]
    // Each call projects one car's short, contiguous tyre/contact patch.
    for(let j=cell(z-64);j<=cell(z+64);j++)for(let i=cell(x-64);i<=cell(x+64);i++){
      tiles.get(index(i,j))?.ground?.heights(points)
    }
  }
  return {visit,heights}
}

// Bound each batch once as it arrives. Test a whole group before
// touching individual materials and keep transparent halo margins.
function submit(list,mesh,mirror,probe){
  const g=mesh.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  if(mesh.material.transparent){
    g.boundingBox.expandByScalar(8)
    g.boundingSphere.radius+=8
  }
  list.bounds??=new Box3()
  list.bounds.union(g.boundingBox)
  list.push({mesh,mirror,probe})
}
function release(meshes){
  for(const {mesh,mirror,probe} of meshes){
    mirror?.removeFromParent()
    probe?.removeFromParent()
    mesh.removeFromParent()
    mesh.geometry.dispose()
  }
  meshes.length=0
  meshes.bounds=null
  meshes.culled=false
}

export function countyStream(root,b,layout,max,weather,finish,lights,nodes,spawn,docks=[]){
  const tiles=new Map(),queue=[],far=new Map(),signals=new Map()
  const batches=Object.entries(b).filter(([,v])=>v instanceof Batch)
  const radius=max?945:685,detail=max?257:172
  for(const node of nodes){
    const k=owner(node)
    if(!signals.has(k))signals.set(k,[])
    signals.get(k).push(node)
  }
  const features=new Map()
  for(const site of [...docks,...landmarks]){
    const id=owner(site)
    if(!features.has(id))features.set(id,[])
    features.get(id).push(site)
  }
  const pools=[]
  b.spill=([x,,z],r,rgb,gain)=>pools.push({x,z,r,rgb,gain})
  let hereX=Infinity,hereZ=Infinity,shore=0
  function mirrors(tile){
    const near=tile.distance<196
    for(const {mirror,probe} of tile.meshes){
      if(mirror)mirror.visible=near
      if(probe)probe.visible=near
    }
  }
  function pack(tile,detail){
    for(const [key,batch] of batches){
      if(!batch.pos.length)continue
      const mesh=batch.finish(root)
      if(detail){
        submit(tile.trim,mesh)
        continue
      }
      let mirror,probe
      if(reflectedKeys.has(key)){
        mirror=mesh.clone(false)
        weather.reflected.add(mirror)
      }
      if(finish&&paintKeys.has(key))probe=finish.attach(mesh)
      submit(tile.meshes,mesh,mirror,probe)
    }
    mirrors(tile)
  }
  // Build a reduced version only for distant plots likely to clear
  // the fog. No collision data, lamp atlas or mirror copies this far out.
  function backdrop(entry){
    const {x,z,id}=entry
    const meshes=[]
    const nearby=layout.network.segments.around(x,z,size/2+45)
    if(nearby.size||features.has(id)){
      for(const site of features.get(id)??[])if(site.kind)distantLandmark(b,site)
      for(const seg of nearby)if(owner(seg.mid)===id)distantDeck(b,seg)
      for(const lot of parcels(layout.network,x,z,size)){
        if(lot.height>=19)silhouette(b,lot)
      }
      for(const batch of [b.city,b.metal,b.lights]){
        if(batch.pos.length)submit(meshes,batch.finish(root))
      }
    }
    far.set(id,{x,z,meshes})
  }
  function build(entry){
    const {x,z,id,distance}=entry
    if(far.has(id)){
      release(far.get(id).meshes)
      far.delete(id)
    }
    const tile={x,z,id,distance,meshes:[],trim:[],poles:[],boxes:[],roads:[],pools:[]}
    for(const seg of layout.network.segments.around(x,z,size/2)){
      if(owner(seg.mid)===id)tile.roads.push(seg)
    }
    b.solid=(...args)=>tile.boxes.push(b.solids.addBox(...args))
    b.poles=tile.poles
    tile.lots=parcels(layout.network,x,z,size)
    for(const lot of tile.lots)skyline(b,lot)
    for(const seg of tile.roads)paving(b,layout,seg,false)
    for(const site of features.get(id)??[]){
      if(site.kind)landmark(b,site)
      else b.spill(site.lamp,22,0xffd7a5,.88)
    }
    if(b.road.pos.length||b.walk.pos.length)tile.ground=createShadowGround({road:b.road,grass:b.walk})
    tile.pools=pools.splice(0)
    pack(tile,false)
    tiles.set(id,tile)
    return tile
  }
  function decorate(tile){
    for(const seg of tile.roads)paving(b,layout,seg,true)
    for(const site of features.get(tile.id)??[]){
      if(site.pier)wharfDetail(b,site.pier,max)
      if(site.kind)entrance(b,site,max)
    }
    furnishings(b,layout,tile.poles,signals.get(tile.id)??[],max)
    for(const lot of tile.lots)frontage(b,lot,max)
    pack(tile,true)
    tile.detailed=true
  }
  const distance=(u,v,x,z)=>Math.hypot(Math.max(0,Math.abs(u-x)-size/2),Math.max(0,Math.abs(v-z)-size/2))
  function schedule(x,z,yaw,height,warm){
    queue.length=0
    hereX=x;hereZ=z
    shore=Math.max(0,1-distanceToWater(x,z)/920)
    const open=Math.max(shore,Math.min(1,height/16))
    const reach=max?radius+160+open*1620:radius+212+open*235
    const sx=-Math.sin(yaw),sz=-Math.cos(yaw)
    for(const [id,tile] of far){
      if(distance(x,z,tile.x,tile.z)<=reach+120)continue
      release(tile.meshes)
      far.delete(id)
    }
    for(const tile of tiles.values()){
      tile.distance=distance(x,z,tile.x,tile.z)
      if(tile.distance>detail+79&&tile.detailed){
        release(tile.trim)
        tile.detailed=false
      }
      if(tile.distance>radius+100){
        release(tile.meshes)
        for(const box of tile.boxes)b.solids.removeBox(box)
        tiles.delete(tile.id)
      }else mirrors(tile)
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
      if(d<=68||warm&&d<=482){
        const ready=tile??build(entry)
        if(d<=detail&&!ready.detailed)decorate(ready)
      }else if(warm&&d>radius&&ahead>d*.64)backdrop(entry)
      else queue.push(entry)
    }
    queue.sort((a,b)=>b.rank-a.rank)
  }
  function stream(x,z,yaw,height=0){
    const shift=(hereX-x)**2+(hereZ-z)**2
    if(shift>16**2)schedule(x,z,yaw,height,shift>300**2)
    const next=queue.at(-1)
    if(next){
      const tile=tiles.get(next.id)
      if(next.distance>radius)backdrop(next)
      else if(!tile)build(next)
      else if(next.distance<=detail)decorate(tile)
      if(tile||next.distance>detail)queue.pop()
    }
    lights.update(x,z,tiles)
    return shore
  }
  const eye=new Vector3(),view=streetView()
  // Each real camera has its own view. The wet-road and paint passes
  // keep independent mesh instances and never inherit this selection.
  function select(frustum,camera){
    eye.setFromMatrixPosition(camera.matrixWorld)
    view.begin(eye,camera.near)
    for(const tile of tiles.values()){
      if(Math.abs(tile.x-eye.x)>size/2+300||Math.abs(tile.z-eye.z)>size/2+300)continue
      for(const lot of tile.lots)view.block(lot)
    }
    function visible(list){
      if(!list.length)return
      const outside=!frustum.intersectsBox(list.bounds)||view.hidden(list.bounds)
      if(outside&&list.culled)return
      list.culled=outside
      for(const {mesh} of list){
        const box=mesh.geometry.boundingBox
        mesh.visible=!outside&&frustum.intersectsBox(box)&&!view.hidden(box)
      }
    }
    for(const tile of tiles.values()){
      visible(tile.meshes)
      visible(tile.trim)
    }
    for(const tile of far.values())visible(tile.meshes)
  }
  stream(spawn.x,spawn.z,spawn.yaw,spawn.y)
  return {stream,select,shadowGround:contactGround(tiles)}
}
