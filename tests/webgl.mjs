// Optional real-browser checks. Use an existing Playwright and Chrome.
// Solo tests read files directly. Multiplayer uses a loopback-only server.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {CARS} from '../cars.js'
import {trackInfo} from '../tracks.js'
import {endurance} from './endurance.mjs'
import {localRace} from './multiplayer-performance.mjs'
import {sceneryTest} from './scenery.mjs'
import {resolutionTest} from './settings.mjs'
import {sunGlintsTest} from './sun-glints.mjs'

const {values}=parseArgs({options:{
  check:{type:'boolean'},track:{type:'string',default:'tsukuba'},minutes:{type:'string',default:'6'},
  car:{type:'string',default:'0'},cockpit:{type:'boolean'},line:{type:'boolean'},
  rain:{type:'boolean'},ai:{type:'boolean'},gpu:{type:'boolean'},'map-detail':{type:'string'},
  opponents:{type:'string'},guest:{type:'boolean'},contact:{type:'boolean'},
}})
const {track:trackId,ai,rain,guest,contact,'map-detail':mapDetail='max'}=values
const car=Number(values.car),windows=Number(values.minutes)*2
assert.ok(trackInfo(trackId)||trackId==='drift','Use a layout ID from tracks.js')
assert.ok(values['map-detail']===undefined||trackId==='monaco'&&['max','performance'].includes(mapDetail),
  'Use --map-detail max or --map-detail performance with --track monaco')
assert.ok(CARS[car] && Number.isInteger(car),'Use a car index from cars.js')
assert.ok(Number.isInteger(windows)&&windows>=6,'Run at least three minutes in 30-second increments')
const opponents=values.opponents?.split(',').map(value=>{
  assert.ok(/^\d+$/.test(value)&&CARS[Number(value)],'Use comma-separated opponent indices from cars.js')
  return CARS[Number(value)].id
})
assert.ok(!(guest||contact)||opponents,'Use --guest or --contact with --opponents')
assert.ok(!opponents||opponents.length<=2&&!ai&&!values.check&&trackId!=='drift',
  'Multiplayer takes one or two opponents on a race track without --ai or --check')

const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome',headless:true})
const root=fileURLToPath(new URL('../',import.meta.url))
let room

async function run(test,settings={}){
  const site=room?.site??'http://127.0.0.1/'
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await page.routeWebSocket('**/*',socket=>socket.close())
  await page.route('**/*',route=>{
    const url=route.request().url()
    if(!url.startsWith(site))return route.abort()
    const name=new URL(url).pathname.slice(1)
    if(room&&!name.startsWith('tests/'))return route.continue()
    const path=resolve(root,name||'index.html')
    return path.startsWith(root)?route.fulfill({path}):route.abort()
  })
  await page.addInitScript(prefs=>{
    localStorage.setItem('velocity.analytics','decline')
    if(!localStorage.getItem('apex.prefs.2'))localStorage.setItem('apex.prefs.2',JSON.stringify(prefs))
    document.addEventListener('webglcontextlost',()=>console.error('WebGL context lost'),true)
  },{frameRate:true,graphics:'max',drivingLine:!!values.line,
    rivalDetail:'quality',camera:values.cockpit?'cockpit':'chase',...settings})
  await page.goto(site)
  const result=await test(page)
  assert.deepEqual(errors,[])
  await page.context().close()
  return result
}

try{
  if(values.check){
    const standard=await run(sceneryTest)
    const city=await run(page=>sceneryTest(page,{city:true}))
    assert.equal(city[0].detail,'max')
    console.table([...standard,...city])
    await run(sunGlintsTest)
    console.log('Sun reflections matched the full-screen pass.')
    await run(resolutionTest)
    await run(resolutionTest,{track:'monaco',mapDetail:'max'})
    console.log('Fixed and dynamic resolution checks passed.')
  }else{
    const [width,height]=trackId==='monaco'&&mapDetail==='max'?[2880,1620]:[1920,1080]
    console.log('Driving at',width,'×',height,'with maximum detail',values)
    if(opponents)room=await localRace(browser,{trackId,opponents,guest,contact,rain})
    const samples=await run(page=>endurance(page,{trackId,mapDetail,car,rain,ai,windows,room,offline:!room,gpu:values.gpu}))
    assert.ok(samples.every(r=>r.width===width&&r.height===height&&!r.economy&&
      r.layout===trackId&&(trackId!=='monaco'||r.detail===mapDetail)&&
      r.graphics==='max'&&r.rivalDetail==='quality'),
      'Expected '+trackId+' at '+width+' × '+height+' with maximum graphics and Quality rivals')
  }
}finally{
  try{await room?.close()}finally{await browser.close()}
}
