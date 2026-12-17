import assert from 'node:assert/strict'
import {CARS} from '../cars.js'

// Pass a fresh Playwright page and the local game URL. Hold the real model
// bytes at known boundaries so even a fast cache hit is measurable.
export async function loadingTest(page,url){
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>{
    const request=window.fetch
    window.fetch=async(...args)=>{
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
    const spinning=()=>page.locator('#loadWheel').evaluate(el=>el.getAnimations().some(a=>a.playState==='running'))
    await page.emulateMedia({reducedMotion:'no-preference'})
    assert.equal(await spinning(),true)
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.equal(await spinning(),false)
    await page.emulateMedia({reducedMotion:null})
  }finally{resume()}
  for(const [i,car] of CARS.entries()){
    if(i)await page.selectOption('#cars',String(i))
    if(!car.model){
      await page.waitForSelector('#drive',{timeout:120000})
      assert.equal(await page.textContent('#loadText'),'Preparing '+car.name)
      assert.equal(await page.evaluate(()=>window.sendModel),undefined)
      assert.equal(await page.inputValue('#cars'),String(i))
      assert.equal(await page.innerText('#name'),car.displayName)
      continue
    }
    await page.waitForFunction(()=>window.sendModel!==undefined,null,{timeout:120000})
    assert.equal(await page.innerText('#loadCar'),car.name)
    assert.equal(await page.isVisible('#drive'),false)
    for(const percent of [0,25,75,100]){
      if(percent)await page.evaluate(value=>window.sendModel(value),percent)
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
    assert.equal(await page.inputValue('#cars'),String(i))
    assert.equal(await page.isVisible('#loading'),false)
  }
  assert.deepEqual(errors,[])
}
