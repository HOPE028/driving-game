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
  shift: () => knock('rigid'),
  kerb: () => knock('heavy'),
  stone: strength => knock(by(strength, 'medium', 'rigid')),
  grass: () => knock('soft'),
  limiter: () => knock('rigid'),
  brake: strength => knock(by(strength, 'light', 'medium', 'heavy')),
  slide: strength => knock(by(strength, 'light', 'medium')),
  corner: strength => knock(by(strength, 'light', 'medium', 'heavy')),
  engine: () => knock('light'),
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
