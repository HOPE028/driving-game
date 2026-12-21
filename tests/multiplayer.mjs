// Browser integration check. Give this two or three fresh pages at the game
// URL, ideally in separate browser processes. Never print signaling data.
import assert from 'node:assert/strict'
import {CARS} from '../cars.js'
import {minimapTest} from './minimap.mjs'
import {chooseTrack} from './track-menu.mjs'
import {layoutFor} from '../layout.js'
import {tracks,trackInfo,formatLength} from '../tracks.js'

export async function networkTest(host, guest, third) {
  const pages = third ? [host, guest, third] : [host, guest]
  const cars = ['r35','countach','gt3rs'].slice(0,pages.length)
  const init = p => p.evaluate(async () => {
    const {Lobby, roomServer, inviteURL} = await import('./multiplayer.js')
    const test = window.raceTest = {packets:[], starts:[], peers:new Map(), inviteURL}
    test.lobby = new Lobby({
      onStatus: phase => { test.phase = phase },
      onPeer: async (info,seat) => {
        await new Promise(resolve => setTimeout(resolve, 80))
        test.peers.set(seat,info)
      },
      onRemove: seat => test.peers.delete(seat),
      onState: (packet,seat) => test.packets.push({...packet, seat}),
      onStart: target => {
        test.target = target
        test.starts.push(performance.timeOrigin + target)
      }
    })
    return roomServer
  })
  const [lan,...others] = await Promise.all(pages.map(init))
  assert.ok(others.every(mode => mode === lan))
  const waitAll = fn => Promise.all(pages.map(p => p.waitForFunction(fn, null, {timeout:30000})))
  try {
    const url = await host.evaluate(async () => {
      const code = await raceTest.lobby.create({car:'r35', paint:1, rain:true, laps:1})
      if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw Error('Expected six digits')
      return raceTest.inviteURL(code)
    })
    assert.ok(/^#race=\d{6}$/.test(new URL(url).hash))
    // Let the first pair reach ready before adding the final driver. Starting
    // at two must remain possible without giving up the third seat.
    for (let seat=1;seat<pages.length;seat++) {
      await pages[seat].evaluate(({code,car}) => raceTest.lobby.join(code,
        {car,paint:0,rain:false}), {code:url,car:cars[seat]})
      await Promise.all(pages.slice(0,seat+1).map(p => p.waitForFunction(count =>
        raceTest.lobby.connected && raceTest.peers.size === count-1,seat+1,{timeout:30000})))
      assert.ok(await host.evaluate(() => raceTest.lobby.canStart))
    }
    const mode=lan?'LAN':await host.evaluate(()=>raceTest.lobby.link.mode)
    if (third) {
      assert.equal(await guest.evaluate(async code => {
        const {Lobby} = await import('./multiplayer.js')
        let done
        const rejected = new Promise(resolve=>{ done=resolve })
        const extra = new Lobby({onStatus:(phase,detail)=>{
          if (['error','disconnected','connected'].includes(phase)) done(/full/i.test(detail))
        }})
        try {
          await extra.join(code,{car:'r35', paint:1, rain:false})
          return await rejected
        } catch (e) { return /full/i.test(e.message) } finally { extra.close() }
      }, url), true)
    }
    for (const [index,p] of pages.entries()) {
      const {seat,peers} = await p.evaluate(() => ({
        seat:raceTest.lobby.seat, peers:Object.fromEntries(raceTest.peers)
      }))
      assert.equal(seat,index)
      assert.equal(peers[index],undefined)
      for (const [i,car] of cars.entries()) if (i !== index) {
        assert.equal(peers[i].car,car)
        assert.ok(peers[i].rain,'Host weather did not reach every driver')
      }
      if (index) assert.equal(await p.evaluate(() => raceTest.lobby.start()),false)
    }
    assert.ok(await host.evaluate(() => raceTest.lobby.start() && !raceTest.lobby.start()))
    await waitAll(() => raceTest.starts.length === 1)
    if (!lan) await waitAll(()=>[...raceTest.lobby.link.peers.values()].every(peer=>
      peer.route==='relay' || (peer.motion?.readyState==='open' && peer.motion.ordered===false &&
        peer.motion.maxRetransmits===0 && peer.channel.ordered)))
    const starts = await Promise.all(pages.map(p => p.evaluate(() => raceTest.starts[0])))
    const startSkewMs = Math.max(...starts)-Math.min(...starts)
    assert.ok(startSkewMs < 150, 'Start targets differ by more than 150 ms on one machine')
    const counts = await Promise.all(pages.map((p, index) => p.evaluate(async x => {
      await new Promise(resolve => setTimeout(resolve, raceTest.target - performance.now() + 25))
      const state = {x, z:0, yaw:0, speed:35+x, vx:0, vz:-(35+x), yawRate:x*.1, lap:1, distance:70}
      let sent = 0
      for (let i = 0; i < 12; i++) {
        if (raceTest.lobby.send({...state, elapsed:1+i*.065, z:-i, distance:70+i})) sent++
        await new Promise(resolve => setTimeout(resolve, 65))
      }
      if (!raceTest.lobby.send({...state, elapsed:90, distance:2045, finished:true, invalid:x === 1}))
        throw Error('Missing finish')
      return sent + 1
    }, index)))
    await waitAll(() => raceTest.lobby.peerFinished)
    for (const [index,p] of pages.entries()) {
      const packets = await p.evaluate(() => raceTest.packets)
      // Check both directions for each pair, including guest-to-guest
      // relaying. Identical sequence numbers must remain distinct by sender.
      assert.ok(packets.every(s => s.seat !== index && s.seat in counts))
      for (const [seat,count] of counts.entries()) if (seat !== index) {
        const from = packets.filter(s => s.seat === seat)
        // Direct motion is disposable and LAN can merge queued samples.
        // The encrypted WebSocket relay stays ordered in this low-rate test.
        if (mode==='Encrypted relay') assert.equal(from.length,count)
        assert.ok(from.length<=count && from.every((s,i)=>!i || s.distance>from[i-1].distance))
        assert.ok(from.length > 4 && from.every(s => s.x === seat && s.speed === 35+seat))
        assert.ok(from.every(s=>s.vx===0 && s.vz===-s.speed && s.yawRate===seat*.1))
        assert.equal(from.at(-1).invalid,seat === 1)
        assert.equal(from.at(-1).finished,true)
      }
    }
    assert.ok(await host.evaluate(() => raceTest.lobby.start()))
    await waitAll(() => raceTest.starts.length === 2)
    if (third) {
      await third.evaluate(() => raceTest.lobby.close())
      await Promise.all([host,guest].map(p => p.waitForFunction(() =>
        raceTest.lobby.connected && raceTest.peers.size === 1 && !raceTest.peers.has(2),null,{timeout:8000})))
    }
    await guest.evaluate(() => raceTest.lobby.close())
    await host.waitForFunction(() => raceTest.lobby.players.size===1,null,{timeout:8000})
    assert.ok(await host.evaluate(() => raceTest.lobby.inRace && raceTest.lobby.returnToLobby()))
    await host.waitForFunction(() => raceTest.phase === 'waiting' && !raceTest.lobby.inRace,null,{timeout:8000})
    await guest.evaluate(code=>raceTest.lobby.join(code,{car:'gt3rs',paint:0}),url)
    await host.waitForFunction(()=>raceTest.lobby.canStart)
    assert.ok(await host.evaluate(()=>raceTest.lobby.start()))
    await guest.waitForFunction(()=>raceTest.lobby.inRace && raceTest.lobby.epoch===3)
    await host.waitForFunction(()=>raceTest.lobby.inRace)
    assert.ok(await host.evaluate(()=>raceTest.lobby.endRace()))
    await guest.waitForFunction(()=>raceTest.lobby.connected && !raceTest.lobby.inRace)
    return {mode, packets:counts, startSkewMs}
  } finally {
    await Promise.all(pages.map(p => p.evaluate(() => raceTest.lobby.close())))
  }
}

// Simulate two separate routers that cannot establish any direct route.
// Keep signaling, encryption, the public relay and the race protocol live.
export async function blockedNetworkTest(host,guest,third) {
  const blocked = third ?? guest
  await blocked.evaluate(()=>{
    const Native=window.RTCPeerConnection
    window.RTCPeerConnection=class extends Native {
      constructor(config){ super({...config,iceTransportPolicy:'relay',iceServers:[]}) }
    }
  })
  try {
    const result=await networkTest(host,guest,third)
    assert.equal(result.mode,third?'Direct + relay':'Encrypted relay')
    return result
  } finally { await blocked.reload() }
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

async function join(host,guest,code,viaLink) {
  if (viaLink) {
    const link = await copied(host,'#lobbyCopy')
    const target = new URL(link), source = new URL(host.url())
    assert.ok(target.origin===source.origin && target.pathname===source.pathname)
    assert.ok(target.hash==='#race='+code)
    // Open a new document, not just a hash change in an existing garage.
    await guest.goto('about:blank')
    await guest.goto(link).catch(()=>{throw Error('Could not load the shared game link')})
    await guest.click('#skipWheel', {timeout:90000})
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
  await guest.waitForSelector('#lobbyStatus[data-phase="ready"]',{timeout:90000})
  assert.equal(await guest.isVisible('#lobbyOutput'),false)
  assert.equal(await guest.isVisible('#lobbySubmit'),false)
}

// Two pages, one straight-line pass. Let both browsers finish rendering
// their first grid frames before giving the trailing car its launch speed.
export async function contactRaceTest(host, guest, contact=false) {
  const pages=[host,guest]
  await Promise.all(pages.map(p=>p.waitForSelector('#drive',{timeout:60000})))
  await host.click('#multiplayer')
  assert.equal(await host.inputValue('#lobbyContact'),'off')
  await host.click('#lobbyHost')
  await host.waitForSelector('#lobbyOutput')
  await join(host,guest,await host.inputValue('#lobbyOutput'),false)
  assert.equal(await guest.isVisible('#lobbyContact'),false)
  assert.equal(await guest.innerText('#guestContact'),'No contact')
  if(contact){
    await host.selectOption('#lobbyContact','on')
    await guest.waitForFunction(()=>document.querySelector('#guestContact').textContent==='Cars collide')
  }
  await Promise.all(pages.map(async (page,index)=>{
    await page.waitForSelector('#lobbyStatus[data-phase="ready"]')
    await page.evaluate(async lead=>{
      const {Race}=await import('./race.js')
      const run=window.passTest={ready:false,ghost:false}
      const step=Race.prototype.step
      run.restore=()=>{Race.prototype.step=step}
      Race.prototype.step=function(now,dt,input){
        const {car,trial}=this.game
        if(!trial.raceElapsed){
          car.x=0
          car.z=lead?-30:0
          trial.road=trial.track.locate(car.x,car.z)
          trial.distance=-car.z
        }
        if(run.launch && !run.start){
          car.vz=-24
          run.start=trial.raceElapsed
        }
        step.call(this,now,dt,input)
        const rival=[...this.rivals.values()][0]?.car
        if(!rival)return
        run.ready=trial.raceElapsed>1 && rival.last.elapsed>0 && (now-this.deadline)*.001-rival.last.elapsed<.15
        if(run.launch && Math.abs(car.z-rival.pose.z)<2 && rival.ghost.visible &&
            rival.ghost.material.opacity>0 && rival.ghost.material.opacity<1 &&
            !rival.view.root.visible && !rival.far.visible)run.ghost=true
        if(car.damage>0 && Math.abs(car.z-rival.pose.z)<6 && rival.view.root.visible &&
            !rival.ghost.visible)run.solid=true
        run.result={z:car.z,speed:car.speed,damage:car.damage}
        run.done=trial.raceElapsed-run.start>=2
      }
    },!!index)
  }))
  await host.click('#lobbySubmit')
  await Promise.all(pages.map(p=>p.waitForFunction(()=>passTest.ready)))
  await host.evaluate(()=>{passTest.launch=true})
  await host.waitForFunction(()=>passTest.done)
  const [rear,lead]=await Promise.all(pages.map(p=>p.evaluate(()=>{
    passTest.restore()
    return {...passTest.result,ghost:passTest.ghost,solid:!!passTest.solid}
  })))
  if(contact){
    assert.ok(rear.z-lead.z>4 && rear.speed<16 && lead.speed>6,
      'Expected momentum transfer and separation, got '+JSON.stringify({rear,lead}))
    assert.ok(rear.damage>0 && lead.damage>0)
    assert.ok(rear.solid && lead.solid,'Both drivers should see the solid rival at impact')
  }else{
    // Coasting deceleration varies by powertrain. Check a full pass and
    // unchanged parked car without assuming a particular engine brake.
    assert.ok(rear.z<lead.z-6 && rear.speed>0 && lead.speed===0,'Expected a clean pass through the parked car')
    assert.equal(rear.damage+lead.damage,0)
    assert.ok(rear.ghost,'An overlapping car disappeared instead of becoming translucent')
  }
  await returnToLobby(guest)
  await host.waitForFunction(()=>document.querySelector('#gap').textContent==='DNF')
  await returnToLobby(host)
  await host.waitForSelector('#lobbySubmit')
  return {contact,rear,lead}
}

async function returnToLobby(page) {
  if (await page.isVisible('#resultExit')) await page.click('#resultExit')
  else {
    await page.click('#raceMenu')
    await page.click('#leaveRace')
  }
  await page.waitForSelector('#lobbyReset')
}

// Two real starts with one invitation. Read the cars from the simulation
// because a signed-in driver's name takes the place of the model on the HUD.
export async function lobbyEditTest(host,guest) {
  const pages=[host,guest], both=fn=>Promise.all(pages.map(fn))
  const cars=['laferrari','countach'].map(id=>CARS.find(car=>car.id===id))
  const timeout=90000
  await both(p=>p.waitForSelector('#drive',{timeout}))
  await host.click('#multiplayer')
  await host.click('#lobbyHost')
  await host.waitForSelector('#lobbyOutput')
  const code=await host.inputValue('#lobbyOutput')
  await join(host,guest,code,false)
  const ready=async()=>{
    await both(p=>p.waitForSelector('#lobbyStatus[data-phase=ready]',{timeout}))
    assert.ok(await host.inputValue('#lobbyOutput')===code,'Lobby code changed')
  }
  await ready()
  for(const selector of ['#lobbyChangeTrack','#lobbyRain']){
    assert.ok(await host.isVisible(selector))
    assert.ok(!await guest.isVisible(selector))
  }
  await guest.click('#lobbySettings')
  await guest.click('#controlsTab')
  await guest.selectOption('#transmission','manual')
  await guest.keyboard.press('Escape')
  await ready()
  for(const [i,p] of pages.entries()){
    await p.click('#lobbyCar')
    await p.click('#carOptions [data-car="'+cars[i].id+'"]')
    await pages[1-i].waitForFunction(name=>document.querySelector('#lobbyRival strong').textContent===name,cars[i].name,{timeout})
    await ready()
  }
  for(const [track,rain] of [['tsukuba',false],['monza',true]]){
    const name=trackInfo(track).name
    if(await host.textContent('#lobbyTrack')!==name){
      await host.click('#lobbyChangeTrack')
      assert.equal(await host.locator('#trackOptions [data-circuit]:visible').count(),tracks.length)
      assert.equal(await host.locator('#trackJumps [data-solo]:visible').count(),0)
      await host.keyboard.press('End')
      assert.equal(await host.getAttribute(':focus','data-circuit'),tracks.at(-1).id)
      await host.click('#trackOptions [data-circuit="'+track+'"]')
      await guest.waitForFunction(name=>document.querySelector('#lobbyTrack').textContent===name,name,{timeout})
      await ready()
    }
    await host.selectOption('#lobbyRain',rain?'rain':'clear')
    await guest.waitForFunction(text=>document.querySelector('#lobbyWeather b').textContent===text,rain?'Rain':'Clear',{timeout})
    await ready()
    await both(async (p,i)=>{
      assert.equal(await p.textContent('#lobbyTrack'),name)
      assert.equal(await p.textContent('#lobbyYou strong'),cars[i].name)
      assert.equal(await p.textContent('#lobbyRival strong'),cars[1-i].name)
      await p.evaluate(async()=>{
        const {Race}=await import('./race.js')
        const step=Race.prototype.step
        window.editGrid=null
        Race.prototype.step=function(...args){
          step.apply(this,args)
          const {car,trial}=this.game
          if(!trial.raceElapsed)return
          Race.prototype.step=step
          window.editGrid={track:this.world.track.id,course:trial.track.id,rain:!!car.wetness,
            manual:car.manual,car:car.spec.id,rivals:[...this.rivals.values()].map(r=>r.car.spec.id)}
        }
      })
    })
    await host.click('#lobbySubmit')
    await both(async (p,i)=>{
      await p.waitForFunction(()=>window.editGrid,null,{timeout})
      assert.deepEqual(await p.evaluate(()=>editGrid),{track,course:track,rain,
        manual:i===1,car:cars[i].id,rivals:[cars[1-i].id]})
    })
    await returnToLobby(guest)
    await returnToLobby(host)
    await ready()
    assert.equal(await guest.inputValue('#transmission'),'manual')
  }
}

// Exercise both pedal mappings on a real start. Watch every frame from Esc
// through resume, including the first one after the dialog closes.
export async function raceCoastTest(host,guest,drivers) {
  const both=fn=>Promise.all([host,guest].map(fn))
  await both(p=>p.waitForSelector('#drive',{timeout:60000}))
  await host.click('#multiplayer')
  await host.click('#lobbyHost')
  await host.waitForSelector('#lobbyOutput')
  await join(host,guest,await host.inputValue('#lobbyOutput'),false)
  if(drivers)await both(async (p,i)=>{
    assert.ok((await p.textContent('#lobbyYou')).includes(drivers[i]))
    assert.ok((await p.textContent('#lobbyRival')).includes(drivers[1-i]))
  })
  await both(p=>p.evaluate(async ()=>{
    const {Race}=await import('./race.js')
    const step=Race.prototype.step
    const run=window.coast={restore:()=>{Race.prototype.step=step}}
    Race.prototype.step=function(now,dt,input){
      const open=document.querySelector('#menu').open
      step.call(this,now,dt,input)
      const {car,trial}=this.game
      run.last={time:trial.raceElapsed,z:car.z,speed:car.forwardSpeed,gear:car.gear}
      run.rival=this.rivals.values().next().value?.car.last
      run.input=input
      if(open){
        run.first??={...run.last,elapsed:trial.raceElapsed+this.lostTime}
        // Rendering a second page can delay the next click for several
        // seconds. Measure the same interval of simulated coasting each run.
        if(run.last.time>=run.first.time+.6)run.coasted??=run.last
      }
      if(run.first&&!run.done){
        if(input.throttle||input.brake||input.handbrake||input.steer||car.braking)
          run.unexpected??={open,input,braking:car.braking}
        if(!open)run.resumed??=run.last.time
      }
    }
  }))
  await host.click('#lobbySubmit')
  await both(p=>p.waitForSelector('#raceMenu'))
  await host.keyboard.down('s')
  await guest.keyboard.down('w')
  // Release before opening on the host, and inside settings on the guest.
  await both(async (p,i)=>{
    await p.waitForFunction(forward=>forward?coast.last?.speed>12:coast.last?.speed < -5,!!i)
    if(!i)await p.keyboard.up('s')
    await p.keyboard.down('Escape')
    await p.waitForSelector('#liveRace')
    await p.keyboard.down('Escape') // OS auto-repeat must not dismiss the menu.
    await p.keyboard.up('Escape')
    await p.click('#pausePanel [data-open=settings]')
  })
  await guest.keyboard.up('w')
  await guest.keyboard.down('a') // steering preview
  await host.keyboard.down('s')
  await both(async (p,i)=>{
    await p.waitForFunction(()=>coast.coasted)
    if(drivers){
      assert.equal(await p.textContent('#myName'),drivers[i])
      assert.equal(await p.textContent('#rivalName'),drivers[1-i])
    }
    assert.ok(await p.isVisible('#settingsPanel'))
    const {first,last}=await p.evaluate(()=>({first:coast.first,last:coast.coasted}))
    const direction=i?1:-1
    assert.ok(direction*(first.z-last.z)>1 && direction*last.speed>0,
      'Car stopped coasting '+JSON.stringify({first,last}))
    assert.equal(Math.sign(last.gear),direction)
    // The other driver should see motion from inside the menu with brake lights off.
    const other=i?host:guest
    await other.waitForFunction(t=>coast.rival?.elapsed>t,first.elapsed+.3)
    const rival=await other.evaluate(()=>coast.rival)
    assert.ok(!rival.braking && direction*(first.z-rival.z)>0)
  })
  await both(async (p,i)=>{
    const key=i?'a':'s'
    await p.keyboard.press('Escape')
    await p.click('#pausePanel [data-action=start]')
    await p.keyboard.down(key) // Still held across resume.
    await p.waitForFunction(()=>coast.last.time>coast.resumed+.15)
    assert.equal(await p.evaluate(()=>{coast.done=true;return coast.unexpected}),undefined)
    await p.keyboard.up(key)
    await p.keyboard.down(key)
    await p.waitForFunction(axis=>coast.input[axis]===1,i?'steer':'brake')
    await p.keyboard.up(key)
    await p.waitForFunction(axis=>coast.input[axis]===0,i?'steer':'brake')
    await p.evaluate(()=>coast.restore())
  })
  await returnToLobby(guest)
  await returnToLobby(host)
  await both(p=>p.waitForSelector('#lobbyStatus[data-phase=ready]'))
}

// Exercise the production garage and race HUD in fresh browser contexts.
// The short run places each car just before the timing line after a real start.
// Pass fullLap:true to drive all laps, viaLink:true for a fresh link launch.
// Pass third:page to exercise both joining methods in the same room.
export async function raceMenuTest(host, guest, {third,output,fullLap=false,viaLink=false,trackId='tsukuba',laps=3,editLaps=false,
  hostDetail=trackId==='monaco'?'max':'performance',guestDetail='performance'} = {}) {
  const pages = third ? [host,guest,third] : [host,guest]
  const all = fn => Promise.all(pages.map(fn))
  const wait = (page, fn, timeout=30000) => page.waitForFunction(fn, null, {timeout})
  const standings = async (p,count=pages.length,dnf=false) => {
    // Capture all rows in one render so a pass cannot split the assertion.
    const {rows,board,timer,width}=await p.evaluate(()=>{
      const table=document.querySelector('.time table#rivals')
      const rows=[...table.querySelectorAll('tbody tr')].filter(row=>row.getClientRects().length)
      return {
        rows:rows.map(row=>({
          id:row.id, place:row.querySelector('td.place').textContent.trim(),
          local:row.classList.contains('local'), own:!!row.querySelector('#mySpeed')
        })),
        board:table.getBoundingClientRect().toJSON(),
        timer:document.querySelector('#time').getBoundingClientRect().toJSON(),
        width:innerWidth
      }
    })
    assert.ok(timer.width && timer.height && board.top>=timer.bottom-1,'Standings overlap the lap timer')
    assert.ok(board.left>=0 && board.left<width/4 && board.right<=width,'Standings must stay on the left')
    assert.equal(rows.length,count)
    assert.equal(rows.filter(row=>row.local).length,1)
    assert.ok(rows.find(row=>row.local).own,'Local driver has the wrong speed cell')
    for (const [i,row] of rows.entries()) {
      if (dnf && i===count-1) {
        assert.equal(row.id,'rival2')
        assert.match(row.place,/^[-–—]$/)
      } else assert.equal(row.place,String(i+1))
    }
  }
  const shot = (page,name) => output && page.screenshot({
    path:output+'/'+name+'.png',
    mask:['#lobbyInput','#lobbyOutput','#lobbyLink'].map(sel=>page.locator(sel+':visible'))
  })
  const cars = await all(async (p,index) => {
    await p.waitForSelector('#drive',{timeout:60000})
    await p.click('#cars')
    await p.click('#carOptions [data-car="'+CARS[index+1].id+'"]')
    await wait(p, () => document.body.dataset.mode === 'garage',60000)
    assert.equal(await p.getAttribute('#cars','value'),String(index+1))
    return p.evaluate(async index=>{
      const {CARS}=await import('./cars.js')
      const {name,displayName}=CARS[index+1]
      return {name,displayName}
    },index)
  })
  const metres=String(layoutFor(trackId).length)
  await chooseTrack(host,trackId,hostDetail)
  for(const p of pages.slice(1))await chooseTrack(p,'tsukuba',guestDetail)
  if(hostDetail==='max'){
    assert.equal(await host.inputValue('#graphics'),'max')
    assert.equal(await host.inputValue('#rivalDetail'),'quality')
  }
  await host.click('#multiplayer')
  assert.equal(await host.inputValue('#lobbyLaps'),'3')
  await shot(host,'setup')
  if (laps!==3 && !editLaps) await host.fill('#lobbyLaps',String(laps))
  await host.click('#lobbyHost')
  await host.waitForSelector('#lobbyOutput')
  const code = await host.inputValue('#lobbyOutput')
  assert.ok(/^\d{6}$/.test(code))
  await join(host,guest,code,viaLink)
  await host.waitForSelector('#lobbyStatus[data-phase="ready"]',{timeout:90000})
  assert.ok(await host.isEnabled('#lobbySubmit'))
  if (editLaps) {
    if (laps===2 || laps===4) await host.click(laps===2?'#lapMinus':'#lapPlus')
    else await host.fill('#lobbyLaps',String(laps))
    await guest.waitForFunction(n=>document.querySelector('#guestLaps').textContent===String(n),laps)
    await host.waitForSelector('#lobbyStatus[data-phase="ready"]')
  }
  if (third) {
    assert.ok(await host.isVisible('#lobbyOutput') && await host.inputValue('#lobbyOutput') === code)
    await join(host,third,code,!viaLink)
    await all(p=>p.waitForSelector('#lobbyRival2 strong',{timeout:90000}))
    await all(p=>p.waitForSelector('#lobbyStatus[data-phase="ready"]',{timeout:90000}))
  }
  const rivals = index => cars.filter((_,i)=>i!==index)
  await all(async (p,index)=>{
    assert.equal(await p.textContent('#lobbyTrack'),trackInfo(trackId).name)
    assert.equal(await p.isVisible('#lobbyLaps'),index===0)
    assert.equal(index ? await p.textContent('#guestLaps') : await p.inputValue('#lobbyLaps'),String(laps))
    assert.equal(await p.textContent('#raceDistance'),formatLength(Number(metres)*laps))
    assert.equal(await p.textContent('#lapLength'),metres)
    assert.equal(await p.innerText('#lobbyYou strong'),cars[index].name)
    assert.equal(await p.isVisible('#lobbyRival2'),!!third)
    for(const [n,car] of rivals(index).entries())
      assert.equal(await p.innerText(n?'#lobbyRival2 strong':'#lobbyRival strong'),car.name)
  })
  const mode=await host.innerText('#lobbyRoute')
  await shot(host,'joined')
  await all((p,index) => p.evaluate(async ({fullLap,index}) => {
    const {Driving}=await import('./driving.js')
    const step=Driving.prototype.step
    const down=new Set()
    const key=(code,pressed)=>{
      if(pressed===down.has(code))return
      if(pressed)down.add(code);else down.delete(code)
      window.dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',{code,bubbles:true}))
    }
    const run=window.duelTest={peak:0,frames:0,lap:1}
    Driving.prototype.step=function(dt,input){
      run.detail=this.world.track.mapDetail
      run.countdown ||= document.querySelector('#countdown').textContent
      const {trial,car:c}=this, track=trial.track
      run.gridX ??= c.x
      if(run.cross){
        run.cross=false
        trial.distance=track.length-.2
        c.z=.2;c.yaw=0;c.vz=-24;c.vx=0
        trial.road=track.locate(c.x,c.z)
      }
      step.call(this,dt,input)
      // Rematches clear the game's held keys. Reapply any accelerator input
      // carried over from the timing straight on the next green light.
      if(!trial.running){down.clear();return}
      run.frames++
      run.lap=trial.lap
      run.peak=Math.max(run.peak,c.speed*3.6)
      run.distance=trial.distance
      if(!fullLap||trial.raceFinished)return
      // Same look-ahead controller as the one-player road tests. Each driver
      // presses their own accelerator, brake and steering keys.
      const s=trial.road.s
      const aim=track.sample(s+4+c.speed*.67)
      const error=Math.sin(Math.atan2(c.x-aim.x,c.z-aim.z)-c.yaw)
      let target=80
      for(let i=0;i<=(track.length>5000?520:250);i+=5){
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
  await all(p=>wait(p,()=>!document.querySelector('#duel').hidden && duelTest.countdown))
  const grid = await all(p=>p.evaluate(()=>duelTest.gridX))
  assert.equal(new Set(grid).size,pages.length,'Drivers need separate grid positions')
  assert.deepEqual(await all(p=>p.evaluate(()=>duelTest.detail)),
    pages.map((_,index)=>index?guestDetail:hostDetail))
  await all(async (p,index)=>{
    await p.waitForSelector('#rivals')
    await standings(p)
    await minimapTest(p)
    assert.equal(await p.textContent('#myName'),cars[index].displayName)
    assert.equal(await p.isVisible('#rival2'),!!third)
    for (const [n,car] of rivals(index).entries()){
      const suffix = n?'2':''
      assert.equal(await p.textContent('#rivalName'+suffix),car.displayName)
      assert.ok(await p.isVisible('#opponent'+suffix),'Missing rival on the minimap')
    }
  })
  await all(async p=>assert.equal(await p.textContent('#lap'),'1 / '+laps))
  await shot(host,'grid')
  if (!fullLap) await all(p=>p.keyboard.down('w'))
  const rolling = p=>wait(p,()=>+document.querySelector('#rivalSpeed').textContent>50)
  await all(rolling)
  if (third) await all(p=>wait(p,()=>+document.querySelector('#rivalSpeed2').textContent>50))
  await all(p=>standings(p))
  await shot(host,'first-straight')
  const speeds=await all(p=>p.evaluate(trio=>{
    const read=id=>document.getElementById(id).textContent
    const row=suffix=>({
      rival:+read('rivalSpeed'+suffix),gap:read('gap'+suffix).trim()
    })
    return {local:+read('mySpeed'),...row(''),second:trio?row('2'):undefined}
  },!!third))
  for (const speed of speeds) {
    assert.ok(Number.isInteger(speed.local) && speed.local>0)
    for (const {rival,gap} of [speed,speed.second].filter(Boolean))
      assert.ok(Number.isInteger(rival) && rival>0 && gap)
  }
  const intermediateLaps=async group=>{
    for (let n=2;n<=laps;n++) {
      for (const p of group) {
        await p.evaluate(()=>{duelTest.cross=true})
        await p.waitForFunction(label=>document.querySelector('#lap').textContent===label,n+' / '+laps)
        assert.equal(await p.isVisible('#result'),false)
        if (p===host && n===2) {
          await wait(host,()=>document.querySelector('#myRow .place').textContent==='1')
          await wait(guest,()=>document.querySelector('#rival .place').textContent==='1')
        }
      }
      if(n===2 && group===pages)await shot(host,'lap-two')
    }
  }
  if (fullLap) {
    await wait(host,()=>duelTest.distance>700,90000)
    await shot(guest,'midlap')
    if (laps>1) {
      await wait(host,()=>duelTest.lap===2,280000)
      await shot(host,'lap-two')
    }
  } else {
    await all(p=>p.keyboard.up('w'))
    await intermediateLaps(pages)
    for (const [index,p] of pages.entries()) {
      await p.evaluate(()=>{duelTest.cross=true})
      if (index < pages.length-1) {
        await wait(p,()=>document.querySelector('#resultTitle').textContent.startsWith('Waiting for rival'))
        assert.equal(await host.isVisible('#rematch'),false)
      }
    }
  }
  await all(p=>wait(p,()=>/^(You win|Rival wins|2nd place|3rd place|Tie)$/.test(document.querySelector('#resultTitle').textContent),fullLap?laps*280000:10000))
  const result=await all(p=>p.innerText('#resultTitle'))
  const clocks=await all(p=>p.innerText('#time'))
  const ordered=[...clocks].sort((a,b)=>a.length-b.length||a.localeCompare(b))
  const titles=third?['You win','2nd place','3rd place']:['You win','Rival wins']
  if (ordered[0]===ordered[1]) titles[0]='Tie'
  assert.deepEqual(result,clocks.map(time=>titles[ordered.indexOf(time)]))
  const times=await host.innerText('#resultTimes')
  await all(async (p,index)=>{
    assert.equal(await p.isVisible('#rivals'),false)
    assert.equal(await p.isVisible('#rematch'),index===0)
    assert.equal(await p.innerText('#progress'),metres)
    assert.equal(await p.textContent('#lap'),laps+' / '+laps)
    assert.equal(await p.textContent('#resultLaps'),laps+(laps===1?' lap':' laps'))
    assert.equal(await p.textContent('#resultTrack'),trackInfo(trackId).short)
    assert.deepEqual(await p.locator('#resultTimes b').allTextContents(),ordered)
    assert.equal(await p.evaluate(id=>Object.keys(localStorage).some(k=>k.includes('.'+id+'.')),trackId),false,
      'Multiplayer result affected the solo records')
  })
  await shot(host,'finish')
  await host.click('#rematch')
  await all(p=>wait(p,()=>document.querySelector('#result').hidden&&document.querySelector('#countdown').textContent))
  await all(async p=>assert.equal(await p.textContent('#lap'),'1 / '+laps))
  await guest.keyboard.press('r')
  await guest.keyboard.press('Escape')
  await guest.waitForSelector('#liveRace')
  assert.equal(await guest.isVisible('#pausePanel [data-action=reset]'),false)
  assert.equal(await guest.isVisible('#endRace'),false)
  await guest.keyboard.press('r')
  await guest.click('#pausePanel [data-open=settings]')
  await guest.keyboard.press('r')
  const before=await guest.textContent('#time')
  await guest.waitForFunction(t=>document.querySelector('#time').textContent!==t,before)
  await guest.keyboard.press('Escape')
  await guest.click('#pausePanel [data-action=start]')
  assert.ok(await guest.isVisible('#rivals'))
  if(third){
    const pair = [host,guest]
    await returnToLobby(third)
    await Promise.all(pair.map(async p=>{
      await wait(p,()=>document.querySelector('#gap2').textContent.includes('DNF'))
      if (!fullLap) await p.keyboard.down('w')
      await rolling(p)
      await standings(p,3,true)
      assert.ok(await p.isVisible('#rivalSpeed'))
      assert.equal(await p.isVisible('#result'),false)
    }))
    await shot(host,'two-remaining')
    if (!fullLap) {
      await Promise.all(pair.map(p=>p.keyboard.up('w')))
      await intermediateLaps(pair)
      await Promise.all(pair.map(async p=>{
        await p.evaluate(()=>{duelTest.cross=true})
        await wait(p,()=>document.querySelector('#resultTimes b:last-child') &&
          document.querySelector('#resultTimes').textContent.includes('DNF') &&
          !document.querySelector('#resultTimes').textContent.includes('Racing'))
      }))
      assert.equal(await host.isVisible('#rematch'),false)
    }
  }
  await returnToLobby(guest)
  await guest.keyboard.press('Escape')
  await guest.waitForSelector('#lobbyStatus[data-phase=racing]')
  await returnToLobby(host)
  await all(p=>p.waitForSelector('#lobbyStatus[data-phase=ready]'))
  if(!third)assert.ok(await host.inputValue('#lobbyOutput')===code)
  const nextLaps=laps===99?98:laps+1
  await host.click(laps===99?'#lapMinus':'#lapPlus')
  await guest.waitForFunction(n=>document.querySelector('#guestLaps').textContent===String(n),nextLaps)
  await all(p=>p.waitForSelector('#lobbyStatus[data-phase=ready]'))
  await host.click('#lobbySubmit')
  await all(p=>p.waitForSelector('#raceMenu'))
  await all(async p=>assert.equal(await p.textContent('#lap'),'1 / '+nextLaps))
  await host.click('#raceMenu')
  await host.click('#endRace')
  await host.click('#lobbyConfirm button:last-child')
  await all(p=>p.waitForSelector('#lobbyStatus[data-phase=ready]'))
  for(const page of pages.slice(1)){
    await page.click('#lobbyReset')
    await page.waitForSelector('#lobbySetup')
  }
  await host.waitForSelector('#lobbyStatus[data-phase=invite]')
  assert.ok(await host.inputValue('#lobbyOutput')===code)
  await guest.fill('#lobbyInput',code)
  await guest.click('#lobbyJoin')
  await host.waitForSelector('#lobbySubmit',{timeout:90000})
  await host.click('#lobbyReset')
  await host.click('#lobbyConfirm button:first-of-type')
  assert.ok(await host.isVisible('#lobbySubmit'))
  await host.click('#lobbyRival button')
  await host.click('#lobbyConfirm button:last-child')
  await guest.waitForSelector('#lobbyError')
  assert.match(await guest.innerText('#lobbyError'),/removed/i)
  await host.waitForSelector('#lobbyStatus[data-phase=invite]')
  await host.click('#lobbyReset')
  await all(p=>p.keyboard.press('Escape'))
  await all(p=>p.waitForSelector('#drive'))
  await all(async (p,i)=>{
    assert.equal(await p.textContent('#lapLength'),i?'2045':metres)
    assert.equal(await p.inputValue('#mapDetail'),i?guestDetail:hostDetail)
  })
  return {mode,trackId,laps,drivers:pages.length,viaLink,speeds,fullLap,result,times}
}
