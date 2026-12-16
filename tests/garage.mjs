import assert from 'node:assert/strict'

// Fresh Playwright page, already at the game. Exercise car-specific paint,
// all camera modes and full garage round trips with the same WebGL context.
export async function garageTest(page,{cycles=2,output}={}){
  const errors=[]
  const report=e=>errors.push(e.message)
  page.on('pageerror',report)
  await page.waitForSelector('#drive',{timeout:60000})
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const step=Driving.prototype.step
    Driving.prototype.step=function(...args){
      window.currentCar=this
      step.apply(this,args)
    }
  })
  const shot=id=>output&&page.screenshot({path:output+'/'+id+'.png'})
  const resources={}
  const count=await page.locator('#cars option').count()
  for(let round=0;round<cycles;round++){
    for(let i=1;i<=count;i++){
      await page.click('#nextCar')
      await page.waitForSelector('#drive',{timeout:60000})
      assert.equal(await page.inputValue('#cars'),String(i%count))
      const id=await page.evaluate(()=>currentCar.car.spec.id)
      const paint=(i+2)%7
      if(!round){
        await shot(id)
        await page.locator('#swatches button').nth(paint).click()
      }
      assert.equal(await page.locator('#swatches button').nth(paint).getAttribute('aria-pressed'),'true')
      await page.click('#drive')
      await page.keyboard.down('w')
      await page.waitForSelector('#hud[data-hints=driving]')
      await page.waitForFunction(()=>currentCar.car.speed>12&&+document.querySelector('#speed').textContent>=45)
      const info=await page.evaluate(()=>{
        const {car,pose,view,world}=currentCar
        const {geometries,textures}=world.renderer.info.memory
        const spin=view.model.getObjectByName('WheelFL').rotation.x
        // The rendered wheel trails the live axle by at most one tick.
        const radius=car.spec.frontWheelRadius??car.spec.wheelRadius
        return {geometries,textures,spin:spin>0&&spin===pose.car.frontSpin&&
          Math.abs(car.frontSpin-spin)*radius<=car.speed/120+.001}
      })
      assert.ok(info.spin)
      if(round)assert.deepEqual(info,resources[id],id+' entered the same race with different resource counts')
      else resources[id]=info
      if(!round)await shot(id+'-chase')
      await page.keyboard.up('w')
      for(const angle of ['cockpit','hood','high','chase']){
        await page.keyboard.press('c')
        await page.waitForFunction(angle=>currentCar.angle===angle,angle)
        assert.equal(await page.evaluate(()=>currentCar.cockpit),angle==='cockpit')
        if(!round&&angle!=='chase')await shot(id+'-'+angle)
      }
      await page.keyboard.press('Escape')
      await page.click('#pausePanel [data-action="garage"]')
    }
  }
  page.off('pageerror',report)
  assert.deepEqual(errors,[])
  return resources
}
