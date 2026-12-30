import test from 'node:test'
import assert from 'node:assert/strict'
import {CrashRecovery} from '../crash-recovery.js'
import {county} from '../gotham-county.js'
import {districtPins} from '../city-menu.js'
import {portPlan,countyAnnotations} from '../gotham-atlas.js'
import {beaches,courtRadius,landAt,landmarks,metre,pierAt,piers,position,reserved,runways,sandStart,shallowsEnd,tide} from '../gotham-geography.js'
import {outerLane} from '../gotham-lanes.js'
import {distance,offset,nearest,bridgeSupport,vacant} from '../gotham-network.js'
import {sailingPose,shippingLanes} from '../gotham-shipping.js'
import {parcels} from '../gotham-lots.js'
import {planTrip} from '../city-guide.js'

const car={width:2.25,length:5}
const network=county.network
const asphalt=(p,level)=>county.locate(p.x,p.z,level)

test('the county plate keeps the three-mile scale, water channels and all map edges',()=>{
  assert.ok(Math.abs(distance(position(369,844),position(561,844))-3*1609.344)<1e-6)
  const land=(u,v)=>{
    const p=position(u,v)
    return landAt(p.x,p.z)?.name
  }
  assert.equal(land(98,231),'Somerset')
  assert.equal(land(190,305),undefined)
  assert.equal(land(319,229),'Uptown')
  assert.equal(land(283,343),'Arkham')
  assert.equal(land(332,470),undefined)
  assert.equal(land(373,598),'Downtown')
  assert.equal(land(261,730),'Tricorner')
  assert.equal(land(470,750),'Blackgate Isle')
  const [l,t,w,h]=county.chart
  assert.ok(w>600*metre&&h>925*metre)
  assert.ok(network.streets.length>=640)
  for(const r of network.lines){
    for(const p of r.line){
      assert.ok(p.x>l&&p.x<l+w&&p.z>t&&p.z<t+h,r.name)
      assert.ok(Number.isFinite(p.y+p.nx+p.nz+p.grade),r.name)
    }
  }
})

test('all through lanes and every slip stay on an uninterrupted, barrier-free deck',()=>{
  assert.equal(network.highways.length,7)
  const exits=new Set(network.ramps.map(r=>r.number).filter(Boolean))
  assert.equal(exits.size,144)
  const crossings=network.streets.filter(r=>r.kind==='bridge')
  for(const r of [...network.highways,...network.ramps,...crossings]){
    const widths=r.kind==='highway'?[10.6,6.4,2.4,-10.6,-6.4,-2.4]:r.level?[0]:[-2,2]
    for(const w of widths){
      let level=r.from?.road.level??r.level
      const gap=r.closed?7:0
      for(let i=gap;i<r.length-gap;i+=5){
        const p=r.sample(w<0?r.length-i:i)
        const shift=Math.abs(w)>9?Math.sign(w)*outerLane(r,p.s,Math.sign(w)):w
        const q=offset(p,shift),state=asphalt(q,level)
        level=state.index
        assert.equal(state.surface,'asphalt',r.name)
        assert.ok(!state.water&&Math.abs(state.baseY-p.y)<.48,r.name)
        assert.ok(!county.wallContact({...q,spec:car,yaw:Math.atan2(-p.nz,p.nx)}),r.name)
      }
    }
  }
  for(const ramp of network.ramps){
    const end=ramp.to
    assert.ok(distance(ramp.sample(ramp.length),end.p)<.01)
    const s=end.p.s+Math.sign(end.heading)*12
    const p=offset(end.road.sample(s),end.road.level?end.heading*10.6:0)
    assert.ok(Math.abs(asphalt(p,ramp.level).baseY-p.y)<.5,ramp.name)
  }
})

test('through lanes keep their pavement when crossing kerbs and motorway approaches',()=>{
  for(const road of network.streets){
    const lanes=road.width>7?[-6.1,-2.15,2.15,6.1]:[-2,2]
    for(const lane of lanes){
      let level=0
      for(let i=0;i<road.length;i+=6){
        const p=road.sample(lane<0?road.length-i:i)
        const state=asphalt(offset(p,lane),level)
        level=state.index
        assert.equal(state.surface,'asphalt',road.name)
        assert.ok(!state.water&&Math.abs(state.baseY-p.y)<.48,road.name)
      }
    }
  }
})

test('each signed exit belongs to the departing carriageway and has a clear shoulder',()=>{
  const exits=network.highways.flatMap(h=>h.exits)
  assert.equal(exits.length,network.ramps.filter(r=>r.number).length)
  const numbers=new Set()
  for(const ramp of exits){
    const {road,heading,p}=ramp.from
    const channel=road.open[heading>0?1:0]
    assert.ok(channel.some(([a,b])=>a<=p.s&&p.s<=b),ramp.name)
    assert.ok(heading>0?p.s>=52:road.length-p.s>=52)
    numbers.add(ramp.number)
  }
  assert.equal(numbers.size,exits.length)
})

test('every district has an exit and an entrance on each carriageway',()=>{
  const exits=new Map(),entries=new Map()
  for(const r of network.ramps){
    if(!r.to.road.level)exits.set(r.number,r)
    if(!r.from.road.level)entries.set(r.entry,r)
  }
  assert.equal(exits.size,84)
  assert.equal(entries.size,84)
  for(let id=1;id<=42;id++){
    const first=exits.get(id),other=exits.get(id+'B')
    assert.equal(first.name,other.name)
    assert.equal(first.from.road,other.from.road)
    assert.equal(first.from.heading,-other.from.heading)
    for(const off of [first,other]){
      const on=entries.get(off.number)
      assert.equal(on.to.road,off.from.road)
      assert.equal(on.to.heading,off.from.heading)
      assert.equal(on.from.road,off.to.road)
      assert.ok(distance(off.sample(0),off.from.p)<.01)
      assert.ok(distance(on.sample(on.length),on.to.p)<.01)
    }
  }
})

test('motorway junctions support both directions and Sullivan transfers stay above the streets',()=>{
  const links=network.ramps.filter(r=>r.from.road.level&&r.to.road.level)
  assert.equal(links.length,60)
  const move=r=>[r.from.road.key,r.from.heading,r.to.road.key,r.to.heading]
  const directions=new Set(links.map(r=>move(r).join('/')))
  for(const [a,b] of [['west','merchant'],['west','trigate'],['west','brown'],['aparo','brown']]){
    for(const s of [-1,1])for(const t of [-1,1]){
      assert.ok(directions.has([a,s,b,t].join('/')))
      assert.ok(directions.has([b,s,a,t].join('/')))
    }
  }
  const sullivan=links.filter(r=>r.number>=66&&r.number<=69)
  assert.deepEqual(sullivan.map(move),[
    ['brown',1,'eastern',-1],['eastern',1,'brown',-1],
    ['eastern',-1,'brown',1],['brown',-1,'eastern',1]
  ])
  for(const r of sullivan){
    assert.ok(r.line.every(q=>q.y>=8))
    const {from,to}=r
    const p=from.road.sample(from.p.s-68*from.heading)
    const driver={...offset(p,10.6*from.heading),yaw:Math.atan2(-p.nz*from.heading,p.nx*from.heading),groundY:p.y}
    const finish=offset(to.road.sample(to.p.s+88*to.heading),10.6*to.heading)
    const trip=planTrip(finish,to.road.name,county)
    assert.equal(trip.route(driver).cue.action,'Exit '+r.number)
  }
})

test('fork aprons carry both approaches continuously up to the matching parapets',()=>{
  let count=0
  for(const ramp of network.ramps)for(const fork of ramp.forks){
    count++
    const {main,flare,wedge,tip,rails}=fork
    const label='Ramp '+ramp.level+' at '+main.name
    for(const strip of [flare,wedge]){
      assert.ok(strip.length>1,label)
      for(let i=1;i<strip.length;i++){
        const l=strip[i-1],r=strip[i]
        for(const t of [.04,.5,.96]){
          const mid=k=>((l.a[k]+r.a[k])*(1-t)+(l.b[k]+r.b[k])*t)/2
          const p={x:mid('x'),z:mid('z')}
          for(const level of [main.level,ramp.level]){
            const hit=asphalt(p,level)
            assert.ok(hit.surface==='asphalt'&&!hit.water&&Math.abs(hit.baseY-mid('y'))<.32,label)
          }
        }
      }
    }
    if(!rails.length){
      assert.ok(tip.a.y<.48&&landAt(tip.a.x,tip.a.z),label)
      continue
    }
    const nose=rails.find(w=>w.type==='nose')
    assert.ok(county.wallContact({...nose,spec:car}),label)
    for(const [p,road] of [[flare[0].a,main],[flare.at(-1).b,ramp],[tip.a,main],[tip.b,ramp]]){
      const near=network.segments.at(p.x,p.z).filter(s=>s.road===road)
      assert.ok(near.some(seg=>county.pavement.barriers(seg).some(w=>
        Math.min(distance(w.a,p),distance(w.b,p))<.22)),label)
    }
  }
  assert.equal(count,288)
})

test('a repair with no usable trail returns to the same deck, facing the same way',()=>{
  for(const road of [...network.highways,...network.ramps]){
    const p=road.sample(road.length*.5)
    for(const side of road.laneOffsets??[-6.4,6.4]){
      const dir=side<0&&road.kind!=='ramp'?-1:1
      const yaw=Math.atan2(-p.nz*dir,p.nx*dir)
      const spec={width:2.16,length:5.65,height:2}
      const vehicle={...offset(p,side),yaw,spec,reset(x,z,yaw){Object.assign(this,{x,z,yaw})}}
      const trial={track:county,car:vehicle,touring:true,sampleTires(){},road:asphalt(vehicle,road.level)}
      const result=new CrashRecovery(trial)
      // The only trail sample is the current position, too close to rewind to.
      assert.ok(result.recover(trial),road.name)
      assert.equal(trial.road.index,road.level,road.name)
      assert.equal(trial.road.surface,'asphalt',road.name)
      assert.ok(Math.abs(vehicle.groundY-p.y)<4.5,road.name)
      assert.ok(Math.cos(vehicle.yaw-yaw)>.88,road.name)
      assert.ok(distance(vehicle,p)<32,road.name)
      assert.ok(!county.wallContact(vehicle),road.name)
    }
  }
})

test('bridge termini have a matching collision barrier and a clear turning bay',()=>{
  const ends=county.pavement.barricades
  assert.equal(ends.length,7)
  for(const {p,sign,road} of ends){
    const angle=Math.atan2(-p.nz,p.nx)
    assert.ok(county.wallContact({...p,yaw:angle,spec:car}),road.name)
    const bay=road.sample(p.s-sign*34)
    assert.ok(!county.wallContact({...bay,yaw:angle+Math.PI/2,spec:car}),road.name)
    assert.ok(!county.wallContact({...p,y:p.y-6,yaw:angle,spec:car}),road.name)
  }
})

test('ferries and freighters make continuous laps clear of decks, footings and the shallows',()=>{
  const types=new Set()
  for(const lane of shippingLanes){
    types.add(lane.cargo)
    const period=lane.length/lane.speed
    const start=sailingPose(lane,0),end=sailingPose(lane,period)
    assert.ok(distance(start,end)<.001)
    const r=lane.cargo?48:24
    for(let i=0;i<128;i++){
      const t=i*period/128,p=sailingPose(lane,t)
      assert.ok(Math.abs(distance(p,sailingPose(lane,t+.05))/.05-lane.speed)<.001)
      assert.ok(!landAt(p.x,p.z)&&!pierAt(p.x,p.z))
      assert.ok(vacant(network,p.x,p.z,r,tide,lane.cargo?26:12.4))
      for(const seg of network.segments.around(p.x,p.z,r+24)){
        if(!seg.water&&!seg.road.level)continue
        const support=bridgeSupport(network,seg)
        if(support)assert.ok(distance(support,p)>r+5)
      }
      for(const {point,length} of beaches){
        if(distance(p,point(length/2,0))>450)continue
        for(let s=0;s<=length;s+=12)assert.ok(distance(p,point(s,shallowsEnd))>r*.6)
      }
    }
  }
  assert.equal(types.size,2)
})

test('each beach has a drivable access road, a reversible splash zone and a deep edge',()=>{
  assert.equal(beaches.length,6)
  for(const beach of beaches){
    const slip=network.streets.find(r=>r.beach===beach)
    const toSand=slip.sample(slip.length)
    assert.ok(distance(toSand,beach.point(beach.length/2,-17))<.01)
    for(let s=1;s<slip.length;s+=2){
      const p=slip.sample(s)
      assert.equal(asphalt(p,0).surface,'asphalt',slip.name)
      assert.ok(landAt(p.x,p.z),slip.name)
    }
    for(const along of [.08,.5,.92]){
      const edge=d=>asphalt(beach.point(beach.length*along,d),0)
      const sand=edge(sandStart-1),splash=edge(sandStart+2)
      assert.equal(sand.surface,'gravel',beach.name)
      assert.ok(!sand.water&&!sand.shallow&&sand.baseY>tide)
      assert.ok(splash.shallow&&!splash.water&&splash.baseY<tide)
      assert.ok(splash.grip<sand.grip)
      assert.ok(splash.deepIn>=7&&splash.deepIn<=9)
      assert.ok(!edge(shallowsEnd-.1).water)
      assert.ok(!edge(sandStart-5).shallow)
      assert.ok(edge(shallowsEnd+.1).water)
    }
  }
})

test('every start connects to the county destinations on the correct deck',()=>{
  for(const spot of [...county.starts,...county.places]){
    const plan=planTrip(spot.spawn,spot.name,county)
    for(const start of county.starts){
      if(spot===start)continue
      const route=plan.route({...start.spawn,groundY:start.spawn.y})
      assert.ok(route.length>0&&route.legs.length<1000,spot.name)
      assert.ok(distance(route.points.at(-1),route.target)<5,spot.name)
    }
  }
})

test('parcel ownership is stable when crossing a streaming boundary in the city core',()=>{
  const {x,z}=position(372,608)
  const id=lot=>[lot.seed,lot.x,lot.z,lot.height].join(',')
  const whole=parcels(network,x,z,480).map(id).sort()
  assert.ok(whole.length>40)
  const parts=[]
  for(const u of [-120,120])for(const v of [-120,120]){
    for(const lot of parcels(network,x+u,z+v,240)){
      assert.ok(landAt(lot.x,lot.z)&&asphalt(lot,0).surface!=='asphalt')
      parts.push(id(lot))
    }
  }
  assert.deepEqual(parts.sort(),whole)
})

test('quays keep both sidewalks ashore with water on the right and frequent city connections',()=>{
  const drives=network.streets.filter(road=>road.quay)
  assert.deepEqual(drives.map(r=>r.name),['West River Drive','Harbor Esplanade','Ocean Avenue','Tricorner Quay'])
  const junctions=county.junctions
  for(const road of drives){
    assert.ok(junctions.nodes.some(n=>n.arms.length>1&&n.arms.some(a=>a.road===road)))
    for(let s=0;s<road.length;s+=3){
      const p=road.sample(s)
      for(const d of [-road.width-4.1,road.width+4.1]){
        const q=offset(p,d)
        assert.ok(landAt(q.x,q.z),road.name)
      }
      const next=road.sample(s+2)
      assert.ok(Math.abs(p.nx*next.nz-p.nz*next.nx)<.08,road.name)
      let wet=false
      for(let d=12;d<130;d+=4){
        const q=offset(p,d)
        if(!landAt(q.x,q.z)){wet=true;break}
      }
      assert.ok(wet,road.name+' at '+s)
    }
    for(let i=1;i<road.cuts.length;i++){
      assert.ok(road.cuts[i].s-road.cuts[i-1].s<1300,road.name)
    }
  }
})

test('Tricorner freight roads reach every pier, the beach and the bridge on the street network',()=>{
  const {road,spawn}=county.starts.find(s=>s.id==='quay')
  const wharves=piers.filter(p=>p.name==='Tricorner Yards')
  assert.equal(wharves.length,24)
  for(const p of wharves)assert.ok(nearest(road,p).error<33)
  const cargo=network.streets.find(s=>s.name==='Cargo Avenue').sample(883)
  const bridge=network.streets.find(s=>s.name==='Tricorner Bridge')
  const end=bridge.sample(bridge.length*.57)
  const nodes=county.junctions.nodes
  const slip=nodes.filter(n=>n.arms.some(a=>a.road===road)&&n.arms.some(a=>a.road.beach))
  assert.equal(slip.length,1)
  assert.equal(slip[0].legs,4)
  assert.ok(slip[0].arms.some(a=>a.road.name==='Foundry Way'))
  assert.ok(road.cuts.every((c,i)=>!i||c.s>road.cuts[i-1].s+1))
  for(const [from,to] of [[cargo,spawn],[spawn,cargo],[end,spawn],[spawn,end],[cargo,end],[end,cargo]]){
    const path=planTrip(to,'Freight',county).route(from)
    assert.ok(path.length>350&&path.length<5100)
    assert.ok(path.legs.some(l=>l.name==='Cargo Avenue'||l.name==='Foundry Way'))
    assert.ok(distance(path.points.at(-1),to)<7)
  }
  const drive=county.drives.find(d=>d.name==='Freight by night')
  assert.equal(drive.stops.at(-1).spawn,spawn)
})

test('West River guidance keeps the right lane and passes under Brown Bridge to reach the beach',()=>{
  const trip=county.drives.find(d=>d.name==='West River to the beach')
  let total=0
  for(let i=1;i<trip.stops.length;i++){
    const a=trip.stops[i-1],b=trip.stops[i]
    const route=planTrip(b.spawn,b.name,county).route(a.spawn)
    assert.ok(route.legs.every(l=>l.name==='West River Drive'||l.name==='West Beach'))
    assert.ok(distance(route.points[0],a.spawn)<.8)
    total+=route.length
  }
  assert.ok(total>7000&&total<7300)
})

test('dock decks stay connected to their bank and end in open water',()=>{
  assert.ok(piers.length>=90)
  for(const pier of piers){
    const {x,z,nx,nz,length,width}=pier
    const station=(d,w=0)=>({x:x+nx*d-nz*w,z:z+nz*d+nx*w})
    assert.ok(!asphalt(station(-2),0).water,pier.name)
    for(const w of [-width*.45,0,width*.45]){
      for(let d=1;d<length;d+=2){
        const p=station(d,w)
        assert.equal(pierAt(p.x,p.z),pier)
        assert.ok(!asphalt(p,0).water,pier.name)
      }
    }
    const offshore=asphalt(station(length+2),0)
    assert.ok(offshore.water&&offshore.tide===tide,pier.name)
    assert.ok(offshore.offshoreX*nx+offshore.offshoreZ*nz>.7,pier.name)
  }
})

test('shared grid boundaries have one road owner and only crossings run offshore',()=>{
  for(const road of network.streets){
    for(let i=1;i<road.line.length;i++){
      const a=road.line[i-1],b=road.line[i],dx=b.x-a.x,dz=b.z-a.z,ds=b.s-a.s
      const x=(a.x+b.x)/2,z=(a.z+b.z)/2
      if(road.kind!=='bridge')assert.ok(landAt(x,z),road.name)
      for(const other of network.segments.at(x,z)){
        if(other.road.level||other.road.id>=road.id)continue
        if(Math.abs(dx*other.dz-dz*other.dx)>.00001)continue
        const u=other.a.x-a.x,v=other.a.z-a.z
        if(Math.abs(u*dz-v*dx)>.01*ds)continue
        const lo=(u*dx+v*dz)/ds,hi=lo+(other.dx*dx+other.dz*dz)/ds
        const overlap=Math.min(ds,Math.max(lo,hi))-Math.max(0,Math.min(lo,hi))
        assert.ok(overlap<.01,road.name+' duplicates '+other.road.name)
      }
    }
  }
})

test('landmark approaches stay clear and directions finish on the street below any flyover',()=>{
  const names=new Set()
  for(const site of landmarks){
    const {x,z,name,width,depth,rx,rz,approach}=site
    assert.ok(!names.has(name),name)
    names.add(name)
    const destination=county.places.find(place=>place.name===name)
    const road=asphalt(destination.spawn,0)
    assert.equal(road.baseY,0,name)
    assert.equal(road.surface,'asphalt',name)
    assert.ok(distance(site,destination.spawn)<185,name)
    if(name==='Port Adams Station')assert.equal(road.name,'East Broadway')
    for(const p of site.points)assert.ok(landAt(p.x,p.z)&&reserved(p.x,p.z,0),name)
    for(let v=-depth/2-approach;v<=depth/2;v+=2){
      const w=v< -depth/2?8:width/2
      for(let u=-w;u<=w;u+=2){
        const X=x+rx*u+rz*v,Z=z+rz*u-rx*v
        assert.ok(reserved(X,Z,0)&&landAt(X,Z),name)
        assert.ok(asphalt({x:X,z:Z},0).surface!=='asphalt',name)
      }
    }
  }
  for(const drive of county.drives)assert.ok(drive.stops.every(Boolean),drive.name)
})

test('the marked runways are open asphalt with no building lots',()=>{
  for(const strip of runways){
    for(let d=-strip.depth/2+1;d<strip.depth/2;d+=4)for(const u of [-15,0,15]){
      const x=strip.x+strip.rx*u+strip.rz*d,z=strip.z+strip.rz*u-strip.rx*d
      assert.ok(reserved(x,z,0),strip.name)
      const road=county.locate(x,z,0)
      assert.ok(!road.water&&road.grip>=.9,strip.name)
    }
  }
})

test('the overview fits its labels and reveals routable exit numbers at street scale',()=>{
  const [left,top,width,height]=county.chart
  const names=new Set([...county.starts,...county.places].map(p=>p.name))
  function labels(box,pixels){
    const [x,z,w,h]=box
    const items=countyAnnotations(county,box,pixels)
    for(const [i,t] of items.entries()){
      assert.ok(t.x-t.a>=x&&t.x+t.a<=x+w&&t.z-t.b>=z&&t.z+t.b<=z+h,t.name)
      for(let j=0;j<i;j++){
        const other=items[j]
        assert.ok(Math.abs(other.x-t.x)>=other.a+t.a||Math.abs(other.z-t.z)>=other.b+t.b,t.name)
      }
      if(t.type==='place'||t.type==='district'&&!t.name.startsWith('GOTHAM '))assert.ok(names.has(t.name),t.name)
    }
    return items
  }
  for(const pixels of [380,680,990]){
    const full=labels(county.chart,pixels)
    assert.ok(full.some(t=>t.name==='Robinson Park'))
    assert.ok(full.every(t=>t.type==='district'))
  }
  const w=width/12,h=height/12
  for(const r of network.ramps){
    if(!r.number)continue
    const p=r.sample(r.length*.5)
    const box=[Math.max(left,Math.min(left+width-w,p.x-w/2)),Math.max(top,Math.min(top+height-h,p.z-h/2)),w,h]
    const badge=labels(box,680).find(t=>t.type==='exit'&&t.name===String(r.number))
    assert.ok(badge,r.name)
    const trip=planTrip(p,'Exit '+r.number,county)
    assert.ok(distance(trip.target,p)<1,r.name)
    const route=trip.route(county.spawn)
    assert.ok(distance(route.points.at(-1),trip.target)<1,r.name)
    // A slightly shorter surface street must not send the player off
    // one interchange early and back onto the same highway.
    const {road,heading,p:fork}=r.from
    function driver(s){
      const q=road.sample(s),lane=offset(q,heading*6.4)
      return {...lane,yaw:Math.atan2(-q.nz*heading,q.nx*heading),
        groundY:q.y,suspension:{road:asphalt(lane,road.level)}}
    }
    const start=heading>0?90:road.length-90
    const direct=trip.route(driver(start))
    assert.equal(direct.cue.action,'Exit '+r.number)
    assert.ok(Math.abs(direct.cue.metres-Math.abs(fork.s-start))<140)
    const missed=trip.route(driver(fork.s+heading*80))
    assert.notEqual(missed.cue.action,'Exit '+r.number)
    assert.ok(distance(missed.points.at(-1),p)<1,r.name)
  }
})

test('both corner returns and the full width of each landmark walk stop before traffic lanes',()=>{
  for(const site of landmarks){
    const {x,z,rx,rz,depth,approach}=site
    const steps=Math.ceil(approach+1.5)
    for(let i=0;i<=steps;i++){
      const v=(approach+1.5)*i/steps,w=courtRadius(site,v)
      const half=Math.ceil(w)
      for(let j=-half;j<=half;j++){
        const u=w*j/half,a=x+rx*u-rz*(v+depth/2),c=z+rz*u+rx*(v+depth/2)
        assert.ok(reserved(a,c,.05),site.name+' unreserved approach at '+[u,v])
        const surface=county.locate(a,c,0)
        assert.ok(!surface.water&&(surface.surface!=='asphalt'||surface.baseY>1),
          site.name+' over '+surface.name+' at '+[u,v])
      }
    }
  }
})

test('driveways meet their entrance walks and face inwards at the end of the road',()=>{
  for(const site of landmarks.filter(s=>s.landing)){
    const {x,z,rx,rz,depth,approach,landing,name}=site
    const {spawn}=county.places.find(p=>p.name===name)
    const heading=(spawn.x-x)*Math.sin(spawn.yaw)+(spawn.z-z)*Math.cos(spawn.yaw)
    assert.ok(heading>0,name+' drop-off points outwards')
    for(let v=approach;v<landing;v+=.35)for(const u of [-3,0,3]){
      const a=x+u*rx-rz*(v+depth/2),c=z+u*rz+rx*(v+depth/2)
      assert.ok(reserved(a,c,.01),name)
      const {surface}=county.locate(a,c,0)
      assert.ok(['asphalt','paving','kerb'].includes(surface),name+' gap at '+v)
    }
  }
  const {spawn}=county.starts.find(stop=>stop.id==='county-narrows')
  const site=landmarks.find(s=>s.kind==='asylum')
  assert.ok((spawn.z-site.z)*Math.cos(spawn.yaw)>0)
})

test('the county picker keeps every start selectable on the same map',()=>{
  const [x,z,w,h]=county.chart,space=w*.082
  const places=districtPins(county.starts,space)
  for(const [i,p] of places.entries()){
    const spot=county.starts[i]
    assert.ok(distance(p,spot.spawn)<space,spot.name)
    assert.ok(p.x>x+space/2&&p.x<x+w-space/2&&p.z>z+space/2&&p.z<z+h-space/2,spot.name)
    for(const other of places.slice(0,i))assert.ok(distance(p,other)>=space,spot.name)
  }
})

test('the two dock charts and route picker agree at each numbered freight entrance',()=>{
  const [[drives],[rails],[hulls],[decks]]=portPlan(county)
  assert.equal(hulls.length,7)
  assert.equal(hulls.length,decks.length)
  assert.ok(rails.length>=3)
  const open=network.docks.byPier
  for(const [i,[pier,{road,s}]] of [...open].entries()){
    const pts=drives[i]
    const mid=(a,b)=>({x:(a.x+b.x)/2,z:(a.z+b.z)/2})
    assert.ok(distance(mid(pts[0],pts[1]),road.sample(s))<1.5)
    assert.ok(distance(mid(pts[2],pts[3]),pier)<1.1)
  }
  const stops=county.places.filter(p=>p.freight)
  assert.equal(stops.length,14)
  for(const {id,name,spawn,mark} of stops){
    const [key,n]=id.split('-')
    const pier=key==='pier'
    const dock=pier?open.get(piers[n-1]):null
    const road=pier?dock.road.name:n==='7'?'Gate 7 Rd':'Tricorner Yards'
    const target=network.streets.find(r=>r.name===road)
    const p=nearest(target,spawn)
    assert.ok(p.error<2.25,name)
    if(pier)assert.ok(Math.abs(p.s-dock.s)<1,name)
    else assert.ok(distance(p,mark)<15,name)
    const w=county.chart[2]/26,h=county.chart[3]/26
    const labels=countyAnnotations(county,[mark.x-w/2,mark.z-h/2,w,h],860)
    assert.ok(labels.some(l=>l.name===name&&l.link===mark),name)
  }
})
