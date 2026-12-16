// Call stressMotion(host) before raceMenuTest and motionReport(host) after it.
// Use a fresh host page and fullLap:true for sustained driving through corners.
export async function stressMotion(host) {
  await host.evaluate(async () => {
    const {Lobby}=await import('./multiplayer.js')
    const {Race}=await import('./race.js')
    const receive=Lobby.prototype.receive, step=Race.prototype.step
    const stats=new Map(), pending=new Set()
    function driver(seat) {
      if (!stats.has(seat)) stats.set(seat,{
        seat, packets:0, dropped:0, accepted:0, maxGap:0,
        movingFrames:0, frozenFrames:0, freezes:0, streak:0, longest:0,
        changes:new Uint32Array(1001), count:0, maxChange:0
      })
      return stats.get(seat)
    }
    Lobby.prototype.receive=function(m,seat) {
      if (!this.host || m?.type!=='state' || m.finished || m.id!==1 || this.epoch!==1)
        return receive.call(this,m,seat)
      const s=driver(seat)
      s.packets++
      // Drop one in ten plus a 170 ms outage every five seconds. On a
      // different part of the lap, hold packets for a common release time.
      const phase=(m.elapsed*1000+seat*157)%5000
      if ((m.seq+seat)%10===0 || (phase>=1100 && phase<1270)) {
        s.dropped++
        return
      }
      const jitter=((m.seq*47+seat*13)%89)
      const delay=phase>=3300 && phase<3460 ? 3520-phase : 40+jitter
      const link=this.link
      const timer=setTimeout(()=>{
        pending.delete(timer)
        if (this.link!==link || this.epoch!==1 || this.results.has(seat)) return
        receive.call(this,m,seat)
        if (this.received.get(seat)!==m.seq) return
        const now=performance.now()
        if (s.accepted++) s.maxGap=Math.max(s.maxGap,now-s.arrival)
        s.arrival=now
      },delay)
      pending.add(timer)
    }

    // Measure actual world-space displacement in the rendered pose. Do not
    // count waiting at the grid, stops, finishes or browser stalls as freezes.
    Race.prototype.step=function(now,dt,input) {
      step.call(this,now,dt,input)
      if (this.net.lobby.epoch!==1) return
      for (const [seat,{car}] of this.rivals) {
        const s=driver(seat), {x,z}=car.pose, last=car.last
        const span=(now-s.time)*.001
        if (last.elapsed>0 && !last.finished && last.speed>5 && span>.001 && span<.1) {
          s.movingFrames++
          const vx=(x-s.x)/span, vz=(z-s.z)/span
          if (Math.hypot(vx,vz)<.1) {
            if (!s.streak) s.freezes++
            s.frozenFrames++
            s.streak+=span
            s.longest=Math.max(s.longest,s.streak)
          } else s.streak=0
          if (s.vx!==undefined) {
            const delta=Math.hypot(vx-s.vx,vz-s.vz)
            s.maxChange=Math.max(s.maxChange,delta)
            s.changes[Math.min(1000,Math.round(delta*10))]++
            s.count++
          }
          s.vx=vx
          s.vz=vz
        } else {
          s.streak=0
          s.vx=undefined
        }
        s.x=x
        s.z=z
        s.time=now
      }
    }
    window.readMotionReport=()=>{
      Lobby.prototype.receive=receive
      Race.prototype.step=step
      for (const timer of pending) clearTimeout(timer)
      delete window.readMotionReport
      return Array.from(stats.values(),s=>{
        let n=0
        const p95=s.changes.findIndex(bin=>(n+=bin)>=s.count*.95)
        return {
          seat:s.seat, packets:s.packets, dropped:s.dropped, accepted:s.accepted,
          maxGapMs:Math.round(s.maxGap), movingFrames:s.movingFrames,
          frozenFrames:s.frozenFrames, freezes:s.freezes, longestFreezeMs:Math.round(s.longest*1000),
          p95VelocityChangeMps:p95/10, maxVelocityChangeMps:+s.maxChange.toFixed(2)
        }
      })
    }
  })
}

export async function motionReport(host) {
  return host.evaluate(()=>window.readMotionReport())
}
