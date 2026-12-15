// Optional integration check. Requires a local server and an existing Playwright.
// Run in a fresh browser context. Inputs are digital keyboard events. No
// telemetry or test hooks are exposed by the game.
export async function lapTest(p,{rain=false,output='screenshots'}={}){
  const key=p.keyboard
  const shot=title=>output&&p.screenshot({path:output+'/'+title+(rain?'-wet':'')+'.png'})
  await p.waitForSelector('#drive',{timeout:15000})
  await p.waitForTimeout(420)
  if(!rain)await shot('garage')
  if(rain)await p.click('#weather')
  await p.evaluate(async()=>{
    const {Driving}=await import('./driving.js'),track=await import('./layout.js')
    const step=Driving.prototype.step, down=new Set()
    const status=window.lapTest={started:0,distance:0,peak:0,frames:0,delays:[],off:0,lap:0}
    const getKey=(code,on)=>{
      if(on===down.has(code))return
      if(on)down.add(code);else down.delete(code)
      window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,bubbles:true}))
    }
    let prev=0,ticks=-1
    Driving.prototype.step=function(dt,input){
      step.call(this,dt,input)
      const {car:c,trial:t}=this
      if(!t.running)return
      const now=performance.now()
      if(!status.started)status.started=now
      if(prev)status.delays.push(now-prev)
      prev=now
      status.frames++
      status.distance=t.distance
      status.lap=t.lap
      status.peak=Math.max(status.peak,c.speed*3.6)
      status.off=Math.max(status.off,Math.abs(t.road.lateral)/t.road.halfWidth)
      if(t.lap===2){
        if(!status.best){status.best=t.best;status.end=now;status.n=status.delays.length;status.invalid=t.ghost.length===0}
        getKey('KeyW',false);getKey('KeyS',c.speed>.65);getKey('KeyD',false);getKey('KeyA',false)
        status.visible=this.ghost.group.visible;return
      }
      const s=t.road.s
      if(t.ticks<ticks+8)return
      ticks=t.ticks
      const aim=track.sample(s+4+c.speed*.67)
      const error=Math.sin(Math.atan2(c.x-aim.x,c.z-aim.z)-c.yaw)
      let target=80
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
  })
  await p.click('#drive');await p.mouse.move(500,420);await p.waitForTimeout(1200);await shot('starting-grid')
  await key.down('w')
  for (const n of [213,548,795,1240,1502,1702,2000,2045]){
    await p.waitForFunction(d=>lapTest.distance>d||lapTest.lap===2,n,{timeout:38000})
    console.log(await p.evaluate(()=>[lapTest.distance,lapTest.peak,lapTest.off,document.querySelector('#time').innerText]))
    if([213,795,1502,2000].includes(n))await shot('corner-'+n)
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
  return result
}

// Independent scale check on a fresh page. Settle at a rolling 100 km/h
// with an analog gas pedal, then time real crossings of the 150/50 boards.
// World coordinates are measured separately from projected lap distance.
export async function speedTest(p) {
  await p.waitForSelector('#drive', {timeout:30000})
  await p.evaluate(async () => {
    const {Driving} = await import('./driving.js')
    const step = Driving.prototype.step
    const audit = window.speedAudit = {crossings:[], min:Infinity, max:0, error:0}
    const target = 100 / 3.6
    let prev
    Driving.prototype.step = function(dt, input) {
      const {car:c, trial} = this
      if (!prev) {
        c.manual = true
        c.gear = 3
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
  await p.waitForFunction(() => window.speedAudit.finished, null, {timeout:20000})
  const {crossings,min,max,error} = await p.evaluate(() => window.speedAudit)
  const wallSeconds = (crossings[2].wall - crossings[0].wall) / 1000
  const seconds = crossings[2].sim - crossings[0].sim
  if (min !== 100 || max !== 100 || Math.abs(seconds - 3.6) > .01 || error > .001)
    throw Error('HUD speed or projected track distance disagrees with world motion')
  return {min, max, seconds, wallSeconds, error}
}

// Coast in first so automatic shifts can't mask a keyboard binding.
async function checkShifts(p, up, down, unusedUp, unusedDown) {
  await p.click('#drive', {timeout:30000})
  await p.keyboard.down('w')
  await p.waitForFunction(() => Number(document.querySelector('#speed').innerText) >= 20)
  await p.keyboard.up('w')
  const steps = [[unusedUp,'1 AT'], [up,'2 MT'], [unusedDown,'2 MT'], [down,'1 MT'], ['m','1 AT']]
  for (const [key, expected] of steps) {
    await p.keyboard.press(key.toLowerCase())
    // Read the next HUD update even for keys that should do nothing.
    const actual = await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() =>
      resolve(['gearNum','auto'].map(id => document.getElementById(id).innerText).join(' ')))))
    if (actual !== expected) throw Error(`Pressed ${key}, expected ${expected}, saw ${actual}`)
    if (key === up && await p.textContent('#notice') !== `Manual · ${up} up / ${down} down`)
      throw Error('Manual shift notice disagrees with the keyboard settings')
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
  await checkBindings('K','J')
  await checkShifts(p, 'K','J','E','Q')
  await p.keyboard.press('Escape')
  await p.click('#pausePanel [data-open=settings]')
  const reserved = await p.$$eval('.shiftKeys option', options =>
    options.some(option => 'WASDCHMPR'.includes(option.value)))
  if (reserved) throw Error('A gear selector offers an existing driving shortcut')
  await p.selectOption('#shiftUp', 'J')
  await p.reload()
  await p.waitForSelector('#drive', {timeout:30000})
  await checkBindings('J','K')
  await p.click('[data-open=settings]')
  await p.selectOption('#shiftDown', 'J')
  await checkBindings('K','J')
  await p.selectOption('#shiftUp', 'E')
  await p.selectOption('#shiftDown', 'Q')
  await p.reload()
  await p.waitForSelector('#drive', {timeout:30000})
  await checkBindings('E','Q')
  await checkShifts(p, 'E','Q','K','J')
}
