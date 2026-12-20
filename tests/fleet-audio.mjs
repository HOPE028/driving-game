// Optional browser check. Pass a Playwright page opened at the game URL.
// Drive one audio graph through the garage and back to the GT-R.
export async function fleetAudioTest(page) {
  return page.evaluate(async () => {
    const { MotorAudio } = await import('./audio.js')
    const { Vehicle } = await import('./physics.js')
    const { CARS } = await import('./cars.js')
    const garage = [...CARS, CARS[0]]
    const rate = 48000
    const ctx = new OfflineAudioContext(2, rate * 4 * garage.length, rate)
    const engine = new MotorAudio()
    engine.build(ctx)
    const notes = []
    function play(i) {
      const spec = garage[Math.floor(i / 4)]
      const car = new Vehicle(spec)
      const cockpit = i % 4 >= 2
      car.gear = 2
      car.throttle = 1
      car.rpm = i % 2 ? spec.powerRpm : 3500
      car.speed = car.rpm / car.rpmPerMps(car.gear)
      engine.update(car, 1, cockpit)
      // The very first update has no elapsed time to build boost.
      if (i && (engine.boost > 0) !== spec.engine.includes('turbo')) throw Error('Wrong boost on ' + spec.id)
      const cylinders = spec.engine.includes('V12') ? 12 : spec.engine.includes('V8') ? 8 : /I4|flat-four/.test(spec.engine) ? 4 : 6
      const hz = car.rpm * cylinders / 120
      notes.push({ id: spec.id, cockpit, hz })
    }
    play(0)
    const stops = Array.from({ length: garage.length * 4 - 1 }, (_, i) => ctx.suspend(i + 1))
    const render = ctx.startRendering()
    for (const [i, stop] of stops.entries()) {
      await stop
      play(i + 1)
      await ctx.resume()
    }
    const buffer = await render
    const signal = buffer.getChannelData(0)
    const right = buffer.getChannelData(1)
    const db = x => +(20 * Math.log10(x)).toFixed(2)
    return notes.map(({ id, cockpit, hz }, i) => {
      const start = (i + .5) * rate
      const samples = signal.subarray(start, (i + 1) * rate)
      function tone(frequency) {
        const w = 2 * Math.PI * frequency / rate
        let re = 0, im = 0
        for (let j = 0; j < samples.length; j++) {
          re += samples[j] * Math.cos(j * w)
          im += samples[j] * Math.sin(j * w)
        }
        return Math.hypot(re, im)
      }
      let energy = 0, peak = 0
      for (const x of samples) {
        energy += x*x
        peak = Math.max(peak, Math.abs(x))
      }
      const rmsDb = db(Math.sqrt(energy / samples.length))
      if (id === 'batmobile') {
        const growl = Math.max(tone(hz / 4), tone(hz * .375), tone(hz / 2))
        if (growl < tone(hz)) throw Error('V8 lost its low bank rhythm at ' + hz + ' Hz')
      }
      const prominenceDb = db(tone(hz) / Math.max(tone(hz - 22), tone(hz + 22)))
      if (!(peak <= .861 && prominenceDb > 8 && rmsDb > -24)) throw Error(id + ' bad mix at ' + hz + ' Hz')
      if (i % 2 && rmsDb < notes[i - 1].rmsDb + 2) throw Error(id + ' lost top-end level')
      notes[i].rmsDb = rmsDb
      // A loud mono exhaust alone can mask the loss of open-air sound.
      // Compare stereo ambience as well as overall level at matched RPM.
      if (id === 'f1') {
        let side = 0
        for (let j = 0; j < samples.length; j++) side += ((samples[j] - right[start + j]) / 2) ** 2
        const sideDb = notes[i].sideDb = db(Math.sqrt(side / samples.length))
        if (cockpit && !(Math.abs(rmsDb - notes[i-2].rmsDb) < 1.5 && Math.abs(sideDb - notes[i-2].sideDb) < 3))
          throw Error('F1 cockpit lost open-air sound at ' + hz + ' Hz')
      }
      return { ...notes[i], peakDb: db(peak), prominenceDb }
    })
  })
}
