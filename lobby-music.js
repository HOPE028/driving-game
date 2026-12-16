import { releaseOnEnd } from './audio-nodes.js'

// Original 16-bar trio in E-flat. Each bar holds a piano voicing, a bass
// line and pairs of [triplet subdivision, MIDI note] for the right hand.
const ebMaj9 = [50, 53, 55, 58], cm9 = [51, 55, 58, 62]
const fm9 = [51, 55, 56, 60], bb13 = [50, 55, 56, 60]
const gm9 = [53, 57, 58, 62], c7b9 = [52, 55, 58, 61]
const abMaj9 = [51, 55, 58, 60], abm6 = [51, 53, 56, 59]
const c13 = [52, 57, 58, 62], eb69 = [48, 53, 55, 58]
const tune = [
  [ebMaj9, [39, 34, 37],     [0,67, 5,70, 6,74, 8,72, 9,70]],
  [cm9,    [36, 43, 40],     [2,67, 3,63, 5,65, 6,67]],
  [fm9,    [41, 36, 35],     [2,68, 3,72, 5,75, 6,79, 9,77]],
  [bb13,   [34, 38, 41, 42], [0,74, 5,72, 6,70]],
  [gm9,    [43, 38, 37],     [0,70, 5,74, 6,79, 8,77, 9,74]],
  [c7b9,   [36, 31, 40],     [2,73, 3,72, 5,70, 6,67, 9,64]],
  [fm9,    [41, 36, 35],     [0,68, 3,67, 5,65, 6,72]],
  [bb13,   [34, 41, 33],     [0,67, 5,65, 6,62]],
  [abMaj9, [32, 36, 39, 43], [0,72, 5,75, 6,79, 9,75]],
  [abm6,   [32, 35, 39, 41], [2,75, 3,71, 5,68, 6,65]],
  [gm9,    [43, 41, 38, 37], [2,70, 3,74, 5,77, 6,81, 9,77]],
  [c13,    [36, 38, 40, 43], [0,76, 3,74, 5,72, 6,69]],
  [fm9,    [41, 36, 35],     [0,68, 5,72, 6,75, 8,74, 9,72]],
  [bb13,   [34, 41, 38],     [2,68, 3,67, 5,65, 6,74, 8,72, 9,70]],
  [eb69,   [39, 34, 35],     [0,67, 5,70, 6,65, 8,67, 9,63]],
  [bb13,   [34, 41, 38],     [6,62, 8,65, 9,67, 11,68]],
]

// Render once at half CD rate. A single looping source keeps the swing
// intact through loading stalls and needs no timers or per-frame work.
const rate = 22050
const beat = 60 / 92
const noise = () => 2 * Math.random() - 1
function sample(seconds, tone) {
  const out = new Float32Array(Math.ceil(seconds * rate))
  for (let i = 0; i < out.length; i++) out[i] = tone(i / rate)
  return out
}

function render(ctx) {
  const song = ctx.createBuffer(2, Math.round(tune.length * 4 * beat * rate), rate)
  const left = song.getChannelData(0), right = song.getChannelData(1)
  const piano = sample(4, t => {
    const phase = 2 * Math.PI * 261.63 * t
    const tine = .58 * Math.sin(phase * 2.005) * Math.exp(-6*t)
    const note = Math.sin(phase + tine) + .25 * Math.sin(phase * 1.004)
    const bell = .16 * Math.sin(phase * 4.09) * Math.exp(-13*t)
    return Math.min(1, t * 145) * (note + tine + bell) * Math.exp(-1.35*t)
  })
  const bass = sample(2, t => {
    const phase = 2 * Math.PI * 65.41 * t + .34 * (1 - Math.exp(-55*t))
    const pluck = .4 * Math.sin(phase * 3) + .18 * Math.sin(phase * 5) + .06 * noise()
    const body = Math.sin(phase) + .56 * Math.sin(phase * 2)
    return Math.min(1, t * 100) * (body + pluck * Math.exp(-14*t)) * Math.exp(-2.1*t)
  })
  const kick = sample(.35, t => Math.sin(370*t + 3 * (1 - Math.exp(-48*t))) * Math.exp(-16*t))
  let sweep = 0
  const brush = sample(.6, t => {
    const skin = .22 * Math.sin(1180*t) * Math.exp(-25*t)
    sweep += .56 * (noise() - sweep)
    return Math.min(1, t * 75) * (sweep + skin) * Math.exp(-9*t)
  })
  let last = 0
  const ride = sample(.5, t => {
    const air = noise(), high = air - last
    last = air
    return high * Math.exp(-14*t)
  })

  function play(sound, when, duration, volume, pan, pitch = 1) {
    const start = Math.round(when * beat * rate)
    const frames = Math.min(Math.floor(duration * beat * rate), Math.floor((sound.length - 1) / pitch))
    const fade = Math.min(rate * .085, frames / 3)
    for (let i = 0; i < frames; i++) {
      const position = i * pitch, j = Math.floor(position)
      const value = sound[j] + (sound[j+1] - sound[j]) * (position - j)
      const level = value * volume * Math.min(1, (frames - i) / fade)
      const k = (start + i) % song.length
      left[k] += level * (1 - pan)
      right[k] += level * (1 + pan)
    }
  }

  tune.forEach(([chord, line, melody], bar) => {
    const start = bar * 4
    const comp = [[0, 2.63], [.63, 3], [0, 1.63], [1, 2.63]][bar % 4]
    for (const hit of comp) chord.forEach((note, i) => {
      play(piano, start + hit + .013*i, hit ? .86 : 1.36, .028, -.23, 2 ** ((note - 60) / 12))
    })
    for (let i = 0; i < melody.length; i += 2) {
      const step = melody[i], pitch = 2 ** ((melody[i+1] - 60) / 12)
      const length = Math.min(5, (melody[i+2] ?? 12) - step) / 3 + .055
      const velocity = (step % 3 ? .069 : .085) * (1 + .075*noise())
      play(piano, start + step/3 + .028 + .012*noise(), length, velocity, .16, pitch)
    }
    line.forEach((note, i) => {
      const offset = line.length === 4 ? i : [0, 2, 3.63][i]
      const length = line.length === 4 ? .92 : [1.68, 1.18, .33][i]
      play(bass, start + offset, length, i ? .093 : .11, 0, 2 ** ((note - 36) / 12))
    })
    for (let i = 0; i < 4; i++) {
      const at = start + i
      play(ride, at, .65, i % 2 ? .014 : .009, .37, .96 + .035*noise())
      if (i % 2) {
        play(brush, at + .025 + .012*noise(), .75, .049 + .009*noise(), -.18, .9 + .075*noise())
        play(ride, at + .63, .35, .008, .37)
      } else play(kick, at, .5, .056, 0)
    }
  })
  // Mix room reflections backwards in place so only the tail that
  // wraps into the first beat needs a copy.
  for (const [channel, early, late] of [[left, 413, 2365], [right, 673, 2917]]) {
    const tail = channel.slice(-late)
    for (let i = song.length - 1; i >= 0; i--) {
      channel[i] += .17 * (i < early ? tail[late - early + i] : channel[i - early])
      channel[i] += .12 * (i < late ? tail[i] : channel[i - late])
    }
  }
  return song
}

export class LobbyMusic {
  constructor(ctx, output) {
    this.ctx = ctx
    this.output = output
  }

  start() {
    if (this.source) return
    const ctx = this.ctx
    this.buffer ??= render(ctx)
    const source = this.source = ctx.createBufferSource()
    source.buffer = this.buffer
    source.loop = true
    const fade = this.fade = ctx.createGain()
    fade.gain.value = 0
    source.connect(fade).connect(this.output)
    releaseOnEnd(source, fade)
    fade.gain.setTargetAtTime(1, ctx.currentTime, .035)
    source.start()
  }

  stop() {
    if (!this.source) return
    const t = this.ctx.currentTime
    this.fade.gain.setTargetAtTime(0, t, .025)
    this.source.stop(t + .18)
    this.source = this.fade = null
  }
}
