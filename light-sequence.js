// Both the aerial lights and the stereo cue follow this switching schedule.
export const revealSeconds = 3.5
export const lightStarts = Array.from({length:24}, (_,i) => .05 + .87*Math.sqrt(i/23))
// The sound was designed on a 30 fps timeline. Round up so a switch never
// sounds before its light. Playback runs on the audio clock at any frame rate.
const hits = lightStarts.map(t => Math.ceil(t*revealSeconds*30)/30)
const rate = 48000, length = 4*rate
const TAU = Math.PI*2
const {sin,sqrt,round,abs,tanh,exp,min,max} = Math
const stereo = () => [new Float32Array(length), new Float32Array(length)]

// Stadium Breaker. The latch closes first, followed by the heavier contact
// block in the steel housing. Keep the low end centred under the stereo echoes.
function stadium() {
  const frames = t => round(t*rate)
  const dry = stereo(), wet = stereo()
  const noise = noiseGen(80719)
  // A damped strike excites the hardware's inharmonic modes. Each mode
  // receives a brief burst of filtered noise as well as the initial impulse.
  function mode(x, start, f, decay, gain, flex = .12) {
    let y = 0, v = 0
    const step = TAU*f/rate, loss = exp(-1/(rate*decay))
    const n = min(x.length-start, frames(decay*7))
    for (let i=0; i<n; i++) {
      const t = i/rate, w = step*(1+flex*exp(-260*t))
      const hit = i === 0 ? 1 : .42*noise()*exp(-t*365)
      v = (v + hit - w*y)*loss
      y = (y + w*v)*loss
      x[start+i] += gain*y
    }
  }
  function crack(x, offset, gain, decay, color) {
    const n = min(x.length-offset,frames(decay*7))
    let p=0, q=0
    for(let i=0; i<n; i++) {
      const t=i/rate
      p += color*(noise()-p)
      q += (.04+.15*color)*(p-q)
      x[offset+i] += gain*(p-q)*(1-exp(-t*9000))*exp(-t/decay)
    }
  }

  hits.forEach((onset,j)=>{
    const u = j/(hits.length-1), last=j===hits.length-1
    const start = frames(onset)
    const x = new Float32Array(frames(.64))
    const size = (1+.074*noise())*(last?.84:1-.085*u)
    const strength = (1+.098*noise())*(last?1.34:1-.15*u)
    const slam = frames(.012+.0038*noise()), bounce = slam+frames(.019+.006*noise())
    const scale = last?1.32:1-.16*u
    // The latch releases a fraction before the heavy contact block lands.
    crack(x,0,.92,.0028,.64)
    crack(x,frames(.003),.47,.0034,.49)
    mode(x,0,1870*size,.0036,.087)
    mode(x,0,964*size,.0041,.11)
    crack(x,slam,.98,.007,.35)
    crack(x,slam,.8,.022*scale,.115)
    crack(x,bounce,.51,.0048,.61)
    crack(x,bounce+frames(.006),.32,.0025,.59)
    for (const [f,decay,gain] of [
      [68,.039,.105],[101,.031,.14],[151,.026,.122],[232,.023,.096],
      [319,.019,.087],[487,.021,.073],[726,.012,.08],[1053,.008,.065],
      [1310,.011,.044],[2033,.007,.045],[3467,.0057,.032]
    ]) mode(x,slam+frames(.001*(1+noise())),f*size,decay*scale,gain)
    mode(x,bounce,650*size,.015,.057)
    mode(x,bounce,2470*size,.008,.05)
    // The base and transformer lag behind the door impact.
    mode(x,slam+frames(.006),54*size,.062*scale,.12*(1+.57*u),.34)
    if (last) {
      mode(x,slam+frames(.008),44,.113,.134,.48)
      mode(x,slam+frames(.017),86,.082,.091,.31)
      crack(x,slam+frames(.012),.28,.11,.12)
    }
    let air = 0
    for (let i=slam;i<x.length;i++) {
      const t=(i-slam)/rate
      air += .12*(noise()-air)
      const a = sin(100*TAU*t)+.29*sin(200*TAU*t)
      x[i]+= (.028*a+.120*air)*(1-exp(-84*t))*exp(-13*t)
    }

    // A hint of motion with the course while the low end stays centred.
    const pan = .27*sin(j*.53+.62)+noise()*.115
    let low=0, treble=0
    for(let i=0;i<x.length && i+start<length;i++) {
      treble += .34*(x[i]-treble)
      const s = tanh((x[i]+(treble-x[i])*u*.73)*1.54)*strength
      low += .019*(s-low)
      const side = pan*(s-low)
      dry[0][i+start]+=s-side
      dry[1][i+start]+=s+side
    }
  })

  // Distant surfaces return clusters of soft reflections across a wide field.
  // Keep the first 45 ms clear, then let the opposite stand answer.
  for(let c=0;c<2;c++){
    const mono = new Float32Array(length)
    let bass=0,high=0
    for(let i=0;i<length;i++){
      const s = .53*dry[1-c][i]+.47*dry[c][i]
      high+=.33*(s-high)
      bass+=.026*(high-bass)
      mono[i]=high-bass
    }
    function tap(seconds,gain){
      const delay=frames(seconds)
      for(let i=delay;i<length;i++)wet[c][i]+=gain*mono[i-delay]
    }
    tap(c?.064:.051,.152)
    tap(c?.119:.128,-.097)
    tap(c?.185:.203,.076)
    for(let i=0;i<130;i++){
      const lag=.048+(i+.5+noise()*.48)*.0046
      tap(lag,.117*noise()*exp(-5.3*lag))
    }
    for(let i=0;i<length;i++)
      dry[c][i]=(dry[c][i]+wet[c][i])*min(1,(length-i)/frames(.06))
  }
  return dry
}

function noiseGen(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1)
}

function spatial(samples,rng,amount,room){
  const wet=stereo()
  for(let c=0;c<2;c++){
    for(let tap=0;tap<55;tap++){
      const lag=(.019+(.88+rng()*.41+tap)*.0063)*room
      let lp=0
      const r=round(rate*lag), v=(.75+.25*rng())*amount*exp(-lag*6/room)*(tap%3?1:-1)
      for(let i=r;i<length;i++){
        lp+=.20*(samples[c^1][i-r]-lp)
        wet[c][i]+=v*lp
      }
    }
    for(let i=0;i<length;i++)wet[c][i]+=samples[c][i]
  }
  return wet
}

// Power Surge. Leave room ahead of each switch for the air swell, then
// drop to 42 Hz and let the last hit ring out through the camera dive.
function surge(){
  const out=stereo(),rnd=noiseGen(105)
  hits.forEach((at,n)=>{
    const u=n/(hits.length-1),final=n===hits.length-1,pan=.28*sin(.84*n)
    const f=(final?42:65+u*31)*(1+.034*rnd())
    const start=round(at*rate)
    for(let c=0;c<2;c++){
      const gain=(1+(2*c-1)*pan*.72)*(final?1.45:1-.31*u)
      let a=0,b=0,l=0
      for(let i=start-round(rate*.062);i<min(length,start+round(rate*(final?.77:.37)));i++){
        const t=(i-start)/rate
        a+=.24*(rnd()-a)
        b+=.043*(a-b)
        l+=.011*(b-l)
        let y=(b-l)*1.45*exp(-abs(t)*(t>0?22:55))
        if(t>0){
          const p=TAU*(f*t+(final?3.6:1.4)*(1-exp(-(final?19:89)*t)))
          const ring=sin(p)+.47*sin(2*p)+.24*sin(p*3.003)+.12*sin(p*5.27)*exp(-t*56)
          y+=tanh(ring*1.6)*exp(-t*(final?5:23+6*u))*.74*(1-exp(-670*t))
          y+=((a-b)*1.1+.35*sin(TAU*1112*t))*exp(-t*170)
          if(final)y+=1.8*(a-b)*exp(-t*9)+3.1*(b-l)*exp(-t*6.3)
        }
        out[c][i]+=gain*y
      }
    }
  })
  for(let c=0;c<2;c++){
    let high=0,low=0
    for(let i=0;i<hits.at(-1)*rate;i++){
      const t=i/rate,p=t/hits.at(-1)
      high+=(.03+.32*p**4)*(rnd()-high)
      low+=.019*(high-low)
      const v=sin(TAU*(130*t+26*t*t+4.5*t**3)*(1+c*.001))
      out[c][i]+=(.12*v+.59*(high-low))*p**3
    }
  }
  return spatial(out,rnd,.073,1.52)
}

function level(channels, gain) {
  for (const ch of channels) {
    for (let i=0; i<length; i++) {
      ch[i] *= min(1, (length-i)/(rate*.055))
      const x = ch[i]*gain, a = abs(x)
      ch[i] = a < .68 ? x : Math.sign(x)*(.68+.22*tanh((a-.68)/.22))
    }
  }
  return channels
}

// The two layers and the master are matched at -20 LUFS. The fixed seeds
// let us reuse their measured gains and skip three loudness passes at runtime.
export function renderLightSequence() {
  const mechanical=level(stadium(),.3958667561229047)
  const electric=level(surge(),.34772206006712125)
  const output=stereo()
  const k=1-exp(-TAU*240/rate)
  const last=hits.at(-1)
  for(let c=0;c<2;c++){
    let body=0
    for(let i=0;i<length;i++){
      const t=i/rate
      const build=min(1,t/last)**2
      const end=min(1,max(0,(t-last+.034)/.04))
      const hit=mechanical[c][i]
      body+=k*(hit-body)
      // One sub layer, with the spring and metal contact on top.
      const latch=(hit-body*.90)*(.86-.16*build-.08*end)
      const pulse=electric[c][i]*(.87+.19*build+.13*end)
      output[c][i]=latch+pulse
    }
  }
  return level(output,.8262042619277183)
}

// Render once while the garage loads. Transfer the samples back so the
// flyover needs only one short, seekable source, even on slow displays.
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const samples = renderLightSequence()
  self.postMessage(samples, samples.map(ch => ch.buffer))
}

let buffer, worker
function cache(ctx, samples) {
  buffer = ctx.createBuffer(2, length, rate)
  samples.forEach((channel, i) => buffer.copyToChannel(channel, i))
}

export function prepareLightSequence(ctx) {
  if (buffer || worker || !globalThis.Worker) return
  try {
    worker = new Worker(import.meta.url, {type:'module'})
    worker.onmessage = ({data}) => {
      cache(ctx, data)
      worker.terminate()
      worker = null
    }
    worker.onerror = () => {
      worker.terminate()
      worker = null
    }
  } catch {
    // Restricted browsers can still render locally before the first shot.
  }
}

export function lightBuffer(ctx) {
  if (!buffer) {
    worker?.terminate()
    worker = null
    cache(ctx, renderLightSequence())
  }
  return buffer
}
