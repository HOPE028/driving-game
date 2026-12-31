// Pass a Playwright page at the game URL. Measure the real mixer without
// playing sound through the user's speakers or advancing the race clock.
export async function raceIntroAudioTest(page) {
  return page.evaluate(async () => {
    const { MotorAudio } = await import('./audio.js')
    const { Vehicle } = await import('./physics.js')
    const { CARS } = await import('./cars.js')
    const car = new Vehicle(CARS.find(spec => spec.id === 'r35'))
    car.speed = car.forwardSpeed = 20
    car.gear = 2
    const rpm = car.rpm = car.roadRpm(2)
    const rate = 48000, ctx = new OfflineAudioContext(2, rate * 9, rate)
    const sound = new MotorAudio()
    sound.build(ctx)
    sound.intro(0)
    sound.startEngine(car, true)
    const steps = [
      [.5, () => sound.intro(0, .18)],
      [1, () => sound.setEnabled(false)],
      [1.25, () => sound.intro(0, .68)],
      [1.75, () => sound.setEnabled(true)],
      [2, () => { sound.setVolumes({impacts:0}); sound.intro(0, 1) }],
      [2.5, () => sound.intro(.12, 3.89)],
      [3, () => sound.intro(.47)],
      [3.5, () => sound.intro(.84)],
      [4, () => sound.intro(1)],
      [5, () => sound.intro(null)],
      [6, () => sound.intro(0)],
      [7, () => sound.intro(null)],
      [8, () => { sound.setVolumes({impacts:80}); sound.intro(0, 3.18) }],
      [8.5, () => sound.intro(null)]
    ]
    const stops = steps.map(([time]) => ctx.suspend(time))
    const render = ctx.startRendering()
    for (const [i, stop] of stops.entries()) {
      await stop
      steps[i][1]()
      sound.update(car, 1, true)
      await ctx.resume()
    }
    const samples = (await render).getChannelData(0)
    function db(time) {
      let sum = 0
      for (const x of samples.subarray(time*rate, (time+.2)*rate)) sum += x*x
      return +(10*Math.log10(Math.max(1e-12, sum/(rate*.2)))).toFixed(1)
    }
    const levels = {
      before:db(.1), lamp:db(.5), paused:db(1.25), mutedLamp:db(2),
      far:db(2.75), middle:db(3.25), near:db(3.75), seat:db(4.75),
      live:db(5.75), overhead:db(6.75), skipped:db(7.75), finale:db(8.05)
    }
    const {before,lamp,paused,mutedLamp,far,middle,near,seat,live,overhead,skipped} = levels
    if (!(Math.max(before, paused, mutedLamp, overhead) < -80 && lamp > -40 &&
          far > -55 && middle > far + 5 && near > middle + 5 && live > -35 &&
          Math.abs(live-seat) < 2 && Math.abs(live-skipped) < 2 && levels.finale > -27 &&
          car.rpm === rpm && car.throttle === 0))
      throw Error('Unexpected intro audio ' + JSON.stringify(levels))
    return levels
  })
}
