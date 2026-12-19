// Pass a fresh Playwright page at the default GT-R garage, 1280 x 720.
// Compare the same rendered pose with and without scattered sunlight.
import assert from 'node:assert/strict'

export async function sunGlintsTest(page){
  await page.waitForSelector('#drive',{timeout:90000})
  const result=await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const {drivingCamera}=await import('./cameras.js')
    const step=Driving.prototype.step
    let game
    Driving.prototype.step=function(dt,input){
      game=this
      step.call(this,0,input)
    }
    try{
      document.getElementById('drive').click()
      await new Promise(requestAnimationFrame)
    }finally{Driving.prototype.step=step}
    const {world,pose:{car,ride},view}=game
    const {scene,camera,renderer,track,weather}=world
    const gl=renderer.getContext(),{width,height}=renderer.domElement
    const points=scene.getObjectByName('Reflected sunlight')
    function frame(){
      const pixels=new Uint8Array(width*height*4)
      game.render()
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      if(gl.getError()||gl.isContextLost())throw Error('WebGL failed drawing sun glints')
      return pixels
    }
    function compare(degrees){
      drivingCamera(camera,'chase',car,ride,view.root,{yaw:degrees*Math.PI/180},track)
      camera.updateProjectionMatrix()
      const active=frame()
      const strength=scene.userData.sunStrength
      scene.userData.sunStrength=0
      points.visible=false
      const baseline=frame()
      scene.userData.sunStrength=strength
      points.visible=strength>0
      let hot=0,x=0
      for(let i=0;i<active.length;i+=4){
        if(active[i+3]!==255)throw Error('Glint mask left the canvas translucent')
        if(active[i]-baseline[i]<45)continue
        if(i/4>width*height*.65)throw Error('Glare in the sky')
        hot++
        x+=i/4%width
      }
      return {hot,center:hot?x/hot/width:0}
    }
    const away=compare(0),paint=compare(78),glass=compare(98)
    view.root.visible=false
    const hidden=compare(98)
    view.root.visible=true
    weather.set(true)
    const rain=compare(98)
    weather.set(false)
    return {away,paint,glass,hidden,rain}
  })
  const {away,paint,glass,hidden,rain}=result
  assert.ok(paint.hot>100&&glass.hot>100,'visible blooms on paint and glass')
  assert.ok(away.hot<paint.hot*.1,'glint fades as the view turns away')
  assert.ok(glass.center>paint.center+.04,'reflection moves with the camera')
  assert.equal(hidden.hot,0)
  assert.equal(rain.hot,0)
}
