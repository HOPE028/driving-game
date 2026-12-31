import test from 'node:test'
import assert from 'node:assert/strict'
import {FramePacing,EnergySaverTip,PauseRate,pauseReport,automaticSize,gpuMeter,sceneryScale} from '../pacing.js'

test('tree and crowd ranges adapt only to active pressure or performance graphics',()=>{
  assert.equal(sceneryScale('max'),1)
  assert.equal(sceneryScale('adaptive',null),1)
  assert.equal(sceneryScale('performance',{level:0}),.57)
  const p=new FramePacing()
  for(const expected of [1,.85,.7,.57,.46]){
    assert.equal(sceneryScale('adaptive',p),expected)
    windowAt(p,50)
  }
  assert.equal(sceneryScale('performance',p),.46)
  p.reset()
  assert.equal(sceneryScale('adaptive',p),1)
})

function windowAt(p,ms,{gpu=10,boost=false,auto=true}={}){
  while(!p.record(ms,auto,gpu,boost)){}
}

test('one long interruption is reported without causing a second hitch from resizing',()=>{
  const p=new FramePacing()
  for(let i=0;i<5;i++){
    p.record(275,true)
    windowAt(p,1000/60)
    assert.equal(p.worst,275)
    assert.equal(p.level,0)
    assert.ok(p.fps<50)
  }
  for(const count of [0,1,10]){
    p.reset()
    for(let i=0;i<count;i++)p.record(16,true)
    assert.ok(p.record(3640,true))
    assert.equal(p.worst,3640)
    assert.equal(p.changed,false)
  }
})

test('persistent multi-second frames still trigger recovery',()=>{
  const p=new FramePacing()
  p.record(1200,true)
  assert.equal(p.level,0)
  p.record(1200,true)
  assert.equal(p.level,1)
})

test('rolling slowdown, cooldown and gradual recovery keep the scene stable',()=>{
  const p=new FramePacing()
  for(const expected of [0,1,1,1,2]){
    windowAt(p,20)
    assert.equal(p.level,expected)
  }
  p.reset()
  for(const expected of [1,2,3,4,4]){
    windowAt(p,50)
    assert.equal(p.level,expected)
  }
  for(let i=0;i<7;i++)windowAt(p,16)
  assert.equal(p.level,4)
  windowAt(p,16)
  assert.equal(p.level,3)
  p.pause()
  assert.equal(p.level,3)
  for(let i=0;i<10;i++)windowAt(p,40,{auto:false})
  assert.equal(p.level,3)
})

test('only unsuccessful upgrades incur a longer recovery delay',()=>{
  const p=new FramePacing()
  windowAt(p,40)
  for(let i=0;i<8;i++)windowAt(p,16)
  assert.equal(p.level,0)
  windowAt(p,40)
  for(let i=0;i<29;i++)windowAt(p,16)
  assert.equal(p.level,1)
  windowAt(p,16)
  assert.equal(p.level,0)
})

test('automatic Gotham rendering reserves time for moving scenery without reacting to a single spike',()=>{
  const p=new FramePacing()
  const second=(gpu=10,cpu=6,gotham=true,auto=true)=>{
    while(!p.record(1000/60,auto,gpu,true,cpu,gotham)){}
  }
  for(let i=0;i<8;i++)second(6)
  assert.ok(p.boost)
  second(18)
  second()
  assert.ok(p.boost)
  second(16)
  second(15)
  assert.ok(!p.boost)
  assert.equal(p.level,0)
  for(let i=0;i<10;i++)second(15)
  // At 60 FPS keep motion blur available at the lighter setting.
  assert.equal(p.level,2)
  for(let i=0;i<10;i++)second(12)
  assert.equal(p.level,2)
  // The attempted boost failed early. Honour its existing retry delay.
  for(let i=0;i<9;i++)second(8)
  assert.equal(p.level,2)
  second(8)
  assert.equal(p.level,1)
  p.reset()
  for(let i=0;i<10;i++){
    second(19,14,false)
    second(19,14,true,false)
  }
  assert.equal(p.level,0)
})

test('Gotham uses CPU work without a GPU timer and still recovers after missed frames',()=>{
  const p=new FramePacing()
  function second(ms,work){
    while(!p.record(ms,true,0,false,work,true)){}
  }
  for(let i=0;i<12;i++)second(1000/60,13)
  assert.equal(p.level,2)
  // A genuine slowdown can still reach the lowest target.
  second(40,25)
  second(40,24)
  assert.equal(p.level,4)
  for(let i=0;i<32;i++)second(1000/60,6)
  assert.equal(p.level,0)
})

test('high refresh rates are uncapped and extra pixels require GPU headroom',()=>{
  for(const hz of [60,90,120,144]){
    const p=new FramePacing()
    for(let i=0;i<9;i++)windowAt(p,1000/hz,{boost:true,gpu:0})
    assert.equal(p.fps,hz)
    assert.equal(p.boost,false)
    windowAt(p,1000/hz,{boost:true,gpu:6})
    assert.equal(p.boost,true)
    windowAt(p,45)
    assert.equal(p.boost,false)
    assert.equal(p.level,0)
  }
})

test('scale only the 3D scene, preserve aspect and respect texture limits',()=>{
  for(const [i,w] of [1920,1920,1728,1600,1280].entries()){
    const size=automaticSize(1920,1080,1,4096,false,i,false)
    assert.equal(size.width,w)
    assert.equal(size.height,w*9/16)
    assert.equal(size.outputWidth,1920)
    assert.equal(size.outputHeight,1080)
  }
  for(const [w,h] of [[5120,1080],[720,1440],[1280,720]]){
    const q=automaticSize(w,h,2,2048,false,0,true)
    assert.ok(Math.max(q.width,q.height)<=2048)
    assert.ok(Math.abs(q.width/q.height-w/h)<.01)
    assert.ok(q.width<=q.outputWidth&&q.height<=q.outputHeight)
  }
  assert.equal(automaticSize(1920,1080,1,4096,true,0,false).width,1600)
})

test('a GPU without timing queries stays usable',()=>{
  const timer=gpuMeter({getExtension:()=>null})
  timer.begin()
  timer.end()
  assert.equal(timer.read(),0)
  timer.clear()
})

test('GPU timer skips active profilers and discards disjoint or paused samples',()=>{
  let external=true,available=false,disjoint=false,live=0,reads=0
  const gl={
    QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,
    getExtension:()=>({}),getParameter:()=>disjoint,getQuery:()=>external,
    createQuery(){live++;return {}},
    beginQuery(){assert.ok(!external)},endQuery(){},
    deleteQuery(){live--},
    getQueryParameter(q,key){
      if(key===1)return available
      assert.ok(available)
      reads++
      return 7000000
    }
  }
  const timer=gpuMeter(gl)
  function sample(){
    for(let i=0;i<13;i++){timer.begin();timer.end()}
  }
  sample()
  assert.equal(live,0)
  external=false
  for(let i=0;i<8;i++)sample()
  assert.equal(live,3)
  assert.equal(reads,0)
  available=true
  sample()
  assert.equal(timer.read(),7)
  assert.equal(reads,3)
  disjoint=true
  sample()
  assert.equal(timer.read(),0)
  assert.equal(live,0)
  disjoint=false
  sample()
  timer.clear()
  assert.equal(live,0)
})

test('steady 30 Hz delivery cannot pin a 1920 by 992 drive to 1280 by 661',()=>{
  for(const gpu of [0,8]){
    const p=new FramePacing()
    // A single dropped frame may put the displayed rate below 30.
    for(let i=0;i<22;i++){
      p.record(66.67,true,gpu,false)
      windowAt(p,1000/30,{gpu})
      if(i>=3){
        assert.ok(p.evenCadence)
        assert.equal(p.changed,i===3)
        const size=automaticSize(1920,992,1,8192,false,p.level,p.boost)
        assert.deepEqual([size.width,size.height],[1920,992])
        assert.equal(p.fps,29)
      }
    }
    for(let i=0;i<8;i++)windowAt(p,1000/120)
    assert.equal(p.level,0)
    assert.equal(p.fps,120)
    assert.equal(p.evenCadence,false)
  }
})

test('real pressure still reduces resolution and a failed 30 Hz recovery backs off',()=>{
  const p=new FramePacing()
  for(let i=0;i<6;i++)while(!p.record(1000/30,true,0,false,25)){}
  assert.equal(p.level,4)
  assert.equal(p.evenCadence,false)
  p.reset()
  for(let i=0;i<6;i++)windowAt(p,1000/30,{gpu:29})
  assert.equal(p.level,4)
  assert.equal(p.evenCadence,false)
  p.reset()
  for(let i=0;i<6;i++){
    while(!p.record(p.count%2?1000/60:50,true,0,false)){}
  }
  assert.equal(p.level,4)
  assert.equal(p.evenCadence,false)
  for(let i=0;i<4;i++)windowAt(p,1000/30)
  assert.equal(p.level,1)
  windowAt(p,46)
  for(let i=0;i<15;i++)windowAt(p,1000/30)
  assert.equal(p.level,4)
  assert.equal(p.evenCadence,false)
  p.pause()
  assert.equal(p.steady,0)
})

test('a pause compares actual idle callbacks with driving without blaming a loaded renderer',()=>{
  const p=new PauseRate()
  let now=277
  function read(hz){
    for(let i=0;i<hz*2;i++){
      const rate=p.sample(now+=1000/hz)
      if(rate)return rate
    }
  }
  assert.equal(read(30),30)
  assert.match(pauseReport(29,30,false),/power saving/)
  assert.doesNotMatch(pauseReport(29,120,false),/power saving/)
  assert.equal(pauseReport(120,120,false),'')
  assert.equal(pauseReport(0,30,true),'')
  assert.match(pauseReport(60,120,true),/60 FPS.*120 Hz/)
  p.reset()
  assert.equal(read(120),120)
  p.sample(now+=600)
  p.sample(now+=1000/60)
  p.sample(now+=111)
  assert.equal(read(60),60)
})

function chromeTip(extras={}){
  const close={}
  const popup={querySelector:()=>close}
  const tip=new EnergySaverTip({userAgentData:{brands:[{brand:'Google Chrome'}]},...extras},popup)
  return {tip,popup,close}
}

test('a stable 30 FPS on battery warns once with or without automatic resolution and stops on recovery',async()=>{
  for(const auto of [false,true]){
    const p=new FramePacing(),battery={charging:false}
    let reads=0,now=0
    const {tip,popup,close}=chromeTip({getBattery:async()=>{reads++;return battery}})
    async function drive(hz,seconds){
      for(let i=0;i<seconds;i++){
        if(hz===30)p.record(66.67,auto,6,false)
        windowAt(p,1000/hz,{auto,gpu:6})
        tip.update(now+=1000,p)
        await Promise.resolve()
      }
    }
    await drive(120,3)
    assert.equal(reads,0)
    await drive(30,3)
    assert.equal(popup.hidden,true)
    await drive(30,1)
    assert.equal(popup.hidden,false)
    await drive(120,1)
    assert.equal(popup.hidden,true)
    await drive(120,7)
    battery.charging=true
    await drive(30,8)
    assert.equal(popup.hidden,true)
    battery.charging=false
    await drive(30,1)
    assert.equal(popup.hidden,false)
    close.onclick()
    await drive(120,10)
    await drive(30,8)
    assert.equal(popup.hidden,true)
    assert.equal(reads,1)
    assert.equal(tip.enabled,false)
    if(!auto)assert.equal(p.level,0)
  }
})

test('power tips ignore regular slow loads, jitter, tab switches and non-Chrome browsers',()=>{
  for(const userAgent of ['Version/18.1 Safari/605.1','Firefox/139','Chrome/128 Edg/128','Android Chrome/125 Mobile']){
    assert.equal(chromeTip({userAgentData:null,userAgent}).tip.enabled,false)
  }
  assert.equal(chromeTip({userAgentData:null,userAgent:'Mac Chrome/150 Safari/537.36'}).tip.enabled,true)
  assert.equal(chromeTip({userAgentData:{mobile:true,brands:[{brand:'Google Chrome'}]}}).tip.enabled,false)
  for(const [ms,gpu,cpu] of [[1000/30,25,7],[1000/30,0,19],[50,5,5],[33.33,0,4]]){
    const p=new FramePacing()
    for(let i=0;i<8;i++){
      while(!p.record(ms===33.33&&p.count%2?22:ms,false,gpu,false,cpu)){}
      assert.equal(p.limited,0)
    }
    windowAt(p,1000/30)
    assert.equal(p.limited,1)
    p.pause()
    assert.equal(p.limited,0)
  }
})

test('unavailable battery status delays the hint, which clears even if the limit stays',async()=>{
  for(const getBattery of [undefined,async()=>{throw Error('Restricted')}]){
    const {tip,popup}=chromeTip({getBattery})
    for(let limited=1;limited<=30;limited++){
      tip.update(1000*limited,{limited,fps:30})
      await Promise.resolve()
      assert.equal(!popup.hidden,limited>=6&&limited<18)
    }
  }
})
