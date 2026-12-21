import assert from 'node:assert/strict'

// Pass a Playwright page at the game URL. Render the final stereo output
// offline so even a source wired around the mixer shows up in this test.
export async function soundMixerTest(page) {
  return page.evaluate(async () => {
    const { MotorAudio } = await import('./audio.js')
    const { Vehicle } = await import('./physics.js')
    const { CARS } = await import('./cars.js')
    const car = new Vehicle(CARS[0])
    const audio = new MotorAudio()
    const mix = levels => audio.setVolumes({
      master:100, music:100, engine:0, weather:0, tires:0, impacts:0, ...levels
    })
    // Leave music up when entering the track and driving sounds up when
    // returning to the garage. Only the scene switch should silence them.
    const steps = {
      lobby() { mix({}); audio.setEnabled(true, 'garage') },
      musicOff() { mix({music:0}) },
      musicBack() { mix({}) },
      masterOffInLobby() { mix({master:0}) },
      lobbyBeforeDrive() { mix({}) },
      dry() { mix({weather:100}); audio.setEnabled(true, 'drive'); audio.update(car) },
      rain() { car.wetness = 1; audio.update(car) },
      weatherOff() { mix({}) },
      engine() { mix({engine:100}) },
      quieter() { mix({engine:100, master:50}) },
      masterOff() { mix({engine:100, master:0}) },
      tires() {
        mix({tires:100})
        Object.assign(car, {speed:25, slip:1, wetness:0})
        audio.update(car)
      },
      tiresOff() { mix({}) },
      mutedHit() { audio.impact(20) },
      hit() { mix({impacts:100}); audio.impact(20) },
      driving() { mix({music:0, engine:100, tires:100, weather:100}) },
      back() { audio.setEnabled(true, 'garage') },
      returnMusic() { mix({}) },
      disabled() { audio.setEnabled(false) },
      enabled() { audio.setEnabled(true, 'garage') }
    }
    const names = Object.keys(steps)
    const rate = 48000
    const ctx = new OfflineAudioContext(2, names.length * rate, rate)
    steps.lobby()
    audio.build(ctx)
    const pauses = names.slice(1).map((_, i) => ctx.suspend(i + 1))
    const rendering = ctx.startRendering()
    for (const [i, pause] of pauses.entries()) {
      await pause
      steps[names[i + 1]]()
      await ctx.resume()
    }
    const buffer = await rendering
    const levels = {}
    for (const [i, name] of names.entries()) {
      // Allow ramps to settle except when measuring short collision sounds.
      const start = (i + (name === 'hit' || name === 'mutedHit' ? 0 : .5)) * rate
      let power = 0
      for (let ch = 0; ch < 2; ch++) {
        const samples = buffer.getChannelData(ch)
        for (let j = start; j < start + rate / 2; j++) power += samples[j] ** 2
      }
      levels[name] = +(10 * Math.log10(Math.max(1e-12, power / rate))).toFixed(2)
    }
    const silent = ['musicOff', 'masterOffInLobby', 'dry', 'weatherOff', 'masterOff', 'tiresOff', 'mutedHit', 'back', 'disabled']
    for (const [name, db] of Object.entries(levels)) {
      if (!(silent.includes(name) ? db < -75 : db > -55))
        throw Error('Unexpected mixer output at ' + name + ' ' + JSON.stringify(levels))
    }
    if (levels.quieter > levels.engine - 4) throw Error('Master volume did not attenuate the engine')
    return levels
  })
}

// Isolate the score in a real audio graph, including the encoded clip,
// gain ramps and the shared limiter. The V8 and turbine are muted here.
export async function jetScoreTest(page) {
  const levels = await page.evaluate(async () => {
    const { MotorAudio } = await import('./audio.js')
    const { Vehicle } = await import('./physics.js')
    const { CARS } = await import('./cars.js')
    const car = new Vehicle(CARS.find(c => c.id === 'batmobile'))
    const audio = new MotorAudio()
    const rate = 44100, ctx = new OfflineAudioContext(2, 31 * rate, rate)
    audio.dramaticMode = false
    audio.setVolumes({ engine:0, weather:0, tires:0, impacts:0 })
    audio.build(ctx)
    audio.startEngine(car)
    car.fireRocket()
    audio.update(car)
    car.advanceRocket(2)
    audio.update(car)
    if (audio.score.loading) throw Error('Music requested while Dramatic Mode was off')
    car.reset()
    audio.update(car)
    audio.dramaticMode = true
    car.fireRocket()
    audio.update(car)
    await audio.score.loading
    if (!audio.score.buffer) throw Error('Score failed to decode')
    const steps = [
      [2, () => car.advanceRocket(2)],
      [5, () => audio.setVolumes({ stereo:0 })],
      [6, () => { car.advanceRocket(4); audio.setVolumes({ stereo:100 }) }],
      [17, () => car.advanceRocket(11)],
      [20, () => { car.reset(); car.fireRocket() }],
      [22, () => car.advanceRocket(2)],
      [24, () => { car.advanceRocket(2); car.cancelRocket() }],
      [27, () => { car.reset(); car.fireRocket() }],
      [29, () => car.advanceRocket(2)],
      [30, () => audio.setEnabled(false)],
    ]
    const pauses = steps.map(([t]) => ctx.suspend(t))
    const rendering = ctx.startRendering()
    for (const [i, pause] of pauses.entries()) {
      await pause
      steps[i][1]()
      audio.update(car)
      await ctx.resume()
    }
    const samples = (await rendering).getChannelData(0)
    function rms(start) {
      let sum = 0
      const offset = Math.round(rate * start)
      for (const v of samples.subarray(offset, offset + rate / 4)) sum += v*v
      return Math.sqrt(sum * 4 / rate)
    }
    return {
      spool:rms(1), ignition:rms(2.2), muted:rms(5.6), late:rms(16.5), paused:rms(30.6),
      full:[rms(17), rms(18.5), rms(19.6)], early:[rms(24), rms(25.5), rms(26.6)],
    }
  })
  for (const key of ['spool','muted','paused']) assert.ok(levels[key] < .0001, key)
  for (const key of ['ignition','late']) assert.ok(levels[key] > .02, key)
  for (const [start, tail, end] of [levels.full, levels.early]) {
    assert.ok(start > .02 && tail > .001 && tail < start / 3 && end < .0001)
  }
  return levels
}

// Use a fresh desktop profile. The popover and the pause menu share faders.
export async function soundControlsTest(page) {
  const slider = name => page.locator('#volumeControls input[name=' + name + ']')
  const change = async (name, key) => {
    await slider(name).focus()
    await page.keyboard.press(key)
  }
  await page.waitForSelector('#drive', {timeout:60000})
  await page.click('#garage [popovertarget]')
  const initial = await slider('master').inputValue()
  await change('master', 'ArrowLeft')
  const adjusted = String(Number(initial) - 1)
  assert.equal(await slider('master').inputValue(), adjusted)
  await change('music', 'Home')
  await page.click('#soundMixer [data-sound]')
  assert.equal(await page.innerText('#muteLabel'), 'Unmute')
  await page.keyboard.press('Escape')
  await page.click('#garage [data-sound]')
  await page.click('#drive')
  await page.click('#hud [popovertarget]')
  await change('weather', 'Home')
  await change('engine', 'End')
  await page.keyboard.press('Escape')
  assert.equal(await page.isVisible('#pausePanel'), false)
  await page.keyboard.press('Escape')
  await page.click('#pausePanel [data-open=settings]')
  await page.click('#audioTab')
  assert.equal(await page.isChecked('#dramaticMode'), true)
  await page.uncheck('#dramaticMode')
  assert.ok(await slider('master').isVisible())
  assert.equal(await slider('master').inputValue(), adjusted)
  assert.equal(await slider('music').inputValue(), '0')
  assert.equal(await slider('weather').inputValue(), '0')
  assert.equal(await slider('engine').inputValue(), '100')
  await page.reload()
  await page.click('#skipWheel', {timeout:90000})
  await page.waitForSelector('#drive', {timeout:60000})
  assert.equal(await page.isChecked('#dramaticMode'), false)
  await page.click('#garage [popovertarget]')
  assert.equal(await slider('master').inputValue(), adjusted)
  assert.equal(await slider('music').inputValue(), '0')
  assert.equal(await page.innerText('#muteLabel'), 'Mute')
  await page.click('#resetVolumes')
  assert.equal(await slider('master').inputValue(), initial)
  assert.ok(Number(await slider('music').inputValue()) > 0)
}
