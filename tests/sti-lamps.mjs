import assert from 'node:assert/strict'

// Compare both sides of a head turn, a crash and a repair. The ordinary
// Performance map uses Three's full physical refraction on this vehicle.
export async function lampTest(page){
  await page.waitForSelector('#drive',{timeout:90000})
  await page.evaluate(async()=>{
    const gl=document.querySelector('#view').getContext('webgl2')
    if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error in the STI showroom')
    const {Driving}=await import('./driving.js')
    const {WebGLRenderTarget}=await import('three')
    const released=new Set()
    const dispose=WebGLRenderTarget.prototype.dispose
    WebGLRenderTarget.prototype.dispose=function(){
      if(this.texture.generateMipmaps)released.add(this)
      dispose.call(this)
    }
    window.releasedStudio=()=>{
      delete WebGLRenderTarget.prototype.dispose
      const counts={floor:0,lenses:0}
      for(const target of released){
        if(target.samples)counts.lenses++
        else if(target.width===960&&target.height===540)counts.floor++
      }
      released.clear()
      return counts
    }
    const step=Driving.prototype.step
    Driving.prototype.step=function(...args){
      window.lampGame=this
      Driving.prototype.step=step
      return step.call(this,...args)
    }
  })
  await page.click('#drive')
  await page.waitForFunction(()=>window.lampGame)
  // Both studio cameras use refraction. Keep the race camera warm.
  assert.deepEqual(await page.evaluate(()=>window.releasedStudio()),{floor:1,lenses:2})
  const rows=await page.evaluate(async()=>{
    const {loadVehicle}=await import('./vehicle-view.js')
    const {drivingCamera}=await import('./cameras.js')
    const game=window.lampGame,{world,view}=game
    const {renderer,camera,track}=world,{lenses}=view
    const {hidden}=lenses,{renderBufferDirect}=renderer,gl=renderer.getContext()
    const prefs=JSON.parse(localStorage.getItem('apex.prefs.2'))
    const pixels=()=>new Uint8Array(4*gl.drawingBufferWidth*gl.drawingBufferHeight)
    const a=pixels(),b=pixels()
    const rivals=await Promise.all([0,1].map(()=>loadVehicle(game.car.spec,world.rear.target.texture)))
    const {setScissorTest}=renderer.state
    let passes,clipped,allowClip
    // Force a full blit for the reference in the same renderer.
    renderer.state.setScissorTest=function(enabled){
      if(enabled&&renderer.getRenderTarget()?.texture.generateMipmaps){
        if(!allowClip)return
        clipped++
      }
      setScissorTest.call(this,enabled)
    }
    const results=[]
    renderer.renderBufferDirect=function(cam,scene,geometry,mat,...rest){
      if(mat.transmission&&scene===world.scene)passes++
      return renderBufferDirect.call(this,cam,scene,geometry,mat,...rest)
    }
    function draw(frame,cull,clip=cull){
      passes=clipped=0
      allowClip=clip
      lenses.hidden=cull?hidden:()=>false
      game.render()
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,frame)
      if(gl.isEnabled(gl.SCISSOR_TEST))throw Error('Lamp scissor left on after rendering')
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
      // Keep the driver in the cockpit and vary the two imported cars
      // ahead. Their lamps share one refraction texture for this camera.
      for(const [i,rival] of rivals.entries()){
        const p=track.sample(11+i*12)
        rival.driving(true)
        rival.pose({...game.pose.car,x:p.x+(i?1.75:-1.75),z:p.z,yaw:p.yaw,braking:!!i})
        world.scene.add(rival.root)
      }
      const automatic=!!gl.getExtension('WEBGL_multisampled_render_to_texture')
      for(const mode of ['intact','damaged','repaired']){
        if(mode==='damaged')rivals[0].dent(0,0,.7,{nx:.28,nz:-.96,slide:17,wall:true})
        if(mode==='repaired')rivals[0].repair()
        const before=draw(a,true,false),after=draw(b,true,true)
        if(before!==after||!before)throw Error('Missing visible lamp refraction')
        if(!automatic&&clipped!==+(mode!=='damaged'))throw Error(mode+' unexpected lamp scissor count '+clipped)
        for(let i=0;i<a.length;i++)if(a[i]!==b[i])throw Error('Changed '+mode+' rival lamps at byte '+i)
      }
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error during lens check')
      return results
    }finally{
      lenses.hidden=hidden
      renderer.state.setScissorTest=setScissorTest
      renderer.renderBufferDirect=renderBufferDirect
      for(const rival of rivals)rival.dispose()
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
