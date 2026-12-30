// Three independent emergency voices. An integral number of carrier
// cycles per loop keeps even the slow sweep phase-continuous. The air
// unit uses a short double call with a gap for the rotor wash.
const tau=Math.PI*2
const clamp=n=>Math.max(0,Math.min(n,1))
export function sirenBuffer(ctx,kind){
  const rate=ctx.sampleRate
  const air=kind==='air',yelp=kind==='yelp'
  const seconds=air?2.4:yelp?1.5:4.8
  const buffer=ctx.createBuffer(1,Math.round(rate*seconds),rate)
  const data=buffer.getChannelData(0)
  const cycles=air?4:yelp?3:1
  const center=air?760:yelp?1030:965
  const range=air?156:yelp?346:352
  for(let i=0;i<data.length;i++){
    const t=i/data.length,angle=tau*cycles*t
    const sweep=Math.sin(angle)+.072*Math.sin(2*angle)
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
  panic:[[0,1.39]],shout:[[0,1.24]],gasp:[[.63,.77]],hurt:[[.47,.91]],grunt:[[.49,.81]]
}
function clip(cue){
  if(cue.kind==='shot')return 'reports'
  const high=cue.voice?.includes('woman')
  if(cue.kind==='hurt')return high?'gasp':cue.id%2?'grunt':'hurt'
  if(cue.kind==='alarm'){
    if(high)return 'gasp'
    if(cue.power<.5)return 'grunt'
  }
  return high?'shout':'panic'
}
const trim={reports:1.68,panic:.77,shout:.93,hurt:.77,gasp:1.65,grunt:2.84}

export function dispatchAudio(sound,props,loop,relativeSound){
  const {ctx,channels,levels}=sound
  const buffers=new Map(),sirens=new Map(),playing=new Set()
  const abort=new AbortController()
  let last,trip,loaded=false,duckUntil=-Infinity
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
      const reach=air?268:326
      if(d<reach){
        if(!buffers.has(kind))buffers.set(kind,sirenBuffer(ctx,kind))
        if(!sirens.has(kind))sirens.set(kind,loop(ctx,buffers.get(kind),channels.engine,'lowpass',0))
        const blocked=hidden(ear,unit,d)
        const level=air?.116:kind==='wail'?.179:.118
        const distance=clamp((reach-d)/99)/Math.sqrt(1+(d/(air?52:23))**2)
        // Keep the brief, directional sounds intelligible over the
        // long wail. The loop's gain envelope smooths both transitions.
        const duck=1-.58*clamp((duckUntil-t)*4.2)
        const gain=level*distance*strength*duck*(cabin?.59:1)*(blocked?.39:1)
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
  function effect(t,ear,cabin,cue,elapsed){
    const key=clip(cue),buffer=buffers.get(key)
    if(!buffer||!levels.impacts||elapsed>.29)return
    const {distance:d,pan}=relativeSound(ear,{...cue,groundY:cue.y})
    const report=key==='reports'
    if(d>(report?168:58))return
    const blocked=hidden(ear,cue,d)
    const distance=1/Math.sqrt(1+(d/(report?43:16))**2)
    const background=cue.kind==='alarm'&&cue.power<.5
    const gain=distance*trim[key]*(.66+.34*cue.power)*(cabin?.53:1)*(blocked?.31:1)*(background?.61:1)
    const hz=(blocked?1150:Math.max(1340,8460-47*d))*(cabin?.59:1)
    const [offset,length]=takes[key][cue.id%takes[key].length]
    const rate=(report?1:.97)+(.5-Math.random())*(report?.088:.145)
    const at=t+Math.max(0,d/343-elapsed)
    if(!blocked&&!background)duckUntil=Math.max(duckUntil,at+(report?.39:.84))
    play(buffer,at,offset,length,gain,hz,pan,rate)
    if(report)play(buffer,at+.113+d*.0006,offset,length,gain*.18,Math.min(hz,1730),-pan*.63,rate*.97)
  }
  function quiet(){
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
      }
      const [,lead,backup]=incidents.units
      call(t,ear,cabin,'wail',lead,lead?.siren)
      call(t,ear,cabin,'yelp',backup,backup?.siren)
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
