// Optional Playwright check on a fresh page at the game URL. Render the
// stereo mix offline, with no speaker output or microphone permissions.
export async function audioTest(page) {
  return page.evaluate(async () => {
    const {MotorAudio} = await import('./audio.js')
    const {Vehicle} = await import('./physics.js')
    const {CARS} = await import('./cars.js')
    const {TimeTrial} = await import('./session.js')
    const track = await import('./layout.js')
    const car = new Vehicle(CARS.find(s => s.id === 'r35'))
    const trial = new TimeTrial(car, track)
    const rate = 48000, duration = 35
    const ctx = new OfflineAudioContext(2, rate * duration, rate)
    const audio = new MotorAudio()
    const pops = new MotorAudio()
    let seed = 35
    // Hold 54 km/h across pavement, grass, gravel, left and right
    // kerbs, and a return to pavement. Sample the real tire footprints.
    const lanes = [[1400,0], [1400,-8], [1684,-9.5], [870,-6.25], [676,6.2], [1400,0]]
    function driveSurface(time) {
      if (Number.isInteger(time)) {
        const [s, offset] = lanes[time]
        const p = track.sample(s)
        car.reset(p.x + offset*p.nx, p.z + offset*p.nz, p.yaw)
        trial.road = track.locate(car.x, car.z)
        car.manual = true
        car.gear = 2
        car.rpm = car.rpmPerMps(2)*15
        car.speed = car.forwardSpeed = 15
        car.vx = -15*Math.sin(p.yaw)
        car.vz = -15*Math.cos(p.yaw)
      }
      const throttle = Math.max(.001, Math.min(1, .08 + 1.5*(15 - car.speed)))
      for (let i = 0; i < 2; i++) trial.step({throttle})
      audio.update(car, car.surfaceGrip)
    }
    function tick(t) {
      // Seed only the synchronous synthesis calls. Other page work can
      // continue using its normal random stream between render blocks.
      const random = Math.random
      Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
      try {
        if (!t) audio.build(ctx)
        if (t >= 31) {
          // Idle inside, then hold a light-load cruise through two camera
          // changes. Road noise is most exposed with the throttle backed off.
          if (t === 31) car.reset()
          if (t === 32) {
            car.gear = 6
            car.rpm = 5100
            car.speed = car.rpm / car.rpmPerMps(6)
            car.throttle = .25
          }
          return audio.update(car, 1, t < 33 || t >= 34)
        }
        if (t >= 27) {
          // A forced third-to-second shift with both pedals released.
          if (t === 27 || t === 29) {
            car.reset()
            car.manual = true
            car.speed = car.forwardSpeed = 130 / 3.6
            car.vz = -car.speed
            car.gear = 3
            car.rpm = car.roadRpm(3)
            car.shift(-1)
          }
          for (let i = 0; i < 2; i++) car.step(1/120, {})
          return audio.update(car, 1, t >= 29)
        }
        if (t >= 18) {
          // Hold three fixed notes, then let the car hit the actual limiter.
          // End with simultaneous exhaust, impact, curb and slide sounds.
          if (t === 18 || t === 22) {
            car.reset()
            car.manual = true
            car.gear = 2
            car.throttle = 1
          }
          const cockpit = t >= 22 && t < 26
          const note = t >= 26 ? 3 : Math.floor(t - 18) % 4
          if (note < 3 || t === 21 || t === 25) {
            car.rpm = [3500, 6200, 6900, car.spec.redline][note]
            car.speed = car.forwardSpeed = car.rpm / car.rpmPerMps(2)
            car.vz = -car.speed
          }
          if (note === 3) for (let i = 0; i < 2; i++) car.step(1/120, {throttle:1})
          if (t >= 26) {
            car.slip = 1
            car.tireContacts[0] = {surface:'kerb', index:Math.floor(t*15)}
            if (t === 26.5) {
              audio.impact(23)
              audio.afterfire(1)
            }
          }
          return audio.update(car, 1, cockpit)
        }
        if (t >= 12) {
          if (t === 12) audio.setEnabled(true)
          return driveSurface(t - 12)
        }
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
        car.tireContacts.fill(car.surfaceGrip === .46 ? {surface:'gravel'} : null)
        if (t >= 8) Object.assign(car, {slip:0, drifting:false, driftAngle:0, handbrake:0, yawRate:0, ay:0})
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
    function level(start, end, selected = channels) {
      const from = Math.round(start * rate), to = Math.round(end * rate)
      let energy = 0
      for (const samples of selected) {
        for (let i = from; i < to; i++) energy += samples[i] ** 2
      }
      return db(energy / (selected.length * (to - from)))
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
    const balance = s => level(s, s+.5, [channels[0]]) - level(s, s+.5, [channels[1]])
    // Compare quiet cuts with loud firing intervals. A constant high
    // note can pass the overall loudness test but should fail this one.
    function pulseDepth(start) {
      const levels = Array.from({length:40}, (_, i) =>
        level(start + i * .02, start + (i+1) * .02)).sort((a, b) => a - b)
      return +(levels[35] - levels[4]).toFixed(2)
    }
    const presence = start => total(powers(start, 720, 1680))
    // The centered exhaust cancels, exposing stereo intake, road and wind.
    const sideLevel = start => {
      let power = 0
      for (let i = start * rate; i < (start + .5) * rate; i++)
        power += ((channels[0][i] - channels[1][i]) / 2) ** 2
      return db(power / (.5 * rate))
    }
    // Noise baked into the exhaust itself cancels in sideLevel. Compare
    // the same point in successive four-stroke cycles at a steady 6,900 RPM.
    function cycleVariation(start) {
      const cycle = Math.round(rate * 120 / 6900)
      let residual = 0, power = 0
      for (const samples of channels) {
        for (let i = start * rate + cycle; i < (start + .5) * rate; i++) {
          residual += (samples[i] - samples[i - cycle]) ** 2
          power += samples[i] ** 2
        }
      }
      return db(residual / power)
    }
    const revLevels = (s, downshift) => ({
      midDb:level(s+.5, s+1), upperDb:level(s+1.5, s+2), highDb:level(s+2.5, s+3),
      sideDb:sideLevel(s+2.5), cycleVariationDb:cycleVariation(s+2.5),
      trebleRatioDb:db(total(powers(s+2.5,3000,8000)) / total(powers(s+2.5,40,2960))),
      presenceRiseDb:db(presence(s+2.5) / presence(s+.5)), limiterDb:level(s+3.25, s+4),
      steadyDepth:pulseDepth(s+2.2), powerDepth:pulseDepth(s+3.2), liftDepth:pulseDepth(downshift+.5)
    })
    const result = {
      peakDb:db(peak ** 2), idleDb:level(.25, .5), accelerationDb:level(3, 3.5),
      popDb:level(10.25,10.35), cabinPopDb:level(10.75,10.85), mutedPopDb:level(11.75,12),
      mutedDb:level(9.5, 10), bankToFiringDb:db(bank / firing), screechHz:low + (i + 2) * spacing,
      cabinDropDb:db(dry[i] / cockpit[i]), wetDropDb:db(dry[i] / wet[i]), gravelDropDb:db(dry[i] / loose[i]),
      pavementDb:level(12.25,12.75), grassDb:level(13.25,13.75), gravelDb:level(14.25,14.75),
      gravelTrebleDb:db(total(powers(14.25,3200,6400)) / total(powers(13.25,3200,6400))),
      leftKerbDb:+balance(15.25).toFixed(2), rightKerbDb:+(-balance(16.25)).toFixed(2),
      returnDb:level(17.25,17.75), chase:revLevels(18,27), cockpit:revLevels(22,29),
      cabinIdleSideDb:sideLevel(31.5), cruiseSideDb:sideLevel(32.5),
      outsideSideDb:sideLevel(33.5), reentrySideDb:sideLevel(34.5)
    }
    for (const view of [result.chase, result.cockpit]) {
      // The last 700 RPM should still get louder in both views, even
      // after the compressor has settled. Preserve distinct ignition cuts.
      if (!(view.midDb > -14 && view.upperDb > view.midDb + 3 &&
            view.highDb > view.upperDb + 1 && view.highDb > view.midDb + 5 &&
            view.highDb > -7 && view.presenceRiseDb > 6 &&
            Math.abs(view.limiterDb - view.highDb) < 1 &&
            Math.min(view.powerDepth, view.liftDepth) > Math.max(7, view.steadyDepth + 3))) {
        throw Error('Unexpected engine dynamics ' + JSON.stringify(result))
      }
    }
    // Catch both noisy stereo airflow and bright distortion on the
    // centered engine. The loudness and limiter checks above still apply.
    if (!(Math.max(result.cockpit.sideDb, result.cabinIdleSideDb, result.cruiseSideDb,
          result.reentrySideDb) < -60 && result.outsideSideDb > -35 &&
          result.cockpit.cycleVariationDb < -10 && result.cockpit.trebleRatioDb < -25 &&
          level(31.5,32) > -35 && level(34.5,35) > -23))
      throw Error('Unexpected cabin or exterior sound ' + JSON.stringify(result))
    if (!(peak < .87 && result.accelerationDb > result.idleDb && result.mutedDb < -80 &&
          result.popDb > -32 && result.cabinPopDb < result.popDb && result.mutedPopDb < -80 &&
          result.bankToFiringDb > -9 && result.screechHz >= 1700 && result.screechHz < 2450 &&
          Math.min(result.grassDb, result.gravelDb) > result.pavementDb + 1 &&
          result.gravelTrebleDb > 5 && result.leftKerbDb > 3 && result.rightKerbDb > 3 &&
          Math.abs(result.returnDb - result.pavementDb) < 1 &&
          result.cabinDropDb > 2 && result.wetDropDb > 3 && result.gravelDropDb > 5)) {
      throw Error('Unexpected mix ' + JSON.stringify(result))
    }
    return result
  })
}
