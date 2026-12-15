// Optional Playwright check on a fresh page at the game URL. Render the
// stereo mix offline, with no speaker output or microphone permissions.
export async function audioTest(page) {
  return page.evaluate(async () => {
    const {MotorAudio} = await import('./audio.js')
    const {Vehicle} = await import('./physics.js')
    const {CARS} = await import('./cars.js')
    const car = new Vehicle(CARS.find(s => s.id === 'r35'))
    const rate = 48000, duration = 12
    const ctx = new OfflineAudioContext(2, rate * duration, rate)
    const audio = new MotorAudio()
    const pops = new MotorAudio()
    let seed = 35
    function tick(t) {
      // Seed only the synchronous synthesis calls. Other page work can
      // continue using its normal random stream between render blocks.
      const random = Math.random
      Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
      try {
        if (!t) audio.build(ctx)
        // Keep the engine muted and compare a repeatable crack from the
        // same buffer in both camera mixes, then try it with audio off.
        if (t >= 10) {
          if (t === 10) pops.build(ctx)
          if (t === 11.5) pops.setEnabled(false)
          if (t === 10.25 || t === 10.75 || t === 11.75) {
            seed = 73
            pops.afterfire(1, t === 10.75)
          }
          return
        }
        if (t >= .5 && t < 4.25) {
          const input = {throttle:t < 4 ? 1 : .35, steer:+(t >= 3.5), handbrake:+(t >= 3.5 && t < 4)}
          for (let i = 0; i < 2; i++) car.step(1/120, input)
        }
        // Hold the same slide, speed and RPM across dry, wet and loose
        // surfaces. Finish with a rolling no-slip control and then mute.
        car.wetness = +(t >= 5 && t < 6)
        car.surfaceGrip = t >= 6 && t < 7 ? .46 : 1
        if (t >= 8) Object.assign(car, {slip:0, drifting:false, driftAngle:0, handbrake:0, yawRate:0})
        if (t === 9) audio.setEnabled(false)
        audio.update(car, car.surfaceGrip, t >= 7 && t < 8)
      } finally {
        Math.random = random
      }
    }
    tick(0)
    const frames = Array.from({length:duration * 60 - 1}, (_, i) => ctx.suspend((i + 1) / 60))
    const rendering = ctx.startRendering()
    for (const [i, paused] of frames.entries()) {
      await paused
      tick((i + 1) / 60)
      await ctx.resume()
    }
    const buffer = await rendering
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
    let peak = 0
    for (const samples of channels) for (const x of samples) peak = Math.max(peak, Math.abs(x))
    const db = power => Number((10 * Math.log10(Math.max(power, 1e-12))).toFixed(2))
    function level(start, end) {
      let energy = 0
      for (const samples of channels) {
        for (let i = start * rate; i < end * rate; i++) energy += samples[i] ** 2
      }
      return db(energy / (2 * rate * (end - start)))
    }

    // Goertzel power at 40 Hz spacing, averaged across both channels and
    // 20 short windows. Subtract the rolling control to reject engine tones.
    const low = 960, spacing = 40
    function powers(start, minHz, maxHz) {
      const bins = [], width = rate / spacing
      for (let hz = minHz; hz <= maxHz; hz += spacing) {
        const c = 2 * Math.cos(2 * Math.PI * hz / rate)
        let sum = 0
        for (const samples of channels) {
          for (let k = start * rate; k < (start + .5) * rate; k += width) {
            let a = 0, b = 0
            for (let i = k; i < k + width; i++) {
              const x = samples[i] + c * a - b
              b = a
              a = x
            }
            sum += a*a + b*b - c*a*b
          }
        }
        bins.push(sum)
      }
      return bins
    }
    // At this point in the launch the engine crosses 5,500 rpm in
    // second. Compare a bank's rhythm with the full firing frequency.
    const total = bins => bins.reduce((sum, p) => sum + p, 0)
    const bank = total(powers(3, 80, 160)), firing = total(powers(3, 240, 360))
    function spectrum(start) {
      const bins = powers(start, low, 4400)
      // Allow for small changes of pitch during the drift.
      return bins.slice(2, -2).map((power, i) =>
        bins[i] + 2 * bins[i+1] + 3 * power + 2 * bins[i+3] + bins[i+4])
    }
    const [dry, wet, loose, cockpit, rolling] = [4.5, 5.5, 6.5, 7.5, 8.5].map(spectrum)
    const excess = dry.map((power, i) => power - rolling[i])
    const i = excess.indexOf(Math.max(...excess))
    const result = {
      peakDb:db(peak ** 2), idleDb:level(.25, .5), accelerationDb:level(3, 3.5),
      popDb:level(10.25,10.35), cabinPopDb:level(10.75,10.85), mutedPopDb:level(11.75,12),
      mutedDb:level(9.5, 10), bankToFiringDb:db(bank / firing), screechHz:low + (i + 2) * spacing,
      cabinDropDb:db(dry[i] / cockpit[i]), wetDropDb:db(dry[i] / wet[i]), gravelDropDb:db(dry[i] / loose[i])
    }
    if (!(peak < 1 && result.accelerationDb > result.idleDb && result.mutedDb < -80 &&
          result.popDb > -32 && result.cabinPopDb < result.popDb && result.mutedPopDb < -80 &&
          result.bankToFiringDb > -9 && result.screechHz >= 1700 && result.screechHz < 2450 &&
          result.cabinDropDb > 2 && result.wetDropDb > 3 && result.gravelDropDb > 5)) {
      throw Error('Unexpected mix ' + JSON.stringify(result))
    }
    return result
  })
}
