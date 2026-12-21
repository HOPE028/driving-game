import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {city} from '../city-layout.js'
import {circles,coastLoop,decks,exits,routeContact,routeHeight,routeName,routeSurface,routes,trafficTurn,valleyLoop} from '../city-routes.js'

const spec=CARS.find(c=>c.id==='raptor')
const near=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon, a+' differs from '+b)

test('all four exits connect to open roundabout mouths and stay flat at the zebra crossings',()=>{
  assert.equal(exits.length,4)
  for(const {x,z,dx,dz} of exits){
    const yaw=Math.atan2(-dx,-dz)
    const node=city.nodes.find(n=>n.x+dx*city.halfWidth===x&&n.z+dz*city.halfWidth===z)
    assert.ok(node)
    const end=10+Math.floor(decks.find(({line})=>line[0].x===x&&line[0].z===z).length)
    for(let i=-8;i<=end;i++)for(const k of [-6,-2,2,6]){
      const car={x:x+i*dx-k*dz,z:z+i*dz+k*dx,yaw,spec}
      assert.equal(city.wallContact(car),null)
      if(i<0)continue
      const surface=city.locate(car.x,car.z)
      assert.equal(surface.surface,'asphalt')
      if(i<=16)near(surface.baseY,0)
      if(i===end)assert.ok(surface.name.endsWith('Circle'))
    }
  }
})

test('the western circuit links the summit to the port and keeps the pier centre clear',()=>{
  assert.ok(valleyLoop.length>14000)
  const visited=new Set()
  let previous=valleyLoop.sample(-1)
  for(let i=0;i<valleyLoop.length;i++){
    const q=valleyLoop.sample(i),surface=routeSurface(q.x,q.z)
    visited.add(surface.name)
    const speed=Math.hypot(q.x-previous.x,q.z-previous.z)
    assert.ok(speed>.8&&speed<1.2)
    assert.ok(Math.abs(Math.sin(q.yaw-previous.yaw))<.08)
    near(q.y,surface.baseY,.01)
    assert.equal(routeContact({...q,spec}),null)
    if(surface.name==='Harbour Drift Pier')assert.ok(Math.hypot(q.x-965,q.z-432)>39)
    previous=q
  }
  assert.deepEqual(visited,new Set(['Maple Pass','Hinoki Pass','Cedar Circle','Inari Valley','Inari Mill',
    'Hoshino Bridge','Lantern Circle','Fish Market','Harbour Drift Pier']))
  assert.ok(decks.find(d=>d.name==='Nishi Expressway').length>1500)
})

test('both drift pier entrances carry traffic around the widest wet slide with room for the truck',()=>{
  const pier=circles.find(h=>!h.inner)
  for(const from of pier.mouths)for(const to of pier.mouths){
    const turn=trafficTurn(from,to)
    for(let d=0;d<turn.length;d+=.4){
      const q=turn.sample(d)
      assert.ok(Math.hypot(q.x-pier.x,q.z-pier.z)-spec.width*.5>48)
      assert.equal(routeContact({...q,spec}),null)
    }
  }
})

test('the Hinoki portals transition gradually, only on the tunnel road',()=>{
  assert.equal(city.tunnelShade({x:-844,z:-140}),1)
  assert.equal(city.tunnelShade({x:-844,z:-50}),0)
  assert.equal(city.tunnelShade({x:-844,z:-241}),0)
  assert.equal(city.tunnelShade({x:-820,z:-140}),0)
  near(city.tunnelShade({x:-844,z:-78}),.5)
  near(city.tunnelShade({x:-844,z:-205}),.5)
})

test('all scenic roads join the circles, stay within grade limits and have matching barriers',()=>{
  for(const {line,name,width} of decks){
    const path=routes.find(p=>p.name===name)
    for(const end of [path[0],path.at(-1)]){
      assert.ok(circles.some(c=>Math.abs(Math.hypot(c.x-end.x,c.z-end.z)-c.radius)<1e-5)
        ||exits.some(e=>e.x===end.x&&e.z===end.z))
    }
    for(const [i,q] of line.entries()){
      near(Math.hypot(q.nx,q.nz),1)
      assert.ok(Math.abs(q.grade)<.08)
      for(const k of [-2,2]){
        const car={x:q.x+q.nx*k,z:q.z+q.nz*k,yaw:Math.atan2(-q.nz,q.nx),spec}
        assert.equal(city.wallContact(car),null)
        near(city.heightNear(car.x,car.z),q.y,.012)
        if(i===0||i===line.length-1)continue
        const side=Math.sign(k)
        const hit=routeContact({...car,x:q.x+q.nx*side*(width-.7),z:q.z+q.nz*side*(width-.7)})
        assert.ok(hit&&hit.depth>0)
        assert.ok((hit.nx*q.nx+hit.nz*q.nz)*side>.95)
      }
    }
  }
  assert.equal(routeName(750,-1422),'Bay Expressway')
  near(routeHeight(750,-1422),24)
  const median={x:750,z:-1421,yaw:-Math.PI/2,spec}
  assert.ok(routeContact(median))
  assert.ok(routeContact({...median,groundY:24}))
  assert.equal(routeContact({...median,groundY:0}),null)
  assert.equal(routeSurface(0,0),null)
})

test('the drift pier has a clear centre, the summit and roundabouts have protected islands',()=>{
  for(const h of circles){
    for(let i=0;i<72;i++){
      const angle=Math.PI*i/36
      const at=r=>({x:h.x+Math.cos(angle)*r,z:h.z+Math.sin(angle)*r,yaw:-angle-Math.PI,spec})
      assert.equal(routeContact(at(h.radius)),null)
      if(h.inner)assert.ok(routeContact(at(h.inner+.75)))
      else for(const r of [0,14,26,36,46])assert.equal(routeContact(at(r)),null)
    }
  }
})

test('two-way coastal traffic rolls smoothly onto the bridge and circulates clockwise',()=>{
  assert.ok(coastLoop.length>5000)
  for(const sign of [-1,1]){
    const sample=s=>coastLoop.sample(s,2*sign)
    let previous=sample(-sign),onCircle=0
    for(let i=0;i<coastLoop.length;i++){
      const q=sample(sign*i)
      const dx=q.x-previous.x,dz=q.z-previous.z
      const velocity=-sign*(dx*Math.sin(q.yaw)+dz*Math.cos(q.yaw))
      assert.ok(velocity>.8&&velocity<1.2)
      assert.ok(Math.abs(Math.sin(q.yaw-previous.yaw))<.07)
      assert.ok(Math.abs(Math.sin(q.pitch))<=.05)
      assert.ok(q.speed>=7&&q.speed<=26)
      assert.equal(routeContact({...q,spec}),null)
      near(routeHeight(q.x,q.z),q.y,.01)
      for(const circle of circles.slice(0,2)){
        const x=q.x-circle.x,z=q.z-circle.z
        if(Math.hypot(x,z)<circle.radius+4){
          assert.ok(x*dz-z*dx>0)
          onCircle++
        }
      }
      previous=q
    }
    assert.ok(onCircle>50)
  }
})
