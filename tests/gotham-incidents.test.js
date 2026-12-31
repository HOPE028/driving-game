import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {CityTour} from '../city-tour.js'
import {pullOver} from '../city-traffic.js'
import {Vehicle} from '../physics.js'
import {TimeTrial,stepSize} from '../session.js'
import {gothamDistricts} from '../city-starts.js'
import {countyStarts} from '../gotham-county.js'
import {gotham} from '../gotham-layout.js'
import {chasePoint,chaseRoute} from '../gotham-chase-route.js'
import {StreetIncidents} from '../gotham-incidents.js'
import {sirenBuffer,tankerBuffer} from '../gotham-audio.js'

const spec=CARS.find(c=>c.id==='r35')
const fleet=['estate-car','family-sedan','suv'].map(id=>({...spec,id,width:1.86,length:4.81}))
const starts=[...gothamDistricts,...countyStarts]
const fixed=()=>.43

test('waiting cross traffic holds the stop through the next AI update without drifting sideways',()=>{
  const driver={x:3,z:1,yaw:.7,pull:0,giveWay:0,yieldUntil:4.5}
  for(let n=0;n<36;n++)pullOver(driver,4+n*stepSize,stepSize)
  assert.equal(driver.yieldUntil,4.5)
  assert.equal(driver.x,3)
  assert.equal(driver.z,1)
  pullOver(driver,4.6,stepSize)
  assert.equal(driver.yieldUntil,0)
})

function world(id,mode='full',traffic='normal',models=fleet,random=fixed){
  const {layout,spawn}=starts.find(s=>s.id===id)
  const tour=new CityTour(models,null,{layout,spawn,traffic})
  tour.incidents=new StreetIncidents(layout,models,mode,traffic,random)
  const trial=new TimeTrial(new Vehicle(spec),{...layout,spawn,tour})
  return {tour,trial,events:tour.incidents,player:trial.car}
}

test('approaches, intersection turns and crossing pursuits stay on the road at both Times Squares',()=>{
  for(const {spawn,layout,id} of starts.filter(d=>d.id==='gotham'||d.id==='county-neon')){
    if(layout.county)void layout.junctions
    for(const style of ['approach','cross','pass','turn']){
      const route=chaseRoute(layout,spawn,style,fixed)
      assert.equal(route.style,style,id)
      let minSpeed=Infinity
      for(let s=0;s<route.length-65;s+=2){
        const p=chasePoint(route,s)
        assert.ok(Math.abs(Math.hypot(p.dx,p.dz)-1)<.025)
        const road=layout.locate(p.x,p.z,p.level)
        assert.ok(Math.abs(road.baseY-p.y)<.33)
        assert.equal(road.surface,'asphalt')
        assert.ok(!layout.wallContact({...p,yaw:Math.atan2(-p.dx,-p.dz),groundY:p.y,spec}))
        minSpeed=Math.min(minSpeed,p.limit)
      }
      if(style==='turn')assert.ok(minSpeed<12)
      assert.equal(chasePoint(route,route.length).limit,0)
    }
  }
})

test('divided roads respect their deck, ramps keep their direction, dead ends defer dispatch',()=>{
  for(const id of ['cross','narrows','trigate','knot','county-narrows']){
    const {spawn,layout}=starts.find(d=>d.id===id)
    const route=chaseRoute(layout,spawn,'approach',fixed)
    if(id==='county-narrows'){assert.equal(route,undefined);continue}
    assert.ok(route.deck)
    if(id==='knot')assert.equal(route.style,'pass')
    for(let s=0;s<route.length;s+=7){
      const p=chasePoint(route,s),road=layout.locate(p.x,p.z,p.level)
      assert.ok(Math.abs(road.baseY-p.y)<.48,id+' at '+s)
    }
  }
})

test('one chase adds three physical vehicles to each traffic system and leaves no pool entries on reset',()=>{
  for(const id of ['gotham','county-neon']){
    const {tour,trial,events,player}=world(id)
    const before=tour.traffic,base=before.cars.length
    for(const model of fleet)assert.equal(events.capacity(model),1)
    for(let i=0;i<2000&&!events.units.length;i++)trial.step({})
    const [suspect,lead,backup]=events.units
    assert.ok(lead&&backup,id)
    assert.ok(before.time>=7)
    assert.equal(before.cars.length,base+3)
    assert.equal(lead.response,'police')
    assert.equal(suspect.response,'suspect')
    const start=lead.s
    for(let i=0;i<120;i++)trial.step({})
    assert.ok(lead.s>start)
    assert.ok(lead.siren>0)
    assert.ok(Number.isFinite(backup.vx+backup.vz+backup.yawRate+backup.steering))
    assert.ok(new Set(before.cars.map(c=>c.index)).size===before.cars.length)
    assert.ok(before.cars.some(c=>c.yieldUntil>0))
    // Force a real contact by putting the player in the escape lane.
    Object.assign(player,{x:suspect.x,z:suspect.z,yaw:suspect.yaw,vx:0,vz:0})
    tour.step(stepSize,trial)
    assert.ok(before.loose.has(suspect))
    const s=suspect.s
    tour.step(stepSize,trial)
    assert.equal(suspect.s,s)
    trial.reset()
    assert.equal(before.cars.length,base)
    assert.ok(!before.loose.has(suspect))
    assert.equal(events.units.length+events.cues.length,0)
    assert.ok(!events.shot)
    assert.equal(tour.traffic.cars.length,base)
  }
})

test('the pursuit passes a stopped driver on the Knot ramp, then brakes if the passing lane is occupied',()=>{
  const {layout,spawn}=starts.find(s=>s.id==='knot')
  for(const block of [false,true]){
    const events=new StreetIncidents(layout,fleet,'full','normal',fixed)
    const sim={time:0,cars:[],loose:new Set()}
    const player={...spawn,spec,speed:0,groundY:layout.locate(spawn.x,spawn.z,spawn.level).baseY}
    events.reset(sim)
    events.dispatch(player)
    const route=events.route
    assert.equal(route.style,'pass')
    const point=chasePoint(route,route.focus)
    if(block)Object.assign(player,{x:point.x,z:point.z})
    let min=Infinity,passed=false
    for(let i=0;i<720;i++){
      sim.time+=1/60
      events.step(1/60,player)
      for(const car of events.units){
        min=Math.min(min,Math.hypot(car.x-player.x,car.z-player.z))
        if(car.s>route.focus+5)passed=true
      }
    }
    assert.equal(passed,!block)
    assert.ok(min>(block?5:2.15))
    if(block)assert.equal(events.units[0].speed,0)
  }
})

test('dispatch defers for a blocked junction on the same level, but ignores cars on a flyover',()=>{
  const {tour,events,player}=world('county-neon')
  const sim=tour.traffic
  sim.cars.length=0
  events.dispatch(player)
  const p=chasePoint(events.route,events.route.focus-36)
  events.reset(sim)
  const stopped={x:p.x,z:p.z,groundY:p.y,yaw:Math.atan2(-p.dx,-p.dz)+Math.PI/2,
    index:0,speed:0,spec,vx:0,vz:0}
  sim.cars.push(stopped)
  events.dispatch(player)
  assert.equal(events.units.length,0)
  assert.equal(sim.cars.length,1)
  stopped.groundY=p.y+6
  events.dispatch(player)
  assert.equal(events.units.length,3)
})

test('rush hour queues let the full convoy clear the cathedral and Central turns',()=>{
  const models=['family-sedan','estate-car','suv'].map((id,i)=>({
    ...spec,id,length:i===2?4.65:4.91,width:i===2?1.88:1.84,height:1.52
  }))
  for(const id of ['county-cathedral','county-central']){
    let seed=2
    const draw=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
    const {tour,events,trial}=world(id,'full','rush',models,draw)
    let held=false
    for(let i=0;i<720;i++){
      tour.step(.05,trial)
      if(tour.traffic.cars.some(c=>c.clearUntil>tour.traffic.time))held=true
    }
    assert.ok(held,id+' should have a driver caught in the junction')
    assert.equal(events.units.length,3)
    for(const car of events.units){
      assert.ok(!car.loose,id+' should hold cross traffic until the last cruiser passes')
      assert.ok(car.s>events.route.focus+220,id+' should release the queue')
    }
  }
})

test('a wreck is retained in view and only retired when stationary and out of sight',()=>{
  const {tour,events,player}=world('county-neon')
  const sim=tour.traffic
  sim.cars.length=0
  events.dispatch(player)
  assert.equal(events.units.length,3)
  for(const car of events.units){
    sim.dislodge(car)
    car.speed=0
  }
  sim.time=52
  events.units[1].seenAt=sim.time
  events.step(stepSize,player)
  sim.time+=4.8
  events.step(stepSize,player)
  assert.equal(events.units.length,3)
  sim.time+=.6
  events.step(stepSize,player)
  assert.equal(events.units.length+sim.cars.length+sim.loose.size,0)
  assert.ok(events.next>sim.time)
})

test('Off and empty traffic suppress pursuits, Chases retains sirens without gunfire or cries',()=>{
  for(const [mode,density] of [['off','rush'],['full','empty'],['chases','quiet'],['full','normal']]){
    const events=new StreetIncidents(gotham,fleet,mode,density,fixed)
    const sim={time:0,cars:[],loose:new Set()}
    const car={...gotham.spawn,spec,speed:0,groundY:0}
    events.reset(sim)
    let lit=false
    for(let n=0;n<960;n++){
      sim.time+=1/30
      events.step(1/30,car)
      if(events.units[1]?.siren>.5)lit=true
    }
    assert.equal(lit,mode!=='off'&&density!=='empty')
    const fire=events.cues.filter(c=>c.kind==='shot')
    if(mode==='full'&&density!=='empty'){
      assert.ok(fire.length>0&&fire.length<=3)
      assert.ok(fire.every(c=>Math.hypot(c.x-car.x,c.z-car.z)<64))
    }else assert.equal(fire.length,0)
    events.cry(car,1.45,'man-with-afro',.9)
    assert.equal(events.cues.some(c=>c.kind==='scream'),mode==='full')
  }
})

test('the tank tear decays and the separate venting loop closes without a click',()=>{
  const ctx={sampleRate:24000,createBuffer(_,n){
    const data=new Float32Array(n)
    return {getChannelData:()=>data}
  }}
  const tear=tankerBuffer(ctx,false).getChannelData(0)
  const fire=tankerBuffer(ctx,true).getChannelData(0)
  for(const clip of [tear,fire]){
    assert.ok(clip.every(n=>Math.abs(n)<.92))
    assert.ok(clip.some(n=>Math.abs(n)>.43))
    assert.equal(Math.abs(clip[0])+Math.abs(clip.at(-1)),0)
  }
  const energy=samples=>samples.reduce((sum,n)=>sum+n*n,0)
  assert.ok(energy(tear.slice(0,6000))>energy(tear.slice(-6000))*5)
  assert.ok(energy(fire.slice(-6000))>energy(fire.slice(0,6000))*.3)
})

test('patrol wail, yelp and air call have clean loop boundaries and bounded samples',()=>{
  const ctx={sampleRate:24000,createBuffer(_,n){
    const data=new Float32Array(n)
    return {getChannelData:()=>data}
  }}
  const lengths=new Set()
  for(const voice of ['wail','yelp','air']){
    const a=sirenBuffer(ctx,voice).getChannelData(0)
    assert.ok(a.every(n=>Math.abs(n)<.93))
    assert.ok(a.some(n=>Math.abs(n)>.39))
    assert.ok(Math.abs(a[0]-a.at(-1))<.15)
    if(voice==='air')assert.ok(a.subarray(a.length/2).every(n=>n===0))
    lengths.add(a.length)
  }
  assert.equal(lengths.size,3)
})
