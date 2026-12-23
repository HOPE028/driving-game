import {track} from './audio-nodes.js'

// A short stereo impulse response. Distinct ceiling and wall reflections
// give way to a diffuse tail that loses high frequencies first.
function tunnel(ctx) {
  const rate=ctx.sampleRate, buffer=ctx.createBuffer(2,Math.ceil(rate*.48),rate)
  for(let ch=0;ch<2;ch++) {
    const out=buffer.getChannelData(ch)
    let reflection=0, gain=1.38/Math.sqrt(rate)
    const decay=Math.exp(-11/rate)
    for(let i=Math.floor(.032*rate);i<out.length;i++) {
      reflection+=.38*(2*Math.random()-1-reflection)
      out[i]=reflection*gain
      gain*=decay
    }
    for(const [delay,level] of [[.014,.31],[.026,.22],[.041,.16],[.066,.12],[.119,.07]])
      out[Math.floor(rate*delay*(ch?.94:1))]+=level
  }
  return buffer
}

export function createTunnelEcho({ctx,presence,channels}) {
  // Tap the existing engine before its fader. Close the send on exit so
  // the last engine note can still ring out through the same mixer.
  const send=ctx.createGain(), echo=ctx.createConvolver()
  send.gain.value=0
  echo.normalize=false
  echo.buffer=tunnel(ctx)
  presence.connect(send).connect(echo).connect(channels.engine)

  return {
    update(inside){track(send.gain,inside?1:0,ctx.currentTime,.046)},
    dispose(){
      presence.disconnect(send)
      send.disconnect()
      echo.disconnect()
    }
  }
}

// The two continuous recordings have different lengths. Fold their heads
// into their tails once, then loop back to the first untouched sample.
const overlap=1.5
function crossfade(buffer) {
  const count=Math.round(overlap*buffer.sampleRate)
  for(let ch=0;ch<buffer.numberOfChannels;ch++) {
    const data=buffer.getChannelData(ch)
    for(let i=0;i<count;i++) {
      const j=data.length-count+i, angle=i*Math.PI/(2*count)
      data[j]=data[j]*Math.cos(angle)+data[i]*Math.sin(angle)
    }
  }
}

// Share the recordings between courses. The crowd is filtered below 7 kHz,
// so decoding at 24 kHz keeps all three stereo buffers under 17 MiB.
const recordings=new Map()
function recording(name) {
  if(recordings.has(name))return recordings.get(name)
  const clip={}
  recordings.set(name,clip)
  fetch(new URL('./music/crowd-'+name+'.mp3',import.meta.url))
    .then(response=>{
      if(!response.ok)throw Error('Crowd recording unavailable')
      return response.arrayBuffer()
    })
    .then(data=>new OfflineAudioContext(2,1,24000).decodeAudioData(data))
    .then(buffer=>{
      if(name!=='cheer')crossfade(buffer)
      clip.buffer=buffer
    })
    .catch(()=>recordings.delete(name)) // Leave other layers playing and retry on the next course.
  return clip
}

export function prepareCrowdAudio(){
  for(const name of ['murmur','applause','cheer'])recording(name)
}

// Each row runs along (-nz,nx). Listen to its closest point, even when
// the driver is passing the far end of a long stand or across a hairpin.
export function crowdAt(groups,{x,y,z},yaw) {
  const rightX=Math.cos(yaw),rightZ=-Math.sin(yaw)
  let level=0,balance=0,weight=0
  for(const {origin,nx,nz,half,size} of groups) {
    const dx=origin[0]-x,dz=origin[2]-z
    const along=Math.max(-half,Math.min(half,dz*nx-dx*nz))
    const rx=dx+along*nz,rz=dz-along*nx
    const r2=rx*rx+rz*rz+(origin[1]-y)**2
    if(r2>=120**2)continue
    const loud=size*(1-r2/120**2)/(1+r2/25**2)
    level=Math.max(level,loud)
    // Blend directions so the sound crosses the road smoothly.
    const power=loud*loud
    balance+=power*(rx*rightX+rz*rightZ)/Math.sqrt(r2+36)
    weight+=power
  }
  return {level,pan:weight?balance/weight:0}
}

export function createCrowdAudio({ctx,channels},groups) {
  const air=ctx.createBiquadFilter(),pan=ctx.createStereoPanner()
  air.type='lowpass'
  air.Q.value=-3
  air.connect(pan).connect(channels.weather)

  function layer(name) {
    const clip=recording(name),gain=ctx.createGain()
    gain.gain.value=0
    gain.connect(air)
    let source
    return {
      play(volume,trigger=true) {
        if(!clip.buffer)return
        const t=ctx.currentTime
        const start=!source&&trigger
        if(start) {
          source=ctx.createBufferSource()
          source.buffer=clip.buffer
          source.loop=name!=='cheer'
          source.connect(gain)
          source.onended=()=>{
            source.disconnect()
            source=null
          }
          // Join the ambient loops at independent points. The live cheer
          // has two natural attacks, one at the start and one after a lull.
          if(source.loop) {
            source.loopStart=overlap
            source.start(t,overlap+Math.random()*(clip.buffer.duration-overlap))
          } else {
            source.playbackRate.value=.94+Math.random()*.1
            source.start(t,Math.random()<.5?.45:5.2)
          }
        }
        track(gain.gain,source?volume:0,t,.105)
        return start
      },
      dispose(){
        source?.stop()
        gain.disconnect()
      }
    }
  }

  const murmur=layer('murmur'),applause=layer('applause'),cheer=layer('cheer')
  let armed=true
  return {
    update({position,rotation},speed,inside=false) {
      const mix=inside?{level:0,pan:0}:crowdAt(groups,position,rotation.y)
      const t=ctx.currentTime,pace=Math.min(1,Math.abs(speed)/52)
      const response=mix.level*Math.sqrt(pace)
      track(air.frequency,1100+4800*mix.level,t,.09)
      track(pan.pan,.56*mix.pan,t,.085)
      murmur.play(mix.level*(.31+.57*pace))
      applause.play(.125*response*mix.level)
      // Let one wave of voices greet a passing car. Staying by the same
      // stand won't restart it. Pulling away from a stop can wake it again.
      if(response<.19)armed=true
      if(cheer.play(.8*response,armed&&response>.34))armed=false
    },
    dispose(){
      murmur.dispose()
      applause.dispose()
      cheer.dispose()
      air.disconnect()
      pan.disconnect()
    }
  }
}
