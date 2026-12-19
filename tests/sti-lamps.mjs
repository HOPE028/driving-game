import assert from 'node:assert/strict'

// Compare both sides of a head turn, a crash and a repair. The ordinary
// Performance map uses Three's full physical refraction on this vehicle.
export async function lampTest(page){
  await page.waitForSelector('#drive',{timeout:90000})
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const step=Driving.prototype.step
    Driving.prototype.step=function(...args){
      window.lampGame=this
      Driving.prototype.step=step
      return step.call(this,...args)
    }
  })
  await page.click('#drive')
  await page.waitForFunction(()=>window.lampGame)
  const rows=await page.evaluate(async()=>{
    const {drivingCamera}=await import('./cameras.js')
    const game=window.lampGame,{world,view}=game
    const {renderer,camera,track}=world,{lenses}=view
    const {hidden}=lenses,{renderBufferDirect}=renderer,gl=renderer.getContext()
    const prefs=JSON.parse(localStorage.getItem('apex.prefs.2'))
    const pixels=()=>new Uint8Array(4*gl.drawingBufferWidth*gl.drawingBufferHeight)
    const a=pixels(),b=pixels()
    let passes
    const results=[]
    renderer.renderBufferDirect=function(cam,scene,geometry,mat,...rest){
      if(mat.transmission&&scene===world.scene)passes++
      return renderBufferDirect.call(this,cam,scene,geometry,mat,...rest)
    }
    function draw(frame,cull){
      passes=0
      lenses.hidden=cull?hidden:()=>false
      game.render()
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,frame)
      return passes
    }
    Object.defineProperty(performance,'now',{configurable:true,value:()=>30000})
    try{
      for(const [angle,yaw=0,damage=false] of [
        ['cockpit'],['hood'],['cockpit',.35],['cockpit',Math.PI],['chase'],['high'],
        ['cockpit',0,true],['cockpit'],
      ]){
        game.start({...prefs,camera:angle,rain:false},{warmup:true})
        game.step(0,{})
        if(damage)view.dent(0,0,.55,{nx:.28,nz:-.96,slide:17,wall:true})
        drivingCamera(camera,angle,game.pose.car,game.pose.ride,view.root,{yaw},track)
        camera.updateProjectionMatrix()
        const before=draw(a,false),after=draw(b,true)
        for(let i=0;i<a.length;i++)if(a[i]!==b[i])throw Error('Changed '+angle+' pixels at byte '+i)
        results.push({angle,yaw,damage,before,after,visible:lenses.cover.visible&&lenses.tail.visible})
      }
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error during lens check')
      return results
    }finally{
      lenses.hidden=hidden
      renderer.renderBufferDirect=renderBufferDirect
      delete performance.now
    }
  })
  for(const {angle,yaw,damage,before,after,visible} of rows){
    assert.ok(visible,'Both lenses must be restored after the draw')
    assert.ok(before>0,'Expected physical refraction in the reference draw')
    const skip=!damage&&(angle==='cockpit'||angle==='hood')&&yaw<.5
    assert.equal(after,skip?0:before,angle+' yaw '+yaw+' damage '+damage)
  }
}
