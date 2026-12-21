import { releaseOnEnd, track } from './audio-nodes.js'

// The clip starts at 2:03. Its last 2.5 seconds leave room for a fade
// after a full burn. Loading never starts playback or delays ignition.
export class JetScore {
  constructor(ctx, output, engine, radio) {
    this.ctx = ctx
    this.output = output
    this.engine = engine
    this.radio = radio
  }

  prepare() {
    return this.loading ??= fetch(new URL('./music/jet-ignition.mp3', import.meta.url))
      .then(response => {
        if (!response.ok) throw Error('Score unavailable')
        return response.arrayBuffer()
      })
      .then(data => this.ctx.decodeAudioData(data))
      .then(buffer => { this.buffer = buffer })
      .catch(() => {
        // The jet works offline. Retry on the next spin-up.
        this.loading = null
      })
  }

  play(t, age) {
    if (this.playing || !this.buffer || age >= this.buffer.duration) return
    this.stop(t)
    const source = this.ctx.createBufferSource()
    const gain = this.ctx.createGain()
    source.buffer = this.buffer
    source.connect(gain).connect(this.output)
    gain.gain.value = 0
    gain.gain.setTargetAtTime(1.55, t, .055)
    releaseOnEnd(source, gain)
    // After a pause or a slow download, join the current burn in sync.
    source.start(t, age)
    this.cue = { source, gain }
    this.playing = true
    track(this.engine, .54, t, .12)
    track(this.radio, .12, t, .08)
  }

  stop(t, fade = false) {
    if (!this.cue || (fade && !this.playing)) return
    const { source, gain } = this.cue
    gain.gain.setTargetAtTime(0, t, fade ? .56 : .012)
    source.stop(t + (fade ? 2.4 : .06))
    // A new ignition, pause or reset can still silence the fading tail.
    if (!fade) this.cue = null
    this.playing = false
    track(this.engine, 1, t, fade ? .32 : .02)
    track(this.radio, 1, t, fade ? .6 : .02)
  }
}
