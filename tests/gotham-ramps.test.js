import {museum} from './gotham-nodes.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Batch} from '../scenery.js'
import {signals} from '../city-roads.js'
import {signalMast} from '../gotham-lamps.js'
import {CityProps} from '../city-props.js'
import {gotham} from '../gotham-layout.js'
import {county} from '../gotham-county.js'
import {vacant as streetClear} from '../gotham-network.js'
import {lighthouseBeam} from '../gotham-east.js'
import {mooring} from '../gotham-marina.js'
import {tallLandmark,skylineReach} from '../gotham-haze.js'
import {landmarks,piers} from '../gotham-geography.js'
import {distantLandmark,landmark,entrance,observationWheel,venues} from '../gotham-landmarks.js'
import {CARS} from '../cars.js'
import {buildStreets} from '../gotham-streets.js'
import {buildHighway} from '../gotham-highway.js'
import {expresswayMetal} from '../gotham-viaduct.js'
import {elevatedLine} from '../gotham-rail.js'
import {Box3,Group,Triangle,Vector3} from '../vendor/three.module.min.js'

const hook=registerHooks({resolve(id,ctx,next){
  if(id!=='three')return next(id,ctx)
  return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
}})
const {streets}=await import('../city-scenery.js')
const {buildExpressways,roadClearance,bridgePanels}=await import('../gotham-bay-art.js')
const {riverDistricts}=await import('../gotham-river-art.js')
const {spanDetail}=await import('../gotham-spans.js')
const {bridgeDesign,mainSpan}=await import('../gotham-bridges.js')
const {bridgeTowers}=await import('../gotham-coast.js')
const {countySigns,countySignPlan,paving,signalMount,vacant}=await import('../gotham-pavement.js')
hook.deregister()

// Use the actual meshes and collision world. Only the text printed on
// signs and the light spill textures are irrelevant to a clearance test.
globalThis.document={createElement(){
  const canvas={getContext:()=>ctx}
  const ctx=new Proxy({canvas,createLinearGradient:()=>({addColorStop(){}})},
    {get:(obj,key)=>obj[key]??(()=>{})})
  return canvas
}}

function scenery(max){
  const b={solids:new CityProps(gotham.heightNear),halo(){},spill(){}}
  b.metal=expresswayMetal(max)
  for(const key of ['road','paint','rubber','walk','foundation','city','hardware',
    'lights','bloom','water','signs','props','relief'])b[key]=new Batch(key)
  b.frame=streets(b)
  const update=buildStreets(b,max)
  const before=b.signals.mat.map.image.data.slice()
  update(14)
  assert.notDeepEqual(before,b.signals.mat.map.image.data)
  riverDistricts(b,max)
  buildExpressways(b,max,roadClearance())
  elevatedLine(new Group(),b,max)
  return b
}

// Check the space between both lane stripes, up to bridge clearance.
// Test faces, since an 85 m tower can cross a ramp without any of its
// vertices (or its collision box) being at the height of a vehicle.
function checkRampLanes(roads,halfWidth,batches){
  const grid=new Map()
  for(const {line,name} of roads){
    for(let i=1;i<line.length;i++){
      const a=line[i-1],c=line[i],length=c.s-a.s
      const seg={a,name,length,dx:(c.x-a.x)/length,dz:(c.z-a.z)/length,grade:(c.y-a.y)/length}
      // Both maps sample ramps at intervals of at most twelve metres.
      assert.ok(length>0&&Math.hypot(length,halfWidth)<16)
      const key=Math.floor(a.x/16)+4096*Math.floor(a.z/16)
      for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
        const id=key+u+4096*v
        if(!grid.has(id))grid.set(id,[])
        grid.get(id).push(seg)
      }
    }
  }
  const box=new Box3(new Vector3(0,.22,-halfWidth),new Vector3(0,4.5,halfWidth))
  const tri=new Triangle(),p=Array.from({length:4},()=>new Vector3())
  for(const {pos:f,name} of batches){
    for(let i=0;i<f.length;i+=12){
      const lo=Math.min(f[i+1],f[i+4],f[i+7],f[i+10]),hi=Math.max(f[i+1],f[i+4],f[i+7],f[i+10])
      const l=Math.floor(Math.min(f[i],f[i+3],f[i+6],f[i+9])/16)
      const r=Math.floor(Math.max(f[i],f[i+3],f[i+6],f[i+9])/16)
      const s=Math.floor(Math.min(f[i+2],f[i+5],f[i+8],f[i+11])/16)
      const t=Math.floor(Math.max(f[i+2],f[i+5],f[i+8],f[i+11])/16)
      for(let x=l;x<=r;x++)for(let z=s;z<=t;z++){
        const list=grid.get(x+z*4096)
        if(!list)continue
        for(const seg of list){
          const {a,length,dx,dz,grade}=seg
          const endY=a.y+length*grade
          if(lo>Math.max(a.y,endY)+box.max.y||hi<Math.min(a.y,endY)+box.min.y)continue
          box.max.x=length
          for(let j=0;j<4;j++){
            const k=i+j*3,u=f[k]-a.x,v=f[k+2]-a.z
            const along=u*dx+v*dz
            p[j].set(along,f[k+1]-a.y-along*grade,v*dx-u*dz)
          }
          if(box.intersectsTriangle(tri.set(p[0],p[1],p[2]))||
            box.intersectsTriangle(tri.set(p[0],p[2],p[3])))
            assert.fail(name+' crosses '+seg.name+' at '+[a.x,a.z])
        }
      }
    }
  }
}

const ramps=gotham.bay.ramps.filter(r=>r.access)
const spec=CARS.find(c=>c.id==='raptor')

test('waterfront shops and tower walls stay clear of both decks and keep the same windows on Performance',()=>{
  const roads=[gotham.highway,...gotham.bay.roads]
  const clear=roadClearance()
  function skyline(max){
    const b={halo(){},spill(){}}
    for(const key of ['metal','foundation','city','lights','water','props'])b[key]=new Batch(key)
    b.frame=streets(b)
    buildHighway(b,max,clear)
    return b.city
  }
  const walls=skyline(true),light=skyline(false)
  assert.deepEqual(walls.pos,light.pos)
  assert.deepEqual(walls.coords,light.coords)
  for(const width of new Set(roads.map(road=>road.width))){
    checkRampLanes(roads.filter(road=>road.width===width),width-.8,[walls])
  }
  const phases=new Set()
  for(let j=0;j<walls.coords.length;j+=4){
    const [u,v,U,V]=walls.coords.slice(j,j+4)
    if(v<64)continue
    assert.equal(Math.floor(u/32),Math.floor(U/32))
    assert.equal(Math.floor(v/32),Math.floor(V/32))
    if(V-v>=1)phases.add(u+'/'+v)
  }
  assert.ok(phases.size>200,'Give the taller blocks distinct window patterns')
})

test('Narrows and Aparo concrete panels meet across tapers and keep reflectors inside the collision rails',()=>{
  for(const rails of [gotham.highway.rails(),gotham.bay.rails()]){
    const b={metal:new Batch('barriers'),lights:new Batch('reflectors')}
    const draw=bridgePanels(b,rails)
    const edges=new Map()
    const key=p=>p.map(x=>Math.round(x*1e6)).join()
    for(const rail of rails){
      const from=b.metal.pos.length,lit=b.lights.pos.length
      draw(rail)
      const {a,b:end,median}=rail
      const dx=end.x-a.x,dz=end.z-a.z,len=Math.hypot(dx,dz),width=median?.28:.23
      for(let j=lit;j<b.lights.pos.length;j+=12){
        const p=b.lights.pos
        const x=(p[j]+p[j+6])*.5-a.x,z=(p[j+2]+p[j+8])*.5-a.z
        const station=a.s+(x*dx+z*dz)/(len*len)*(end.s-a.s)
        // Near a joint, leave room for the housing on either side.
        assert.ok(Math.abs(station%18-9)<.6)
      }
      function check(pos,start){
        for(let j=start;j<pos.length;j+=3){
          const w=Math.abs((pos[j]-a.x)*dz-(pos[j+2]-a.z)*dx)/len
          assert.ok(w<=width+1e-6)
        }
      }
      check(b.metal.pos,from)
      check(b.lights.pos,lit)
      // Every upright edge must meet the next panel or an end cap.
      const {pos}=b.metal
      for(let j=from;j<pos.length;j+=12)for(let k=0;k<4;k++){
        const l=j+3*k,r=j+3*((k+1)%4)
        if(Math.abs(pos[l+1]-pos[r+1])<.75||Math.hypot(pos[l]-pos[r],pos[l+2]-pos[r+2])>.25)continue
        const edge=[key(pos.slice(l,l+3)),key(pos.slice(r,r+3))].sort().join('/')
        edges.set(edge,(edges.get(edge)??0)+1)
      }
    }
    assert.ok(edges.size>=2*rails.length)
    assert.ok(b.lights.pos.length>0)
    for(const [edge,n] of edges)assert.equal(n,2,edge)
  }
})

test('reflectors face their own lanes and a station at a joint belongs to just the following panel',()=>{
  for(const side of [-1,0,1]){
    const point=s=>({x:s,y:12,z:side*10,s,side})
    const rails=[[0,9],[9,20],[20,28]].map(([start,end])=>({a:point(start),b:point(end),median:!side}))
    const b={metal:new Batch('barriers'),lights:new Batch('reflectors')}
    const draw=bridgePanels(b,rails),{pos}=b.lights
    draw(rails[0])
    assert.equal(pos.length,0)
    draw(rails[1])
    assert.equal(pos.length,side?12:24)
    draw(rails[2])
    assert.equal(pos.length,side?24:48)
    for(let i=0;i<pos.length;i+=3){
      if(side)assert.equal(Math.sign(pos[i+2]-side*10),-side)
      assert.ok(pos[i]>9&&pos[i]<10||Math.abs(pos[i]-27)<.2)
    }
  }
})

for(const max of [false,true])test('Gotham turns and slip roads stay clear at '+(max?'Max':'Performance'),()=>{
  const b=scenery(max)
  assert.equal(b.metal.mat.map.image.width,max?1024:512)
  assert.equal(b.metal.mat.map.image.height,max?512:256)
  checkRampLanes(gotham.bay.ramps,3.2,[b.metal,b.foundation,b.hardware,b.directions])
  const {solids}=b
  assert.equal(ramps.filter(r=>!r.access.exit).length,7)
  assert.equal(ramps.filter(r=>r.access.exit).length,7)

  // The signs and supports can appear on screen even without a collider.
  // Include the verge on both sides of each mouth and check the whole
  // height of the mast, not just the foot of a lamp.
  for(const ramp of ramps){
    const {at,end,side,exit,name}=ramp.access
    const dir=exit?1:-1
    const label=name+(exit?' exit':' entrance')+' '+side
    const near=(x,z)=>Math.abs(x-end.x)<6&&Math.abs(z-at.z)<12
    let board=false
    for(const batch of [b.metal,b.hardware,b.directions]){
      const {pos}=batch
      for(let i=0;i<pos.length;i+=3){
        if(!near(pos[i],pos[i+2]))continue
        if(batch===b.directions)board=true
        assert.ok(pos[i+1]<1.15||pos[i+1]>4.5,label+' '+batch.name+' '+pos.slice(i,i+3))
      }
    }
    assert.ok(board,label)
    assert.ok(!solids.parts.some(obj=>obj&&near(obj.x,obj.z)),label)
    assert.ok(!gotham.river.walls.some(w=>
      Math.abs(w.x-end.x)<6+w.spec.width/2&&Math.abs(w.z-at.z)<12+w.spec.length/2),label)
    for(let i=0;i<=64;i++){
      const a=i*Math.PI/128
      const x=at.x+side*dir*(6+9*(1-Math.cos(a))),z=at.z-side*9*(1-Math.sin(a))
      const yaw=Math.atan2(side*Math.sin(a),dir*side*Math.cos(a))
      assert.ok(!solids.contact({x,z,yaw,spec,bottomY:0}),label)
    }

    // A pickup beginning the turn early used to clip the square end
    // of the concrete rail, even after all the posts were removed.
    const x=at.x+side*dir*6.85,z=at.z-side*9.25
    const yaw=Math.atan2(side*Math.sin(.22),dir*side*Math.cos(.22))
    assert.ok(!gotham.wallContact({x,z,yaw,spec,groundY:0}),label+' bumper')
    const station=exit?ramp.length-12:12,q=ramp.sample(station)
    const edge=ramp.halfAt(station)
    assert.ok(gotham.wallContact({x:q.x+edge*q.nx,z:q.z+edge*q.nz,
      yaw:Math.PI/2,spec,groundY:q.y}),label+' parapet')
  }
  const crossing=gotham.river.bridges.find(({a})=>a.cross==='54th St')
  solids.query(1442,crossing.a.z-12,1458,crossing.a.z+12,box=>{
    assert.fail('Adams Avenue blocked by '+box.kind+' at '+[box.x,box.z])
  })
})

test('each gantry points right to this exit and left to the next one in travel order',()=>{
  const signs=countySignPlan(county)
  const paired=signs.filter(s=>s.faces.length===2)
  const {ramps}=county.network
  const exits=ramps.filter(r=>r.number)
  assert.equal(paired.length,exits.length)
  for(const ramp of exits){
    const {road,heading}=ramp.from
    const sign=paired.find(s=>s.faces[1].number===ramp.number)
    assert.ok(sign&&sign.road===road&&sign.yaw===heading,ramp.name)
    const [left,right]=sign.faces
    const d=r=>heading*(r.from.p.s-sign.p.s)
    const upcoming=exits.filter(r=>r.from.road===road&&r.from.heading===heading&&d(r)>0).sort((a,b)=>d(a)-d(b))
    assert.ok(upcoming[0]===ramp&&d(ramp)>=90,ramp.name)
    assert.deepEqual(right,{name:ramp.destination,number:ramp.number,metres:Math.round(d(ramp)),type:'exit',lanes:ramp.lanes})
    const next=upcoming[1]
    if(next)assert.deepEqual(left,{name:next.destination,number:next.number,metres:Math.round(d(next)),type:'next'})
    else assert.equal(left.type,road.closed&(heading>0?2:1)?'closed':'local')
  }
  for(const r of ramps.filter(r=>r.entry)){
    assert.ok(signs.some(s=>s.road===r&&s.faces[0].type==='entry'&&s.faces[0].name===r.destination))
  }
})

test('Aparo continues lighting from the median to the two shoulders on the Dixon Docks approach',()=>{
  const road=county.network.main.get('aparo')
  const at=road.sample(10550),skip={quad(){}}
  const b={road:skip,metal:skip,walk:skip,lights:skip,poles:[],spill(){},halo(){},solid(){}}
  b.frame=streets(b)
  for(const seg of county.network.segments.around(at.x,at.z,220)){
    if(seg.road===road)paving(b,county,seg,false)
  }
  assert.ok(b.poles.some(a=>!a.side&&a.p.y>4))
  for(const side of [-1,1]){
    assert.ok(b.poles.some(a=>a.side===side&&a.p.y<.4))
  }
  for(const {p,pole,side,spec} of b.poles){
    if(!side)assert.ok(p.y>3)
    else assert.ok(side*((pole.x-p.x)*p.nx+(pole.z-p.z)*p.nz)>=(side<0?p.left:p.right)-.43)
    assert.ok(streetClear(county.network,pole.x,pole.z,.8,p.y,p.y+spec.height,road))
  }
})

test('the actual asphalt triangles cover the flared shoulder and the striped fork on bends',()=>{
  const {network}=county
  const skip={quad(){}}
  const faces=[]
  const b={metal:skip,walk:skip,lights:skip,poles:[],spill(){},halo(){},solid(){},
    road:{quad(a,b,c,d){faces.push([a,b,c],[a,c,d])}}}
  b.frame=streets(b)
  function covers(x,y,z,[a,b,c]){
    const u=b[0]-a[0],v=b[2]-a[2],w=c[0]-a[0],t=c[2]-a[2]
    const det=u*t-v*w
    if(Math.abs(det)<1e-8)return false
    const i=((x-a[0])*t-(z-a[2])*w)/det,j=((z-a[2])*u-(x-a[0])*v)/det
    return i>=-.0001&&j>=-.0001&&i+j<=1.0001&&Math.abs(a[1]+i*(b[1]-a[1])+j*(c[1]-a[1])-y)<.25
  }
  for(const ramp of network.ramps)for(const {main,flare,wedge} of ramp.forks){
    const {x,z}=flare.at(-1).a
    faces.length=0
    for(const seg of network.segments.around(x,z,128)){
      if(seg.road===ramp||seg.road===main)paving(b,county,seg,false)
    }
    for(const strip of [flare,wedge])for(let i=1;i<strip.length;i++){
      const l=strip[i-1],r=strip[i]
      for(const t of [.05,.5,.95])for(const side of [0,.5,1]){
        const q=k=>(l.a[k]*(1-t)+r.a[k]*t)*(1-side)+(l.b[k]*(1-t)+r.b[k]*t)*side
        const x=q('x'),y=q('y'),z=q('z')
        assert.ok(faces.some(f=>covers(x,y,z,f)),'Gap on ramp '+ramp.level+' at '+main.name)
      }
    }
  }
})

test('County bridge cables and sign supports clear every ramp without losing a direction board',()=>{
  const b={metal:new Batch('steel'),lights:new Batch('lights')}
  b.frame=streets(b)
  countySigns(b,county,true)
  Object.assign(b,{halo(){},spill(){},max:true,ultra:true})
  b.ashlar=new Batch('masonry')
  for(const section of bridgeTowers(b,county)){
    assert.ok(section.bridgeSection&&!section.span)
    spanDetail(b,section)
  }
  for(const key of ['metal','lights','ashlar'])assert.ok(b[key].pos.every(Number.isFinite),key)
  const {ramps,streets:roads,highways}=county.network
  const beaches=roads.filter(r=>r.beach).reduce((n,r)=>n+(r.length>64?2:1),0)
  const crossings=highways.flatMap(r=>r.bridges).filter(([a,c])=>c-a>=850)
  const panels=ramps.reduce((n,r)=>n+(r.number?2:1),0)
  const drops=highways.reduce((n,h)=>n+2*h.narrows.length,0)
  assert.equal(countySignPlan(county).filter(s=>s.faces[0].type==='drop').length,drops)
  const expected=panels+beaches+county.pavement.barricades.length+crossings.length*2+drops
  assert.equal(b.boards.pos.length/12,expected)
  const atlas=new Map(),faces=countySignPlan(county).flatMap(s=>s.faces)
  for(const [i,face] of faces.entries()){
    const label=JSON.stringify(face),cell=b.boards.coords.slice(4*i,4*i+4)
    if(atlas.has(label))assert.deepEqual(cell,atlas.get(label))
    else atlas.set(label,cell)
  }
  assert.equal(new Set([...atlas.values()].map(v=>v.join())).size,atlas.size)
  assert.ok(atlas.size<faces.length*.85)
  assert.ok(b.boards.mat.map.image.height<=2800)
  checkRampLanes(ramps,4.15,[b.metal,b.lights,b.ashlar,b.boards])
})

test('Max+ pairs the overhead lamps with each direction panel and keeps the trusses clear',()=>{
  const b={ultra:true,metal:new Batch('steel'),lights:new Batch('lamps')}
  b.frame=streets(b)
  countySigns(b,county,true)
  const plan=countySignPlan(county)
  const {pos,coords}=b.boards
  let panel=0,cursor=0
  for(const {p,yaw,faces} of plan)for(const face of faces){
    // The frame, badges, arrows and letter strips must tile one opaque
    // plane. Check every projected rectangle for gaps and overlap.
    const width=faces.length===2?6.15:6.1
    const depth=i=>yaw*((pos[i]-p.x)*p.nz-(pos[i+2]-p.z)*p.nx)
    assert.ok(depth(cursor)>-.22&&depth(cursor)<-.19) // Full painted backing.
    cursor+=12
    const l=pos[cursor],r=pos[cursor+2]
    const x=l+p.nx*yaw*width/2,z=r+p.nz*yaw*width/2
    let area=0
    const rects=[]
    while(area<width*2.69-1e-6){
      assert.ok(Math.abs(depth(cursor)+.41)<1e-6)
      const u=i=>yaw*((pos[i]-l)*p.nx+(pos[i+2]-r)*p.nz)
      const a=u(cursor),c=u(cursor+3),lo=pos[cursor+1]-p.y,hi=pos[cursor+7]-p.y
      assert.ok(a>=-1e-7&&c>a&&c<=width+1e-7&&lo>5.51&&hi>lo&&hi<8.21,face.name)
      for(const [i,j,t,h] of rects)
        assert.ok(Math.min(c,j)-Math.max(a,i)<1e-7||Math.min(hi,h)-Math.max(lo,t)<1e-7,face.name)
      rects.push([a,c,lo,hi])
      area+=(c-a)*(hi-lo)
      cursor+=12
    }
    assert.ok(Math.abs(area-width*2.69)<1e-6)
    for(const side of [-1,1]){
      const lamp=panel*2+(side>0?1:0)
      const lens=b.lights.pos.slice(lamp*12,lamp*12+12)
      const dx=(lens[0]+lens[3])*.5-x,dz=(lens[2]+lens[5])*.5-z
      assert.ok(Math.abs(yaw*(p.nx*dx+p.nz*dz)-side*1.5)<.05,face.type)
      assert.ok(Math.abs(yaw*(p.nz*dx-p.nx*dz)+.14)<.02,face.type)
      assert.ok(lens[1]-p.y>8.1&&lens[1]-p.y<8.25)
    }
    panel++
  }
  assert.equal(cursor,pos.length)
  assert.ok(coords.every(n=>n>0&&n<1))
  assert.ok(pos.length<panel*60*12)
  assert.equal(b.lights.pos.length,panel*24)
  assert.ok(b.metal.pos.every(Number.isFinite))
  assert.ok((b.metal.pos.length+b.lights.pos.length)/6<plan.length*520)
  checkRampLanes(county.network.ramps,4.15,[b.metal,b.lights,b.boards])
})

test('every amber exit marker spells its own number with the same letters as its approach panel',()=>{
  const b={ultra:true,metal:new Batch('steel'),lights:new Batch('lamps')}
  b.frame=streets(b)
  countySigns(b,county,true)
  const f=b.frame(0,0,1,0),letters=new Set(),markers=new Map()
  const {coords,pos}=b.boards
  for(let i=0;i<coords.length;i+=4)letters.add(coords.slice(i,i+4).join())
  for(const {number} of county.network.ramps)if(number){
    const lo=coords.length
    b.exitMarker(f,0,number)
    const label='EXIT '+number
    assert.equal(coords.length-lo,4*(label.length+2))
    for(const [i,ch] of [...label].entries()){
      const j=lo+4*(i+1),glyph=coords.slice(j,j+4).join()
      assert.ok(letters.has(glyph),label)
      if(markers.has(ch))assert.equal(markers.get(ch),glyph)
      markers.set(ch,glyph)
    }
    assert.ok(Math.abs(pos[lo*3]+.99)<1e-6&&Math.abs(pos.at(-9)-.99)<1e-6)
  }
  assert.equal(markers.size,new Set(markers.values()).size)
})

test('each county crossing has its own portal and keeps hangers outside every travel lane',()=>{
  const names=new Set(),styles=new Set()
  const {network}=county
  for(const road of network.highways)for(const [start,end] of road.bridges){
    const {name,style,anchors,piers,width}=bridgeDesign(road,start)
    names.add(name)
    styles.add(style)
    const station=t=>start+t*(end-start)
    assert.ok(mainSpan(road,station((piers[0]+piers[1])/2)))
    assert.ok(!mainSpan(road,start)&&!mainSpan(road,end))
    for(let s=station(anchors[0]);s<=station(anchors[1]);s+=2){
      const p=road.sample(s)
      assert.ok(Math.max(p.left,p.right)<width-2,name+' deck edge')
    }
    for(const t of piers){
      const p=road.sample(station(t))
      assert.ok(Math.max(p.left,p.right)<width-3.47,name+' pier')
      for(const k of [-width,width])assert.ok(vacant(network,p.x+k*p.nx,p.z+k*p.nz,5.7,-4,130,road),name)
    }
  }
  assert.equal(names.size,7)
  assert.equal(styles.size,7)
  const east=network.highways.find(r=>r.key==='eastern')
  assert.deepEqual(east.bridges.map(([s])=>bridgeDesign(east,s).name),['Robbinsville Crossing','Port Adams Crossing'])
})

test('County lights have a clear support and visible lenses for every approach',()=>{
  const frame=streets({})
  const {network,junctions}=county
  let count=0
  for(const node of junctions.nodes){
    if(!node.signalised)continue
    for(const a of node.heads){
      const {road,dir,point:{x:px,z:pz,nx,nz}}=a
      const f=frame(px,pz,nx*dir,nz*dir)
      const site=signalMount(network,frame,a)
      assert.ok(site,road.name+' '+dir+' at node '+node.id)
      const {u,d,anchor}=site
      const [x,,z]=f.at(u,0,anchor)
      assert.ok(vacant(network,x,z,.32,0,7.2),road.name)
      assert.ok(d>6)
      for(let t=Math.min(u,-.68);t<=Math.max(u,7.36);t+=.47){
        const [a,,b]=f.at(t,0,d)
        assert.ok(vacant(network,a,b,.22,4.25,7.1),road.name)
      }
      count++
    }
  }
  assert.equal(count,junctions.nodes.reduce((sum,n)=>sum+(n.heads?.length??0),0))
  assert.ok(count>1600)
})

test('every county landmark has a dedicated builder and a named destination',()=>{
  assert.ok(landmarks.length>=48)
  assert.deepEqual(Object.keys(venues).sort(),landmarks.map(s=>s.kind).sort())
  assert.equal(new Set(Object.values(venues)).size,landmarks.length)
  for(const {name} of landmarks)assert.ok(county.places.some(p=>p.name===name),name)
})

test('landmark detail is local, keeps the same collision body and uses finite coordinates',()=>{
  const b={wheel:observationWheel({value:0}),halo(){},spill(){},caption(){}}
  for(const key of ['walk','city','metal','props','lights','relief','posters','signs'])b[key]=new Batch(key)
  b.frame=streets(b)
  const bodies=[]
  b.solid=(...args)=>bodies.push(args)
  for(const site of landmarks)distantLandmark(b,site)
  assert.equal(bodies.length,0)
  for(const key of ['walk','props','wheel','relief'])assert.equal(b[key].pos.length,0)
  for(const site of landmarks){
    const start=bodies.length
    landmark(b,site)
    assert.ok(bodies.length>start,site.name)
    // Include detached plinths, benches and stairs outside the main plot.
    for(const [x,z,w,d,h,yaw] of bodies.slice(start)){
      const r=Math.cos(yaw),s=-Math.sin(yaw)
      const nx=Math.ceil(w/1.5),nz=Math.ceil(d/1.5)
      for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
        const u=w*(i/nx-.5),v=d*(j/nz-.5)
        const clear=streetClear(county.network,x+r*u+s*v,z+s*u-r*v,0,0,h)
        assert.ok(clear,site.name+' overlaps the road at '+[x+r*u+s*v,z+s*u-r*v])
      }
    }
    const count=bodies.length
    entrance(b,site,true)
    assert.equal(bodies.length,count,site.name)
  }
  assert.ok(b.wheel.pos.length>0&&b.relief.pos.length>0)
  for(const batch of Object.values(b))if(batch instanceof Batch){
    assert.ok(batch.pos.every(Number.isFinite),batch.name)
    assert.ok(batch.coords.every(Number.isFinite),batch.name)
  }
  assert.ok(bodies.flat().every(Number.isFinite))
})

test('the station passages stay open for full-width cars and end at physical piers',()=>{
  for(const [kind,v,lane,column] of [['central',-8.1,.95,10],['elevated',9.68,2.1,14]]){
    const site=landmarks.find(s=>s.kind===kind)
    const store=new CityProps(county.heightNear)
    const b={max:true,halo(){},spill(){},caption(){},solid:(...args)=>store.addBox(...args)}
    for(const key of ['walk','city','metal','props','lights','signs'])b[key]=new Batch(key)
    b.frame=streets(b)
    landmark(b,site)
    // Vehicle forward is -Z. Test the full crossing parallel to the facade.
    const yaw=Math.atan2(-site.rx,-site.rz)
    const hit=(u,t)=>store.contact({
      x:site.x+site.rx*u+site.rz*(t-site.depth/2),z:site.z+site.rz*u-site.rx*(t-site.depth/2),
      spec:{width:2.3,length:5.2,height:1.8},bottomY:0,yaw
    })
    for(const side of [-1,1])for(let x=-site.width/2;x<=site.width/2;x+=.5)assert.ok(!hit(x,v+side*lane),kind)
    assert.ok(hit(column,kind==='central'?-11:2.5),kind)
  }
})

// A missing dimension before a colour literal can produce a finite, but
// kilometres long, wall. Check all three passes in each parcel's frame.
test('landmark meshes stay near the surveyed lot, roof and entrance walk',()=>{
  for(const max of [false,true])for(const site of landmarks){
    const b={max,halo(){},spill(){},caption(){},solid(){},wheel:observationWheel({value:0})}
    const keys=['walk','city','metal','props','lights','relief','posters','signs','boards','spray']
    if(max)keys.push('panes','ashlar','contact')
    for(const key of keys)b[key]=new Batch(key)
    b.frame=streets(b)
    distantLandmark(b,site)
    landmark(b,site)
    entrance(b,site,max)
    const {width,depth,height,rx,rz,x,z,approach,landing}=site
    for(const key of [...keys,'wheel']){
      const {pos}=b[key]
      for(let i=0;i<pos.length;i+=3){
        const X=pos[i]-x,Z=pos[i+2]-z,y=pos[i+1]
        const u=X*rx+Z*rz,v=X*rz-Z*rx+depth*.5
        if(!(Math.abs(u)<=width*.5+14&&v>=-Math.max(landing,approach)-14&&v<=depth+14&&y>=-8&&y<=height+14)){
          assert.fail(site.name+' '+key+' outside bounds at '+[u,y,v])
        }
      }
    }
  }
})

test('gatehouses, freight gantries and station canopies have driveable lanes, solid posts and stops',()=>{
  const passages=[
    ['prison',-110,46,8,5],['asylum',-65,-8,9.3,-35],['foundry',-14,11,10.82,2.24],
    ['dockWorks',-14,38,25,7],['station',-92,-5,7.4,-9.64]
  ]
  for(const [kind,start,end,post,v] of passages){
    const site=landmarks.find(s=>s.kind===kind),store=new CityProps(county.heightNear)
    const b={max:true,halo(){},spill(){},caption(){},solid:(...args)=>store.addBox(...args)}
    for(const key of ['walk','city','metal','props','lights','signs','posters'])b[key]=new Batch(key)
    b.frame=streets(b)
    landmark(b,site)
    const hit=(u,t)=>store.contact({
      x:site.x+site.rx*u+site.rz*(t-site.depth/2),z:site.z+site.rz*u-site.rx*(t-site.depth/2),
      spec:{width:2.3,length:5.2,height:1.8},bottomY:0,yaw:Math.atan2(-site.rz,site.rx)
    })
    for(const k of [-1,1]){
      for(let t=start;t<=end;t+=.25)assert.ok(!hit(k*2.28,t),kind+' blocked at '+t)
      assert.ok(hit(k*post,v),kind+' support')
      assert.ok(hit(k*2.28,end+3),kind+' stop')
    }
  }
})

test('Goodwin has two clear drop-off lanes, and cars fit beside the jet up to the hangar doors',()=>{
  for(const kind of ['airport','hangar']){
    const site=landmarks.find(s=>s.kind===kind),store=new CityProps(county.heightNear)
    const b={max:true,halo(){},spill(){},caption(){},solid:(...args)=>store.addBox(...args)}
    for(const key of ['walk','city','metal','props','lights','signs','posters'])b[key]=new Batch(key)
    b.frame=streets(b)
    landmark(b,site)
    const along=kind==='airport'
    const hit=(u,t)=>store.contact({
      x:site.x+site.rx*u+site.rz*(t-site.depth/2),z:site.z+site.rz*u-site.rx*(t-site.depth/2),
      spec:{width:2.3,length:5.2,height:1.8},bottomY:0,
      yaw:along?Math.atan2(-site.rx,-site.rz):Math.atan2(-site.rz,site.rx)
    })
    for(const k of [-1,1]){
      if(along){
        for(let u=-62;u<=62;u+=.25)assert.ok(!hit(u,-14.38+k*2.28),'arrivals lane')
        assert.ok(hit(k*9.8,-6.7),'terminal canopy post')
      }else{
        const u=-27.5+11*k
        for(let v=-5;v<=68;v+=.25)assert.ok(!hit(u,v),'hangar wing clearance at '+v)
        assert.ok(hit(u,71),'rear wall')
        assert.ok(hit(-27.5+k*5.67,29),'engine')
        assert.ok(hit(-27.5,20),'nose gear')
        assert.ok(hit(27.5,0),'freight door')
      }
    }
  }
})

test('all 42 wheel cabins carry a single axle and clear the platform and ticket house roofs',()=>{
  const site=landmarks.find(s=>s.kind==='wheel')
  const b={wheel:observationWheel({value:0}),solid(){},caption(){},spill(){},halo(){}}
  for(const name of ['metal','props','lights','city','walk','signs','posters'])b[name]=new Batch(name)
  b.frame=streets(b)
  landmark(b,site)
  const {uv,pos}=b.wheel,pivots=new Set()
  assert.equal(uv.length*3,pos.length*2)
  for(let i=0;i<uv.length;i+=8){
    const u=uv[i],y=uv[i+1]
    for(let j=i+2;j<i+8;j+=2)assert.ok(uv[j]===u&&uv[j+1]===y)
    if(u===0&&y===0)continue
    pivots.add(u+','+y)
    assert.ok(Math.abs(Math.hypot(u,y)-32)<1e-4)
    for(let j=i*1.5;j<i*1.5+12;j+=3){
      const dx=(pos[j]-site.x)*site.rx+(pos[j+2]-site.z)*site.rz-u
      const dy=pos[j+1]-y
      assert.ok(dy-32>2.06,'contact with loading deck')
      // Sweep the bottom arc past both eaves, including between initial positions.
      for(let k=-32;k<=32;k+=.5){
        const r=Math.abs(Math.abs(k+dx)-24.19)
        if(r>8.91)continue
        const roof=4.93+3.86*Math.min(1,(8.91-r)/7.24)
        assert.ok(dy-Math.sqrt(32**2-k*k)>roof,'contact with ticket roof')
      }
    }
  }
  assert.equal(pivots.size,42)
})

test('the yacht clubhouse has a passable lane from the entrance arch to the landing',()=>{
  const site=landmarks.find(s=>s.kind==='yacht'),store=new CityProps(county.heightNear)
  const b={max:true,halo(){},spill(){},caption(){},solid:(...args)=>store.addBox(...args)}
  for(const key of ['walk','city','metal','props','lights','signs','posters'])b[key]=new Batch(key)
  b.frame=streets(b)
  landmark(b,site)
  for(let v=-22;v<100;v+=.5)for(const u of [-2,2]){
    const x=site.x+site.rx*u+site.rz*(v-site.depth/2),z=site.z+site.rz*u-site.rx*(v-site.depth/2)
    assert.ok(!county.locate(x,z,0).water)
    assert.ok(!store.contact({x,z,spec:{width:2.4,length:5.3,height:2.2},bottomY:0,yaw:Math.atan2(-site.rz,site.rx)}))
  }
})

test('boats at both landings stay alongside the usable part of the pier',()=>{
  const docks=piers.filter(p=>p.berth)
  assert.equal(docks.length,2)
  for(const p of docks){
    const b={relief:new Batch('hulls'),lights:new Batch('lamps'),posters:new Batch('cabins')}
    b.frame=streets(b)
    mooring(b,p,true)
    const materials=[b.relief,b.lights]
    if(p.berth==='ferry')materials.push(b.posters)
    for(const {pos} of materials){
      assert.ok(pos.length>0)
      for(let i=0;i<pos.length;i+=3){
        const x=pos[i]-p.x,z=pos[i+2]-p.z
        const off=Math.abs(z*p.nx-x*p.nz),along=x*p.nx+z*p.nz
        assert.ok(off>=p.width*.5-.5&&off<23,p.name)
        assert.ok(along>0&&along<p.length,p.name)
        assert.ok(pos[i+1]>-5&&pos[i+1]<20,p.name)
      }
    }
  }
})

test('Cape Carmine keeps one bounded fog beam near the tower and a steady distant lantern',()=>{
  const site=landmarks.find(site=>site.kind==='beacon')
  const clock={value:0}
  assert.equal(lighthouseBeam(clock,{matches:true}),null)
  const beacon=lighthouseBeam(clock,{matches:false})
  const b={max:true,beacon,solid(){},caption(){},spill(){},halo(){}}
  for(const name of ['metal','props','lights','city','walk','posters'])b[name]=new Batch(name)
  b.frame=streets(b)
  distantLandmark(b,site)
  assert.equal(beacon.pos.length,0)
  assert.ok(b.lights.pos.length>0)
  landmark(b,site)
  assert.equal(beacon.pos.length,12)
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'}
  beacon.mat.onBeforeCompile(shader)
  assert.equal(shader.uniforms.towerTime,clock)
  const [x,y,z]=shader.uniforms.lensOrigin.value
  const mesh=beacon.finish(new Group())
  const bounds=new Box3().setFromObject(mesh)
  for(let i=0;i<120;i++){
    const a=i*Math.PI/60
    for(const k of [-1,1])assert.ok(bounds.containsPoint(new Vector3(x+147*Math.cos(a),y+k*10,z+147*Math.sin(a))))
  }
  assert.ok(mesh.geometry.attributes.uv)
  assert.equal(mesh.material.depthWrite,false)
})

function checkYard(kind){
  const site=landmarks.find(s=>s.kind===kind)
  const store=new CityProps(county.heightNear)
  const b={max:true,halo(){},spill(){},caption(){},solid:(...args)=>store.addBox(...args)}
  for(const key of ['walk','road','props','lights'])b[key]=new Batch(key)
  b.frame=streets(b)
  landmark(b,site)
  const hit=(u,v,into=false)=>store.contact({
    x:site.x+site.rx*u+site.rz*(v-site.depth/2),z:site.z+site.rz*u-site.rx*(v-site.depth/2),
    spec:{width:2.3,length:5.2,height:1.8},bottomY:0,
    yaw:into?Math.atan2(-site.rz,site.rx):Math.atan2(-site.rx,-site.rz)
  })
  return hit
}

test('Heights Borough Hall leaves a full-size vehicle a clear rear route past the guardhouse and planters',()=>{
  const hit=checkYard('borough')
  for(const u of [6.48,7,7.52])for(let v=17.5;v<79;v+=.25)assert.ok(!hit(u,v,true),'yard lane '+u+' '+v)
  for(const [u,v] of [[4.48,34],[.15,65],[-7.32,71],[7,12],[13.5,24],[13.5,60]]){
    assert.ok(hit(u,v,true),'wall or planter '+u+' '+v)
  }
})

test('Port Adams has two open forecourt lanes on either side of solid pumps and columns',()=>{
  const hit=checkYard('gasoline')
  for(const v of [5.9,13.22])for(let u=-16;u<=10;u+=.25)assert.ok(!hit(u,v),'pump lane '+u+' '+v)
  for(const u of [-13.66,-2.18])for(let v=-6;v<=13.5;v+=.25)assert.ok(!hit(u,v,true),'entrance '+u+' '+v)
  for(const u of [-9.65,-6.46,-11.25,-4.89])assert.ok(hit(u,8.75,true),'solid '+u)
  assert.ok(hit(-2.18,16,true))
})

test('tall landmarks keep their windows through the transition from the skyline to the street',()=>{
  const towers=landmarks.filter(tallLandmark)
  assert.equal(towers.length,6)
  assert.ok(skylineReach>2800&&skylineReach<3400)
  const model=(site,draw)=>{
    const b={fabric:true,halo(){},spill(){},caption(){},contacts:0,solid(){this.contacts++}}
    for(const key of ['walk','city','metal','lights','props','signs','posters'])b[key]=new Batch(key)
    b.frame=streets(b)
    draw(b,site)
    return b
  }
  let triangles=0
  for(const site of towers){
    const low=model(site,distantLandmark),high=model(site,landmark)
    assert.equal(low.contacts,0)
    assert.ok(high.contacts>0)
    for(const key of ['city','metal','lights']){
      assert.ok(low[key].pos.length&&low[key].pos.every(Number.isFinite),site.name)
      triangles+=low[key].pos.length/6
    }
    for(const key of ['walk','props','signs','posters'])assert.equal(low[key].pos.length,0)
    assert.ok(low.city.coords[0]>=128,site.name)
    assert.deepEqual(high.city.coords.slice(0,low.city.coords.length),low.city.coords,site.name)
  }
  assert.ok(triangles<5000,triangles)
})

test('Gotham State Tower keeps its mast and illuminated collars across the skyline transition',()=>{
  const site=landmarks.find(s=>s.kind==='state')
  const rings=draw=>{
    const b={halo(){},spill(){},caption(){},solid(){}}
    for(const key of ['walk','city','metal','props','lights'])b[key]=new Batch(key)
    b.frame=streets(b)
    draw(b,site)
    const elevations=new Set(),{pos}=b.lights
    for(let i=0;i<pos.length;i+=3){
      const y=pos[i+1]
      if(y<340)continue
      assert.ok(Math.hypot(pos[i]-site.x,pos[i+2]-site.z)<3)
      elevations.add(y)
    }
    assert.ok(elevations.size>10)
    assert.ok(Math.abs(Math.max(...elevations)-site.height)<.2)
    return elevations
  }
  assert.deepEqual(rings(landmark),rings(distantLandmark))
})

test('State Tower keeps the same illuminated observation windows as the camera pulls away',()=>{
  const site=landmarks.find(s=>s.kind==='state')
  function windows(draw){
    const b={max:true,halo(){},spill(){},caption(){},solid(){}}
    for(const key of ['walk','city','metal','props','lights','relief','posters','signs','panes','ashlar','contact'])b[key]=new Batch(key)
    b.frame=streets(b)
    draw(b,site,true)
    // Tall vertical panes, excluding the thin rings above and below them.
    const {pos,tints}=b.lights,panels=[]
    for(let i=0;i<pos.length;i+=12){
      if(pos[i+1]>303&&pos[i+7]<333&&pos[i+7]-pos[i+1]>4){
        panels.push([pos.slice(i,i+12),tints.slice(i/4,i/4+3)])
      }
    }
    return panels
  }
  const deck=windows(landmark)
  assert.equal(deck.length,24*3)
  assert.deepEqual(windows(distantLandmark),deck)
  assert.equal(windows(entrance).length,0)
})

test('Museum Row plates face both approaches and the lenses share their own visor phase',()=>{
  const b={ultra:true,fabric:true}
  for(const key of ['hardware','lights','metal'])b[key]=new Batch(key)
  b.frame=streets(b)
  countySigns(b,county,true)
  // The delivery fleet borrows the spare cells just after the last
  // highway sign. Keep them away from the three rows of landmark names.
  const {width,height}=b.boards.mat.map.image
  assert.deepEqual([width,height],[4096,1456])
  const cell=([x,y])=>Math.floor(16*x)+16*Math.floor(height/112*(1-y))
  const used=new Set()
  for(let i=0;i<b.boards.coords.length;i+=4)used.add(cell(b.boards.coords.slice(i,i+2)))
  assert.equal(b.fleetMarks.length,8)
  for(const uv of b.fleetMarks){
    assert.ok(uv.every(n=>n>0&&n<1))
    assert.ok(!used.has(cell(uv))&&cell(uv)<16*9)
    used.add(cell(uv))
  }
  const {bus,map,name,numbers,card}=b.stopArt
  const transit=[bus,map,name,card,...Object.values(numbers)]
  assert.ok(transit.every(uv=>uv.every(n=>n>0&&n<1)&&!used.has(cell(uv))&&cell(uv)<16*9))
  assert.equal(new Set(transit.map(cell)).size,3)
  const f=b.frame(11,-84,.6,.8),s='Old Gotham Road'
  const start=b.boards.pos.length
  b.streetName(f,12,4,s)
  const letters=b.boards.pos.slice(start)
  assert.equal(letters.length,2*(s.length+2)*12)
  const coords=b.boards.coords.slice(start/3)
  assert.deepEqual(coords.slice(0,coords.length/2),coords.slice(coords.length/2))
  for(let i=24;i<letters.length/2;i+=12){
    const j=i+letters.length/2
    const along=k=>.6*(letters[k+3]-letters[k])+.8*(letters[k+5]-letters[k+2])
    assert.ok(along(i)<0&&along(j)>0)
    assert.ok(Math.abs(along(i)+along(j))<1e-6)
  }

  const node=museum
  const nodes=county.junctions.nodes.filter(n=>n.signalised)
  const change=signals(b,{nodes}),id=node.firstRow
  assert.equal(b.signals.mat.defines.COUNTY_SIGNAL,1)
  const data=b.signals.mat.map.image.data
  signalMast(b,f,9,12,id)
  const count=[0,0,0,0,0,0]
  for(let i=0;i<b.signals.coords.length;i+=4){
    const [u,v,U,V]=b.signals.coords.slice(i,i+4)
    assert.equal(Math.floor(u),Math.floor(U))
    assert.equal(Math.floor(v),id)
    assert.equal(Math.floor(V),id)
    count[Math.floor(u)]++
  }
  assert.deepEqual(count.slice(0,3),[2,2,2])
  assert.ok(count.slice(3).every(n=>n>=20))
  for(const [t,k] of [[1,0],[10,1],[12,2]]){
    change(node.phaseCount*14-node.signalOffset+t)
    for(let i=0;i<3;i++){
      const p=id*12+4*i
      assert.equal(Math.max(...data.slice(p,p+3))===255,k===i)
    }
  }
  const simple={ultra:false,hardware:new Batch('steel')}
  signals(simple,{nodes})
  signalMast(simple,f,9,12,id)
  assert.equal(simple.signals.coords.length,24)
  assert.equal(simple.signals.mat.defines?.COUNTY_SIGNAL,undefined)
})

test('every landmark name fits its own stone, brass or transit panel without sampling the adjoining sign rows',()=>{
  const b={metal:new Batch('steel'),lights:new Batch('lights'),ultra:true}
  b.frame=streets(b)
  countySigns(b,county,true)
  const {width,height}=b.boards.mat.map.image,rows=new Set()
  assert.deepEqual([width,height],[4096,1456])
  const f=b.frame(0,0,1,0),sign=b.boards
  for(const site of landmarks){
    sign.pos.length=sign.coords.length=0
    b.caption(f,site,5,2,24)
    assert.equal(sign.pos.length,12*(site.name.length+2),site.name)
    const space=sign.coords.slice(0,4)
    const type=new Set()
    let edge=-12
    for(let i=0;i<sign.pos.length;i+=12){
      const [l,v,r,t]=sign.coords.slice(i/3,i/3+4)
      assert.ok(l>0&&r>l&&r<1&&t>v&&t<1,site.name)
      const row=Math.floor(height/112*v)
      type.add(row)
      rows.add(row)
      assert.equal(Math.floor(height/112*t),row)
      assert.equal(Math.round((t-v)*height),104)
      const char=site.name[i/12-1]
      if(char&&char!==' ')assert.notDeepEqual([l,v,r,t],space,site.name+' '+char)
      const x=sign.pos[i],u=sign.pos[i+3]
      assert.ok(Math.abs(x-edge)<1e-6&&u>x)
      assert.deepEqual(sign.pos.slice(i,i+12),[x,4,-2,u,4,-2,u,6,-2,x,6,-2])
      edge=u
    }
    assert.ok(Math.abs(edge-12)<1e-6,site.name)
    assert.equal(type.size,1,site.name)
  }
  assert.deepEqual([...rows].sort(),[1,2,3])
})
