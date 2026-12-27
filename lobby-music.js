import { releaseOnEnd } from './audio-nodes.js'

// Original 24-bar dance loop in F# minor. 144 BPM puts each sixteenth
// exactly on a sample boundary, even the pickups across the loop point.
const rate = 24000
const step = rate * 60 / 144 / 4
const chords = [
  // Bass, then the three voices of the offbeat stabs.
  [30, 57, 61, 66], [33, 57, 61, 64], [35, 59, 62, 66], [28, 56, 59, 64],
]
const bridge = [
  [38, 57, 62, 66], [33, 57, 61, 64], [28, 56, 59, 64], [37, 56, 61, 64],
]
// Sixteenth, MIDI note, length. The brass answers the second half of
// each phrase differently on the way into the break and the final run.
const hook = [
  [[0,78,3], [3,76,1], [4,73,2], [7,69,1], [8,73,3], [11,78,2], [14,76,2]],
  [[1,76,1], [2,73,3], [6,71,2], [9,69,2], [12,73,2]],
  [[0,74,3], [3,73,1], [4,71,2], [7,66,1], [8,71,3], [11,74,2], [14,81,2]],
  [[1,80,3], [5,78,2], [8,76,4], [12,71,1], [14,73,1]],
]
const answer = [
  [[0,74,3], [3,73,1], [4,71,2], [7,66,1], [8,69,2], [11,71,2], [14,74,2]],
  [[0,76,3], [3,78,1], [4,80,2], [7,76,2], [10,73,2], [12,71,3]],
]
const breakaway = [
  [[0,69,6], [6,73,2], [8,74,5], [14,78,2]],
  [[0,76,5], [6,73,2], [8,69,5], [13,73,1], [14,76,2]],
  [[0,80,6], [6,78,2], [8,76,5], [14,71,2]],
  [[0,73,5], [6,71,2], [8,68,4], [12,71,2], [14,73,2]],
]
const harmony = [...chords, ...chords, ...chords, ...bridge, ...bridge, ...chords]
const phrases = [...hook, ...hook, hook[0], hook[1], ...answer, ...breakaway, ...breakaway, ...hook]

function sample(seconds, tone) {
  const out = new Float32Array(Math.ceil(seconds * rate))
  for (let i = 0; i < out.length; i++) out[i] = tone(i / rate)
  return out
}

const tau = 2 * Math.PI
const noise = () => 2 * Math.random() - 1
const pitch = semitones => 2 ** (semitones / 12)

// Render once into a looping stereo source. Loading a circuit or an
// imported car can stall the main thread without interrupting the beat.
function render(ctx) {
  const song = ctx.createBuffer(2, harmony.length * 16 * step, rate)
  const left = song.getChannelData(0), right = song.getChannelData(1)
  const kick = sample(.35, t => {
    const phase = tau * (47*t + 2.5*(1 - Math.exp(-53*t)) + .38*(1 - Math.exp(-930*t)))
    return Math.tanh(2.3 * Math.sin(phase)) * Math.exp(-11*t) * Math.min(1, t*3000)
  })
  const bass = sample(.4, t => {
    const phase = tau * 55 * t
    const bite = Math.sin(3*phase) + .4*Math.sin(5*phase)
    const saw = Math.sin(phase) + .54*Math.sin(2*phase) + .32*bite*Math.exp(-9*t)
    return Math.tanh(1.6*saw) * Math.min(1, t*230) * Math.exp(-3*t)
  })
  // Detuned brass with a fast pitch scoop and a filter-like decay of
  // the upper partials. Limit harmonics for the highest note (A5).
  const brass = sample(.95, t => {
    const phase = tau * (440*t + .42*(Math.exp(-65*t) - 1))
    let tone = 0
    for (let n = 1; n <= 10; n++) {
      const p = n * phase
      const stack = Math.sin(p) + .62*Math.sin(.993*p) + .54*Math.sin(1.009*p)
      tone += stack * Math.exp(-.85*n*t) / n
    }
    return Math.tanh(.65*tone) * Math.min(1, t*88)
  })
  const pad = sample(.67, t => {
    const p = tau*330*t
    const swell = Math.min(1, t*9)
    return swell * (Math.sin(p) + .68*Math.sin(1.995*p) + .48*Math.sin(3.024*p)
      + .36*Math.sin(4.97*p) + .23*Math.sin(7.07*p))
  })
  let last = 0
  const hat = sample(.32, t => {
    const air = noise(), high = air - last
    last = air
    return high * Math.exp(-22*t)
  })
  let body = 0, snap = 0
  const clap = sample(.4, t => {
    const air = noise()
    snap += .68 * (air - snap)
    body += .18 * (snap - body)
    const snaps = t < .034 ? Math.exp(-320*(t % .011)) : .7*Math.exp(-17*(t-.034))
    return (snap - body)*snaps + .48*Math.sin(1240*t)*Math.exp(-31*t)
  })
  const lift = sample(2, t => {
    const air = noise(), high = air - last
    last = air
    return high * (t/2)**3
  })

  function play(sound, at, duration, volume, pan = 0, speed = 1) {
    const start = Math.round(at * step)
    const frames = Math.min(Math.round(duration * step), Math.floor((sound.length - 1) / speed))
    const fade = Math.min(rate * .038, frames / 3)
    for (let i = 0; i < frames; i++) {
      const position = i * speed, j = Math.floor(position)
      const value = sound[j] + (sound[j+1] - sound[j]) * (position - j)
      const level = value * volume * Math.min(1, (frames - i) / fade)
      const k = (start + i) % song.length
      left[k] += level * (1 - pan)
      right[k] += level * (1 + pan)
    }
  }

  harmony.forEach(([, ...chord], bar) => {
    const start = bar * 16, build = bar % 12 < 4
    for (const [offset, note, length] of phrases[bar]) {
      if (build && offset % 2) continue
      const at = start + offset
      const speed = pitch(note - 69)
      // Tease the hook an octave down, then open up to the full stack.
      play(brass, at, length, build ? .067 : .078, -.09, speed/2)
      if (!build) play(brass, at, length, .085, .09, speed)
      play(brass, at + 3, length, .027, .67, speed/2)
      play(brass, at + 6, length, .017, -.72, speed/2)
    }
    // The pad swells in the space between kicks. Alternate a sparse
    // rising arpeggio and wide chord stabs on the offbeat.
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < chord.length; j++) {
        if (bar >= 4) play(pad, start+4*i, 4, .018, (1-j)*.68, pitch(chord[j]-64))
        if (build && j !== i % 3) continue
        const note = chord[j] + (bar >= 16 && j === 0 ? 12 : 0)
        play(brass, start+4*i+2, 1.48, .037, (j-1)*.6, pitch(note-69))
      }
    }
  })
  // Short stereo reflections around the synths. Read backwards so
  // the echoes wrap cleanly without feeding back into themselves.
  for (const [channel, early, late] of [[left, 727, 2161], [right, 1093, 3389]]) {
    const tail = channel.slice(-late)
    for (let i = song.length - 1; i >= 0; i--) {
      channel[i] += .25 * (i < early ? tail[late - early + i] : channel[i - early])
      channel[i] += .17 * (i < late ? tail[i] : channel[i - late])
    }
  }
  harmony.forEach(([root], bar) => {
    const start = bar * 16, part = bar % 12
    const build = part < 4, drop = part === 4
    if (drop) play(hat, start, 5, .055, .12, .44)
    if (part === 3) play(lift, start, 16, .077)
    for (let i = 0; i < 4; i++) {
      const at = start + 4*i
      if (part === 3 && i >= 2) {
        // Double the roll, then leave a breath before the downbeat.
        const stride = i === 2 ? 1 : .5
        for (let j = 0; j < 3.5; j += stride)
          play(clap, at+j, 1, .064, 0, 1.1 + .1*j)
        continue
      }
      play(kick, at, 3, build ? .24 : .35)
      if (i % 2) {
        play(clap, at, 2.5, .12, -.22)
        play(clap, at+.12, 2.5, .096, .31, 1.08)
      }
      play(hat, at+2, 2, build ? .047 : .066, .22)
      if (!build) play(hat, at+3.06, .6, .024, -.37, 1.22)
      play(bass, at+2, 1.94, build ? .12 : .19, 0, pitch(root-33))
      if (!build && i % 2) play(bass, at+1, .98, .11, 0, pitch(root-21))
    }
  })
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
    // Leave headroom for the fuller second section, even with both
    // the music and master faders all the way up.
    fade.gain.setTargetAtTime(.75, ctx.currentTime, .63)
    source.start()
  }

  stop() {
    if (!this.source) return
    const t = this.ctx.currentTime
    this.fade.gain.setTargetAtTime(0, t, .06)
    this.source.stop(t + .45)
    this.source = this.fade = null
  }
}
