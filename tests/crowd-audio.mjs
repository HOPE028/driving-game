// Optional Playwright check at the game URL. Decode the shipped recordings
// and render the crowd separately from the motor, with no speaker output.
export async function crowdAudioTest(page){
  return page.evaluate(async()=>{
    const {createCrowdAudio}=await import('./monaco-audio.js')
    const rate=32000,seconds=21
    const ctx=new OfflineAudioContext(2,rate*seconds,rate)
    const weather=ctx.createGain()
    weather.connect(ctx.destination)
    const sources=[],makeSource=ctx.createBufferSource.bind(ctx)
    ctx.createBufferSource=()=>{
      const source=makeSource()
      sources.push(source)
      return source
    }
    const stand={origin:[12,2,0],nx:1,nz:0,half:70,size:1}
    const car={position:{x:0,y:0,z:0},rotation:{y:0}}
    const crowd=createCrowdAudio({ctx,channels:{weather}},[stand])
    // Approach before the downloads finish. A late decode must still play
    // the first cheer without requiring the car to leave and come back.
    for(let i=0;i<200&&sources.length<3;i++){
      crowd.update(car,52)
      await new Promise(resolve=>setTimeout(resolve,20))
    }
    if(sources.length!==3||sources.filter(s=>s.loop).length!==2)
      throw Error('Expected two ambience loops and a single cheer')
    const pauses=Array.from({length:seconds-1},(_,i)=>ctx.suspend(i+1))
    const rendering=ctx.startRendering()
    for(const [index,pause] of pauses.entries()){
      await pause
      const t=index+1
      if(t===1)car.rotation.y=Math.PI
      if(t===15&&sources.length!==3)throw Error('Repeated cheer at the same stand')
      if(t===16)car.position.x=-90
      if(t===17)car.position.x=0
      weather.gain.value=t===19?0:1
      if(t===20)crowd.dispose()
      else crowd.update(car,t===15?0:52,t===17)
      await ctx.resume()
    }
    const buffer=await rendering
    function db(t,ch){
      const data=buffer.getChannelData(ch)
      let power=0
      for(let i=(t+.65)*rate;i<(t+.95)*rate;i++)power+=data[i]**2
      return +(10*Math.log10(Math.max(1e-12,power/(.3*rate)))).toFixed(1)
    }
    const result={right:db(0,1)-db(0,0),left:db(1,0)-db(1,1),pass:db(1,0),
      parked:db(15,0),far:db(16,0),tunnel:db(17,0),return:db(18,0),
      muted:db(19,0),disposed:db(20,0),sources:sources.length}
    if(!(result.right>4&&result.left>4&&result.pass>result.parked+4&&
        result.parked>result.far+10&&result.return>result.parked+4&&
        Math.max(result.tunnel,result.muted,result.disposed)<-80&&result.sources===4))
      throw Error('Unexpected crowd mix '+JSON.stringify(result))
    return result
  })
}
