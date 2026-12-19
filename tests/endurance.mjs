// Playwright harness for a fresh Chromium page, already at the game URL.
// Keep only one sample window. Profiling must not grow with the lap count.
import assert from 'node:assert/strict'

export async function endurance(page,{car=0,trackId='tsukuba',rain=false,windows=12,seconds=30,offline=false,output}={}){
  await page.waitForSelector('#drive',{timeout:60000})
  await page.click('#chooseTrack')
  await page.click('[data-circuit="'+trackId+'"]')
  await page.waitForSelector('#drive',{timeout:60000})
  if(car){
    await page.click('#cars')
    await page.locator('#carOptions [data-car]').nth(car).click()
    await page.waitForSelector('#drive',{timeout:60000})
  }
  assert.equal(await page.getAttribute('#cars','value'),String(car))
  if(rain)await page.click('#weather')
  const client=await page.context().newCDPSession(page)
  if(offline)await page.context().setOffline(true)
  let requests=0
  const request=()=>requests++
  page.on('request',request)
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const step=Driving.prototype.step
    let lastTicks=-12,keys={},start,prevTime,triangles=0,calls=0,info,lap
    const frameTimes=[]
    window.readSample=()=>{
      frameTimes.sort((a,b)=>a-b)
      const frames=frameTimes.length,now=performance.now()
      const stats={lap,fps:+(1000*frames/(now-start)).toFixed(2),
        p95:+frameTimes[Math.floor(frames*.95)].toFixed(2),
        stalls:frameTimes.filter(dt=>dt>30).length,width:document.querySelector('#view').width,
        triangles:Math.round(triangles/frames),calls:Math.round(calls/frames),
        programs:info.programs.length,...info.memory}
      frameTimes.length=triangles=calls=0
      start=now
      return stats
    }
    Driving.prototype.step=function(dt){
      const {car:c,trial:t,world}=this,track=t.track
      const s=t.road.s,now=performance.now()
      if(!info){
        info=world.renderer.info
        info.autoReset=false
        prevTime=start=now
      }
      frameTimes.push(now-prevTime)
      prevTime=now
      calls+=info.render.calls
      triangles+=info.render.triangles
      info.reset()
      const ticks=t.approachTicks??t.ticks
      if(ticks>=lastTicks+10||ticks<lastTicks){
        lastTicks=ticks
        const aim=track.sample(s+4+c.speed*.65)
        const error=Math.sin(Math.atan2(c.x-aim.x,c.z-aim.z)-c.yaw)
        let target=c.wetness&&track.length>5000?50:80
        for(let a=0;a<=(track.length>5000?520:250);a+=5){
          const turn=track.sample(s+a+2.5).yaw-track.sample(s+a-2.5).yaw
          target=Math.min(target,Math.sqrt((c.wetness?5.5:7.6)/Math.max(.001,Math.abs(Math.sin(turn))/5)
            +(c.wetness?10:13)*Math.max(0,a-9)))
        }
        keys={throttle:+(c.speed<target-.8),brake:+(c.speed>target+.8),steer:Math.abs(error)<.027?0:Math.sign(error)}
      }
      step.call(this,dt,keys)
      lap=t.lap
    }
  })
  const samples=[]
  try{
    await page.click('#drive')
    for(let i=0;i<windows;i++){
      await page.waitForTimeout(seconds*1000)
      const stats=await page.evaluate(()=>window.readSample())
      const heap=await client.send('Runtime.getHeapUsage')
      const {nodes,jsEventListeners}=await client.send('Memory.getDOMCounters')
      const row={s:(i+1)*seconds,...stats,heapMiB:+(heap.usedSize/1048576).toFixed(1),
        buffersMiB:+(heap.backingStorageSize/1048576).toFixed(1),nodes,jsEventListeners,requests}
      console.log(JSON.stringify(row))
      samples.push(row)
      if(output&&(i===0||i===windows-1))await page.screenshot({path:output+'-'+row.s+'.png'})
    }
    assert.equal(requests,0)
    assert.ok(samples.at(-1).lap>=Math.max(1,Math.floor(windows*seconds/(trackId==='tsukuba'?120:240))),'Completed timed laps')
    // A new ghost can compile a depth and color program. Listener totals
    // include temporary audio sources and are sampled for comparison only.
    for(const field of ['programs','textures','geometries'])
      assert.ok(samples.at(-1)[field]<=samples[0][field]+2,'Stable '+field)
    return samples
  }finally{
    page.off('request',request)
    if(offline)await page.context().setOffline(false)
    await client.detach()
    await page.reload()
  }
}
