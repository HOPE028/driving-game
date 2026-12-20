import test from 'node:test'
import assert from 'node:assert/strict'
import {compareWindows,driveSummary,lapReport,stableGeometry} from './endurance.mjs'
import {motionIntervals} from './motion-intervals.js'
import {renderedDrivers} from './multiplayer-performance.mjs'

const healthy={fps:60,p95:17,p99:18,frames:1800,stalls:1}
const samples=Array(12).fill(healthy)

test('three rendered drivers exchange only their own delivery counts for each window',async()=>{
  let starts=0
  const room={
    start(host,pages){
      assert.equal(host,'host')
      assert.deepEqual(pages,['host','first','second'])
      starts++
    }
  }
  const drivers=renderedDrivers(room,3)
  await Promise.all([drivers[1].start('first'),drivers[2].start('second'),drivers[0].start('host')])
  assert.equal(starts,1)
  for(const base of [100,200]){
    const snapshot=seat=>{
      const received={}
      for(let i=0;i<3;i++)if(i!==seat)received[i]=base+seat*10+i
      return {host:seat===0,connected:true,contact:false,sent:base+30+seat,received,
        intervals:{sent:seat,received}}
    }
    const results=await Promise.all([2,0,1].map(seat=>drivers[seat].sample(snapshot(seat))))
    assert.deepEqual(results[0],[
      {seat:0,sent:base+30,received:base+2,intervals:{sent:0,received:base+2}},
      {seat:1,sent:base+31,received:base+12,intervals:{sent:1,received:base+12}}
    ])
    assert.deepEqual(results[1].map(row=>row.received),[base+10,base+20])
    assert.deepEqual(results[2].map(row=>row.received),[base+1,base+21])
  }
})

test('new tire prints and first views of existing tiles can coincide without masking extra allocations',()=>{
  const warm={prints:46,created:429,geometries:749}
  const last={prints:64,created:447,geometries:773}
  assert.ok(stableGeometry(warm,last))
  assert.ok(!stableGeometry(warm,{...last,created:450}))
  assert.ok(!stableGeometry(last,{...last,created:450,geometries:776}))
})

test('motion intervals count long gaps across windows exactly once',()=>{
  const log=motionIntervals()
  log.mark(0)
  assert.equal(log.sample(),null)
  for(let i=1;i<=19;i++)log.mark(i*50)
  log.mark(1050)
  assert.deepEqual(log.sample(),{p95Ms:50,maxMs:100,over100ms:0})
  assert.equal(log.sample(),null)
  log.mark(1200.25)
  log.mark(1250.25)
  assert.deepEqual(log.sample(),{p95Ms:150.3,maxMs:150.3,over100ms:1})
})

test('per-lap results separate repeated slow sections from one stall and an unfinished lap',()=>{
  const rows=[]
  for(const lap of [1,2,3,4]){
    rows.push({lap,start:0,frames:60,ms:lap===1?2000:1000,stalls:lap===1?1:0,work:60})
    rows.push({lap,start:200,frames:50,ms:1000,stalls:2,work:100})
  }
  assert.deepEqual(lapReport(rows,4),{
    laps:[{lap:1,fps:36.67,stalls:3},{lap:2,fps:55,stalls:2},{lap:3,fps:55,stalls:2}],
    slowSections:[{start:200,slowLaps:3,laps:3,medianFps:50,medianWorkMs:2}],
  })
  assert.deepEqual(lapReport(rows,2).slowSections,[])
})

test('long drives compare complete laps at matching distances despite changes in section duration',()=>{
  const rows=[]
  for(let lap=1;lap<=5;lap++){
    const late=lap===3||lap===4
    for(const start of [0,200,400,600,800]){
      if(start===600&&lap===2)continue
      const ms=start===800?500:late&&start===0?3000:1000
      const rate=start===0?30:late?54:60
      const frames=rate*ms/1000
      rows.push({lap,start,frames,ms,stalls:0,work:frames*(late?4:3)})
    }
  }
  assert.deepEqual(lapReport(rows,5).matchedSections,{
    lapsPerGroup:2,sections:3,medianFpsChangePercent:-10,medianWorkChangeMs:1,downOverFivePercent:2,
  })
  assert.equal(lapReport(rows,4).matchedSections,undefined)
})

test('the overall FPS uses measured time, including a delayed sampling window',()=>{
  const worstAt={lap:2,metres:5,workMs:3.4}
  assert.deepEqual(driveSummary([
    {...healthy,s:30,worst:32},
    {s:70,frames:2000,fps:50,stalls:18,over50:2,worst:65,worstAt,overall:{p95:21,p99:29}}
  ]),{seconds:70,frames:3800,fps:54.29,stalls:19,p95:21,p99:29,windows:2,windowsBelow59:1,percentOver30ms:.5,percentOver50ms:.053,
    slowestWindow:{end:70,fps:50},worst:65,worstAt})
})

test('a slow but steady networked drive reports missed targets and cumulative motion rates separately',()=>{
  const rows=Array.from({length:6},(_,i)=>({...healthy,fps:30,frames:900,s:30*(i+1),
    network:{sent:600*(i+1),received:{0:599*(i+1),2:580*(i+1)},
      peers:[{received:589*(i+1)},{received:600*(i+1)}]}}))
  const summary=driveSummary(rows)
  assert.equal(compareWindows(rows).degraded,false)
  assert.equal(summary.windowsBelow59,6)
  assert.deepEqual(summary.motionHz,{sent:20,received:[19.97,19.33],delivered:[19.63,20]})
})

test('the drive summary locates uneven delivery by seat and direction across windows',()=>{
  const smooth={maxMs:52,over100ms:0},late={maxMs:165,over100ms:2}
  const samples=[0,1,2].map(i=>({...healthy,s:(i+1)*30,network:{
    sent:600*(i+1),received:{0:600*(i+1),2:600*(i+1)},
    intervals:{sent:smooth,received:{0:i?late:null,2:smooth}},
    prediction:{views:1800,beyond100:i,beyond300:0,maxMs:i*74},
    peers:[{seat:2,received:600*(i+1),intervals:{received:i===2?late:smooth}},
      {seat:0,received:600*(i+1),intervals:{received:smooth}}],
  }}))
  const normal={...smooth,windowEnd:30}
  assert.deepEqual(driveSummary(samples).motionGaps,{
    sent:normal,prediction:{views:5400,beyond100:3,beyond300:0,maxMs:148},
    peers:[{seat:2,received:normal,delivered:{...late,windowEnd:90}},
      {seat:0,received:{maxMs:165,over100ms:4,windowEnd:60},delivered:normal}],
  })
})

test('a single late outlier is reported separately from a sustained drop',()=>{
  assert.equal(compareWindows(samples.slice(0,5)),null)
  const slow={...healthy,fps:39,p95:27,p99:58,stalls:19}
  const trend=compareWindows([...samples.slice(0,-1),slow])
  assert.equal(trend.degraded,false)
  assert.equal(trend.last.p99,18)
  assert.equal(trend.last.stallRate,22/7200)
})

test('endurance detects sustained loss of FPS or pacing even with a stable average',()=>{
  for(const change of [{fps:56},{p95:21},{p99:24},{stalls:20}]){
    const trend=compareWindows([...samples.slice(0,8),...Array(4).fill({...healthy,...change})])
    assert.equal(trend.degraded,true,JSON.stringify(change))
  }
})

test('a long drop starting in the first third is visible even if both medians agree',()=>{
  const series=Array.from({length:30},(_,i)=>({...healthy,s:30*(i+1),fps:i<4?60:30}))
  const trend=compareWindows(series)
  assert.equal(trend.first.fps,trend.last.fps)
  assert.equal(trend.degraded,true)
  assert.deepEqual(trend.drops,[{from:120,to:900,reference:60,fps:30,ongoing:true}])
  const recovered=compareWindows([...series.slice(0,9),...samples])
  assert.deepEqual(recovered.drops,[{from:120,to:270,reference:60,fps:30,ongoing:false}])
  assert.equal(recovered.degraded,false)
})
