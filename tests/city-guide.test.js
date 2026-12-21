import test from 'node:test'
import assert from 'node:assert/strict'
import {planTrip} from '../city-guide.js'
import {city} from '../city-layout.js'
import {districts,districtFor,gothamDistricts,gothamLandmarks} from '../city-starts.js'
import {gotham} from '../gotham-layout.js'

const point=id=>districtFor(id).spawn
const length=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)
const bearing=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z)

test('all Hikari districts route to each other on asphalt, including the centre of the open drift pier',()=>{
  for(const target of districts){
    const plan=planTrip(target.spawn,target.name)
    for(const start of districts){
      const path=plan.route(start.spawn),line=path.points
      const label=start.id+' to '+target.id
      assert.equal(path.arrived,start===target,label)
      assert.equal(path.target.name,target.name)
      assert.ok(length(line.at(-1),target.spawn)<4.3,label)
      let metres=0
      for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i],d=length(a,b)
        for(let j=0;j<d;j+=5){
          const x=a.x+(b.x-a.x)*j/d,z=a.z+(b.z-a.z)*j/d
          const road=city.locate(x,z)
          assert.equal(road.surface,'asphalt',label)
          assert.ok(Math.abs(road.lateral)<=road.halfWidth+.01,label)
          if(z< -1419&&x>278&&x<1244)assert.ok(Math.abs(z+1420)>1.5,label)
        }
        metres+=d
      }
      assert.ok(Math.abs(metres-path.length)<.01,label)
    }
  }
})

test('the street guide follows the travel lane on both grids and diagonal Broadway',()=>{
  for(const layout of [city,gotham]){
    const roads=[layout.roads.find(r=>r.a.x===r.b.x),layout.roads.find(r=>r.a.z===r.b.z)]
    if(layout===gotham)roads.push(...layout.roads.filter(r=>r.diagonal).slice(1,-1),layout.river.bridges[0])
    for(const road of roads)for(const [a,b] of [[road.a,road.b],[road.b,road.a]]){
      const d=length(a,b),dx=(b.x-a.x)/d,dz=(b.z-a.z)/d
      const lane=layout.rightHand?2:-2
      const at=t=>({x:a.x+dx*d*t-dz*lane,z:a.z+dz*d*t+dx*lane})
      const car={...at(.25),yaw:bearing(a,b)}
      const route=planTrip(at(.75),null,layout).route(car)
      assert.ok(length(route.points[0],car)<.01)
      assert.ok(length(route.points.at(-1),at(.75))<.01)
      assert.ok(Math.abs(route.length-d/2)<.01)
    }
  }
})

test('the northbound lane stays clear of oncoming traffic from Times Square onto the expressway',()=>{
  const path=planTrip(point('narrows'),'Bridge',gotham).route(gotham.spawn).points
  let passed=false
  for(const p of path){
    assert.ok(Math.abs(p.x-2)<.01)
    if(p.z<gotham.highway.a.z-30){passed=true;break}
  }
  assert.ok(passed)
})

test('the Gotham guide connects every launch to the grid, Broadway and both sides of the divided highway',()=>{
  for(const target of [...gothamDistricts,...gothamLandmarks]){
    const plan=planTrip(target.spawn,target.name,gotham)
    for(const start of gothamDistricts){
      const {points,length:metres,target:pin}=plan.route(start.spawn)
      const label=start.name+' to '+target.name
      assert.equal(pin.name,target.name,label)
      assert.ok(length(points.at(-1),target.spawn)<4.3,label)
      let total=0,level=start.spawn.level
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],d=length(a,b)
        for(let j=0;j<d;j+=4){
          const x=a.x+(b.x-a.x)*j/d,z=a.z+(b.z-a.z)*j/d
          const road=gotham.locate(x,z,level)
          level=road.index
          assert.equal(road.surface,'asphalt',label)
          if(road.divided){
            // Look to the right of the direction of travel, even on bends.
            const right=(b.z-a.z)*road.nx-(b.x-a.x)*road.nz
            assert.ok(right*road.lateral<0&&Math.abs(road.lateral)>1.8,label)
          }
        }
        total+=d
      }
      assert.ok(Math.abs(total-metres)<.01,label)
    }
  }
  const court=gothamLandmarks.find(place=>place.name==='Courthouse clock')
  const plan=planTrip(court.spawn,court.name,gotham)
  const {cue}=plan.route(gotham.spawn)
  assert.equal(cue.action,'Right')
  assert.equal(cue.street,'52nd St')
  assert.equal(plan.route({x:2,z:-40,yaw:0}).cue.street,'53rd St')
  assert.equal(planTrip(point('pier')).route(city.spawn).cue.street,'Chuo-dori')
})

test('the downtown guide names the real cross street and replans after a missed turn',()=>{
  const plan=planTrip(point('pier'))
  assert.deepEqual(plan.route(city.spawn).cue,{action:'Right',street:'Chuo-dori',metres:84})
  const missed=plan.route({x:-2,z:-106,yaw:0})
  assert.ok(missed.cue.metres>=121)
  assert.notEqual(missed.cue.street,'Chuo-dori')
  const onStreet=plan.route({x:32,z:-86,yaw:-Math.PI/2})
  assert.equal(onStreet.cue.action,'Exit 3')
  assert.equal(onStreet.cue.street,'Harbour Road')
  assert.ok(onStreet.length<missed.length)
})

test('Kōyō exits follow clockwise circulation and remain consistent while passing the pagoda',()=>{
  for(const [id,exit] of [['maple',1],['bay',2],['coast',3]]){
    const plan=planTrip(point(id)),path=plan.route(city.spawn)
    assert.equal(path.cue.action,'Exit '+exit)
    assert.equal(path.cue.street,districtFor(id).name)
    let driven=0
    for(let j=1;j<path.points.length;j++){
      const a=path.points[j-1],b=path.points[j]
      driven+=length(a,b)
      if(Math.hypot(b.x,b.z+900)>55)continue
      const next=plan.route({...b,yaw:bearing(a,b)})
      assert.ok(Math.abs(path.length-driven-next.length)<.3)
      assert.equal(next.cue.street,districtFor(id).name)
    }
  }
})

test('the bridge median never gets a U-turn or a diagonal instruction across the wall',()=>{
  const car={x:570,z:-1422,yaw:-Math.PI/2}
  const same=planTrip({x:893,z:-1418}).route(car)
  assert.ok(Math.abs(same.length-323)<.1)
  assert.equal(same.cue.action,'Ahead')
  assert.ok(same.points.every(p=>p.z< -1421))
  const back=planTrip({x:535,z:-1422}).route(car)
  assert.ok(back.length>1000)
  assert.ok(back.legs.some(leg=>leg.name==='Minato Circle'))
  assert.ok(back.points[1].x>car.x)
})

test('the Inari Mill guide stays on the left of oncoming traffic all the way through the yield line',()=>{
  const route=planTrip(point('hoshino')).route(point('nishi'))
  const mouth=route.points.filter(p=>p.x< -1197&&p.x> -1244&&Math.abs(p.z-805)<7)
  assert.ok(mouth.length>4)
  for(const p of mouth)assert.ok(p.z<803.1)
  assert.ok(route.legs.some(l=>l.name==='Inari Mill'&&l.exit===2))
})

test('free map pins snap to a road and neither plan nor progress changes the driver or road graph',()=>{
  const pin={x:-64,z:-49}
  const car={...city.spawn}
  const roads=JSON.stringify(city.roads)
  const plan=planTrip(pin)
  const path=plan.route(car)
  assert.equal(city.locate(path.target.x,path.target.z).surface,'asphalt')
  assert.notEqual(path.target.z,pin.z)
  assert.deepEqual(car,city.spawn)
  assert.equal(JSON.stringify(city.roads),roads)
})
