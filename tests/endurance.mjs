// Fresh Chromium page at the garage. Keep one window of individual
// intervals, then retain only aggregate values for the rest of the drive.
import assert from 'node:assert/strict'
import {monitorEventLoopDelay} from 'node:perf_hooks'
import {CARS} from '../cars.js'
import {chooseWeather} from './weather.mjs'

// Compute expectations per rendering driver, independently of the game's
// resize code. A rival's pixel budget must never resize the local view.
export function fixedScene({width:w,height:h},detail,car,{dpr,limit,maxSamples},trackId,gotham4K=false){
  const max=detail==='max',cap=car.maxRenderPixels
  if(gotham4K){
    // UHD overrides the vehicle cap. Below the single-sample threshold
    // small windows still use the ordinary Max camera's multisampling.
    const ratio=Math.min(3,Math.sqrt(3840*2160/(w*h)),limit/Math.max(w,h))
    const width=Math.max(1,Math.floor(w*ratio)),height=Math.max(1,Math.floor(h*ratio))
    return {width,height,samples:width*height>4608000?0:Math.min(maxSamples,cap?2:4)}
  }
  const pixels=max?(cap??3840*2160):2170000
  const density=max?Math.max(1.5,Math.min(dpr,2.5)):Math.min(dpr,1.8)
  const ratio=Math.min(density,Math.sqrt(pixels/(w*h)),limit/Math.max(w,h))
  const width=Math.round(w*ratio),height=Math.round(h*ratio)
  // Hikari and Performance use a single explicit 4x resolve. The Max
  // camera backs off at the large or per-car memory limit.
  const compact=max&&trackId!=='city'&&(cap||width*height>4800000)
  const samples=Math.min(maxSamples,compact?2:4)
  return {width,height,samples}
}

function median(values){
  values.sort((a,b)=>a-b)
  const i=Math.floor(values.length/2)
  return (values[i]+values[values.length-1-i])/2
}

// A difficult corner can fall in a different time window on every lap.
// Only flag a section if the slowdown repeats on multiple complete laps.
export function lapReport(sections,currentLap){
  const laps=[],byDistance=new Map()
  for(const {lap,start,frames,ms,stalls,work} of sections){
    if(lap>=currentLap)continue
    const row=laps[lap-1]??={lap,frames:0,ms:0,stalls:0}
    row.frames+=frames
    row.ms+=ms
    row.stalls+=stalls
    if(!byDistance.has(start))byDistance.set(start,[])
    byDistance.get(start).push({lap,ms,fps:frames*1000/ms,work:work/frames})
  }
  const recurring=[]
  for(const [start,samples] of byDistance){
    const slow=samples.filter(r=>r.fps<59).length
    if(slow<2||slow<samples.length/2)continue
    recurring.push({start,slowLaps:slow,laps:samples.length,
      medianFps:+median(samples.map(r=>r.fps)).toFixed(2),
      medianWorkMs:+median(samples.map(r=>r.work)).toFixed(2)})
  }
  recurring.sort((a,b)=>a.medianFps-b.medianFps)
  const report={laps:laps.map(({lap,frames,ms,stalls})=>({lap,fps:+(frames*1000/ms).toFixed(2),stalls})),
    slowSections:recurring.slice(0,3)}
  // Compare the same stretches of road early and late. A window ending
  // at a packed grandstand can be much slower than one ending on a straight.
  if(laps.length>=4){
    const count=Math.max(2,Math.floor(laps.length/3)),fps=[],work=[]
    for(const samples of byDistance.values()){
      const first=samples.filter(s=>s.lap<=count&&s.ms>=1000)
      const last=samples.filter(s=>s.lap>laps.length-count&&s.ms>=1000)
      if(first.length!==count||last.length!==count)continue
      fps.push(median(last.map(s=>s.fps))/median(first.map(s=>s.fps)))
      work.push(median(last.map(s=>s.work))-median(first.map(s=>s.work)))
    }
    if(fps.length)report.matchedSections={lapsPerGroup:count,sections:fps.length,
      medianFpsChangePercent:+(100*(median(fps)-1)).toFixed(2),medianWorkChangeMs:+median(work).toFixed(2),
      downOverFivePercent:fps.filter(ratio=>ratio<.95).length}
  }
  return report
}

// Compare both directions separately. An average rate alone hides a stall
// followed by a burst, especially on a reliable relay. Do not average the
// window percentiles or subtract timestamps taken on different devices.
function motionReport(samples,network){
  function gaps(read){
    let over100ms=0,maxMs=0,windowEnd
    for(const row of samples){
      const log=read(row.network)
      if(!log)continue
      over100ms+=log.over100ms
      if(windowEnd===undefined||log.maxMs>maxMs){
        maxMs=log.maxMs
        windowEnd=row.s
      }
    }
    return windowEnd===undefined?null:{over100ms,maxMs,windowEnd}
  }
  const prediction={views:0,beyond100:0,beyond300:0,maxMs:0}
  for(const {network:{prediction:p}} of samples){
    prediction.views+=p.views
    prediction.beyond100+=p.beyond100
    prediction.beyond300+=p.beyond300
    prediction.maxMs=Math.max(prediction.maxMs,p.maxMs)
  }
  return {sent:gaps(n=>n.intervals.sent),prediction,
    peers:network.peers.map(({seat})=>({seat,
      received:gaps(n=>n.intervals.received[seat]),
      delivered:gaps(n=>n.peers.find(p=>p.seat===seat).intervals.received)}))}
}

// Keep different resolutions and reflection workloads visible even when
// the frame rate and output dimensions are stable. Count which passes
// occurred together without trying to time individual GPU draws.
function sceneSummary(rows){
  if(!rows[0].sizes)return {}
  let frames=0,pixels=0,smaller=0
  const reflections={}
  for(const row of rows){
    for(const size of row.sizes){
      frames+=size.frames
      pixels+=size.frames*size.width*size.height
      if(size.width<row.width||size.height<row.height)smaller+=size.frames
    }
    for(const [key,{frames,stalls}] of Object.entries(row.reflections)){
      const sum=reflections[key]??={frames:0,stalls:0}
      sum.frames+=frames
      sum.stalls+=stalls
    }
  }
  return {pixelsPerFrame:Math.round(pixels/frames),belowOutputPercent:+(100*smaller/frames).toFixed(2),reflections}
}

// Use elapsed time, since a busy browser can delay a sampling callback.
// A stable but consistently slow drive still needs to show up in the log.
export function driveSummary(samples){
  const seconds=samples.at(-1).s
  const frames=samples.reduce((n,r)=>n+r.frames,0)
  const stalls=samples.reduce((n,r)=>n+r.stalls,0)
  const slowest=samples.reduce((a,b)=>a.fps<b.fps?a:b)
  const longest=samples.reduce((a,b)=>a.worst>b.worst?a:b)
  const network=samples.at(-1).network
  const rate=count=>+(count/seconds).toFixed(2)
  return {seconds,frames,fps:+(frames/seconds).toFixed(2),stalls,...samples.at(-1).overall,...sceneSummary(samples),
    windows:samples.length,windowsBelow59:samples.filter(r=>r.fps<59).length,
    ...(network&&{motionHz:{sent:rate(network.sent),received:Object.values(network.received).map(rate),
      delivered:network.peers.map(peer=>rate(peer.received))}}),
    ...(network?.intervals&&{motionGaps:motionReport(samples,network)}),
    percentOver30ms:+(100*stalls/frames).toFixed(3),
    percentOver50ms:+(100*samples.reduce((n,r)=>n+(r.over50??0),0)/frames).toFixed(3),
    slowestWindow:{end:slowest.s,fps:slowest.fps},
    worst:longest.worst,worstAt:longest.worstAt}
}

// Compare multiple windows to avoid treating one shader warmup or a single
// dropped frame as a trend. Still report the worst interval independently.
export function compareWindows(samples){
  const size=Math.floor(samples.length/3)
  if(size<2)return null
  function summarize(rows){
    const middle=key=>median(rows.map(r=>r[key]))
    const frames=rows.reduce((sum,r)=>sum+r.frames,0)
    const stalls=rows.reduce((sum,r)=>sum+r.stalls,0)
    return {fps:middle('fps'),p95:middle('p95'),p99:middle('p99'),stallRate:stalls/frames,...sceneSummary(rows)}
  }
  const first=summarize(samples.slice(0,size)),last=summarize(samples.slice(-size))
  // A browser can switch cadence within the first third of a long
  // drive. The two medians would then agree on the slower rate. Report
  // runs at least 10% below the opening two minutes, even after recovery.
  const drops=[]
  if(samples.length>=8){
    const reference=median(samples.slice(0,4).map(r=>r.fps))
    let start=4
    for(let i=4;i<=samples.length;i++){
      if(i<samples.length&&samples[i].fps<reference*.9)continue
      if(i-start>=4)drops.push({from:samples[start-1].s,to:samples[i-1].s,
        reference,fps:median(samples.slice(start,i).map(r=>r.fps)),ongoing:i===samples.length})
      start=i+1
    }
  }
  const degraded=drops.some(r=>r.ongoing)||last.fps<.95*first.fps||last.p95>first.p95*1.2||
    last.p99>first.p99*1.3||last.stallRate>first.stallRate+.01
  return {first,last,drops,degraded}
}

// Each new tire-print chunk creates exactly one BufferGeometry. Remove it
// from both counters. Uploads of existing tiles can continue on later laps
// when a different line through a corner reveals more of the scenery.
export function stableGeometry(first,last){
  const prints=last.prints-first.prints
  // Subtract only uploaded county surfaces still attached to the scene.
  // An unloaded tile that did not dispose its geometry stays in the count.
  const blocks=(last.residentBlocks??0)-(first.residentBlocks??0)
  return last.geometries-first.geometries-blocks<=prints+2||last.created-first.created===prints
}

export async function endurance(page,{car=0,trackId='tsukuba',mapDetail='max',rain=false,night=false,ai=false,room,city=null,windows=12,seconds=30,offline=false,wheel=false,gpu=false,automatic=false,output,resolution}={}){
  const drift=trackId==='drift'
  const district=trackId==='gotham'?(city?.county?'trigate':city?.aparo?'aparo':'narrows'):'central'
  assert.ok(!drift||!ai,'Drift is a solo mode')
  const ready=()=>page.waitForSelector('#drive',{timeout:60000})
  await ready()
  if(!city){
    await page.click('#chooseTrack')
    await page.click('[data-circuit="'+trackId+'"]')
  }else{
    await page.click('#chooseDetail')
  }
  await page.click('[data-detail="'+mapDetail+'"]')
  await ready()
  // Garage order and the default car can change independently of the
  // vehicle indices used by the command line and multiplayer fixtures.
  if(await page.getAttribute('#cars','value')!==String(car)){
    await page.click('#cars')
    await page.click('#carOptions [data-car="'+CARS[car].id+'"]')
    await ready()
  }
  assert.equal(await page.getAttribute('#cars','value'),String(car))
  if(rain||night)await chooseWeather(page,rain?'rain':'clear',night?'night':'day')
  if(ai){
    await page.click('#aiRace')
    await page.fill('#aiLaps','99')
  }
  const client=await page.context().newCDPSession(page)
  await page.evaluate(async({gpu,multiplayer,automatic,night,city})=>{
    const {Driving}=await import('./driving.js')
    const {cityDriver}=city?await import('./tests/city-driver.js'):{}
    const {nextLight}=city?await import('./city-hud.js'):{}
    const route={lap:1,metres:0}
    let cityClick,firstCityWork
    if(city)document.querySelector('#drive').addEventListener('click',()=>{
      cityClick=performance.now()
    },{capture:true,once:true})
    let trafficCount,ultra,waiting=0,continuousStop=0,longestStop=0
    const {BufferGeometry}=await import('three')
    const {controls,stageDriver}=await import('./tests/lap-driver.js')
    const {forestDriver}=await import('./tests/eifel-drive.mjs')
    const {motionIntervals}=await import('./tests/motion-intervals.js')
    const {sceneTiming,gpuSamples,countyInventory}=await import('./tests/scene-timing.js')
    const inventory=city?.county?countyInventory(BufferGeometry):null
    const {step,render}=Driving.prototype,canvas=document.querySelector('#view')
    let first,start,prevTime,triangles=0,calls=0,info,scene,lap
    let width,height,economy,layout,detail,graphics,rivalDetail
    let timing
    let changed=0,ghost=0,distance=0,damage=0,invalid=false
    let worst=0,worstAt,donuts,replayClips=0,recorded
    let lobby,gridStart
    const received={},arrivals={},sends=motionIntervals(),grid={frames:0,worstWorkMs:0}
    let views=0,full=0,shell=0,silhouette=0,inView=0
    let worstAge=0,beyond100=0,beyond300=0
    const frameTimes=[],workTimes=[],laps=[]
    // Aggregate individual intervals, never average window percentiles.
    // Bin in tenths of a millisecond with one overflow bin at 1 second.
    const histogram=new Uint32Array(10001)
    // Three assigns consecutive geometry IDs. Count constructions between
    // samples independently of first uploads, excluding these empty probes.
    // A slightly different racing line can reveal an already built crowd
    // section or tree for the first time several laps into Monaco.
    const firstId=new BufferGeometry().id
    let probes=0
    // A prime interval avoids repeatedly sampling the same side of an
    // alternating mirror refresh. Read each query on a later frame.
    const gl=canvas.getContext('webgl2')
    // A linked but unused program can still force a synchronous driver
    // query the first time it appears in a puddle or mirror. The total
    // program count alone misses these stalls.
    let shaderChecks=0
    if(multiplayer){
      const log=gl.getProgramInfoLog
      gl.getProgramInfoLog=function(program){
        if(info)shaderChecks++
        return log.call(this,program)
      }
    }
    let timer=gpu&&gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const pending=[],durations=gpuSamples()
    let counter=0,query
    function beginTimer(){
      if(gl.getParameter(timer.GPU_DISJOINT_EXT)){
        for(const {q} of pending)gl.deleteQuery(q)
        pending.length=0
      }
      while(pending.length&&gl.getQueryParameter(pending[0].q,gl.QUERY_RESULT_AVAILABLE)){
        const {q,label}=pending.shift()
        durations.record(label,gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)
        gl.deleteQuery(q)
      }
      if(pending.length>=4)return
      query=gl.createQuery()
      if(query)gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
    }
    window.readSections=()=>laps.flatMap(sections=>Object.values(sections))
    window.sampleElapsed=()=>prevTime-start
    let work=0
    Driving.prototype.render=function(...args){
      const result=render.apply(this,args)
      if(gridStart!==undefined){
        const ms=performance.now()-gridStart
        grid.frames++
        grid.worstWorkMs=Math.max(grid.worstWorkMs,+ms.toFixed(1))
        grid.programs=this.world.renderer.info.programs.length
        gridStart=undefined
        return result
      }
      if(query){
        gl.endQuery(timer.TIME_ELAPSED_EXT)
        pending.push({q:query,label:timing.gpuLabel()})
        query=null
      }
      // Wall time from simulation entry through WebGL submission. This
      // excludes the HUD and any subsequent GPU or browser scheduling.
      work=performance.now()-prevTime
      if(city&&info)firstCityWork??=work
      if(lobby&&this.world.rival?.rivals){
        views++
        let age=0
        for(const {car} of this.world.rival.rivals.values()){
          if(car.view.root.visible)full++
          else if(car.far.visible)shell++
          else if(car.ghost.visible)silhouette++
          if(car.lod.inView)inView++
          // Compare playback to the latest known pose on the same race
          // timeline. After 300 ms the predictor starts easing to a stop.
          if(!car.last.finished)age=Math.max(age,car.motion.time-car.last.elapsed)
        }
        worstAge=Math.max(worstAge,age)
        if(age>.1)beyond100++
        if(age>.3)beyond300++
      }
      return result
    }
    window.readSample=last=>{
      const frames=frameTimes.length
      if(!frames)throw Error('The game produced no frames in this sample')
      if(gl.drawingBufferWidth!==width||gl.drawingBufferHeight!==height)
        throw Error('WebGL drawing buffer does not match the requested canvas size')
      frameTimes.sort((a,b)=>a-b)
      workTimes.sort((a,b)=>a-b)
      const percentile=(p,list=frameTimes)=>+list[Math.ceil(frames*p)-1].toFixed(2)
      const prints=scene.children.filter(o=>o.name==='Displaced dirt'||o.name==='Compressed snow').length
      probes++
      const created=new BufferGeometry().id-firstId-probes
      const stats={s:+((prevTime-first)/1000).toFixed(2),lap,distance,damage,invalid,frames,
        fps:+(1000*frames/(prevTime-start)).toFixed(2),
        p95:percentile(.95),p99:percentile(.99),workP95:percentile(.95,workTimes),worst:percentile(1),worstAt,
        stalls:frameTimes.filter(dt=>dt>30).length,width,height,economy,changed,ghost,
        triangles:Math.round(triangles/frames),calls:Math.round(calls/frames),
        layout,detail,graphics,rivalDetail,night:!!scene.userData.night,prints,created,programs:info.programs.length,...info.memory}
      if(inventory)stats.residentBlocks=inventory(scene,last)
      stats.over50=frameTimes.filter(dt=>dt>50).length
      for(const ms of frameTimes)histogram[Math.min(10000,Math.round(ms*10))]++
      if(last){
        const total=histogram.reduce((n,x)=>n+x)
        function quantile(p){
          let remaining=Math.ceil(total*p)
          for(let i=0;i<histogram.length;i++){
            remaining-=histogram[i]
            if(remaining<=0)return i/10
          }
        }
        stats.overall={p95:quantile(.95),p99:quantile(.99)}
      }
      const {sizes,reflections,changes:transitions,internal}=timing.sample(last)
      Object.assign(stats,{sizes,reflections})
      if(city){
        if(start===first)stats.launch={clickToStepMs:+(first-cityClick).toFixed(1),
          firstWorkMs:+firstCityWork.toFixed(1)}
        Object.assign(stats,{district:city.district,trafficCount,ultra,stoppedSeconds:+waiting.toFixed(2),
          longestStopSeconds:+longestStop.toFixed(2)})
        waiting=0
      }
      if(last)timing=null
      if(automatic){
        const tiers=[0,0,0,0,0]
        for(const s of sizes)tiers[s.level]+=s.frames
        Object.assign(stats,{tiers,internal,transitions})
      }else if(transitions)throw Error('Scene size or multisample setting changed during fixed rendering')
      if(window.wheelStats)stats.wheel=window.wheelStats()
      if(donuts!==undefined)Object.assign(stats,{donuts,replayClips,recorded})
      if(lobby){
        if(!views)throw Error('Missing multiplayer camera samples')
        const perView=n=>+(n/views).toFixed(3)
        stats.network={host:lobby.host,contact:lobby.contact,connected:lobby.connected,
          sent:lobby.sent,received,grid,shaderChecks,
          rivalsPerView:{full:perView(full),shell:perView(shell),silhouette:perView(silhouette),inView:perView(inView)},
          prediction:{views,maxMs:+(1000*worstAge).toFixed(1),beyond100,beyond300},
          intervals:{sent:sends.sample(),
            received:Object.fromEntries(Object.entries(arrivals).map(([seat,log])=>[seat,log.sample()]))}}
        views=full=shell=silhouette=inView=worstAge=beyond100=beyond300=shaderChecks=0
      }
      if(gpu){
        stats.gpu=timer?durations.sample():null
        if(last){
          timer=null
          for(const {q} of pending)gl.deleteQuery(q)
          pending.length=0
        }
      }
      frameTimes.length=workTimes.length=triangles=calls=changed=ghost=worst=0
      start=prevTime
      return stats
    }
    // A slow render can span several physics ticks. Keep the test driver's
    // steering cadence independent of those stalls so repeated laps exercise
    // the same turns. Only the player's keys are supplied by this test.
    function drive(trial){
      const {car,track,beginStep}=trial
      // Use the more frequent steering corrections on Bahrain too. Its
      // tight switchbacks otherwise send the driver into the sand.
      const technical=(track.id==='eifel'||track.id==='bahrain')&&forestDriver(track,car.wetness)
      if(city&&!!track.county!==(city.district==='trigate'))throw Error('Unexpected City Driving layout')
      const guide=city&&cityDriver(track,nextLight,route,city.district==='aparo')
      const stage=!guide&&track.surface&&stageDriver(track,car.wetness)
      // Shorter corrections keep repeated jump landings on course.
      const interval=stage?4:12
      let tick=0,keys={steer:1,throttle:1}
      trial.beginStep=function(){
        if(guide){
          if(tick%8===0)keys=guide(trial)
        }else if(technical)keys=technical(trial)
        else if(!trial.drift&&tick%interval===0)keys=stage?stage(trial):
          controls(track,car.x,car.z,car.yaw,car.speed,trial.road.s,car.wetness,car.spec)
        tick++
        return beginStep.call(trial,keys)
      }
    }
    Driving.prototype.step=function(dt,input){
      const {car:c,trial:t,world}=this
      // The city can draw traffic under the loading screen with step(0).
      // Report that wait separately. Time every frame once controls open.
      if(city&&!info&&!document.querySelector('#mapLoading').hidden)return step.call(this,dt,input)
      const now=performance.now()
      if(multiplayer){
        // A guest may warm a new circuit before the room is ready. Keep
        // the shared countdown and its first render out of the lap clock.
        const race=world.rival
        if(!race)return step.call(this,dt,input)
        if(!lobby){
          lobby=race.net.lobby
          const send=lobby.send
          lobby.send=function(state){
            const sent=send.call(this,state)
            if(sent)sends.mark(this.lastSent)
            return sent
          }
          const receive=lobby.events.onState
          lobby.events.onState=(state,seat)=>{
            const log=arrivals[seat]??=motionIntervals()
            log.mark(performance.now())
            received[seat]=(received[seat]??0)+1
            receive(state,seat)
          }
        }
        if(race.time<0){
          gridStart=now
          return step.call(this,dt,input)
        }
      }
      if(!info){
        if(multiplayer)window.racing=true
        info=world.renderer.info
        scene=world.scene
        timing=sceneTiming(world,canvas)
        info.autoReset=false
        width=canvas.width;height=canvas.height;economy=world.economy
        layout=world.track.id;detail=world.track.mapDetail
        graphics=this.graphics;rivalDetail=this.rivalDetail
        first=start=now
        drive(t)
      }else{
        const interval=now-prevTime
        timing?.interval(interval)
        frameTimes.push(interval)
        workTimes.push(work)
        if(city){
          if(c.speed<.5){
            waiting+=interval/1000
            continuousStop+=interval/1000
            longestStop=Math.max(longestStop,continuousStop)
          }else continuousStop=0
        }
        if(city||!t.drift&&t.approachTicks===null){
          const sections=laps[lap]??={}
          const start=200*Math.floor((city?route.metres:t.road.s)/200)
          const row=sections[start]??={lap,start,frames:0,ms:0,stalls:0,work:0}
          row.frames++
          row.ms+=interval
          row.work+=work
          if(interval>30)row.stalls++
        }
        if(interval>worst){
          worst=interval
          worstAt={s:+((now-first)/1000).toFixed(2),lap,metres:Math.round(city?route.metres:t.road.s),
            calls:info.render.calls,workMs:+work.toFixed(2)}
        }
        calls+=info.render.calls
        triangles+=info.render.triangles
        if(this.ghost.group.visible)ghost++
      }
      if(automatic){
        const q=world.scene.userData.quality
        if(!q||q.level<0||q.level>4||q.width>width||q.height>height)throw Error('Invalid automatic quality')
      }else if(world.scene.userData.quality)throw Error('Automatic scene scaling in a fixed-resolution drive')
      if(canvas.width!==width||canvas.height!==height||!automatic&&world.economy!==economy||
        world.track.id!==layout||world.track.mapDetail!==detail||
        this.graphics!==graphics||this.rivalDetail!==rivalDetail||!!scene.userData.night!==night||
        night&&!this.headlights)changed++
      prevTime=now
      info.reset()
      if(timer&&counter++%31===0&&!gl.getQuery(timer.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))beginTimer()
      const ticks=t.approachTicks??t.ticks
      step.call(this,dt,input)
      if(t.drift){
        donuts=t.drift.donuts
        if(t.ticks<ticks)replayClips++
        recorded=t.frames.length/3
      }
      lap=city?route.lap:t.lap
      distance=Math.round(city?t.distance:t.raceDistance)
      if(city){
        trafficCount=world.track.tour.traffic.cars.length
        ultra=world.track.ultra
        if(!!c.wetness!==!!city.rain||!!scene.userData.gotham4K!==city.gotham4K)changed++
      }
      damage=c.damage
      invalid=t.hadInvalidLap||t.invalid
    }
  },{gpu,multiplayer:!!room,automatic,night,city:city&&{rain,district,county:!!city.county,gotham4K:!!city.gotham4K}})
  const samples=[]
  const report=row=>console.log(JSON.stringify(room?.seat===undefined?row:{...row,seat:room.seat}))
  // Also time a low-frequency timer outside Chrome. A large delay here
  // identifies interruptions that extend beyond the game's render loop.
  const period=250,delay=monitorEventLoopDelay({resolution:period})
  let requests=0,completed=false
  const send=room&&new URL('_race/send',room.site).href
  const request=req=>{if(req.url()!==send||req.method()!=='POST')requests++}
  try{
    if(offline)await page.context().setOffline(true)
    if(room){
      await room.start(page)
      await page.waitForFunction(()=>window.racing)
    }
    if(city){
      // City art and traffic load on demand. Count any requests *during*
      // driving from the point the game hands control to the driver.
      await page.click('#chooseTrack')
      await page.click('[data-circuit="'+trackId+'"]')
      await page.selectOption('#cityOrigin',district)
      await page.click('#cityVisuals label:has(input[value="'+(city.plus?'ultra':mapDetail)+'"])')
      await page.click('#cityDensity label:has(input[value="'+city.traffic+'"])')
      await page.click('#cityStart')
      if(city.gotham4K){
        await page.click('#garage [data-open=settings]')
        await page.click('#displayTab')
        await page.check('#gotham4K')
        await page.click('#dismiss')
      }
      await page.click('#drive')
      await page.waitForSelector('body[data-mode="drive"]',{timeout:60000})
    }
    page.on('request',request)
    if(!room&&!city)await page.click(ai?'#aiStart':'#drive')
    delay.enable()
    for(let i=0;i<windows;i++){
      await page.waitForTimeout(seconds*1000)
      // The host timer can expire while the laptop is asleep. Count
      // only time covered by actual animation intervals in this window.
      await page.waitForFunction(ms=>window.sampleElapsed()>=ms,seconds*1000,
        {timeout:Math.max(60000,seconds*2000)})
      const stats=await page.evaluate(last=>window.readSample(last),i===windows-1)
      const timerLagMs=+Math.max(0,delay.max/1e6-period).toFixed(1)
      delay.reset()
      if(room)stats.network.peers=await room.sample(stats.network)
      const heap=await client.send('Runtime.getHeapUsage')
      const {nodes,jsEventListeners}=await client.send('Memory.getDOMCounters')
      const row={...stats,timerLagMs,heapMiB:+(heap.usedSize/1048576).toFixed(1),
        buffersMiB:+(heap.backingStorageSize/1048576).toFixed(1),nodes,jsEventListeners,requests}
      report(row)
      if(city?.county)assert.ok(row.residentBlocks>0&&row.residentBlocks<=row.geometries,'County block inventory')
      assert.equal(row.sizes.reduce((n,s)=>n+s.frames,0),row.frames,'Scene draw count')
      assert.equal(Object.values(row.reflections).reduce((n,r)=>n+r.stalls,0),row.stalls,'Reflection stall count')
      if(wheel)assert.ok(stats.wheel?.turns>0,'No live wheel movement during the sample')
      if(automatic)assert.ok(row.layout===trackId&&row.detail===mapDetail&&row.graphics==='max'&&row.rivalDetail==='quality')
      if(resolution){
        const {width,height}=resolution
        assert.deepEqual(row.sizes,[{...resolution,level:null,frames:row.frames}],
          'Expected fixed scene dimensions and antialiasing throughout the window')
        assert.ok(row.width===width&&row.height===height&&!row.economy&&!row.changed&&
          row.layout===trackId&&row.detail===mapDetail&&row.graphics==='max'&&row.rivalDetail==='quality',
          'Expected '+trackId+' at '+width+' × '+height+' with maximum graphics and Quality rivals')
      }
      samples.push(row)
      if(output&&(i===0||i===windows-1))await page.screenshot({path:output+'-'+row.s+'.png'})
    }
    report(driveSummary(samples))
    if(!drift){
      const sections=await page.evaluate(()=>window.readSections())
      report(lapReport(sections,samples.at(-1).lap))
    }
    const trend=compareWindows(samples)
    if(trend)report(trend)
    // An online race cannot pause. Measure idle frames back in the lobby.
    if(wheel){
      assert.match(await page.textContent('#addWheel'),/F8/,'Phone disconnected during timed drive')
      await page.keyboard.press('F8')
    }
    await page.keyboard.press('Escape')
    await page.waitForSelector('#pausePanel')
    if(room){
      await page.click('#leaveRace')
      await page.waitForSelector('#lobbyReset')
    }
    const pausedFps=await page.evaluate(async()=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      for(let i=0;i<5;i++)await frame()
      const begin=await frame()
      let now=begin,count=0
      while(now-begin<2000){now=await frame();count++}
      return +(count*1000/(now-begin)).toFixed(2)
    })
    report(room?{lobbyFps:pausedFps}:{pausedFps})
    // Querying the context can stall the driver. Check once after timing.
    const healthy=await page.evaluate(()=>{
      const gl=document.querySelector('#view').getContext('webgl2')
      return !gl.isContextLost()&&gl.getError()===gl.NO_ERROR
    })
    assert.ok(healthy,'WebGL error or lost context during the drive')
    assert.equal(requests,0)
    assert.ok(samples.at(-1).s>=windows*seconds,'Drive ended before the requested duration')
    assert.ok(samples.every(row=>!row.changed),'Resolution, detail or lighting changed during the drive')
    if(drift){
      assert.ok(samples.at(-1).donuts>samples[0].donuts,'Continued drifting')
      assert.ok(samples.every(r=>r.recorded<=9001),'Replay recording is bounded')
      assert.ok(samples.at(-1).replayClips>=Math.floor((windows*seconds-30)/900),'Rotated the replay')
    }else if(city){
      const {clickToStepMs,firstWorkMs}=samples[0].launch
      assert.ok(clickToStepMs>0&&firstWorkMs>=0,'Missing city launch timing')
      assert.ok(samples.every(r=>r.ultra===city.plus&&
        (city.traffic==='empty'?r.trafficCount===0:r.trafficCount>0)),'City graphics or traffic mismatch')
      assert.ok(samples.at(-1).distance>windows*seconds*3,'City driver stopped')
      // Two 28-second signal cycles can straddle several sample windows.
      // A parked driver can hide rendering stalls later in the run.
      assert.ok(samples.at(-1).longestStopSeconds<60,'City driver stopped for a minute')
    }else{
      const lapLimit=trackId==='tsukuba'?120:trackId==='eifel'?540:270
      assert.ok(samples.at(-1).lap>=1+Math.floor(windows*seconds/lapLimit),'Completed timed laps')
    }
    // The first ghost can add depth and color programs. Long layouts
    // upload tiles on demand. Tire prints can also start late on a trip
    // into the sandy runoff at Bahrain, so check their pool separately.
    // The cities stream new surfaces until the route has been covered.
    // A short city run still reports counts, but cannot prove stability.
    const firstVisit=city?samples.find(row=>row.lap>1):samples[0]
    if(firstVisit)for(const field of ['programs','textures'])
      assert.ok(samples.at(-1)[field]<=firstVisit[field]+2,'Stable '+field)
    assert.ok(samples.every(row=>row.prints<=64),'Bounded tire print buffers')
    const warm=['mesa','kelo','eifel','monaco'].includes(trackId)?2:1
    const loaded=city?firstVisit:samples.find(row=>row.lap>=warm)
    if(loaded)assert.ok(stableGeometry(loaded,samples.at(-1)),
      'Geometry allocations and GPU count both grew after warmup')
    assert.ok(!trend?.degraded,'Late frame pacing degraded: '+JSON.stringify(trend))
    completed=true
    return samples
  }finally{
    delay.disable()
    page.off('request',request)
    // Preserve the actual failure when Chrome or its renderer has exited.
    if(!page.isClosed()){
      try{
        if(offline)await page.context().setOffline(false)
        await client.detach()
        if(completed&&!room&&!wheel){
          await page.reload()
          await page.click('#skipWheel',{timeout:60000})
        }
      }catch(error){if(completed)throw error}
    }
  }
}
