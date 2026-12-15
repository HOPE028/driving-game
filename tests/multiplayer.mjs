// Browser integration check. Give this two fresh pages at the same game
// URL, ideally in separate browser processes. Never print signaling data.
import assert from 'node:assert/strict'

export async function networkTest(host, guest) {
  const pages = [host, guest]
  const init = p => p.evaluate(async () => {
    const {Lobby, roomServer, inviteURL} = await import('./multiplayer.js')
    const test = window.raceTest = {packets:[], starts:[], inviteURL}
    test.lobby = new Lobby({
      onStatus: phase => { test.phase = phase },
      onPeer: async info => {
        await new Promise(resolve => setTimeout(resolve, 80))
        test.peer = info
      },
      onState: packet => test.packets.push(packet),
      onStart: target => {
        test.target = target
        test.starts.push(performance.timeOrigin + target)
      }
    })
    return roomServer
  })
  const [lan, other] = await Promise.all(pages.map(init))
  assert.equal(lan, other)
  const waitBoth = fn => Promise.all(pages.map(p => p.waitForFunction(fn, null, {timeout:30000})))
  try {
    const url = await host.evaluate(async () => {
      const code = await raceTest.lobby.create({car:'r35', paint:1, rain:true})
      if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw Error('Expected six digits')
      return raceTest.inviteURL(code)
    })
    assert.ok(/^#race=\d{6}$/.test(new URL(url).hash))
    await guest.evaluate(code => raceTest.lobby.join(code,
      {car:'countach', paint:0, rain:false}), url)
    await waitBoth(() => raceTest.phase === 'connected' && raceTest.peer?.rain)
    if (lan) {
      assert.equal(await guest.evaluate(async code => {
        const {Lobby} = await import('./multiplayer.js')
        const third = new Lobby()
        try {
          await third.join(code,{car:'r35', paint:1, rain:false})
          return false
        } catch { return true } finally { third.close() }
      }, url), true)
    }
    assert.equal(await host.evaluate(() => raceTest.peer.car), 'countach')
    assert.equal(await guest.evaluate(() => raceTest.peer.car), 'r35')
    assert.equal(await guest.evaluate(() => raceTest.lobby.start()), false)
    assert.ok(await host.evaluate(() => raceTest.lobby.start() && !raceTest.lobby.start()))
    await waitBoth(() => raceTest.starts.length === 1)
    const [a,b] = await Promise.all(pages.map(p => p.evaluate(() => raceTest.starts[0])))
    assert.ok(Math.abs(a-b) < 150, 'Start targets differ by more than 150 ms on one machine')
    const counts = await Promise.all(pages.map((p, index) => p.evaluate(async x => {
      await new Promise(resolve => setTimeout(resolve, raceTest.target - performance.now() + 25))
      const state = {x, z:0, yaw:0, speed:35+x, elapsed:1, lap:1, distance:70}
      let sent = 0
      for (let i = 0; i < 12; i++) {
        if (raceTest.lobby.send({...state, z:-i, distance:70+i})) sent++
        await new Promise(resolve => setTimeout(resolve, 65))
      }
      if (!raceTest.lobby.send({...state, elapsed:90, distance:2045, finished:true, invalid:x === 1}))
        throw Error('Missing finish')
      return sent + 1
    }, index)))
    await waitBoth(() => raceTest.lobby.peerFinished)
    for (const [index,p] of pages.entries()) {
      const packets = await p.evaluate(() => raceTest.packets)
      assert.equal(packets.length, counts[1-index])
      assert.ok(packets.length > 4 && packets.every(s => s.x === 1-index && s.speed === 36-index))
      assert.equal(packets.at(-1).invalid,index === 0)
      assert.equal(packets.at(-1).finished,true)
    }
    assert.ok(await host.evaluate(() => raceTest.lobby.start()))
    await waitBoth(() => raceTest.starts.length === 2)
    await guest.evaluate(() => raceTest.lobby.close())
    await host.waitForFunction(() => raceTest.phase === 'disconnected',null,{timeout:8000})
    return {mode:lan?'LAN':'WebRTC', packets:counts, startSkewMs:Math.abs(a-b)}
  } finally {
    await Promise.all(pages.map(p => p.evaluate(() => raceTest.lobby.close())))
  }
}

// Exercise the actual copy handlers without changing the system clipboard.
async function copied(host, selector) {
  await host.evaluate(() => {
    Object.defineProperty(navigator,'clipboard',{configurable:true, value:{
      writeText:async text => {window.copiedInvite=text}
    }})
  })
  try {
    await host.click(selector)
    await host.waitForFunction(()=>typeof window.copiedInvite==='string',null,{timeout:3000})
    return await host.evaluate(()=>window.copiedInvite)
  } finally {
    await host.evaluate(()=>{
      delete navigator.clipboard
      delete window.copiedInvite
    })
  }
}

// Exercise the production garage and race HUD in two fresh browser contexts.
// The short run places each car just before the timing line after a real start.
// Pass fullLap:true for an entire lap, viaLink:true for a fresh link launch.
export async function raceMenuTest(host, guest, {output, fullLap=false, viaLink=false} = {}) {
  const pages = [host, guest]
  const both = fn => Promise.all(pages.map(fn))
  const wait = (page, fn, timeout=30000) => page.waitForFunction(fn, null, {timeout})
  const shot = (page, name) => output && page.screenshot({
    path:output+'/'+name+'.png', mask:[page.locator('#lobbyInput:visible'),page.locator('#lobbyOutput:visible')]
  })
  const lan = await host.evaluate(() => !!document.querySelector('meta[name=apex-lobby]'))
  await both(async (p,index) => {
    await p.waitForSelector('#drive')
    const selected = await p.selectOption('#cars', String(index+1))
    assert.equal(selected.length,1)
    await wait(p, () => document.body.dataset.mode === 'garage')
  })
  await host.click('#multiplayer')
  await host.click('#lobbyHost')
  await host.waitForSelector('#lobbyOutput')
  const code = await host.inputValue('#lobbyOutput')
  assert.ok(/^\d{6}$/.test(code))
  if (viaLink) {
    const link = await copied(host,'#lobbyCopy')
    const target = new URL(link), source = new URL(host.url())
    assert.ok(target.origin===source.origin && target.pathname===source.pathname)
    assert.ok(target.hash==='#race='+code)
    // Open a new document, not just a hash change in an existing garage.
    await guest.goto('about:blank')
    await guest.goto(link).catch(()=>{throw Error('Could not load the shared game link')})
  } else {
    assert.ok(await copied(host,'#lobbyCopyCode')===code)
    await guest.click('#multiplayer')
    await guest.fill('#lobbyInput','12345')
    if (await guest.isEnabled('#lobbyJoin') && await guest.locator('#lobbyInput').evaluate(e=>e.checkValidity())) {
      await guest.click('#lobbyJoin')
      await guest.waitForSelector('#lobbyError')
    }
    await guest.fill('#lobbyInput','')
    await guest.keyboard.type(code)
    await guest.click('#lobbyJoin')
  }
  await both(p => p.waitForSelector('#lobbyStatus[data-phase="ready"]',{timeout:60000}))
  assert.equal(await guest.isVisible('#lobbyOutput'),false)
  assert.equal(await host.innerText('#lobbyYou strong'),await guest.innerText('#lobbyRival strong'))
  assert.equal(await guest.innerText('#lobbyYou strong'),await host.innerText('#lobbyRival strong'))
  assert.equal(await guest.isVisible('#lobbySubmit'),false)
  await shot(host,'joined')
  await both((p,index) => p.evaluate(async ({fullLap,index}) => {
    const {Driving}=await import('./driving.js'), track=await import('./layout.js')
    const step=Driving.prototype.step
    const down=new Set()
    const key=(code,pressed)=>{
      if(pressed===down.has(code))return
      if(pressed)down.add(code);else down.delete(code)
      window.dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',{code,bubbles:true}))
    }
    const run=window.duelTest={peak:0,frames:0,lap:1}
    Driving.prototype.step=function(dt,input){
      run.countdown ||= document.querySelector('#countdown').textContent
      const {trial,car:c}=this
      if(run.cross){
        run.cross=false
        trial.distance=track.length-.2
        c.z=.2;c.yaw=0;c.vz=-24;c.vx=0
        trial.road=track.locate(c.x,c.z)
      }
      step.call(this,dt,input)
      if(!trial.running)return
      run.frames++
      run.lap=trial.lap
      run.peak=Math.max(run.peak,c.speed*3.6)
      run.distance=trial.distance
      if(!fullLap||trial.lap>1)return
      // Same look-ahead controller as the one-player road tests. Each driver
      // presses their own accelerator, brake and steering keys.
      const s=trial.road.s
      const aim=track.sample(s+4+c.speed*.67)
      const error=Math.sin(Math.atan2(c.x-aim.x,c.z-aim.z)-c.yaw)
      let target=80
      for(let i=0;i<=250;i+=5){
        const turn=track.sample(s+i+2.5).yaw-track.sample(s+i-2.5).yaw
        const curvature=Math.max(.001,Math.abs(Math.sin(turn))/5)
        target=Math.min(target,Math.sqrt((7.2-index*.5)/curvature+12.8*Math.max(0,i-10)))
      }
      key('KeyW',c.speed<target-.8)
      key('KeyS',c.speed>target+.8)
      key('KeyA',error>.027)
      key('KeyD',error<-.027)
    }
  },{fullLap,index}))
  await host.click('#lobbySubmit')
  await both(p=>wait(p,()=>!document.querySelector('#duel').hidden))
  await both(p=>wait(p,()=>duelTest.countdown))
  await shot(host,'grid')
  if (!fullLap) await both(p=>p.keyboard.down('w'))
  await both(p=>wait(p,()=>+document.querySelector('#rivalSpeed').textContent>50))
  await shot(host,'first-straight')
  const speeds=await both(p=>p.evaluate(()=>({
    local:+document.querySelector('#speed').textContent,
    rival:+document.querySelector('#rivalSpeed').textContent,
    gap:document.querySelector('#gap').textContent,
    comparison:document.querySelector('#pace').textContent
  })))
  for (const {local,rival,gap,comparison} of speeds) {
    assert.ok(local>0 && rival>0 && gap)
    const difference=local-rival
    assert.equal(comparison,difference===0?'Same speed':Math.abs(difference)+' km/h '+(difference>0?'faster':'slower'))
  }
  if (fullLap) {
    await wait(host,()=>duelTest.distance>700,90000)
    await shot(guest,'midlap')
  } else {
    await host.evaluate(()=>{duelTest.cross=true})
    await wait(host,()=>document.querySelector('#resultTitle').textContent==='Waiting for rival')
    await guest.evaluate(()=>{duelTest.cross=true})
  }
  await both(p=>wait(p,()=>/^(You win|Rival wins|Tie)$/.test(document.querySelector('#resultTitle').textContent),fullLap?150000:8000))
  const result=await both(p=>p.innerText('#resultTitle'))
  assert.ok(result.every(r=>r==='Tie')||result.includes('You win')&&result.includes('Rival wins'))
  assert.equal(await guest.isVisible('#rematch'),false)
  const times=await host.innerText('#resultTimes')
  await both(async p=>{
    assert.equal(await p.innerText('#progress'),'2045')
    assert.ok((await p.innerText('#resultTimes')).includes(await p.innerText('#time')))
    assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.includes('.tsukuba.'))),false,
      'Multiplayer result affected the solo records')
  })
  await shot(host,'finish')
  await host.click('#rematch')
  await both(p=>wait(p,()=>document.querySelector('#result').hidden&&document.querySelector('#countdown').textContent))
  await guest.click('#leaveRace')
  await wait(host,()=>document.querySelector('#resultTitle').textContent==='Race ended')
  await host.keyboard.press('Escape')
  await both(p=>p.waitForSelector('#drive'))
  return {mode:lan?'LAN':'WebRTC',viaLink,speeds,fullLap,result,times}
}
