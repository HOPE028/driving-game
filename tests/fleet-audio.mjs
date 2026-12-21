// Optional browser check. Pass a Playwright page opened at the game URL.
// Drive one audio graph through the garage and back to the GT-R.
export async function fleetAudioTest(page) {
  return page.evaluate(async () => {
    const { MotorAudio } = await import('./audio.js')
    const { Vehicle } = await import('./physics.js')
    const { CARS } = await import('./cars.js')
    const garage = [...CARS, CARS[0]]
    // Check the label and the actual audio independently of one another.
    const turbos = new Set(['r35', 's13', 'sti', 'raptor', 'f1'])
    const rate = 48000, duration = 5 * garage.length
    const ctx = new OfflineAudioContext(2, rate * duration, rate)
    const engine = new MotorAudio()
    engine.dramaticMode = false
    engine.build(ctx)
    const notes = []
    // Hold two pitches in each view, then lift at peak power before
    // switching cars. Read the gains after the audio thread has settled.
    function play(second) {
      const spec = garage[Math.floor(second / 5)]
      const phase = second % 5
      const car = new Vehicle(spec)
      const cockpit = phase >= 2
      car.gear = 2
      car.throttle = phase === 4 ? 0 : 1
      car.rpm = phase === 0 || phase === 2 ? 3500 : spec.powerRpm
      car.speed = car.rpm / car.rpmPerMps(car.gear)
      if (second === duration - 1) {
        // The second GT-R run ends with a rolling restart under boost.
        car.gear = 3
        engine.startEngine(car, cockpit, false)
        if (engine.boost || engine.ignition !== undefined) throw Error('Stale engine state on restart')
      } else engine.update(car, 1, cockpit)
      if (phase === 4) return
      const cylinders = spec.engine.includes('V12') ? 12 : spec.engine.includes('V8') ? 8 : /I4|flat-four/.test(spec.engine) ? 4 : 6
      const hz = car.rpm * cylinders / 120
      notes.push({ id: spec.id, second, cockpit, hz })
    }
    play(0)
    const stops = Array.from({ length: duration - 1 }, (_, i) => ctx.suspend(i + 1))
    const render = ctx.startRendering()
    for (const [i, stop] of stops.entries()) {
      await stop
      const { id, engine: label } = garage[Math.floor(i / 5)]
      const turbo = turbos.has(id), blower = id === 'batmobile'
      if (i % 5 === 1) {
        if (label.includes('turbo') !== turbo || label.includes('supercharged') !== blower)
          throw Error('Wrong induction label on ' + id)
        if ((engine.spool.gain.value > .01) !== turbo) throw Error('Wrong turbo spool on ' + id)
        if ((engine.blower?.gain.value > .01) !== blower) throw Error('Wrong blower on ' + id)
      }
      if (i % 5 === 4) {
        if ((engine.vent.gain.value > .01) !== turbo) throw Error('Wrong vent on ' + id)
        if (engine.blower?.gain.value > .004) throw Error('Blower stayed open on lift')
      }
      play(i + 1)
      await ctx.resume()
    }
    const buffer = await render
    const signal = buffer.getChannelData(0)
    const right = buffer.getChannelData(1)
    const db = x => +(20 * Math.log10(x)).toFixed(2)
    return notes.map(({ id, second, cockpit, hz }, i) => {
      const start = (second + .5) * rate
      const samples = signal.subarray(start, (second + 1) * rate)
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
        // Four lobe passes per rotor turn against four V8 firings per
        // crank turn. Listen for the 2.4:1 belt ratio in the final mix.
        const whine = notes[i].whineDb = db(Math.SQRT2 * tone(2.4 * hz) / samples.length)
        if (!(whine > -38 && whine < rmsDb - 7)) throw Error('Unbalanced supercharger at ' + hz + ' Hz')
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
