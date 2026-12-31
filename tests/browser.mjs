import {minimapTest} from './minimap.mjs'
import {chooseTrack} from './track-menu.mjs'
import {chooseWeather} from './weather.mjs'

// Optional integration check. Requires a local server and an existing Playwright.
// Run in a fresh browser context. Inputs are digital keyboard events. No
// telemetry or test hooks are exposed by the game.
async function installLapDriver(p,{excursion=false,watchGhost=false}={}){
  await p.evaluate(async ({excursion,watchGhost})=>{
    const {Driving}=await import('./driving.js'),track=await import('./layout.js')
    const step=Driving.prototype.step, down=new Set()
    const status=window.lapTest={cues:[],started:0,distance:0,peak:0,frames:0,delays:[],off:0,lap:0,onGrass:false}
    const getKey=(code,on)=>{
      if(on===down.has(code))return
      if(on)down.add(code);else down.delete(code)
      window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,bubbles:true}))
    }
    let prev=0,lastTicks=-8
    Driving.prototype.step=function(dt,input){
      step.call(this,dt,input)
      const {car:c,trial:t}=this
      if(!t.running)return
      if(t.approachTicks!==null){
        const cue=document.getElementById('startCount').textContent
        if(!document.getElementById('startCue').hidden&&cue!==status.cues.at(-1))status.cues.push(cue)
        if(t.elapsed||t.ticks||t.canReplay||this.ghost.group.visible||
            document.getElementById('time').textContent!=='0:00.000')status.earlyStart=true
      }else{
        const now=performance.now()
        if(!status.started){
          status.started=now
          status.entrySpeed=Math.round(t.telemetry[0].speed*3.6)
        }
        if(prev)status.delays.push(now-prev)
        prev=now
        status.frames++
        status.distance=t.distance
        status.lap=t.lap
        status.peak=Math.max(status.peak,c.speed*3.6)
        status.off=Math.max(status.off,Math.abs(t.road.lateral)/t.road.halfWidth)
        if(c.tireContacts.every(tire=>tire?.surface==='grass'))status.onGrass=true
        if(watchGhost && this.ghost.group.visible && this.ghost.material.opacity>0 &&
            Math.hypot(this.pose.car.x-this.replay.x,this.pose.car.z-this.replay.z)<1){
          status.savedGhostSeen=true
          for(const code of down)getKey(code,false)
          Driving.prototype.step=step
          return
        }
      }
      if(t.lap===2){
        if(!status.best){status.best=t.best;status.end=prev;status.n=status.delays.length;status.invalid=t.ghost.length===0}
        getKey('KeyW',false);getKey('KeyS',c.speed>.65);getKey('KeyD',false);getKey('KeyA',false)
        status.visible=this.ghost.group.visible;return
      }
      // Steer through the final bend before the lap clock starts.
      const s=t.road.s,ticks=t.approachTicks??t.ticks
      if(ticks>=lastTicks&&ticks<lastTicks+8)return
      lastTicks=ticks
      const aim=track.sample(s+4+c.speed*.67)
      // Drive out onto the left verge of the back straight, then rejoin.
      if(excursion&&s>1290&&s<1510){
        const offset=-8*Math.min(1,(s-1290)/65,(1510-s)/85)
        aim.x+=offset*aim.nx;aim.z+=offset*aim.nz
      }
      const error=Math.sin(Math.atan2(c.x-aim.x,c.z-aim.z)-c.yaw)
      let target=excursion&&s>1230&&s<1530?22:80
      for(let i=0;i<=250;i+=5){
        const turn=track.sample(s+i+2.5).yaw-track.sample(s+i-2.5).yaw
        const curvature=Math.max(.001,Math.abs(Math.sin(turn))/5)
        target=Math.min(target,Math.sqrt((c.wetness?5.1:7.2)/curvature+(c.wetness?9.5:12.8)*Math.max(0,i-10)))
      }
      getKey('KeyW',c.speed<target-.8)
      getKey('KeyS',c.speed>target+.8)
      getKey('KeyA',error>.027)
      getKey('KeyD',error<-.027)
    }
  },{excursion,watchGhost})
}

export async function lapTest(p,{rain=false,output='screenshots',excursion=false}={}){
  const shot=title=>output&&p.screenshot({path:output+'/'+title+(rain?'-wet':'')+'.png'})
  await p.waitForSelector('#drive',{timeout:60000})
  if(await p.isVisible('#skipWheel'))await p.click('#skipWheel')
  await chooseTrack(p,'tsukuba','performance')
  await p.waitForTimeout(420)
  if(!rain)await shot('garage')
  if(rain)await chooseWeather(p,'rain')
  await installLapDriver(p,{excursion})
  await p.click('#drive');await p.waitForSelector('#hud')
  await p.mouse.move(500,420);await p.waitForTimeout(1200);await shot('rolling-start')
  await minimapTest(p)
  await p.waitForFunction(()=>lapTest.started&&!document.getElementById('lineSpeed').hidden,null,{timeout:45000})
  const {cues,entrySpeed,earlyStart}=await p.evaluate(()=>lapTest)
  if(earlyStart)throw Error('Timing or ghost started before the line')
  if(cues.join()!=='3,2,1,GO')throw Error('Unexpected rolling countdown: '+cues)
  if(!entrySpeed||Number(await p.textContent('#entrySpeed'))!==entrySpeed)throw Error('Wrong start speed')
  for (const n of [213,548,795,1240,1390,1502,1702,2000,2045]){
    await p.waitForFunction(d=>lapTest.distance>d||lapTest.lap===2,n,{timeout:38000})
    console.log(await p.evaluate(()=>[lapTest.distance,lapTest.peak,lapTest.off,document.querySelector('#time').innerText]))
    if([213,795,1502,2000].includes(n)||excursion&&n===1390)await shot('corner-'+n)
  }
  await p.waitForTimeout(300)
  await shot('finish')
  await p.waitForTimeout(4000)
  await shot('ghost')
  const result=await p.evaluate(()=>{
    const {delays,...v}=lapTest,m=delays.slice(0,v.n).sort((a,b)=>a-b)
    return {...v,fps:v.n*1000/(v.end-v.started),p95:m[Math.floor(v.n*.95)],p99:m[Math.floor(v.n*.99)],long:m.filter(i=>i>34).length}
  })
  if(result.lap!==2||result.invalid||!result.best)throw Error('No valid ghost recorded')
  if(excursion&&!result.onGrass)throw Error('All four tires must reach the grass')
  return result
}

// Use a fresh profile so the new lap must become the first saved ghost.
export async function lapTimesTest(p,options={}){
  const result=await lapTest(p,{...options,excursion:true})
  const last=await p.innerText('#lastTime')
  if(!last||last!==await p.innerText('#best'))throw Error('Missing last lap or personal best')
  for(const menu of ['pausePanel','garage']){
    if(menu==='pausePanel')await p.keyboard.press('Escape')
    else {await p.reload();await p.click('#skipWheel')}
    await p.click('#'+menu+' [data-open=times]',{timeout:30000})
    const condition=menu==='garage'?'all':options.rain?'wet':'dry'
    if(await p.getAttribute('[data-condition="'+condition+'"]','aria-pressed')!=='true'||
       await p.innerText('#timesTable tbody tr:first-child td:nth-child(2)')!==last)
      throw Error('Incorrect lap time or weather in '+menu)
    if(options.output)await p.screenshot({path:options.output+'/'+menu+'-times.png'})
  }
  await p.keyboard.press('Escape')
  // Repeat the approach and verify the saved ghost while it still overlaps the car.
  await installLapDriver(p,{watchGhost:true})
  await p.click('#drive')
  await p.waitForSelector('#hud')
  await p.waitForFunction(time=>document.querySelector('#best').innerText===time,last,{timeout:4000})
  await p.waitForFunction(()=>lapTest.savedGhostSeen,null,{timeout:45000})
  if(await p.evaluate(()=>lapTest.earlyStart))throw Error('Saved ghost or clock started before the line')
  return result
}

// Independent scale check on a fresh page. Settle at a rolling 100 km/h
// with an analog gas pedal, then time real crossings of the 150/50 boards.
// World coordinates are measured separately from projected lap distance.
export async function speedTest(p) {
  await p.waitForSelector('#drive', {timeout:30000})
  if(await p.isVisible('#skipWheel'))await p.click('#skipWheel')
  await chooseTrack(p,'tsukuba','performance')
  await p.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    const audit = window.speedAudit = {crossings:[], min:Infinity, max:0, error:0}
    const target = 100 / 3.6
    let prev
    Driving.prototype.step = function(dt, input) {
      const {car:c, trial} = this
      if (!prev) {
        // Isolate the straight-line calibration from the solo approach.
        trial.reset()
        this.ride.followYaw = c.yaw
        this.pose.capture(c, this.ride)
        c.manual = true
        c.gear = 3
        c.speed = c.forwardSpeed = target
        c.vz = -target
        c.rpm = c.rpmPerMps(3) * target
        c.throttle = .116
      }
      const throttle = Math.max(0, Math.min(1, .116 + 1.4 * (target + c.vz)))
      step.call(this, dt, {...input, throttle})
      const now = performance.now(), s = -c.z
      if (prev && s >= 62 && !audit.finished) {
        const speed = Number(document.querySelector('#speed').innerText)
        audit.min = Math.min(audit.min, speed)
        audit.max = Math.max(audit.max, speed)
        audit.error = Math.max(audit.error, Math.abs(trial.distance - s))
        for (const mark of [62,112,162]) {
          if (prev.s >= mark || s < mark) continue
          const f = (mark - prev.s) / (s - prev.s)
          audit.crossings.push({
            mark,
            wall:prev.now + f * (now - prev.now),
            sim:prev.time + f * (trial.elapsed - prev.time)
          })
        }
        audit.finished = s >= 162
      }
      prev = {now, s, time:trial.elapsed}
    }
  })
  await p.click('#drive')
  await p.waitForSelector('#hud')
  await p.waitForFunction(() => window.speedAudit.finished, null, {timeout:20000})
  const {crossings,min,max,error} = await p.evaluate(() => window.speedAudit)
  const wallSeconds = (crossings[2].wall - crossings[0].wall) / 1000
  const seconds = crossings[2].sim - crossings[0].sim
  if (min !== 100 || max !== 100 || Math.abs(seconds - 3.6) > .01 || error > .001)
    throw Error('HUD speed or projected track distance disagrees with world motion')
  return {min, max, seconds, wallSeconds, error}
}

// Coast in second after handoff so automatic shifts can't mask a binding.
async function checkShifts(p, up, down, unusedUp, unusedDown) {
  await p.click('#drive', {timeout:30000})
  await p.waitForSelector('#hud[data-hints=driving]')
  const steps = [[unusedUp,'2 AT'], [up,'3 MT'], [unusedDown,'3 MT'], [down,'2 MT'], ['m','2 AT']]
  for (const [key, expected] of steps) {
    await p.keyboard.press(key.toLowerCase())
    // Wait through one 30 ms HUD refresh even for keys that should do nothing.
    const actual = await p.evaluate(() => new Promise(resolve => {
      const start = performance.now()
      requestAnimationFrame(function read(now) {
        if (now-start < 30) return requestAnimationFrame(read)
        resolve(['gearNum','auto'].map(id => document.getElementById(id).innerText).join(' '))
      })
    }))
    if (actual !== expected) throw Error(`Pressed ${key}, expected ${expected}, saw ${actual}`)
    if (key === up && await p.textContent('#notice') !== `Manual · ${up} up / ${down} down`)
      throw Error('Manual shift notice disagrees with the keyboard settings')
  }
}

export async function rocketHintTest(p) {
  await p.waitForSelector('#drive', {timeout:60000})
  if(await p.isVisible('#skipWheel'))await p.click('#skipWheel')
  const hint = p.locator('#rocketHint')
  for (const car of ['batmobile','r35']) {
    await p.click('#cars')
    await p.click(`#carOptions [data-car="${car}"]`)
    await p.click('#drive')
    await p.waitForSelector('#hud[data-hints=ready]')
    if (await hint.isVisible()) throw Error('Rocket hint appeared before GO')
    await p.waitForSelector('#hud[data-hints=driving]')
    if (car === 'r35') {
      if (await hint.isVisible()) throw Error('Rocket hint carried over to the GT-R')
      return
    }
    await hint.waitFor({state:'visible'})
    if (await hint.locator('kbd').innerText() !== 'Left Shift') throw Error('Wrong rocket key')
    await p.keyboard.press('ShiftLeft')
    await hint.waitFor({state:'hidden'})
    await p.keyboard.press('ShiftLeft')
    await hint.waitFor({state:'visible'})
    await p.keyboard.press('Escape')
    await p.click('#pauseGarage')
  }
}

export async function shiftTest(p) {
  async function checkBindings(up, down) {
    for (const [id, key] of [['shiftUp', up], ['shiftDown', down]]) {
      if (await p.inputValue('#'+id) !== key || await p.textContent('#'+id+'Key') !== key ||
          await p.textContent('#'+id+'Tip') !== key) throw Error(`Inconsistent ${id} binding, expected ${key}`)
    }
  }
  await p.waitForSelector('#drive', {timeout:30000})
  if(await p.isVisible('#skipWheel'))await p.click('#skipWheel')
  await checkBindings('K','J')
  await checkShifts(p, 'K','J','E','Q')
  await p.keyboard.press('Escape')
  await p.click('#pausePanel [data-open=settings]')
  await p.click('#controlsTab')
  const reserved = await p.$$eval('.shiftKeys option', options =>
    options.some(option => 'WASDCHMPR'.includes(option.value)))
  if (reserved) throw Error('A gear selector offers an existing driving shortcut')
  await p.selectOption('#shiftUp', 'J')
  await p.reload()
  await p.waitForSelector('#drive', {timeout:30000})
  if(await p.isVisible('#skipWheel'))await p.click('#skipWheel')
  await checkBindings('J','K')
  await p.click('[data-open=settings]')
  await p.click('#controlsTab')
  await p.selectOption('#shiftDown', 'J')
  await checkBindings('K','J')
  await p.selectOption('#shiftUp', 'E')
  await p.selectOption('#shiftDown', 'Q')
  await p.reload()
  await p.waitForSelector('#drive', {timeout:30000})
  if(await p.isVisible('#skipWheel'))await p.click('#skipWheel')
  await checkBindings('E','Q')
  await checkShifts(p, 'E','Q','K','J')
}
