import test from 'node:test'
import assert from 'node:assert/strict'
import {county} from '../gotham-county.js'
import {offset} from '../gotham-network.js'
import {landAt} from '../gotham-geography.js'
import {signalPhase,secondsToGreen} from '../city-traffic.js'
import {nextLight,yieldAhead} from '../city-signals.js'
import {movements} from '../gotham-crossings.js'
import {CountyTraffic} from '../gotham-traffic.js'

const {nodes}=county.junctions
const vehicle={width:2,length:4.8,wheelRadius:.32,steeringLock:.54,wheelbase:2.8,height:1.6}
function driver(a,metres){
  const {road,bar,dir}=a
  const p=road.sample(bar-dir*(metres+vehicle.length/2))
  const pos=offset(p,road.oneWay||road.level?0:dir*2.25)
  const patch=county.locate(pos.x,pos.z,road.level)
  return {...pos,yaw:Math.atan2(-dir*p.nz,dir*p.nx),road,s:p.s,direction:dir,side:patch.lateral,
    spec:vehicle,suspension:{road:patch},nearby:[],groundY:p.y,speed:0,cruise:15}
}

test('every five, six and seven leg crossing has controlled incoming lanes and separate conflicting phases',()=>{
  let total=0
  const rows=new Set()
  for(const n of nodes){
    if(n.legs>=5){
      total++
      assert.ok(n.signalised,'node '+n.id)
      for(const {road,s} of n.arms)for(const dir of [-1,1]){
        if((dir>0?s:road.length-s)<12||road.oneWay&&road.oneWay!==dir)continue
        assert.ok(n.approaches.some(a=>a.road===road&&a.dir===dir),road.name)
      }
    }
    if(!n.signalised)continue
    for(const a of n.approaches){
      assert.ok(a.axis>=0&&a.axis<n.phaseCount&&n.heads.includes(a.lead??a))
      assert.ok(!a.road.oneWay||a.road.oneWay===a.dir)
      assert.ok(a.road.controls.includes(a))
    }
    for(const h of n.heads)for(const q of n.heads){
      if(h!==q&&h.axis===q.axis)assert.ok(h.nx*q.nx+h.nz*q.nz<-.94)
    }
    for(let phase=0;phase<n.phaseCount;phase++){
      const row=n.firstRow+phase
      assert.ok(!rows.has(row))
      rows.add(row)
      const start=14*n.phaseCount+14*phase-n.signalOffset
      assert.equal(signalPhase(n,phase,start),'green')
      assert.equal(signalPhase(n,phase,start+10),'amber')
      for(let k=0;k<n.phaseCount;k++){
        if(k!==phase)assert.equal(signalPhase(n,k,start+4),'red')
        for(const t of [12,13])assert.equal(signalPhase(n,k,start+t),'red')
      }
      assert.equal(secondsToGreen(n,phase,start+12),n.phaseCount*14-12)
    }
  }
  assert.equal(total,71)
  assert.equal(Math.max(...rows)+1,rows.size)
})

test('bending avenues and diagonal junctions stop every approach on the correct phase',()=>{
  const sim=new CountyTraffic([vehicle],'quiet',county.spawn,county)
  sim.cars=[]
  const player={x:0,z:0,groundY:40}
  for(const [street,cross,legs,phases] of [
    ['Theatre Row','Diamond 6 Ave',5,3],['Times Square','Grand Circus',4,2],
    ['Rogers Yacht Basin','East River Road',4,3],
    ['Garden Avenue','Bristol 2 St',6,3],['Garden Avenue','Bristol 6 St',6,3],
    ['Garden Avenue','Bristol 12 St',6,3],['Garden Avenue','Bristol 14 St',5,3],
    ['Gotham Heights','Bristol 10 St',6,3],['Gotham Heights','Bristol 5 Ave',4,2],
    ['Gotham Heights','Bristol 11 St',5,3],['Gotham Heights','Cathedral Way',4,2],
    ['Aparo Quay','Madison Bridge',5,3],['Gotham University','Narrows 1 St',5,3],
    ['Gotham University','Narrows 2 St',6,3],['Gotham University','Narrows 3 St',5,4],
    ['The Mall','Park Lane',5,3],['Lake Terrace','Broadway',6,4],
    ['Gotham West 1 Ave','Otisburg 7 St',5,4],['Upper Quay 6 St','Gotham West 1 St',5,4]
  ]){
    const matches=nodes.filter(n=>[street,cross].every(name=>n.arms.some(r=>r.road.name===name)))
    assert.equal(matches.length,1,street)
    const [n]=matches
    assert.equal(n.legs,legs)
    assert.equal(n.heads.length,legs)
    assert.equal(n.phaseCount,phases)
    for(const a of n.heads){
      assert.ok(a.zebra&&a.stop>15)
      const car=driver(a,9),t=14*(phases+a.axis)-n.signalOffset
      const red=nextLight(car,t+14,county)
      assert.ok(red?.node===n&&!red.green&&red.distance===9,a.road.name)
      assert.ok(nextLight(car,t,county).green)
      car.path=sim.plan(car)
      sim.time=t+14
      sim.pace(car,player)
      const slow=car.goal
      sim.time=t
      sim.pace(car,player)
      assert.ok(slow<car.goal,a.road.name)
    }
    if(street==='Theatre Row'){
      const [fork]=n.heads.filter(a=>a.road.name==='Times Square'&&a.dir===-1)
      assert.deepEqual(movements(fork),{ahead:false,left:true,right:true})
      assert.ok(!nodes.some(b=>b!==n&&Math.hypot(b.x-n.x,b.z-n.z)<30))
    }
    if(cross==='Grand Circus'){
      const head=n.heads.find(a=>a.road.name===street&&a.dir===1)
      assert.ok(n.heads.some(h=>h.axis===head.axis&&h.road.name===cross))
      assert.deepEqual(movements(head),{ahead:true,left:false,right:true})
    }
  }
})

test('every major crossing with four or more legs has a signal and an approach for each incoming street',()=>{
  for(const n of nodes){
    if(n.legs<4||n.arms.filter(a=>a.road.width>=8).length<2)continue
    assert.ok(n.signalised,n.arms.map(a=>a.road.name).join(' / '))
    for(const {road,s} of n.arms)for(const dir of [-1,1]){
      if((dir>0?s:road.length-s)<12||road.oneWay&&road.oneWay!==dir)continue
      assert.ok(n.approaches.some(a=>a.road===road&&a.dir===dir),road.name)
    }
  }
})

test('west side blocks meet on the same corners and leave room to clear each signal',()=>{
  function lights(names,count){
    const matches=nodes.filter(n=>names.every(name=>n.arms.some(a=>a.road.name===name)))
    assert.equal(matches.length,1,names.join(' / '))
    const [n]=matches
    assert.ok(n.signalised)
    assert.equal(n.heads.length,count)
    for(const h of n.heads){
      assert.ok(h.zebra,h.road.name)
      const cue=nextLight(driver(h,11),0,county)
      assert.ok(cue?.node===n&&cue.distance===11,h.road.name)
    }
  }
  for(let i=1;i<=4;i++)lights(['Lincoln '+i+' St','Gotham Quay','West Park '+(i+2)+' St'],i%2?3:4)
  lights(['West Park 1 Ave','West Park 7 St'],3)
  lights(['Gotham Quay','West Park 7 St'],3)
  lights(['Reservoir Drive','Park Lane'],3)
  lights(['The Mall','Terrace Drive','Park Lane'],5)
  lights(['Otisburg 4 Ave','Otisburg 6 St'],4)
  lights(['Otisburg 7 St','Upper Quay 6 St','Gotham West 4 St'],4)
  lights(['King Street','West Park 5 Ave','West Park 1 St'],4)
  for(const road of county.network.streets.filter(r=>r.name.startsWith('Gotham West '))){
    const cuts=road.cuts
    assert.ok(cuts[0].node.legs>=2&&cuts.at(-1).node.legs>=2,road.name)
    for(let i=1;i<cuts.length;i++)assert.ok(cuts[i].s-cuts[i-1].s>80,road.name)
  }
})

test('Aparo and Bristol keep distinct frontage and connect both directions across their shared blocks',()=>{
  const street=name=>county.network.streets.find(r=>r.name===name)
  const west=street('Aparo 6 Ave'),east=street('Bristol 1 Ave')
  for(const a of [west,east]){
    const b=a===west?east:west
    let last=-100
    for(const {s,node} of a.cuts){
      assert.ok(s-last>50,a.name)
      last=s
      for(const cut of b.cuts)assert.ok(Math.hypot(node.x-cut.node.x,node.z-cut.node.z)>55)
    }
  }
  for(const [district,rows] of [['Aparo',[2,3,5,6,9]],['Bristol',[3,4,6,7,8,10]]]){
    for(const i of rows){
      const link=street(district+' '+i+' St')
      const cut=ave=>link.cuts.find(c=>c.node.arms.some(a=>a.road===ave))
      const a=cut(west),b=cut(east)
      assert.ok(a&&b&&b.s-a.s>55&&b.s-a.s<110,link.name)
      if(i===6)assert.ok(a.node.signalised&&b.node.signalised)
    }
  }
})

test('northern avenues meet Amusement Mile separately from inland signals and beach access remains open',()=>{
  const meet=(a,b)=>nodes.filter(n=>[a,b].every(k=>n.arms.some(t=>t.road.name===k)))
  const mile='Amusement Mile'
  for(const [ave,slip] of [['Aparo 1 Ave','Beach Hill'],['Aparo 6 Ave','Ocean Slip'],['Cathedral Way','Cliff Road']]){
    const hits=meet(ave,mile)
    assert.equal(hits.length,1,ave)
    const [n]=hits
    assert.ok(n.signalised&&n.heads.length===4&&n.heads.every(a=>a.zebra))
    assert.ok(n.arms.some(a=>a.road.name===slip))
  }
  assert.equal(meet('Bristol 1 St',mile).length,0)
  for(const [spine,st] of [['Garden Avenue','Bristol 1 St'],['Gotham Heights','Bristol 6 Ave']]){
    const [n]=meet(spine,st)
    assert.ok(n.signalised&&n.heads.length===4&&n.heads.every(a=>a.zebra))
    assert.ok(meet(spine,mile).every(m=>Math.hypot(m.x-n.x,m.z-n.z)>60))
  }
})

test('the garden boundary keeps its cross streets and the Narrows use the near side of the quay',()=>{
  const street=name=>county.network.streets.find(r=>r.name===name)
  const links=(road,other)=>street(road).cuts.filter(c=>c.node.arms.some(a=>a.road.name===other))
  const west='Gardens West 5 Ave',museum='Museum Row',quay='Aparo Quay'
  const gates=links(west,museum)
  assert.equal(gates.length,1)
  assert.equal(gates[0].node.legs,5)
  // One arm leads out only. Every other approach gets its own signal.
  assert.equal(gates[0].node.heads.length,4)
  for(const [north,south] of [[2,3],[4,6]]){
    const [c]=links('Gardens West '+north+' St','Uptown '+south+' St')
    assert.ok(c.node.signalised&&c.node.heads.length===4)
  }
  for(const i of [7,9,11,13]){
    const name='Gardens West '+i+' St'
    const [a]=links(name,west),[b]=links(name,museum)
    assert.ok(b.s-a.s>60&&b.s-a.s<180)
  }
  for(const [name,cols] of [['Aparo',[1,3,4,6]],['Narrows',[2,3,5]],['Gardens West',[5]]]){
    for(const i of cols){
      const road=name+' '+i+' Ave'
      const [c]=links(road,quay)
      assert.ok(c&&Math.abs(c.s-(name==='Narrows'?0:street(road).length))<.01)
      if(name==='Narrows')assert.ok(street(road).length<700)
    }
  }
})

test('the East End carries through to Robbinsville and every coastal approach has room for its own signal',()=>{
  const street=name=>county.network.streets.find(r=>r.name===name)
  const find=(name,other)=>street(name).cuts.filter(c=>c.node.arms.some(a=>a.road.name===other))
  const drive='Carmine Drive'
  assert.equal(find(drive,'Robbinsville 5 St').length,0)
  for(const i of [2,3,4,5]){
    const name='East End '+i+' Ave'
    const [a]=find(name,'Gotham University'),[b]=find(name,'East End 8 St')
    assert.ok(b.s-a.s>65,name)
  }
  for(const [a,b,...counts] of [[drive,'Robbinsville Bridge',4],[drive,'Cape Road',3,4],
    ['Cape Road','Robbinsville 5 St',3],['East End 10 St','Robbinsville 2 St',4],
    ['East End 11 St','Robbinsville 3 St',3],['Sheldon Lane','Robbinsville 1 St',4]]){
    const cuts=find(a,b)
    assert.equal(cuts.length,counts.length,a)
    for(const [i,{node:n}] of cuts.entries()){
      assert.ok(n.signalised&&n.heads.length===counts[i],a)
      for(const h of n.heads){
        assert.ok(h.zebra,h.road.name)
        for(const m of [3,6,9,11,15,21]){
          const cue=nextLight(driver(h,m),0,county)
          assert.ok(cue?.node===n&&cue.distance===m,h.road.name+' at '+m+' m')
        }
      }
    }
  }
})

test('Beach Road makes a continuous turn around Cape Carmine with a slip to the sand and two signed yields',()=>{
  const beach=county.network.streets.find(r=>r.name==='Beach Road')
  assert.ok(beach.length>1200&&beach.length<1400)
  assert.equal(beach.cuts.length,3)
  const [start,slip,end]=beach.cuts
  assert.ok(slip.node.arms.some(a=>a.road.name==='Cape Carmine Beach'))
  for(const {node} of [start,end]){
    assert.ok(node.arms.some(a=>a.road.name==='Carmine Drive'))
    const giveWay=node.approaches.find(a=>a.road===beach)
    assert.ok(giveWay.yield)
    assert.equal(yieldAhead(driver(giveWay,12),county).distance,12)
  }
  for(let s=0;s<=beach.length;s+=3){
    const p=beach.sample(s)
    for(const side of [-1,1]){
      const {x,z}=offset(p,side*beach.width*.82)
      const patch=county.locate(x,z,0)
      assert.ok(landAt(x,z)&&!patch.water&&patch.surface==='asphalt',s+' m')
    }
  }
})

test('all street exits have either a signal or a give-way point, independent of the flyovers',()=>{
  const off=county.network.ramps.filter(r=>!r.to.road.level)
  assert.equal(off.length,84)
  let yields=0
  for(const road of off){
    assert.equal(road.controls.length,1)
    const [a]=road.controls
    assert.equal(a.dir,1)
    assert.ok(a.bar>0&&a.stop>=13)
    assert.equal(a.yield,!a.node.signalised)
    if(a.yield)yields++
    const car=driver(a,9)
    const cue=a.yield?yieldAhead(car,county):nextLight(car,0,county)
    assert.ok(cue?.node===a.node&&cue.distance===9,'Exit '+road.number)
    car.yaw+=Math.PI
    assert.equal(nextLight(car,0,county),null)
    assert.equal(yieldAhead(car,county),null)
  }
  assert.ok(yields>=10&&yields<off.length)
  for(const r of county.network.highways)assert.equal(r.controls,undefined)
  for(const r of county.network.ramps)if(r.to.road.level)assert.equal(r.controls,undefined)
})

test('the Chinatown exit, its six-way junction, AI and the driver HUD use the same bars and timer',()=>{
  const r=county.network.ramps.find(r=>r.number===23)
  const n=r.to.node
  assert.equal(n.legs,6)
  assert.equal(n.phaseCount,4)
  const sim=new CountyTraffic([vehicle],'quiet',county.spawn,county)
  sim.cars=[]
  const player={x:0,z:0,groundY:40}
  for(const a of n.approaches){
    const car=driver(a,2)
    const t=14*n.phaseCount+14*a.axis-n.signalOffset
    const red=nextLight(car,t+14,county)
    assert.ok(red?.node===n&&!red.green&&red.wait===42&&red.distance===2,a.road.name)
    assert.ok(nextLight(car,t+10,county).amber)
    assert.ok(nextLight(car,t,county).green)
    car.path=sim.plan(car)
    sim.time=t+14
    sim.pace(car,player)
    const slow=car.goal
    sim.time=t
    sim.pace(car,player)
    assert.ok(slow<car.goal&&slow<3,a.road.name)
  }
})

test('the Times Square pedestrian block has three separate crossings with visible stops on every approach',()=>{
  const streets=['Times Square','Diamond 3 Ave','Diamond 6 St']
  const block=nodes.filter(n=>n.arms.length===2&&n.arms.every(a=>streets.includes(a.road.name)))
  assert.equal(block.length,3)
  const sim=new CountyTraffic([vehicle],'quiet',county.spawn,county)
  sim.cars=[]
  for(const n of block){
    assert.equal(n.heads.length,4)
    assert.equal(n.phaseCount,2)
    for(const m of block)if(m!==n)assert.ok(Math.hypot(m.x-n.x,m.z-n.z)>65)
    for(const a of n.heads){
      assert.ok(a.zebra&&a.stop<34&&!a.yield)
      const car=driver(a,2)
      const t=28+14*a.axis-n.signalOffset
      assert.equal(nextLight(car,t,county)?.node,n)
      assert.equal(nextLight(car,t+14,county)?.wait,14)
      car.path=sim.plan(car)
      const player={x:0,z:0,groundY:40}
      sim.time=t+14
      sim.pace(car,player)
      const waiting=car.goal
      sim.time=t
      sim.pace(car,player)
      assert.ok(waiting<3&&waiting<car.goal,a.road.name)
    }
  }
})

test('drivers can catch consecutive greens in either direction through the Theatre District',()=>{
  for(const name of ['Times Square','Diamond 6 St'])for(const dir of [-1,1]){
    const road=county.network.streets.find(r=>r.name===name)
    const bars=road.controls.filter(a=>a.dir===dir&&
      (/^Diamond [2-5] Ave$/.test(a.street)||a.street==='Times Square'||a.street==='Diamond 6 St'))
    assert.equal(bars.length,5)
    if(dir<0)bars.reverse()
    const start=bars[0]
    const green=28+14*start.axis-start.node.signalOffset+4
    for(const a of bars){
      const t=green+Math.abs(a.bar-start.bar)/(38/3.6)
      assert.equal(signalPhase(a.node,a.axis,t),'green',name+' at '+a.street+' '+dir)
    }
  }
})
