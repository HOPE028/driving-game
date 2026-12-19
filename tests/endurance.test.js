import test from 'node:test'
import assert from 'node:assert/strict'
import {compareWindows,driveSummary,lapReport} from './endurance.mjs'

const healthy={fps:60,p95:17,p99:18,frames:1800,stalls:1}
const samples=Array(12).fill(healthy)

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
    {s:70,frames:2000,fps:50,stalls:18,worst:65,worstAt}
  ]),{seconds:70,frames:3800,fps:54.29,stalls:19,windows:2,windowsBelow59:1,percentOver30ms:.5,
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
