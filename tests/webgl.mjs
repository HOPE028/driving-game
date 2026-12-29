// Optional real-browser checks. Use an existing Playwright and Chrome.
// Solo tests read files directly. Multiplayer uses a loopback-only server.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {CARS} from '../cars.js'
import {trafficChoices} from '../city-starts.js'
import {tourCourse,trackInfo,tracks} from '../tracks.js'
import {endurance,fixedScene} from './endurance.mjs'
import {localRace,renderedDrivers} from './multiplayer-performance.mjs'
import {shadowTest} from './shadows.mjs'
import {sceneryTest} from './scenery.mjs'
import {resolutionTest} from './settings.mjs'
import {sunGlintsTest} from './sun-glints.mjs'
import {motionBlurTest} from './motion-blur.mjs'
import {windowTest,officeTest} from './gotham-windows.mjs'
import {lampTest} from './sti-lamps.mjs'

import {localSignaling} from './local-signaling.mjs'
import {wheelPage,pair,measureWheel} from './wheel-pair.mjs'

const {values}=parseArgs({options:{
  wheel:{type:'boolean'},check:{type:'boolean'},auto:{type:'boolean'},track:{type:'string',default:'tsukuba'},minutes:{type:'string',default:'6'},
  car:{type:'string',default:'0'},cockpit:{type:'boolean'},line:{type:'boolean'},
  rain:{type:'boolean'},night:{type:'boolean'},ai:{type:'boolean'},gpu:{type:'boolean'},'map-detail':{type:'string'},
  opponents:{type:'string'},gaps:{type:'string'},guest:{type:'boolean'},contact:{type:'boolean'},
  'city-plus':{type:'boolean'},aparo:{type:'boolean'},county:{type:'boolean'},traffic:{type:'string'},
  'gotham-4k':{type:'boolean'},
  'render-peers':{type:'boolean'},
  transport:{type:'string'},'min-fps':{type:'string'},
  viewport:{type:'string',default:'1920x1080'},dpr:{type:'string',default:'1'},
}})
const {track:trackId,ai,rain,guest,contact,'map-detail':mapDetail='max'}=values
assert.match(values.viewport,/^[1-9]\d*x[1-9]\d*$/,'Use --viewport WIDTHxHEIGHT in CSS pixels')
const [cssWidth,cssHeight]=values.viewport.split('x').map(Number)
assert.ok([cssWidth,cssHeight].every(Number.isSafeInteger),'Invalid viewport dimensions')
const viewport={width:cssWidth,height:cssHeight},deviceScaleFactor=Number(values.dpr)
assert.ok(Number.isFinite(deviceScaleFactor)&&deviceScaleFactor>0,'Use a positive --dpr')
const car=Number(values.car),windows=Number(values.minutes)*2
const minFps=Number(values['min-fps']??0)
assert.ok(values['min-fps']===undefined||!values.check&&Number.isFinite(minFps)&&minFps>0,
  'Use a positive --min-fps threshold on a timed drive')
const tour=!!tourCourse(trackId),plus=!!values['city-plus']
const gotham4K=!!values['gotham-4k']
const traffic=values.traffic??'normal'
assert.ok(trackInfo(trackId)||trackId==='drift'||tour,'Use a layout ID from tracks.js')
assert.ok(tour||!plus&&!values.traffic,'Use --city-plus and --traffic with --track city or --track gotham')
assert.ok(!values.aparo||trackId==='gotham','Use --aparo with --track gotham')
assert.ok(!values.county||trackId==='gotham'&&!values.aparo,'Use --county with --track gotham and omit --aparo')
assert.ok(!gotham4K||values.county&&plus&&!values.auto,
  'Use --gotham-4k with --track gotham --county --city-plus and omit --auto')
assert.ok(!tour||!ai&&!values.check&&!values.opponents,'City Driving is a solo mode')
assert.ok(!plus||mapDetail==='max','Max Max Max + requires Max maps')
assert.ok(trafficChoices.some(([key])=>key===traffic),'Use --traffic empty, quiet, normal or rush')
assert.ok(['max','performance'].includes(mapDetail),
  'Use --map-detail max or --map-detail performance')
assert.ok(CARS[car] && Number.isInteger(car),'Use a car index from cars.js')
assert.ok(Number.isInteger(windows)&&windows>=6,'Run at least three minutes in 30-second increments')
const indices=values.opponents?.split(',').map(value=>{
  assert.ok(/^\d+$/.test(value)&&CARS[Number(value)],'Use comma-separated opponent indices from cars.js')
  return Number(value)
})
const opponents=indices?.map(i=>CARS[i].id)
const gaps=values.gaps?.split(',').map(value=>value.trim()?Number(value):NaN)
const renderPeers=values['render-peers']
assert.ok(!renderPeers||opponents&&!gaps&&!guest,
  'Use --render-peers with --opponents and without scripted gaps or --guest')
assert.ok(!gaps||gaps.length===opponents?.length&&gaps.every(Number.isFinite),
  'Use --gaps with one signed distance in metres per opponent')
assert.ok(!(guest||contact||values.transport)||opponents,'Use --guest, --contact or --transport with --opponents')
assert.ok(!opponents||opponents.length<=2&&!ai&&!values.check&&trackId!=='drift',
  'Multiplayer takes one or two opponents on a race track without --ai or --check')

assert.ok(!values.wheel||!values.check&&!renderPeers&&(!values.transport||values.transport==='lan'),
  'Use --wheel with a timed solo, AI or local LAN drive')

const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',headless:true})
const root=fileURLToPath(new URL('../',import.meta.url))
let room

async function run(test,settings={},driver=room){
  const site=driver?.site??'http://127.0.0.1/'
  const page=await browser.newPage({viewport,deviceScaleFactor})
  const errors=[]
  page.on('crash',()=>console.error('Game renderer crashed'))
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  const signal=values.wheel&&localSignaling()
  if(signal)await signal(page)
  else if(driver)await driver.setup(page)
  else await page.routeWebSocket('**/*',socket=>socket.close())
  await page.route('**/*',route=>{
    const url=route.request().url()
    if(!url.startsWith(site))return route.abort()
    const name=new URL(url).pathname.slice(1)
    if(driver?.useLan&&!name.startsWith('tests/'))return route.continue()
    const path=resolve(root,name||'index.html')
    return path.startsWith(root)?route.fulfill({path}):route.abort()
  })
  await page.addInitScript(prefs=>{
    localStorage.setItem('velocity.analytics','decline')
    if(!localStorage.getItem('apex.prefs.2'))localStorage.setItem('apex.prefs.2',JSON.stringify(prefs))
    document.addEventListener('webglcontextlost',()=>console.error('WebGL context lost'),true)
  },{track:'tsukuba',mapDetail:'performance',automaticPerformance:!values.check&&!!values.auto,frameRate:true,graphics:'max',drivingLine:!!values.line,
    rivalDetail:'quality',camera:values.cockpit?'cockpit':'chase',...settings})
  await page.goto(site)
  if(signal){
    const phone=await wheelPage(browser,site,signal,{errors})
    phone.on('crash',()=>console.error('Wheel renderer crashed'))
    await pair(page,phone,site)
    await page.evaluate(measureWheel)
    await phone.evaluate(()=>{window.waving=true})
  }else await page.click('#skipWheel',{timeout:60000})
  const result=await test(page)
  assert.deepEqual(errors,[])
  await page.context().close()
  return result
}

try{
  if(values.check){
    for(const detail of ['performance','max']){
      await run(motionBlurTest,{car:0,track:'tsukuba',camera:'chase',mapDetail:detail,rain:false})
      const result=await run(async page=>{
        const result=await motionBlurTest(page,true)
        if(detail==='performance')await windowTest(page)
        else await officeTest(page)
        return result
      },{
        car:0,soloMap:'city',cityDrive:{district:'trigate',traffic:'empty',ultra:detail==='max'},
        graphics:detail,camera:'chase',mapDetail:detail,rain:false
      })
      assert.equal(result.graphics,detail)
    }
    console.log('Tsukuba and Gotham kept the player sharp and respected reduced motion.')
    const checks=await run(sceneryTest)
    for(const max of [...tracks.map(track=>track.id),'drift']){
      checks.push(...await run(page=>sceneryTest(page,{max})))
    }
    for(const max of [false,true])checks.push(...await run(page=>sceneryTest(page,{city:true,max})))
    checks.push(...await run(page=>sceneryTest(page,{city:true,max:true,ultra:true})))
    console.table(checks)
    await run(shadowTest)
    console.log('Shadow samples matched with and without a colour attachment.')
    await run(lampTest,{track:'tsukuba',mapDetail:'performance',car:6,camera:'cockpit',rain:false})
    console.log('STI cockpit and hood views matched with physical lens refraction.')
    await run(sunGlintsTest,{car:0,camera:'chase',rain:false})
    console.log('Sun reflections matched the full-screen pass.')
    await run(resolutionTest,{automaticPerformance:undefined})
    await run(page=>resolutionTest(page,true),{track:'monaco',mapDetail:'max',rain:true,camera:'cockpit',automaticPerformance:undefined,dynamicResolution:true})
    console.log('Automatic and fixed presentation checks passed.')
    // On Performance the STI lens sees the GT-R in a second colour
    // space. Both start as silhouettes and pull away after the lights.
    room=await localRace(browser,{trackId:'tsukuba',opponents:['sti','r35']})
    const [launch]=await run(page=>endurance(page,{
      room,car:2,mapDetail:'performance',windows:1,seconds:8
    }),{camera:'chase',drivingLine:false})
    const {grid,rivalsPerView}=launch.network
    assert.ok(grid.frames>0&&rivalsPerView.full>1&&rivalsPerView.silhouette>0,
      'Expected both opponents to transition to full detail')
    assert.equal(launch.programs,grid.programs,'New WebGL programs during the three-car launch')
    console.log('Both opponents and their refraction shaders were ready before launch.')
    await room.close()
    room=null
    // A previously linked program can still block for hundreds of
    // milliseconds on its first use in the GT-R's mirror.
    room=await localRace(browser,{trackId:'monza',opponents:['laferrari','gt3rs'],rain:true})
    const [wet]=await run(page=>endurance(page,{
      room,trackId:'monza',rain:true,windows:1,seconds:8
    }),{camera:'cockpit',drivingLine:false})
    assert.ok(wet.network.grid.frames>0&&wet.network.rivalsPerView.full>1)
    assert.equal(wet.network.shaderChecks,0,'Late shader setup during the wet Max launch')
    console.log('Wet Max mirrors and reflections were ready before launch.')
  }else{
    if(opponents)room=await localRace(browser,{trackId,opponents,gaps,guest,contact,rain,transport:values.transport})
    const cars=renderPeers?[car,...indices]:[car]
    const drivers=renderPeers?renderedDrivers(room,cars.length,contact):[room]
    async function drive(page,driver,car){
      await page.waitForSelector('#drive',{timeout:60000})
      const display=await page.evaluate(()=>{
        const gl=document.querySelector('#view').getContext('webgl2')
        return {dpr:devicePixelRatio,limit:gl.getParameter(gl.MAX_TEXTURE_SIZE),maxSamples:gl.getParameter(gl.MAX_SAMPLES)}
      })
      assert.ok(Math.abs(display.dpr-deviceScaleFactor)<.001,'Unexpected device pixel ratio')
      const resolution=values.auto?undefined:fixedScene(viewport,mapDetail,CARS[car],display,trackId,gotham4K)
      console.log(resolution?'Fixed '+resolution.width+' × '+resolution.height:'Automatic performance',CARS[car].id,values)
      return endurance(page,{trackId,mapDetail,night:trackId==='gotham'||values.night,car,rain,ai,windows,room:driver,
        city:tour?{traffic,plus,aparo:!!values.aparo,county:!!values.county,gotham4K}:null,
        offline:!driver&&!values.wheel,wheel:values.wheel,gpu:values.gpu,automatic:values.auto,resolution})
    }
    const results=await Promise.all(drivers.map((driver,i)=>run(page=>drive(page,driver,cars[i]),{},driver)))
    const slowest=Math.min(...results.flatMap(samples=>samples.map(row=>row.fps)))
    assert.ok(slowest>=minFps,'Slowest window averaged '+slowest+' FPS, below the requested '+minFps)
  }
}finally{
  try{await room?.close()}finally{await browser.close()}
}
