// Pass a fresh Playwright page at the game URL. Use the real compressor,
// stereo bus and master limiter, without playing anything through speakers.
export async function impactAudioTest(page) {
  return page.evaluate(async () => {
    const { MotorAudio } = await import('./audio.js')
    const rate = 48000
    const hits = [
      [1, 0, -1], [7, 0, -1], [20, 0, -1], [20, 0, 1],
      [12, -1, 0], [12, 1, 0], [15, 0, -1, 'rail'], [15, 0, -1, 'padding'],
      [.08, -1, 0, 'concrete', 26], [.08, -1, 0, 'concrete', 0], [25, 1, 0],
    ]
    const ctx = new OfflineAudioContext(2, (hits.length + 1)*rate, rate)
    const audio = new MotorAudio()
    // Seed the baked panel resonances without changing the game's RNG.
    const random = Math.random
    let seed = 49
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
    try {
      audio.build(ctx)
    } finally {
      Math.random = random
    }
    const pauses = hits.map((_, i) => ctx.suspend(i + 1))
    const rendering = ctx.startRendering()
    for (const [i, pause] of pauses.entries()) {
      await pause
      if (i === hits.length - 1) audio.setEnabled(false)
      audio.impact(...hits[i])
      await ctx.resume()
    }
    const buffer = await rendering
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
    function level(hit, from = 0, to = .15, selected = channels) {
      const start = Math.round((1 + hit + from)*rate), end = Math.round((1 + hit + to)*rate)
      let power = 0
      for (const data of selected) for (let i = start; i < end; i++) power += data[i] ** 2
      return 10*Math.log10(Math.max(1e-12, power / ((end - start)*selected.length)))
    }
    const balance = i => level(i, 0, .14, [channels[0]]) - level(i, 0, .14, [channels[1]])
    const result = {
      tap:level(0), medium:level(1), hard:level(2),
      frontTail:level(2, .16, .34), rearTail:level(3, .16, .34),
      left:balance(4), right:-balance(5),
      railTail:level(6, .16, .34), paddedTail:level(7, .16, .34),
      scrape:level(8), resting:level(9), muted:level(10)
    }
    if (!(result.medium > result.tap + 5 && result.hard > result.medium + 1 &&
          result.rearTail > result.frontTail + 2 && result.left > 5 && result.right > 5 &&
          result.railTail > result.paddedTail + 4 && result.scrape > -35 &&
          result.resting < -80 && result.muted < -80))
      throw Error('Unexpected impact mix ' + JSON.stringify(result))
    return result
  })
}
