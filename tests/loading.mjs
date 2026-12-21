import assert from 'node:assert/strict'
import {CARS,garageCars} from '../cars.js'

// A missing dependency can prevent even the game's initialization from running.
export async function startupRetryTest(page,url,script='silvia-loading.js'){
  await page.route('**/'+script+'*',route=>route.fulfill({status:503,body:'Unavailable'}),{times:1})
  await page.goto(url)
  await page.waitForSelector('#reloadGame',{timeout:10000})
  assert.match(await page.textContent('#loadText'),/game file could not load/)
  for(const id of ['loadWheel','loadTip','loadBar','loadPercent','drive']){
    assert.equal(await page.isVisible('#'+id),false)
  }
  await page.click('#reloadGame')
  await page.waitForSelector('#drive',{timeout:60000})
  assert.equal(await page.isVisible('#reloadGame'),false)
  assert.equal(page.url(),url)
}

// Pass a fresh Playwright page and the local game URL. Hold the real model
// bytes at known boundaries so even a fast cache hit is measurable.
export async function loadingTest(page,url){
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.clock.install()
  const tip=page.locator('#loadTip > span:visible')
  await page.addInitScript(()=>{
    const request=window.fetch
    window.fetch=async(...args)=>{
      if(args[1]?.headers?.Range)return request(...args)
      const response=await request(...args)
      if(!response.url.endsWith('.glb'))return response
      const bytes=new Uint8Array(await response.arrayBuffer())
      return new Response(new ReadableStream({
        start(controller){
          let offset=0
          window.sendModel=percent=>{
            const end=Math.ceil(bytes.length*percent/100)
            controller.enqueue(bytes.subarray(offset,end))
            offset=end
            if(percent===100){
              controller.close()
              delete window.sendModel
            }
          }
        }
      }))
    }
  })
  // The first screen must already work while the game modules are in flight.
  let resume
  const gate=new Promise(resolve=>resume=resolve)
  await page.route('**/main.js*',async route=>{await gate;await route.continue()},{times:1})
  try{
    await page.goto(url,{waitUntil:'commit'})
    await page.waitForSelector('#loadBar')
    assert.equal(await page.textContent('#loadText'),'Preparing garage')
    assert.equal(await page.textContent('#loadPercent'),'0%')
    assert.match(await tip.innerText(),/traction control, ABS, and countersteer assist/)
    const spinning=()=>page.locator('#loadWheel').evaluate(el=>el.getAnimations().some(a=>a.playState==='running'))
    await page.emulateMedia({reducedMotion:'no-preference'})
    assert.equal(await spinning(),true)
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.equal(await spinning(),false)
    await page.emulateMedia({reducedMotion:null})
  }finally{resume()}
  for(const [i,car] of garageCars.entries()){
    if(i){
      await page.click('#cars')
      await page.click('#carOptions [data-car="'+car.id+'"]')
    }
    await page.waitForFunction(()=>window.sendModel!==undefined,null,{timeout:120000})
    assert.equal(await page.innerText('#loadCar'),car.name)
    assert.equal(await page.isVisible('#drive'),false)
    if(!i){
      const seen=new Set()
      const bar=page.locator('#loadBar'),position=await bar.boundingBox()
      for(let step=0;step<4;step++){
        seen.add(await tip.innerText())
        assert.deepEqual(await bar.boundingBox(),position)
        await page.clock.fastForward(6000)
      }
      assert.deepEqual(seen,new Set([
        'Turn traction control, ABS, and countersteer assist on or off in Driving settings → Assists.',
        'Press T for Apple CarPlay in your car.',
        'Hold Z to look around.',
        'Hold V to look behind you.'
      ]))
    }
    assert.equal(await tip.count(),1)
    for(const percent of [0,25,75,100]){
      if(percent)await page.evaluate(value=>window.sendModel(value),percent)
      if(car.cabin&&percent===100){
        // The cockpit has its own download progress after the exterior.
        if(car.id==='batmobile'){
          await page.waitForFunction(()=>window.sendModel!==undefined)
          await page.evaluate(()=>window.sendModel(100))
        }
        await page.waitForFunction(()=>document.querySelector('#loadText').textContent==='Model downloaded')
      }
      // The garage can appear before the test gets control after the last chunk.
      await page.waitForSelector(`#loadBar[aria-valuenow="${percent}"]`,{state:percent===100?'attached':'visible'})
      assert.equal(await page.textContent('#loadPercent'),percent+'%')
      const fill=await page.locator('#loadBar').evaluate(bar=>
        Math.round(100*new DOMMatrix(getComputedStyle(bar.firstElementChild).transform).a))
      assert.equal(fill,percent)
    }
    assert.equal(await page.textContent('#loadText'),'Model downloaded')
    assert.equal(await page.textContent('#loadCar'),'Preparing '+car.name)
    await page.waitForSelector('#drive',{timeout:120000})
    if(!i)await page.click('#skipWheel')
    assert.equal(await page.getAttribute('#cars','value'),String(CARS.indexOf(car)))
    assert.equal(await page.isVisible('#loading'),false)
  }
  assert.deepEqual(errors,[])
}
