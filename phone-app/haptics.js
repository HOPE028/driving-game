// What each moment on the wheel feels like on an iPhone. The wheel page picks
// the moment and how strong it is, from 0 to 1, and this picks the knocks. It
// has no native parts, so the game's Node tests can check it.

// 'buzz' is the vibration for calls. It is the strongest an iPhone has, and
// iOS fixes its length at about 0.4 s. The others are single knocks.
const buzz = 430, gap = 80

const by = (strength, ...knocks) => knocks[Math.min(knocks.length - 1, Math.floor(strength * knocks.length))]
const knock = effect => [[0, effect]]

const feels = {
  hit(strength) {
    if (strength < .2) return [[0, 'heavy'], [90, 'heavy']]
    const more = 1 + Math.round(5 * strength)
    return [[0, 'buzz'], ...Array.from({ length: more }, (_, i) => [buzz + i * gap, 'heavy'])]
  },
  kerb: () => knock('heavy'),
  stone: strength => knock(by(strength, 'medium', 'rigid')),
  grass: () => knock('soft'),
  brake: strength => knock(by(strength, 'light', 'medium', 'heavy')),
  // The lightest of all, so everything else stands out from it.
  speed: strength => knock(by(strength, 'soft', 'light', 'light', 'medium')),
  press: () => knock('medium'),
  // Two beats tell the brake from the gas without looking.
  brakePress: () => [[0, 'medium'], [90, 'medium']],
  stop: () => [],
}

// Messages come from a web page, so take nothing on trust.
export function read(text) {
  let message
  try { message = JSON.parse(text) } catch { return null }
  if (message?.type !== 'feel' || typeof message.name !== 'string' || !Object.hasOwn(feels, message.name)) return null
  const { name, strength } = message
  if (typeof strength !== 'number' || !(strength >= 0 && strength <= 1)) return null
  return { name, effects: feels[name](strength) }
}

// A brake tap may have a second knock pending. Let it finish unless an
// impact, a new preview or leaving the wheel cancels the queued effects.
export class Effects {
  constructor(play, clock = globalThis) {
    this.play = play
    this.clock = clock
    this.pending = new Set()
  }
  stop() {
    for (const timer of this.pending) this.clock.clearTimeout(timer)
    this.pending.clear()
  }
  perform(message) {
    if (!message) return
    if (message.name === 'hit' || message.name === 'stop') this.stop()
    for (const [delay, effect] of message.effects) {
      if (!delay) this.play(effect)
      else {
        const timer = this.clock.setTimeout(() => {
          this.pending.delete(timer)
          this.play(effect)
        }, delay)
        this.pending.add(timer)
      }
    }
  }
}
