// The same speakers heard from the driver's seat and from outside the car.
// Inside is full range stereo with some door-panel bass. Outside, glass and
// bodywork leave a quieter, muffled thump with no left and right.
export function cabinSpeakers(ctx) {
  const input = ctx.createGain(), output = ctx.createGain()
  const inside = ctx.createGain(), outside = ctx.createGain()
  const bass = ctx.createBiquadFilter()
  bass.type = 'lowshelf'; bass.frequency.value = 130; bass.gain.value = 3
  input.connect(bass).connect(inside).connect(output)

  const mono = ctx.createGain()
  mono.channelCount = 1
  mono.channelCountMode = 'explicit'
  let body = input.connect(mono)
  for (const q of [-2, 1]) {
    const glass = ctx.createBiquadFilter()
    glass.type = 'lowpass'; glass.frequency.value = 600; glass.Q.value = q
    body = body.connect(glass)
  }
  body.connect(outside).connect(output)

  inside.gain.value = 0
  outside.gain.value = .75
  return {input, output, update(cockpit) {
    const t = ctx.currentTime
    inside.gain.setTargetAtTime(cockpit ? 1 : 0, t, .07)
    outside.gain.setTargetAtTime(cockpit ? 0 : .75, t, .07)
  }}
}

// Streams one song at a time into the game's mixer. Nothing is requested
// until the driver presses play.
export class Stereo {
  constructor(state, createAudio = () => new Audio()) {
    this.state = state
    this.createAudio = createAudio
    this.allowed = false
    this.audio = null
    state.listen(event => this.sync(event))
  }

  // An audio element can only ever feed one AudioContext.
  connect(ctx) {
    if (this.ctx === ctx) return this.output
    this.release()
    this.ctx = ctx
    this.output = ctx.createGain()
    // Leave headroom for the engine in the shared output stage.
    this.output.gain.value = .5
    this.sync()
    return this.output
  }
  release() {
    this.audio?.pause()
    this.source?.disconnect()
    this.drop()
    this.audio = this.source = null
    this.file = ''
  }
  build() {
    const audio = this.audio = this.createAudio()
    audio.preload = 'none'
    this.source = this.ctx.createMediaElementSource(audio)
    this.source.connect(this.output)
    const current = () => this.audio === audio
    audio.ontimeupdate = () => {
      if (current() && !audio.seeking) this.state.progress(audio.currentTime, audio.duration)
    }
    audio.onended = () => { if (current()) this.state.skip(1) }
    audio.onerror = () => { if (current() && this.file) this.failed() }
  }
  failed() {
    this.file = ''
    this.state.fail('Couldn’t load this song')
  }

  // The game allows sound only on track, so a pause, a hidden tab or the
  // garage holds the song without forgetting that it was playing.
  allow(allowed) {
    if (this.allowed === allowed) return
    this.allowed = allowed
    this.sync()
  }
  sync(event) {
    const {state} = this
    if (!this.ctx) return
    if (!state.playing || !this.allowed) {
      this.audio?.pause()
      if (this.audio && event === 'seek') this.place()
      return
    }
    if (!this.audio) this.build()
    const {audio} = this
    const {file} = state.song
    const start = this.file !== file || event === 'song'
    if (start) {
      this.drop()
      this.file = file
      audio.src = file
    }
    if (start && state.position || event === 'seek') this.place()
    if (!start && !audio.paused) return
    // A newer request rejects the old one with AbortError.
    audio.play()?.catch(error => {
      if (this.audio !== audio || this.file !== file || error.name === 'AbortError') return
      if (error.name === 'NotAllowedError') state.fail('Press play to start the music')
      else this.failed()
    })
  }
  async download(position) {
    const {audio, file} = this
    try {
      const response = await fetch(file)
      if (!response.ok) throw Error(response.status)
      const blob = await response.blob()
      if (this.audio !== audio || this.file !== file) return
      this.drop()
      audio.src = this.local = URL.createObjectURL(blob)
      audio.currentTime = position
      if (this.state.playing && this.allowed) await audio.play()
    } catch (error) {
      if (this.audio === audio && this.file === file && error.name !== 'AbortError') this.failed()
    }
  }
  drop() {
    if (this.local) URL.revokeObjectURL(this.local)
    this.local = null
  }
  place() {
    if (this.file !== this.state.song.file) return
    const {audio, state} = this
    if (audio.readyState) {
      // `npm start` uses a server without byte ranges, which leaves the
      // stream unseekable. Download the whole song there instead.
      if (audio.seekable.length && audio.seekable.end(0) > 0) audio.currentTime = state.position
      else this.download(state.position)
    } else {
      const {file} = this, {position} = state
      audio.addEventListener('loadedmetadata', () => {
        if (this.file === file) audio.currentTime = position
      }, {once:true})
    }
  }
}
