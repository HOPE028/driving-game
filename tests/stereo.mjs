import assert from 'node:assert/strict'

// Pass a Playwright page at the game URL. Render the same test signal from
// both sides of the glass and measure its tone and width.
export async function stereoTest(page) {
  const result = await page.evaluate(async () => {
    const { cabinSpeakers } = await import('./stereo.js')
    async function level(cockpit, hz, side) {
      const ctx = new OfflineAudioContext(2, 48000, 48000)
      const speakers = cabinSpeakers(ctx)
      const tone = ctx.createOscillator(), right = ctx.createGain(), merge = ctx.createChannelMerger(2)
      tone.frequency.value = hz
      right.gain.value = side ? -1 : 1
      tone.connect(merge, 0, 0)
      tone.connect(right).connect(merge, 0, 1)
      merge.connect(speakers.input)
      speakers.output.connect(ctx.destination)
      speakers.update(cockpit)
      tone.start()
      const data = (await ctx.startRendering()).getChannelData(0).subarray(36000)
      return 10 * Math.log10(data.reduce((sum, v) => sum + v * v, 1e-12) / data.length)
    }
    const measure = async cockpit => ({bass: await level(cockpit, 80), treble: await level(cockpit, 4000), side: await level(cockpit, 400, true)})
    return {inside: await measure(true), outside: await measure(false)}
  })
  const {inside, outside} = result
  assert.ok(inside.treble > inside.bass - 5, 'Cabin sound is full range')
  assert.ok(outside.treble < outside.bass - 30, 'Outside, treble is muffled')
  assert.ok(outside.bass < inside.bass - 3 && outside.bass > inside.bass - 9, 'Outside, bass is quieter but present')
  assert.ok(outside.side < inside.side - 30, 'Outside, the stereo image collapses')
  return result
}
