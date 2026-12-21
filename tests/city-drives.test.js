import test from 'node:test'
import assert from 'node:assert/strict'
import {planDrive,scenicDrives} from '../city-drives.js'
import {city} from '../city-layout.js'
import {gotham} from '../gotham-layout.js'
import {districts,gothamDistricts} from '../city-starts.js'

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

for(const layout of [city,gotham])for(const drive of scenicDrives(layout)){
  test(drive.name+' advances on the move with continuous directions and no forced U-turns',()=>{
    const plan=planDrive(drive,layout)
    let route=plan.route(layout.spawn)
    const lines=[route.points,...route.future.lines]
    assert.equal(lines.length,drive.stops.length)
    assert.equal(route.count,drive.stops.length)
    assert.ok(route.total>5000&&route.total<10000)
    let metres=0,road=0,sample=4
    for(const [index,line] of lines.entries()){
      const end=line.at(-1)
      assert.ok(gap(end,drive.stops[index].spawn)<4.3)
      if(index)assert.ok(gap(line[0],lines[index-1].at(-1))<4.3)
      for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i],d=gap(a,b)
        while(sample<=metres+d){
          const t=(sample-metres)/d
          const pos={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(a.x-b.x,a.z-b.z)}
          const section=layout.locate(pos.x,pos.z,road)
          road=section.index
          assert.equal(section.surface,'asphalt')
          const next=plan.route(pos)
          assert.equal(next.target,plan.target)
          assert.equal(next.target.name,drive.stops[next.number-1].name)
          assert.ok(next.number===route.number||next.number===route.number+1)
          assert.ok(next.cue.metres>=0&&next.cue.metres<=next.total+.01)
          assert.ok(!next.legs.some(l=>l.turn==='U-turn'))
          if(sample>4)assert.ok(Math.abs(next.total-route.total+13)<6)
          route=next
          sample+=13
        }
        metres+=d
      }
    }
    assert.ok(route.arrived)
    assert.equal(route.number,route.count)
    assert.ok(route.total<20)
  })
}

test('every starting district joins drives in its own city and skips stops already in reach',()=>{
  for(const [layout,starts] of [[city,districts],[gotham,gothamDistricts]]){
    for(const start of starts)for(const drive of scenicDrives(layout)){
      const plan=planDrive(drive,layout)
      const leg=plan.route(start.spawn),n=start===drive.stops[0]?2:1
      assert.equal(leg.number,n)
      assert.equal(leg.future.lines.length,drive.stops.length-n)
      assert.ok(gap(leg.points[0],start.spawn)<4.3)
      assert.ok(gap(leg.points.at(-1),drive.stops[n-1].spawn)<4.3)
      assert.ok(leg.total>leg.length)
      assert.ok(!leg.arrived)
    }
  }
})

test('a missed turn replans the current leg and keeps the remaining stops',()=>{
  const plan=planDrive(scenicDrives()[0])
  const before=plan.route(city.spawn)
  const detour=plan.route({x:112,z:-86,yaw:-Math.PI/2})
  assert.notEqual(detour.cue.street,before.cue.street)
  assert.equal(detour.target.name,before.target.name)
  assert.ok(detour.total>before.total)
  assert.deepEqual(detour.future.stops,before.future.stops)
  assert.equal(plan.route({x:-2,z:-567,yaw:0}).number,2)
  assert.equal(plan.route(city.spawn).number,2)
  assert.equal(planDrive(scenicDrives()[0]).route(city.spawn).number,1)
  plan.reset()
  const again=plan.route(city.spawn)
  assert.equal(again.number,1)
  assert.equal(again.total,before.total)
  assert.deepEqual(again.future.stops,before.future.stops)
})
