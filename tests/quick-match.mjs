// Run with an existing Playwright and Chrome. Both drivers use the real
// garage, race clock and renderer. No public queue or user profile is used.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdirSync,rmdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gamePage,lobbyServer} from '../lobby-server.mjs'
import {localSignaling} from './local-signaling.mjs'
import {controls} from './lap-driver.js'

const {chromium}=createRequire(import.meta.url)('playwright')
const lan=process.argv.includes('--lan')
const fullLap=process.argv.includes('--full-lap')
const signal=localSignaling(), errors=[]
const server=lobbyServer()
const lock=join(process.platform==='darwin'?'/private/tmp':tmpdir(),'velocity-chrome.lock')
let browser,site

async function driver(car,track,width,height){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await signal(page)
  if(fullLap)await page.addInitScript({content:'window.driverInput = '+controls.toString()})
  await page.route('**/*',route=>{
    const url=route.request().url()
    if(!url.startsWith(site))return route.abort()
    if(!lan&&url===site)return route.fulfill({contentType:'text/html',body:gamePage('')})
    return route.continue()
  })
  await page.addInitScript(prefs=>{
    localStorage.setItem('apex.prefs.2',JSON.stringify(prefs))
    window.rtcCount=0
    window.RTCPeerConnection=class extends window.RTCPeerConnection {
      constructor(...args){super(...args);window.rtcCount++}
    }
  },{car,track,rain:true,mapDetail:'performance',graphics:'performance',audio:false})
  await page.goto(site)
  await page.click('#skipWheel',{timeout:60000})
  await page.click('#multiplayer',{timeout:60000})
  return page
}

async function check(){
  const a=await driver(0,'monza',1180,790)
  const b=await driver(1,'tsukuba',390,760)
  const both=fn=>Promise.all([a,b].map(fn))
  const shot=async(page,id)=>{
    if(process.env.QUEUE_CAPTURES)await page.screenshot({path:join(process.env.QUEUE_CAPTURES,id+'.png')})
  }
  await shot(a,'setup')
  await shot(b,'narrow')
  await a.click('#joinQueue')
  await a.waitForSelector('#queueTime')
  await a.waitForFunction(()=>document.querySelector('#queueTime').textContent!=='0:00')
  await shot(a,'queue')
  await a.keyboard.press('Escape')
  await a.waitForSelector('#joinQueue')
  assert.equal(await a.textContent('#lobbyTrack'),'Monza')
  await both(async p=>{
    await p.evaluate(async()=>{
      // With --full-lap steer via normal inputs. Otherwise shortcut the
      // final straight after verifying real movement in both directions.
      const {Driving}=await import('./driving.js')
      const step=Driving.prototype.step
      Driving.prototype.step=function(dt,input){
        if(this.multiplayer){
          window.grid??={x:this.car.x,track:this.world.track.id,rain:this.car.wetness}
          if(window.driverInput){
            const {x,z,yaw,speed,spec}=this.car
            input=window.driverInput(this.world.track,x,z,yaw,speed,this.trial.road.s,false,spec)
          }
          if(window.cross){
            window.cross=false
            this.trial.distance=this.world.track.length-.2
            Object.assign(this.car,{z:.2,yaw:0,vz:-24,vx:0})
            this.trial.road=this.world.track.locate(this.car.x,this.car.z)
          }
        }
        step.call(this,dt,input)
      }
    })
    await p.click('#joinQueue')
  })
  await both(async p=>{
    await p.waitForSelector('#rivals',{timeout:90000})
    assert.equal(await p.textContent('#lap'),'1 / 1')
    assert.equal(await p.isVisible('#rival2'),false)
    assert.equal(await p.evaluate(()=>window.rtcCount),0)
    await p.keyboard.down('w')
  })
  const grid=await both(p=>p.evaluate(()=>window.grid))
  assert.notEqual(grid[0].x,grid[1].x)
  for(const seat of grid)assert.ok(seat.track==='tsukuba'&&!seat.rain)
  await both(p=>p.waitForFunction(()=>+document.querySelector('#rivalSpeed').textContent>30))
  await shot(a,'race')
  await both(p=>p.keyboard.up('w'))
  if(fullLap)await both(p=>p.waitForSelector('#result',{timeout:180000}))
  else{
    await a.evaluate(()=>{window.cross=true})
    await a.waitForSelector('#result')
    await b.evaluate(()=>{window.cross=true})
  }
  await both(async p=>{
    await p.waitForSelector('#rematch')
    await p.waitForFunction(()=>!document.querySelector('#resultTimes').textContent.includes('Racing'))
    assert.equal(await p.textContent('#rematch'),'Find new match')
    assert.equal(await p.isVisible('#rematchCrashRule'),false)
  })
  const times=await both(p=>p.locator('#resultTimes b').allTextContents())
  assert.deepEqual(times[0],times[1])
  assert.equal(times[0].length,2)
  if(fullLap)console.log('Full lap times',times[0])
  const result=await b.textContent('#resultTitle')
  await a.click('#rematch')
  await a.waitForSelector('#queueTime')
  assert.equal(await b.textContent('#resultTitle'),result)
  await b.click('#rematch')
  await both(p=>p.waitForSelector('#rivals',{timeout:90000}))
  await b.click('#raceMenu')
  assert.equal(await b.isVisible('#endRace'),false)
  await b.click('#leaveRace')
  await a.waitForSelector('#result')
  assert.equal(await a.textContent('#resultTitle'),'Race ended')
  await a.click('#resultExit')
  await both(p=>p.waitForSelector('#drive'))
  // Private rooms must still accept an invite and use garage settings.
  await a.click('#multiplayer')
  assert.equal(await a.textContent('#lobbyTrack'),'Monza')
  await a.click('#lobbyHost')
  await a.waitForSelector('#lobbyOutput')
  await b.click('#multiplayer')
  await b.fill('#lobbyInput',await a.inputValue('#lobbyOutput'))
  await b.click('#lobbyJoin')
  await a.waitForSelector('#lobbySubmit',{timeout:90000})
  assert.equal(await b.textContent('#guestLaps'),'3')
  assert.equal(await b.textContent('#lobbyTrack'),'Monza')
  assert.deepEqual(errors,[])
  console.log(lan?'LAN':'Encrypted relay','queue, race, results, requeue, disconnect and private lobby checks passed.')
}
mkdirSync(lock)
try{
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  site='http://127.0.0.1:'+server.address().port+'/'
  browser=await chromium.launch({channel:'chrome',headless:true,args:[
    '--disable-background-networking','--disable-component-update','--disable-sync',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
  ]})
  await check()
}finally{
  await browser?.close()
  server.close()
  rmdirSync(lock)
}
