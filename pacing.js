// One decision per active second. The raw timings still include hitches.
// Leave one outlier out of the load estimate so a single stall doesn't
// force another expensive buffer change as the driver recovers.
export const levels=['Full','Balanced','Responsive','Reduced','Recovery']

export class FramePacing {
  constructor(){
    this.samples=new Float64Array(512)
    this.reset()
  }
  reset(){
    this.level=0
    this.fps=0
    this.cooldown=this.backoff=0
    this.boost=this.upgraded=false
    this.pause()
  }
  pause(){
    this.slow=this.healthy=this.interruptions=this.age=0
    this.limited=0
    this.steady=this.retry=0
    this.evenCadence=false
    this.count=this.span=0
  }
  record(ms,automatic,gpuMs,canBoost,cpuMs=0,gotham=false){
    if(!(ms>0))return false
    this.span+=ms
    if(this.count<this.samples.length)this.samples[this.count++]=ms
    if(this.span<1000)return false

    const n=this.count,times=this.samples.subarray(0,n).sort()
    this.fps=Math.round(1000*n/this.span)
    this.worst=times[n-1]
    this.p95=times[Math.ceil(.95*n)-1]
    const span=this.span
    this.count=this.span=0
    this.changed=false
    const rate=n>=3?1000*(n-1)/(span-this.worst):this.fps
    const tail=n>=3?times[Math.ceil(.95*(n-1))-1]:this.p95
    const even=rate>=28.5&&rate<=31.5&&times[Math.floor(n*.1)]>=31&&
      tail<=35.5&&cpuMs<13&&(!gpuMs||gpuMs<13)
    // Fixed resolution and hidden FPS counters should get the same heads-up.
    // Ignore startup stalls and background tabs, even with a regular tail.
    this.limited=even&&this.fps>=28&&this.fps<=31&&this.worst<90?this.limited+1:0
    if(!automatic){
      this.steady=0
      this.evenCadence=false
      return true
    }
    if(n<3&&++this.interruptions===1){
      // A suspended tab or one long interruption can fill a whole window.
      // Don't assume the next frame will take just as long.
      this.slow=this.healthy=this.steady=0
      this.evenCadence=false
      return true
    }

    if(n>=3)this.interruptions=0
    // A power-saving browser can deliver one callback every 33 ms even
    // when the GPU is idle. Try cheaper effects and fewer pixels first.
    // If neither helps across four seconds, restore the base resolution.
    // Don't treat jitter, a busy GPU or a slow simulation as that signal.
    if(this.retry)this.retry--
    this.steady=even?this.steady+1:0
    if(this.evenCadence){
      if(even)return true
      this.evenCadence=false
      if(rate<43)this.retry=30
    }
    if(!this.retry&&this.level>=3&&this.steady>=4){
      this.evenCadence=true
      this.level=1
      this.boost=this.upgraded=false
      this.slow=this.healthy=this.age=0
      this.changed=true
      return true
    }
    const severe=rate<43
    // Leave room for streaming city blocks and refreshing reflections.
    // Only drop below Responsive when frames actually fall behind.
    const pressure=gotham&&this.level<2&&(gpuMs>13.25||cpuMs>12)
    const busy=rate<57||tail>21||pressure
    const headroom=gotham&&this.level<3?Math.max(gpuMs||0,cpuMs)<10.5:!gpuMs||gpuMs<13
    this.slow=busy?this.slow+1:0
    this.healthy=headroom&&rate>=59&&tail<=18.5?this.healthy+1:0
    this.age++
    if(this.cooldown)this.cooldown--
    if(this.backoff)this.backoff--
    if((severe||this.slow>=2&&!this.cooldown)&&(this.boost||this.level<levels.length-1)){
      // A failed recovery gets a longer retry interval on the same course.
      if(this.upgraded&&this.age<=5)this.backoff=30
      this.upgraded=false
      if(this.boost)this.boost=false
      else this.level++
      this.changed=true
    }else if(this.healthy>=8&&!this.backoff&&!this.cooldown){
      if(this.level>0){this.level--;this.changed=true}
      else if(!this.boost&&canBoost&&gpuMs>0&&gpuMs<8){this.boost=true;this.changed=true}
      if(this.changed)this.upgraded=true
    }
    if(this.changed){
      this.cooldown=3
      this.slow=this.healthy=this.age=0
    }
    return true
  }
}

// Chrome exposes no Energy Saver switch to pages. Look for the effect,
// check for external power if supported, and phrase this as a suggestion.
// No battery level, telemetry, polling timer or extra animation loop.
export class EnergySaverTip {
  constructor(nav,tip){
    const agent=nav.userAgentData
    this.supported=agent?.brands
      ?!agent.mobile&&agent.brands.some(b=>b.brand==='Google Chrome')
      :/Chrome\//.test(nav.userAgent)&&!/(Android|Mobile|Edg\/|OPR\/)/.test(nav.userAgent)
    this.nav=nav
    this.tip=tip
    this.reset()
    tip.querySelector('button').onclick=()=>{
      this.dismissed=true
      this.hide()
    }
  }
  reset(){
    this.dismissed=this.shown=false
    this.hide()
  }
  hide(){
    this.tip.hidden=true
    this.until=this.recovered=0
  }
  get enabled(){
    return this.supported&&!this.dismissed
  }
  async checkPower(){
    this.checked=true
    try{
      this.battery=await this.nav.getBattery?.()
      if(this.battery?.charging)this.hide()
    }catch{} // Battery access can be restricted, including inside an iframe.
  }
  update(now,{limited,fps}){
    if(!this.enabled)return
    if(limited>=2&&!this.checked)this.checkPower()
    if(fps>=50){
      if(++this.recovered>=6)this.shown=false
      if(!this.tip.hidden)this.hide()
      return
    }
    this.recovered=0
    if(this.battery?.charging||!limited||this.until&&now>=this.until){
      if(!this.tip.hidden)this.hide()
      return
    }
    if(this.shown||limited<(this.battery?4:6))return
    this.shown=true
    this.until=now+12000
    this.tip.hidden=false
  }
}

// The existing animation loop keeps running in a solo pause. Compare its
// pace with the last drive using the same page and display but no 3D work.
// Discard the menu transition, and never draw or request extra frames.
export class PauseRate {
  reset(){
    this.prev=this.count=this.span=this.worst=0
  }
  constructor(){
    this.reset()
  }
  sample(now){
    const ms=now-this.prev
    const first=!this.prev
    this.prev=now
    if(first||ms<=0)return
    if(ms>200){
      this.reset()
      return
    }
    this.count++
    this.span+=ms
    this.worst=Math.max(this.worst,ms)
    if(this.span<1000)return
    const rate=Math.round(1000*(this.count-1)/(this.span-this.worst))
    this.span=this.count=this.worst=0
    return rate
  }
}

export function pauseReport(fps,rate,diagnostics){
  if(!fps||!rate)return ''
  const label='Driving '+fps+' FPS · Paused browser '+rate+' Hz'
  if(fps<36&&rate<36)return label+'. Check browser and device power saving.'
  return diagnostics||fps<36?label:''
}

// Move the existing detail transitions closer when pixel scaling alone
// cannot keep up. A fixed Max view always keeps the full authored ranges.
const scenerySteps=[1,.85,.7,.57,.46]
export function sceneryScale(graphics,quality){
  const level=Math.max(graphics==='performance'?3:0,quality?.level??0)
  return scenerySteps[level]??1
}

// The canvas stays put as quality changes. Scale only the scene texture.
// A small viewport needn't use the entire laptop's pixel budget.
export function automaticSize(w,h,dpr,limit,performance,level,boost){
  const cap=performance?1440000:2073600
  const native=Math.min(dpr,limit/Math.max(w,h))
  const base=Math.min(native,Math.sqrt(cap/(w*h)))
  const canBoost=!performance&&dpr>1&&native>base*1.1
  const high=canBoost?Math.min(native,Math.sqrt(3686400/(w*h))):base
  const scale=boost?high:base*[1,1,.9,5/6,2/3][level]
  const pixels=(size,ratio)=>Math.max(1,Math.round(size*ratio))
  return {width:pixels(w,scale),height:pixels(h,scale),
    outputWidth:pixels(w,high),outputHeight:pixels(h,high),canBoost}
}

// Optional, asynchronous GPU samples. Never wait on a pending frame or
// interfere with an external profiler already measuring a draw.
export function gpuMeter(gl){
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const pending=[]
  let current,frame=0,total=0,n=0
  return {
    begin(){
      if(!ext||frame++%13)return
      if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
        for(const q of pending)gl.deleteQuery(q)
        pending.length=total=n=0
        return
      }
      while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
        const q=pending.shift()
        total+=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6
        n++
        gl.deleteQuery(q)
      }
      if(pending.length>=3||gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))return
      current=gl.createQuery()
      if(current)gl.beginQuery(ext.TIME_ELAPSED_EXT,current)
    },
    end(){
      if(!current)return
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      pending.push(current)
      current=null
    },
    read(){
      const result=n?total/n:0
      total=n=0
      return result
    },
    clear(){
      for(const q of pending)gl.deleteQuery(q)
      pending.length=total=n=0
    }
  }
}
