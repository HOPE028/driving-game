// Collisions and cornering load, felt through the phone. Android can
// vibrate from a web page. iPhones cannot, so they use their speaker.
const clamp = x => Math.min(1, Math.max(0, x))

// Closing speed in m/s to milliseconds of vibration. A brush is a tick, a
// crash is a long jolt with an aftershock.
export function hitPattern(speed) {
  const jolt = Math.round(22 + 190 * clamp(speed / 14))
  return speed > 5 ? [jolt, 35, Math.round(jolt * .45)] : [jolt]
}
// A road car stirs the wheel gently near its limit of about 1 g. The F1 car
// pulls four times that.
export const loadLevel = g => Math.pow(clamp((g - .6) / 3.4), .6)
const beat = 100

export class Feel {
  constructor(device = globalThis.navigator) {
    this.device = device
    this.vibrates = typeof device?.vibrate === 'function'
    this.enabled = true
    this.busy = this.next = 0
  }
  // Sound needs a tap before it may start.
  unlock() {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext
    if (this.vibrates || !Context) return
    this.ctx ??= new Context()
    this.ctx.resume()
    if (this.rumble) return
    const { ctx } = this, tone = ctx.createOscillator()
    tone.type = 'triangle'
    tone.frequency.value = 82
    this.rumble = ctx.createGain()
    this.rumble.gain.value = 0
    tone.connect(this.rumble).connect(ctx.destination)
    tone.start()
  }
  // The driver is watching the computer, so every press answers by touch.
  // Two beats for the brake tell it from the gas. iPhones click instead.
  tick(name) {
    if (!this.enabled) return
    if (this.vibrates) this.device.vibrate(name === 'b' ? [14, 45, 14] : name === 'g' || name === 'h' ? 14 : 24)
    else if (this.ctx) for (const wait of name === 'b' ? [0, .07] : [0]) {
      const { ctx } = this, at = ctx.currentTime + wait, tone = ctx.createOscillator(), gain = ctx.createGain()
      tone.frequency.value = name === 'g' ? 520 : name === 'b' ? 300 : 800
      gain.gain.setValueAtTime(.12, at)
      gain.gain.exponentialRampToValueAtTime(.001, at + .03)
      tone.connect(gain).connect(ctx.destination)
      tone.start(at)
      tone.stop(at + .04)
    }
  }
  hit(speed, now) {
    if (!this.enabled) return
    const pattern = hitPattern(speed)
    this.busy = now + pattern.reduce((a, b) => a + b, 20)
    if (this.vibrates) this.device.vibrate(pattern)
    else if (this.ctx) {
      const { ctx } = this, at = ctx.currentTime, level = .25 + .75 * clamp(speed / 14)
      const tone = ctx.createOscillator(), gain = ctx.createGain()
      tone.frequency.setValueAtTime(190, at)
      tone.frequency.exponentialRampToValueAtTime(55, at + .16)
      gain.gain.setValueAtTime(level, at)
      gain.gain.exponentialRampToValueAtTime(.001, at + .12 + .25 * level)
      tone.connect(gain).connect(ctx.destination)
      tone.start(at)
      tone.stop(at + .5)
    }
  }
  // Web vibration has no strength setting, so a heavier load fills more of
  // each tenth of a second.
  load(g, now) {
    const level = this.enabled ? loadLevel(g) : 0
    if (this.rumble) this.rumble.gain.setTargetAtTime(level * .22, this.ctx.currentTime, .05)
    if (!this.vibrates || !level || now < this.busy || now < this.next) return
    this.next = now + beat
    this.device.vibrate(Math.round(8 + 47 * level))
  }
  stop() {
    if (this.vibrates) this.device.vibrate(0)
    if (this.rumble) this.rumble.gain.value = 0
  }
}
