import {track} from './audio-nodes.js'
import {inTunnel, monaco} from './monaco.js'

// A rolling stereo crowd. Bake the voices, clapping and whistles once,
// wrapping individual calls through the loop seam. No recorded samples.
export function grandstand(ctx) {
  const rate=12000, length=6*rate, buffer=ctx.createBuffer(2,length,rate)
  const left=buffer.getChannelData(0), right=buffer.getChannelData(1)
  const wave=Float32Array.from({length:2048},(_,i)=>Math.sin(i*Math.PI/1024))
  const random=Math.random, noise=Float32Array.from({length:16384},()=>random()-.5)
  for(let j=0;j<270;j++) {
    const start=Math.floor(length*random()), pan=.12+.76*random()
    const whistle=j<5, count=Math.floor(rate*(.31+random()*.75))
    const pitch=whistle?1340+random()*640:161+random()*254
    const lift=whistle?.22:.1+random()*.83
    const level=whistle?.61:.44+random()*.74
    const drop=.2+.56*random(), vowel=.35+random()*.58
    let phase=0, breath=0
    for(let i=0;i<count;i++) {
      const t=i/count, arc=4*t*(1-t)
      const envelope=arc*arc*(1.27-.62*t)
      breath+=.36*(noise[(i+j*263)&16383]-breath)
      phase+=2048*pitch/rate*(1+lift*(arc-drop*t)+.08*breath+.023*wave[(i+j)*2&2047])
      const note=wave[phase&2047]
      const voice=whistle?note:vowel*note+(1.2-vowel)*wave[phase*2&2047]+.46*wave[phase*3&2047]+2.2*breath
      const sample=level*envelope*voice, k=(start+i)%length
      left[k]+=sample*(1-pan)
      right[k]+=sample*pan
    }
  }
  for(const out of [left,right]) {
    // Short bursts of irregular applause on either side of the viewer.
    for(let j=0;j<115;j++) {
      const start=Math.floor(length*random()), beat=Math.floor(rate*(.15+.17*random()))
      for(let clap=0;clap<6;clap++) {
        let pressure=1.1+random()*1.9, last=0
        const hit=start+clap*beat+Math.floor(random()*260)
        for(let i=0;i<580;i++) {
          const pulse=noise[(i+j*733+clap*163)&16383]
          out[(hit+i)%length]+=(pulse-.45*last)*pressure
          pressure*=.991
          last=pulse
        }
      }
    }
    for(let i=0;i<length;i++)out[i]*=.09
  }
  return buffer
}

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

const stands=[[-170,180],[850,960],[1220,1320],[2040,2130],[2220,2340],
  [2420,2510],[2580,2700],[2770,2890],[2940,2980]]
const clamp=x=>Math.max(0,Math.min(1,x))

export function createMonacoAudio({ctx,presence,channels}) {
  const crowd=ctx.createBufferSource(), level=ctx.createGain()
  level.gain.value=0
  crowd.buffer=grandstand(ctx)
  crowd.loop=true
  crowd.connect(level).connect(channels.weather)
  crowd.start()

  const echo=createTunnelEcho({ctx,presence,channels})

  function update(station,speed) {
    const time=ctx.currentTime, pace=clamp(Math.abs(speed)/55)
    const s=station>monaco.length-250?station-monaco.length:station
    let proximity=0
    for(const [start,end] of stands) {
      const edge=Math.min(s-start,end-s)
      proximity=Math.max(proximity,clamp((edge+51)/65))
    }
    track(level.gain,proximity*(.064+.27*pace),time,.102)
    echo.update(inTunnel(s))
  }
  function dispose() {
    crowd.stop()
    crowd.disconnect()
    level.disconnect()
    echo.dispose()
  }
  return {update,dispose}
}
