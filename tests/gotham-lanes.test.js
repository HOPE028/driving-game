import test from 'node:test'
import assert from 'node:assert/strict'
import {county} from '../gotham-county.js'
import {offset,distance} from '../gotham-network.js'
import {laneCentres,shoulders} from '../gotham-lanes.js'
import {CountyTraffic} from '../gotham-traffic.js'

const {highways,ramps}=county.network
const spec={width:2.25,length:5.4}
function clear(p,yaw,level,label){
  const hit=county.locate(p.x,p.z,level)
  assert.ok(!hit.water&&hit.surface==='asphalt'&&Math.abs(p.y-hit.baseY)<.34,label)
  assert.ok(!county.wallContact({...p,groundY:p.y,spec,yaw}),label)
}

test('ramp lanes line up, run parallel and follow the same deck all the way to the nose',()=>{
  let full=0,ends=0
  for(const ramp of ramps)for(const fork of ramp.forks){
    const {main,sign,side}=fork
    const end=sign>0?ramp.from:ramp.to
    const label=main.key+' '+ramp.level
    const tip=ramp.sample(sign>0?0:ramp.length)
    const p=main.sample(end.p.s)
    assert.ok(side*(p.nx*tip.nx+p.nz*tip.nz)>.9999,label)
    assert.ok(distance(tip,offset(p,side*end.centre))<.003,label)
    assert.ok(end.total>=4&&end.run>=90,label)
    const at=d=>end.p.s-d*side*sign
    let flat=end.flare
    while(flat<300&&main.halfAt(at(flat),side)>=shoulders[end.total]-.02)flat++
    if(flat>=300)full++
    for(const lane of ramp.laneOffsets)for(let i=0;i<flat;i+=3){
      const q=main.sample(at(i)),v=offset(q,side*(end.centre+lane))
      clear(v,Math.atan2(-side*q.nz,side*q.nx),main.level,label+' at '+i)
    }
    ends++
  }
  assert.equal(ends,288)
  assert.ok(full>=210,full+' full length approaches')
})

test('both eastern forks split into two local lanes and two freeway lanes',()=>{
  for(const [no,key,destination] of [[64,'brown','eastern'],[99,'crosstown','trigate']]){
    const r=ramps.find(r=>r.number===no)
    const {road:h,p}=r.from
    assert.equal(h.key,key)
    assert.equal(r.to.road.key,destination)
    assert.equal(r.from,h.terminal)
    assert.equal(r.lanes,2)
    assert.equal(r.from.through,2)
    assert.equal(r.from.total,4)
    assert.ok(h.halfAt(p.s-119,1)>=17.1)
    for(let u=p.s;u<h.length;u+=6){
      assert.equal(h.halfAt(u,1),shoulders[2])
      const q=h.sample(u)
      for(const lane of laneCentres.slice(0,2))clear(offset(q,lane),Math.atan2(-q.nz,q.nx),h.level,key)
    }
  }
})

test('traffic merges left before a quiet stretch and three lanes reopen before the next district',()=>{
  const sim=new CountyTraffic([spec],'empty',county.spawn,county)
  sim.random=()=>1
  let total=0
  for(const road of highways)for(const [l,r] of road.narrows)for(const dir of [-1,1]){
    const at=dir>0?l:r
    assert.equal(road.halfAt(at-265*dir,dir),shoulders[3])
    assert.equal(road.halfAt((l+r)*.5,dir),shoulders[2])
    const path=sim.plan({road,direction:dir,s:at-435*dir,side:10.6*dir})
    assert.equal(path?.road,road)
    assert.equal(path.side,6.4*dir)
    assert.ok(path.length>150&&dir*(at-path.end)>100)
    for(const p of path.points)clear(p,Math.atan2(-p.nz,p.nx),road.level,road.name)
    total++
  }
  assert.equal(total,6)
})
