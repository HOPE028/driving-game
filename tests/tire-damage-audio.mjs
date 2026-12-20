// Render the Tires & road channel through the normal cabin mix. A straight
// run in the closed cockpit keeps ordinary wind, road and skid noise out.
export async function tireDamageAudioTest(page) {
  return page.evaluate(async () => {
    const { MotorAudio } = await import('./audio.js')
    const { Vehicle } = await import('./physics.js')
    const { CrashDamage } = await import('./crash-damage.js')
    const { CARS } = await import('./cars.js')
    const car = new Vehicle(CARS.find(spec => spec.id === 'r35'))
    car.parts = new CrashDamage()
    const audio = new MotorAudio()
    audio.setVolumes({engine:0, weather:0, impacts:0, tires:85})
    const drive = turns => {
      car.frontTread = car.rearTread = turns * 2 * Math.PI * car.spec.wheelRadius
      car.speed = Math.abs(car.frontTread)
    }
    const steps = {
      healthy() { drive(4) },
      warning() { car.parts.tires[3] = .35 },
      critical() { car.parts.tires[3] = .75 },
      burst() { drive(0); car.parts.tires[3] = 1 },
      stopped() {},
      slow() { drive(4) },
      reverse() { drive(-8) },
      air() { car.suspension.airborne = true },
      land() { car.suspension.airborne = false },
      pause() { audio.setEnabled(false) },
      resume() { drive(0); audio.setEnabled(true) },
      repaired() { car.reset(); drive(4) },
      right() { car.parts.tires[0] = 1 },
      muted() { audio.setVolumes({tires:0}) },
      off() { car.parts = null; audio.setVolumes({tires:85}) }
    }
    const rate = 48000, names = Object.keys(steps)
    const ctx = new OfflineAudioContext(2, rate * names.length, rate)
    audio.build(ctx)
    const tick = name => { steps[name](); audio.update(car, 1, true) }
    tick(names[0])
    const pauses = names.slice(1).map((_, i) => ctx.suspend(i + 1))
    const rendering = ctx.startRendering()
    for (const [i, pause] of pauses.entries()) {
      await pause
      tick(names[i+1])
      await ctx.resume()
    }
    const buffer = await rendering
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
    const level = (name, ch, from = .5, to = 1) => {
      const at = names.indexOf(name)*rate
      const samples = channels[ch].subarray(at+from*rate, at+to*rate)
      let sum = 0
      for (const x of samples) sum += x*x
      return +(10*Math.log10(Math.max(1e-12, sum/samples.length))).toFixed(2)
    }
    const result = Object.fromEntries(names.map(name => [name, [level(name, 0), level(name, 1)]]))
    result.pop = level('burst', 0, 0, .35)
    // Compare energy modulation at wheel speed with its subharmonic.
    const beat = (name, hz) => {
      const at = names.indexOf(name)*rate
      let re = 0, im = 0, total = 0
      for (let i = rate/2; i < rate; i++) {
        const power = channels[0][at+i]**2
        const phase = 2*Math.PI*i*hz/rate
        re += power*Math.cos(phase)
        im += power*Math.sin(phase)
        total += power
      }
      return +(Math.hypot(re, im)/total).toFixed(2)
    }
    result.cadence = [beat('slow',4), beat('reverse',8), beat('reverse',4)]
    const quiet = ['healthy','stopped','air','pause','resume','repaired','muted','off']
    if (!(quiet.every(name => Math.max(...result[name]) < -75) &&
          result.pop > -25 && level('resume', 0, 0, .5) < -75 &&
          result.warning[0] > -45 && result.critical[0] > result.warning[0]+3 &&
          result.slow[0] > result.critical[0]+1 && result.slow[0] > result.slow[1]+4 &&
          Math.abs(result.land[0] - result.reverse[0]) < 2 &&
          result.right[1] > result.right[0]+4 && result.cadence[0] > .35 &&
          result.cadence[1] > .35 && result.cadence[2] < .25))
      throw Error('Unexpected tire damage mix ' + JSON.stringify(result))
    return result
  })
}
