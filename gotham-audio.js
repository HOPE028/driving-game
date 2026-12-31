// Independent emergency voices. An integral number of carrier
// cycles per loop keeps even the slow sweep phase-continuous. The air
// unit uses a short double call with a gap for the rotor wash.
const tau=Math.PI*2
const clamp=n=>Math.max(0,Math.min(n,1))
export function sirenBuffer(ctx,kind){
  const rate=ctx.sampleRate
  const air=kind==='air',yelp=kind==='yelp'
  const alternating=kind==='hiLo'||kind==='medic',engine=kind==='fire'
  const seconds=air?2.4:yelp?1.5:engine?3.6:alternating?2:4.8
  const buffer=ctx.createBuffer(1,Math.round(rate*seconds),rate)
  const data=buffer.getChannelData(0)
  const cycles=air?4:yelp?3:alternating?2:1
  const center=air?760:engine?613:alternating?kind==='medic'?942:798:yelp?1030:965
  const range=air?156:engine?274:alternating?139:yelp?346:352
  for(let i=0;i<data.length;i++){
    const t=i/data.length,angle=tau*cycles*t
    const sweep=alternating?Math.asin(.995*Math.sin(angle)):Math.sin(angle)+.072*Math.sin(2*angle)
    const phase=tau*Math.round(center*seconds)*t-range*seconds/cycles*sweep
    const wave=Math.sin(phase)+.29*Math.sin(2*phase-.35)+.184*Math.sin(3*phase+.28)
    const gate=air?clamp(Math.sin(angle)*4)*clamp((.5-t)*30):1
    const horn=.36-.08*Math.cos(angle)
    data[i]=gate*horn*(wave+.046*Math.sin(phase*5+.21))
  }
  return buffer
}

// The game keeps the original CC0 MP3s. Cue offsets skip the silence
// in the recordings. Choose one isolated report per visible flash.
const takes={
  reports:[[.564,1.41],[6.816,1.49],[10.698,1.39],[15.265,1.45],[20.234,1.51]],
  panic:[[0,1.39]],shout:[[0,1.24]],gasp:[[.63,.77]],hurt:[[.47,.91]],grunt:[[.49,.81]],
  alarm:[[0,1.36]],shriek:[[.22,2.13]],breath:[[.79,.65],[3.04,.65],[7.64,.64]],
  fright:[[1.31,.83],[2.36,.89],[3.59,.81],[5.23,.73]]
}
const trim={reports:1.68,panic:.77,shout:.93,hurt:.77,gasp:1.65,grunt:2.84,
  shriek:1.1,alarm:.67,fright:.92,breath:8.6}
const groups={
  female:['shout','fright','shriek'],male:['panic','alarm'],
  gasp:['gasp','breath'],grunt:['hurt','grunt'],reports:['reports']
}

// Rotate through distinct performers independently of the serial IDs.
// Gunfire and witness reactions cannot keep choosing the same clip.
function voices(buffers){
  const cursor={}
  return cue=>{
    const soft=cue.kind==='hurt'||cue.kind==='alarm'&&cue.power<.5
    const female=cue.voice?.includes('woman')
    const group=cue.kind==='shot'?'reports':soft?(female?'gasp':'grunt'):female?'female':'male'
    const pool=groups[group]
    for(let i=0;i<pool.length;i++){
      const key=pool[(cursor[group]??0)%pool.length]
      cursor[group]=(cursor[group]??0)+1
      if(!buffers.has(key))continue
      const clips=takes[key]
      const index=cursor[key+'Clip']??0
      cursor[key+'Clip']=(index+1)%clips.length
      return {key,clip:clips[index]}
    }
  }
}

// A short pressure pulse, a falling low-frequency rumble and diffuse
// returns from the two sides of the street. Build once per AudioContext.
export function blastBuffer(ctx){
  const rate=ctx.sampleRate
  const buffer=ctx.createBuffer(1,Math.round(2.82*rate),rate)
  const data=buffer.getChannelData(0)
  const delays=[.086,.143,.311].map(d=>Math.round(d*rate))
  let seed=5017,mid=0,low=0,bass=0
  const filter=hz=>1-Math.exp(-tau*hz/rate)
  const a=filter(2610),b=filter(271),c=filter(74)
  for(let i=0;i<data.length;i++){
    const t=i/rate,noise=((seed=Math.imul(seed,16807)>>>0)/2147483648-1)
    mid+=a*(noise-mid)
    low+=b*(mid-low)
    bass+=c*(low-bass)
    const snap=(.83*noise+mid*.73)*Math.exp(-t*25)
    const thud=Math.sin(tau*(t*42+3.7*(1-Math.exp(-19*t))))*.71*Math.exp(-t*4.8)
    const rubble=.84*(mid-low)*Math.exp(-t*4.9)+3.56*(low-bass)*Math.exp(-t*3.2)
    const boom=5.4*bass*Math.exp(-t*1.86)
    const echo=(data[i-delays[0]]||0)*.32+(data[i-delays[1]]||0)*.23+(data[i-delays[2]]||0)*.16
    data[i]=.91*Math.tanh(snap+thud+rubble+boom+echo)*clamp(i/18)*clamp((data.length-1-i)/(.35*rate))
  }
  return buffer
}

// Two unpitched layers for a ruptured tanker. A short metal tear and
// clattering skin accompany the pressure wave. A separate seamless
// venting sound follows the sliding chassis and dies away with the fire.
export function tankerBuffer(ctx,burning){
  const rate=ctx.sampleRate
  const buffer=ctx.createBuffer(1,Math.round(rate*(burning?2.46:1.82)),rate)
  const data=buffer.getChannelData(0)
  let seed=burning?6713:5497,low=0,mid=0,high=0,pop=0,surge=0
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const filter=hz=>1-Math.exp(-tau*hz/rate)
  const bass=filter(112),body=filter(712),edge=filter(3910)
  const decay=Math.exp(-245/rate),gust=filter(6)
  for(let i=0;i<data.length;i++){
    const noise=random()*2-1
    high+=edge*(noise-high)
    mid+=body*(high-mid)
    low+=bass*(mid-low)
    surge+=gust*(low-surge)
    pop*=decay
    if(random()<(burning?24:63)/rate)pop+=random()
    const snap=(noise-mid)*pop
    const t=i/rate
    if(burning){
      const roar=(low*5.3+(mid-low)*.59)*(1+Math.min(1,Math.abs(surge)*51))
      data[i]=.83*Math.tanh(roar+snap*.92+(high-mid)*.18)
    }else{
      const tear=(high-mid+snap*1.3)*Math.exp(-5.2*t)
      const clang=(mid-low)*(1.1+5*pop)*Math.exp(-t*1.82)
      const wave=low*(4.7*Math.exp(-t*3)+3.8*Math.exp(-Math.abs(t-.38)*10))
      const echo=(data[i-Math.round(.043*rate)]||0)*.39+(data[i-Math.round(.123*rate)]||0)*.22
      data[i]=.91*Math.tanh(tear+clang+wave+echo)
    }
    data[i]*=clamp(i/(.004*rate))*clamp((data.length-1-i)/((burning?.004:.19)*rate))
  }
  return buffer
}

export function dispatchAudio(sound,props,loop,relativeSound){
  const {ctx,channels,levels}=sound
  const buffers=new Map(),sirens=new Map(),playing=new Set()
  const choose=voices(buffers)
  const abort=new AbortController()
  let last,trip,burn,loaded=false,duckUntil=-Infinity
  async function load(key){
    try{
      const response=await fetch('./music/gotham-'+key+'.mp3',{signal:abort.signal})
      if(!response.ok)return
      const buffer=await ctx.decodeAudioData(await response.arrayBuffer())
      if(!abort.signal.aborted)buffers.set(key,buffer)
    }catch(error){
      if(!abort.signal.aborted)console.warn('Gotham effect unavailable',key,error)
    }
  }
  function hidden(ear,source,d){
    return d>13&&props?.hidesCar?.({x:ear.x,y:ear.groundY+1.25,z:ear.z},
      {x:source.x,y:source.y??source.groundY+1,z:source.z},d)
  }
  function call(t,ear,cabin,kind,unit,strength){
    const air=kind==='air'
    if(strength>0&&levels.engine){
      const {distance:d,pan,doppler}=relativeSound(ear,unit)
      const reach=air?308:376
      if(d<reach){
        if(!buffers.has(kind))buffers.set(kind,sirenBuffer(ctx,kind))
        if(!sirens.has(kind))sirens.set(kind,loop(ctx,buffers.get(kind),channels.engine,'lowpass',0))
        const blocked=hidden(ear,unit,d)
        const level=air?.173:kind==='wail'?.353:kind==='hiLo'?.19:.243
        const distance=clamp((reach-d)/99)/Math.sqrt(1+(d/(air?58:29))**2)
        // Keep the brief, directional sounds intelligible over the
        // long wail. The loop's gain envelope smooths both transitions.
        const duck=1-.58*clamp((duckUntil-t)*4.2)
        const gain=level*distance*strength*duck*(cabin?.69:1)*(blocked?.52:1)
        const filter=(blocked?1290:Math.max(1540,5120-17*d))*(cabin?.67:1)
        sirens.get(kind).mix(t,doppler,filter,pan,gain)
        return
      }
    }
    sirens.get(kind)?.close(t)
    sirens.delete(kind)
  }
  function play(buffer,start,offset,length,volume,hz,pan,rate){
    if(playing.size>=10)return
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
    const side=ctx.createStereoPanner(),level=ctx.createGain()
    source.buffer=buffer
    source.playbackRate.value=rate
    filter.type='lowpass'
    filter.frequency.value=hz
    filter.Q.value=-3
    side.pan.value=pan
    level.gain.value=volume
    source.connect(filter).connect(level).connect(side).connect(channels.impacts)
    source.onended=()=>{
      source.disconnect()
      filter.disconnect()
      level.disconnect()
      side.disconnect()
      playing.delete(source)
    }
    playing.add(source)
    source.start(start,offset,length)
  }
  function flames(t,ear,cabin,traffic){
    let nearest,distance=86
    if(levels.impacts&&traffic.loose?.size)for(const c of traffic.loose){
      if(!c.wreck||c.wreck.age>9.6)continue
      const d=Math.hypot(c.x-ear.x,c.z-ear.z,c.groundY-ear.groundY)
      if(d<distance){distance=d;nearest=c}
    }
    if(!nearest){
      burn?.close(t)
      burn=null
      return
    }
    const age=nearest.wreck.age
    const {pan,doppler}=relativeSound(ear,nearest)
    const blocked=hidden(ear,nearest,distance)
    const gain=.43*clamp(age*1.6)*clamp((9.6-age)/5)*clamp((86-distance)/29)/Math.sqrt(1+(distance/16)**2)
    burn??=loop(ctx,buffers.get('flames'),channels.impacts,'lowpass',0)
    burn.mix(t,doppler,blocked?1060:cabin?2400:6100,pan,gain*(blocked?.4:cabin?.61:1))
  }
  function effect(t,ear,cabin,cue,elapsed){
    if(!levels.impacts||elapsed>.29)return
    const {distance:d,pan}=relativeSound(ear,{...cue,groundY:cue.y})
    const blast=cue.kind==='blast',report=cue.kind==='shot',collision=cue.kind==='collision'
    if(d>(blast?330:report?168:collision?105:58))return
    const blocked=hidden(ear,cue,d)
    const at=t+Math.max(0,d/343-elapsed)
    if(collision){
      const impacts=sound.impacts
      if(!impacts)return
      const gain=(.32+cue.power)*(cabin?.6:1)*(blocked?.38:1)/Math.sqrt(1+(d/19)**2)
      const hz=(blocked?1050:8000-54*d)*(cabin?.61:1)
      const rate=1.14-.23*cue.power
      play(impacts.body,at,0,impacts.body.duration,gain,hz,pan,rate)
      const metal=impacts.panels.car
      play(metal,at+.018,0,metal.duration,gain*.95,hz,pan,rate*.92)
      return
    }
    if(blast){
      const buffer=buffers.get('blast')
      if(!buffer)return
      const gain=1.48*cue.power*(cabin?.71:1)*(blocked?.48:1)/Math.sqrt(1+(d/54)**2)
      const hz=(blocked?841:Math.max(1120,8200-43*d))*(cabin?.63:1)
      const rate=1.32-.35*cue.power+Math.random()*.085
      duckUntil=Math.max(duckUntil,at+.64)
      play(buffer,at,0,buffer.duration,gain,hz,pan,rate)
      play(buffer,at+.168,0,buffer.duration,gain*.26,Math.min(790,hz),-pan*.76,rate*.87)
      if(cue.fuel){
        const steel=buffers.get('rupture')
        play(steel,at+.051,0,steel.duration,gain*.57,hz,pan,.92)
        // The far seam gives way after the first pressure front.
        // Follow through with a lower, filtered thump and loose steel.
        play(buffer,at+.446,.068,.964,gain*.279,Math.min(hz,1170),pan*.73,rate*.76)
        play(steel,at+.663,.227,.893,gain*.189,hz,-pan*.48,1.19)
      }
      return
    }
    const take=choose(cue)
    if(!take)return
    const {key,clip:[offset,length]}=take
    const buffer=buffers.get(key)
    const distance=1/Math.sqrt(1+(d/(report?43:16))**2)
    const background=cue.kind==='alarm'&&cue.power<.5
    const gain=distance*trim[key]*(.66+.34*cue.power)*(cabin?.53:1)*(blocked?.31:1)*(background?.61:1)
    const hz=(blocked?1150:Math.max(1340,8460-47*d))*(cabin?.59:1)
    const rate=(report?1:.97)+(.5-Math.random())*(report?.088:.145)
    if(!blocked&&!background)duckUntil=Math.max(duckUntil,at+(report?.39:.84))
    play(buffer,at,offset,length,gain,hz,pan,rate)
    if(report)play(buffer,at+.113+d*.0006,offset,length,gain*.18,Math.min(hz,1730),-pan*.63,rate*.97)
  }
  function quiet(){
    burn?.close(ctx.currentTime)
    burn=null
    for(const voice of sirens.values())voice.close(ctx.currentTime)
    sirens.clear()
    for(const source of playing)source.stop(ctx.currentTime)
    playing.clear()
    duckUntil=-Infinity
    last=trip?.incidents.serial??0
  }
  return {
    update(t,ear,cabin,traffic,flight){
      if(trip!==traffic){quiet();trip=traffic;last=0}
      const {incidents,time}=traffic
      if(incidents.full&&!loaded){
        loaded=true
        for(const key of Object.keys(takes))load(key)
        buffers.set('blast',blastBuffer(ctx))
        buffers.set('rupture',tankerBuffer(ctx,false))
        buffers.set('flames',tankerBuffer(ctx,true))
      }
      if(loaded)flames(t,ear,cabin,traffic)
      const [,lead,backup,third]=incidents.units
      call(t,ear,cabin,'wail',lead,lead?.siren)
      call(t,ear,cabin,'yelp',backup,backup?.siren)
      call(t,ear,cabin,'hiLo',third,third?.siren)
      const services=incidents.responders?.units
      const medic=services?.find(c=>c.response==='medic'),engine=services?.find(c=>c.response==='fire')
      call(t,ear,cabin,'medic',medic,medic?.siren)
      call(t,ear,cabin,'fire',engine,engine?.siren)
      call(t,ear,cabin,'air',flight&&{...flight,groundY:flight.y},flight?.siren)
      for(const cue of incidents.cues){
        if(cue.id<=last)continue
        effect(t,ear,cabin,cue,time-cue.time)
        last=cue.id
      }
    },
    quiet,dispose(){quiet();abort.abort();buffers.clear()}
  }
}
