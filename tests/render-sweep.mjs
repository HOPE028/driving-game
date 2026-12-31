import assert from 'node:assert/strict'

// Optional local check from a fresh Max-detail circuit garage. Keep the
// exact camera poses, viewport and car fixed across revisions. Count the
// primary WebGL pass independently of the timing of mirrors and probes.
export async function renderSweep(page,{pixels=false,timings=false}={}){
  await page.evaluate(async()=>{
    const {Driving}=await import('./driving.js')
    const start=Driving.prototype.start
    Driving.prototype.start=function(...args){
      start.apply(this,args)
      window.sweepGame=this
      Driving.prototype.start=start
    }
  })
  await page.click('#drive')
  if(await page.isVisible('#skipIntro'))await page.click('#skipIntro')
  await page.waitForFunction(()=>window.sweepGame)
  const stats=await page.evaluate(async ({pixels,timings})=>{
    const {automaticSize}=await import('./pacing.js')
    const game=window.sweepGame
    const {world,trial,car}=game
    const {renderer,scene,track,camera}=world
    const {info,capabilities}=renderer
    const {autoReset}=info,gl=renderer.getContext()
    const prefs=JSON.parse(localStorage.getItem('apex.prefs.2'))
    const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
    const report={track:track.id,detail:track.mapDetail,car:car.spec.id,
      viewport:[innerWidth,innerHeight],buffer:[width,height],runs:[]}
    const quality=scene.userData.quality,economy=world.economy
    // Optionally compare with every active tree, seat and static section
    // drawn. Both passes share the uploaded buffers and camera pose.
    const before=scene.onBeforeRender,grouped=new Set()
    const all={planes:[],intersectsSphere:()=>true}
    const buffers=pixels?[new Uint8Array(4*width*height),new Uint8Array(4*width*height)]:null
    if(pixels)scene.traverse(o=>{if(Array.isArray(o.material))grouped.add(o)})
    function entireTrack(...args){
      before.apply(this,args)
      track.streets.selectTrees(all)
      scene.traverse(o=>{
        if(Array.isArray(o.material)&&!grouped.has(o))
          o.geometry.groups=[{start:0,count:o.geometry.index.count,materialIndex:0}]
      })
    }
    function compare(i,level){
      const [a,b]=buffers
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,a)
      scene.onBeforeRender=entireTrack
      try{renderer.render(scene,camera)}
      finally{scene.onBeforeRender=before}
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,b)
      for(let j=0;j<a.length;j++)if(a[j]!==b[j])
        throw Error(track.id+' changed pixel at '+Math.floor(j/4)+' in view '+i+' on level '+level)
    }
    // Time repeated main passes independently of the screen refresh.
    // A one-pixel read waits for the last draw in each batch. Its cost
    // is included once per five draws. Keep pixel comparisons outside.
    const clock=performance.now.bind(performance),pixel=new Uint8Array(4)
    const drain=()=>gl.readPixels(width>>1,height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    function measure(){
      renderer.render(scene,camera)
      renderer.render(scene,camera)
      drain()
      const batches=[]
      for(let i=0;i<3;i++){
        const start=clock()
        for(let j=0;j<5;j++)renderer.render(scene,camera)
        drain()
        batches.push((clock()-start)/5)
      }
      return batches
    }
    // Freeze wall-clock animations as well as the vehicle, including
    // clocks read by materials during a draw between the two passes.
    const now=Object.getOwnPropertyDescriptor(performance,'now')
    if(pixels||timings)Object.defineProperty(performance,'now',{configurable:true,value:()=>10000})
    try{
      info.autoReset=false
      for(const level of [0,3]){
        scene.userData.quality=level?{...automaticSize(innerWidth,innerHeight,devicePixelRatio,
          capabilities.maxTextureSize,false,level,false),level}:null
        world.economy=level>=3
        const counters={level,views:0,calls:0,triangles:0}
        if(timings)counters.ms=[]
        game.start({...prefs,camera:'chase',rain:false},{warmup:true})
        for(let i=0;i<16;i++){
          if(i===12)game.configure({...prefs,camera:'cockpit'})
          const p=track.sample(i*track.length/16)
          car.reset(p.x,p.z,p.yaw)
          trial.road=track.locate(p.x,p.z)
          trial.sampleTires()
          game.ride.followYaw=car.yaw
          game.pose.capture(car,game.ride)
          // Update the camera after the teleport and select detail at that eye.
          game.step(0,{})
          game.step(0,{})
          info.reset()
          renderer.render(scene,camera)
          counters.views++
          counters.calls+=info.render.calls
          counters.triangles+=info.render.triangles
          if(pixels)compare(i,level)
          if(timings)counters.ms.push(measure())
          if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL error at view '+i)
        }
        if(pixels)counters.matchedPixels=counters.views*width*height
        report.runs.push(counters)
      }
      return report
    }finally{
      if(pixels||timings){
        if(now)Object.defineProperty(performance,'now',now)
        else delete performance.now
      }
      info.autoReset=autoReset
      scene.userData.quality=quality
      world.economy=economy
      delete window.sweepGame
    }
  },{pixels,timings})
  assert.equal(stats.detail,'max')
  for(const run of stats.runs){
    assert.ok(run.triangles>0&&run.calls>0)
    assert.equal(run.views,16)
    if(timings){
      assert.equal(run.ms.length,run.views)
      assert.ok(run.ms.every(batch=>batch.length===3&&batch.every(ms=>Number.isFinite(ms)&&ms>0)))
      const sorted=run.ms.map(batch=>[...batch].sort((a,b)=>a-b)[1]).sort((a,b)=>a-b)
      run.medianMs=(sorted[7]+sorted[8])/2
    }
  }
  return stats
}
