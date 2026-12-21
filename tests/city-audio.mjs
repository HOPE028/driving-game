// A loopback browser page with no speaker output or user preference changes.
// Render the actual city graph into two channels through the master limiter.
export async function cityAudioTest(page){
  return page.evaluate(async()=>{
    const {MotorAudio}=await import('./audio.js')
    const {cityAudio}=await import('./city-audio.js')
    const {CARS}=await import('./cars.js')
    const {Vehicle}=await import('./physics.js')
    const rate=48000,seconds=14
    const ctx=new OfflineAudioContext(2,rate*seconds,rate)
    const sound=new MotorAudio()
    sound.build(ctx)
    const player=new Vehicle(CARS[0])
    player.x=player.z=player.yaw=player.vx=player.vz=player.groundY=player.wetness=0
    const props={debris:{}}
    const scene=cityAudio(sound,props)
    const car={spec:CARS.find(c=>c.id==='sti'),index:15,x:-4,z:0,speed:24,vx:0,vz:24,groundY:0,lift:0}
    const traffic={cars:[car]}
    let blocked=false
    props.hidesCar=()=>blocked
    function pulse(){
      const source=ctx.createBufferSource()
      const b=ctx.createBuffer(1,Math.round(rate*.006),rate)
      const data=b.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=Math.sin(2*Math.PI*880*i/rate)*.6
      source.buffer=b
      source.connect(sound.presence)
      source.start(ctx.currentTime+.42)
    }
    function step(i){
      if(i===1)car.x=4
      if(i===3)car.x=24
      if(i===4)blocked=true
      if(i===5){car.x=4;blocked=false;sound.setVolumes({engine:0})}
      if(i===6)player.wetness=1
      if(i===7)sound.setVolumes({tires:0})
      if(i===8)sound.setVolumes({engine:100})
      if(i===9)traffic.cars=[]
      if(i===12){sound.setEnabled(false);return}
      if(i===13){scene.dispose();return}
      scene.update(player,traffic,i===2,i===9?1:0)
      if(i===9||i===10)pulse()
      if(i===11)props.debris.onLand('lamp',6,0,2,12)
    }
    step(0)
    const pauses=Array.from({length:seconds-1},(_,i)=>ctx.suspend(i+1))
    const rendering=ctx.startRendering()
    for(const [i,pause] of pauses.entries()){
      await pause
      step(i+1)
      await ctx.resume()
    }
    const result=await rendering
    function db(i,channel=1,lo=.4,hi=.94){
      const s=result.getChannelData(channel)
      const a=Math.round((i+lo)*rate),b=Math.round((i+hi)*rate)
      let power=0
      for(let j=a;j<b;j++)power+=s[j]*s[j]
      return +(10*Math.log10(Math.max(1e-12,power/(b-a)))).toFixed(1)
    }
    const mix={left:db(0,0)-db(0),right:db(1)-db(1,0),beside:db(1),cabin:db(2),
      distant:db(3),hidden:db(4),tires:db(5),wet:db(6),off:db(7),motor:db(8),
      tunnel:db(9,1,.46,.57),outside:db(10,1,.46,.57),
      landing:db(11,1,.06,.26),muted:db(12),disposed:db(13)}
    if(!(mix.left>9&&mix.right>9&&mix.beside>mix.cabin+3&&mix.beside>mix.distant+6&&
      mix.distant>mix.hidden+5&&mix.wet>mix.tires+3&&mix.tires> -55&&mix.motor> -55&&
      mix.tunnel>mix.outside+12&&mix.landing> -50&&mix.off< -90&&mix.muted< -90&&mix.disposed< -90))
      throw Error('Unexpected city audio output '+JSON.stringify(mix))
    return mix
  })
}
