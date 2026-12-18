// Pass a fresh Playwright page at the garage. Use a disposable profile.
// Optional captures show the same pose in each view for visual comparison.
import assert from 'node:assert/strict'

export async function shadowViewsTest(page,capture=async()=>{}){
  const errors=[]
  const report=e=>errors.push(e.message),consoleError=m=>{if(m.type()==='error')errors.push(m.text())}
  page.on('pageerror',report)
  page.on('console',consoleError)
  await page.waitForSelector('#drive')
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const step=Driving.prototype.step
    window.restoreShadowStep=()=>{Driving.prototype.step=step}
    Driving.prototype.step=function(...args){
      const result=step.apply(this,args)
      window.shadowTestGame=this
      Driving.prototype.step=step
      return result
    }
  })
  try{
    await page.click('#drive')
    if(await page.locator('body.mobile').count())await page.tap('#useArrows')
    await page.waitForFunction(()=>window.shadowTestGame&&document.body.dataset.mode==='drive')
    for(let i=0;i<4;i++){
      const state=await page.evaluate(()=>{
        const g=window.shadowTestGame,sun=g.sun.mesh
        return {angle:g.angle,wet:!!g.car.wetness,visible:sun.visible,count:sun.geometry.drawRange.count,
          contact:g.shadow.visible,sameScene:g.shadow.parent===g.view.root.parent,
          center:g.shadow.position.distanceTo(g.view.root.position),gl:g.world.renderer.getContext().isContextLost()}
      })
      assert.equal(state.visible,!state.wet)
      if(!state.wet)assert.ok(state.count>0)
      assert.ok(state.contact&&state.sameScene&&state.center<.1)
      assert.equal(state.gl,false)
      await capture(state.angle)
      await page.keyboard.press('c')
      await page.waitForFunction(before=>window.shadowTestGame.angle!==before,state.angle)
    }
    assert.deepEqual(errors,[])
  }finally{
    page.off('pageerror',report);page.off('console',consoleError)
    await page.evaluate(()=>{window.restoreShadowStep();delete window.restoreShadowStep;delete window.shadowTestGame})
  }
}
