import assert from 'node:assert/strict'
import {chooseTrack} from './track-menu.mjs'

// Use fresh Playwright contexts at the game URL. No production test hooks.
async function configure(page,tier){
  await chooseTrack(page,'tsukuba','performance')
  await page.click('#garage [data-open=settings]')
  if(await page.isVisible('#displayTab'))await page.click('#displayTab')
  assert.equal(await page.inputValue('#rivalDetail'),'balanced')
  await page.selectOption('#rivalDetail',tier)
  await page.selectOption('#cameraFeel','fun')
  await page.selectOption('#graphics','performance')
  await page.click('#dismiss')
}

async function observe(page){
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const render=Driving.prototype.render
    Driving.prototype.render=function(camera=this.world.camera){
      render.call(this,camera)
      window.detailGame=this
      window.screenCamera=camera
    }
  })
}

// Freeze countdown and position six cars on the start straight. Compare
// submitted geometry for the same scene independently of dynamic resolution.
export async function rivalDetailTest(page){
  await configure(page,'quality')
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await page.waitForSelector('#drive')
  assert.equal(await page.inputValue('#rivalDetail'),'quality')
  assert.equal(await page.inputValue('#graphics'),'performance')
  assert.equal(await page.inputValue('#cameraFeel'),'fun')
  await observe(page)
  await page.evaluate(async()=>{
    const {AIRace}=await import('./ai-race.js')
    const step=AIRace.prototype.step
    AIRace.prototype.step=function(){step.call(this,0,{})}
  })
  await page.click('#aiRace')
  await page.click('#aiStart')
  await page.waitForFunction(()=>window.detailGame?.world.rival?.grid)
  const result=await page.evaluate(()=>{
    const game=window.detailGame,{world,car}=game,{camera,rival,renderer,track}=world
    const first=rival.grid[0]
    const move=(r,x,z)=>Object.assign(r.bot.car,{x,z})
    const draw=()=>{game.step(0,{});game.render()}
    const sample=()=>{
      draw()
      return [first.group.visible,first.body.geometry===rival.full,first.tires.every(t=>t.visible)]
    }
    car.x=car.z=0
    move(first,0,-550)
    const visible=sample()
    const behindPit=track.sample(1204.23)
    move(first,behindPit.x,behindPit.z)
    const blocked=sample()
    move(first,0,-550)
    const revealed=sample()
    move(first,0,550)
    const hidden=sample()
    world.rear.invalidate()
    let mirror=false
    const prior=world.scene.onAfterRender
    world.scene.onAfterRender=function(r,...args){
      prior.call(this,r,...args)
      if(r.getRenderTarget()===world.rear.target)mirror=first.group.visible&&first.body.geometry===rival.far
    }
    draw()
    world.scene.onAfterRender=prior
    const stats=[]
    for(const [i,r] of rival.grid.entries())move(r,i%2?3:-3,-[8,17,27,39,66,98][i])
    for(const tier of ['performance','balanced','quality']){
      game.rivalDetail=tier
      draw()
      stats.push({tier,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls})
    }
    // Advance only the camera on a fast straight. Confirm the actual
    // screen lens, including the wider Fun projection, defines the planes.
    car.speed=65
    for(let i=0;i<120;i++)game.ride.step(car,track.locate(0,0),track,5.88,1/120,true)
    move(first,0,550)
    draw()
    const wide=camera.fov>66&&game.detail.matrix.equals(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse))
    return {visible,blocked,revealed,hidden,mirror,stats,wide}
  })
  for(const key of ['visible','revealed'])assert.deepEqual(result[key],[true,true,true],key)
  for(const key of ['blocked','hidden'])assert.deepEqual(result[key],[false,false,false],key)
  assert.ok(result.mirror&&result.wide)
  const [low,mid,high]=result.stats
  assert.ok(low.triangles<mid.triangles&&mid.triangles<high.triangles)
  await page.keyboard.down('v')
  await page.waitForFunction(()=>screenCamera!==detailGame.world.camera)
  assert.ok(await page.evaluate(()=>{
    const {world}=detailGame,first=world.rival.grid[0]
    return first.group.visible&&first.body.geometry===world.rival.full&&detailGame.detail.eye===screenCamera.position
  }))
  await page.keyboard.up('v')
  await page.waitForFunction(()=>screenCamera===detailGame.world.camera)
  assert.ok(await page.evaluate(()=>!detailGame.world.rival.grid[0].group.visible))
  await page.click('#hud [data-action=pause]')
  await page.click('#pausePanel [data-open=settings]')
  if(await page.isVisible('#displayTab'))await page.click('#displayTab')
  await page.selectOption('#rivalDetail','performance')
  await page.click('#dismiss')
  await page.click('#pausePanel [data-action=start]')
  await page.waitForFunction(()=>detailGame.rivalDetail==='performance')
  return result.stats
}

// Run on the loopback lobby server. Host and guest deliberately have
// different preferences. Only the displayed sample is overridden for the
// distance sweep, never outgoing packets, standings or simulation inputs.
export async function rivalMultiplayerTest(host,guest){
  for(const page of [host,guest]){
    await configure(page,page===host?'quality':'performance')
    await observe(page)
    await page.click('#multiplayer')
  }
  await host.click('#lobbyHost')
  await host.waitForSelector('#lobbyOutput')
  await guest.fill('#lobbyInput',await host.inputValue('#lobbyOutput'))
  await guest.click('#lobbyJoin')
  await host.click('#lobbySubmit')
  for(const page of [host,guest]){
    await page.waitForFunction(()=>window.detailGame?.world.rival?.rivals.size===1)
    const result=await page.evaluate(()=>{
      const game=window.detailGame,{world,trial}=game,race=world.rival
      const [{car}]=race.rivals.values()
      const sample=car.motion.sample
      const state=()=>[game.car.x,game.car.z,trial.ticks,trial.raceDistance,...race.order.map(e=>e.seat),car.motion.last]
      const before=JSON.stringify(state())
      function draw(z,x=0){
        car.motion.sample=()=>({x,z,yaw:0,vx:0,vz:0,speed:0,steering:0,braking:true})
        race.update(game.pose.car,1,0)
        game.render()
        return [car.view.root.visible,car.far.visible,car.shadow.visible,car.ghost.visible]
      }
      const tier=game.rivalDetail
      try{
        const visible=draw(-550),behind=draw(550)
        race.mirror(true)
        const mirror=car.far.visible&&!car.view.root.visible
        race.mirror(false)
        // Aim through the same pit garage from the two different grid lanes.
        const eye=world.camera.position
        const blocked=draw(-500,eye.x+(26.42-eye.x)*(500+eye.z)/(40+eye.z))
        const back=draw(-550)
        const pose=car.view.root.visible?car.view.root.position.z:car.far.position.z
        game.rivalDetail='balanced'
        const medium=draw(-60)
        game.rivalDetail='performance'
        const low=draw(-60)
        return {tier,visible,behind,mirror,blocked,back,pose,medium,low,unchanged:before===JSON.stringify(state())}
      }finally{game.rivalDetail=tier;car.motion.sample=sample}
    })
    const full=page===host
    assert.equal(result.tier,full?'quality':'performance')
    assert.deepEqual(result.visible,[full,!full,true,false])
    assert.deepEqual(result.behind,[false,false,false,false])
    assert.deepEqual(result.blocked,result.behind)
    assert.deepEqual(result.back,result.visible)
    assert.equal(result.pose,-550)
    assert.deepEqual(result.medium,[true,false,true,false])
    assert.deepEqual(result.low,[false,true,true,false])
    assert.ok(result.mirror&&result.unchanged)
  }
  await host.keyboard.down('w')
  await host.waitForFunction(()=>detailGame.world.camera.fov>60.2)
  await host.keyboard.up('w')
  await guest.waitForFunction(()=>[...detailGame.world.rival.rivals.values()][0].car.last.speed>12)
  await guest.click('#raceMenu')
  await guest.click('#leaveRace')
  await host.waitForFunction(()=>detailGame.world.rival.rivals.size===0)
  await host.click('#raceMenu')
  await host.click('#leaveRace')
  await host.waitForSelector('#lobbySubmit')
}
