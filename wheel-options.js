// Only these settings may cross from the phone into a paused local drive.
// Each row supplies both the phone UI and the validator for received edits.
import { lockRange } from './wheel-tilt.js'
import { currentPreset, guidanceKeys, presetChoices } from './settings-presets.js'

const volume = { min: 0, max: 100, step: 5, unit: '%' }
export const groups = {
  Presets: [
    ['graphicsPreset', 'Graphics', presetChoices('graphicsPreset')],
    ['assistPreset', 'Driving assistance', presetChoices('assistPreset')],
  ],
  Display: [
    ['graphics', 'Graphics', { adaptive: 'Standard', performance: 'Performance', max: 'Max Max Max' }],
    ['automaticPerformance', 'Automatic performance'],
    ['rivalDetail', 'Rival car detail', { performance: 'Performance', balanced: 'Balanced', quality: 'Quality' }],
    ['motionBlur', 'Motion blur', { off: 'Off', natural: 'Natural', strong: 'Strong' }, 'Reduced motion turns it off. Performance graphics keep a lighter effect in Gotham only.'],
    ['camera', 'Camera', { chase: 'Chase', cockpit: 'Cockpit', hood: 'Hood', high: 'High chase' }],
    ['cameraFeel', 'Camera feel', { simulation: 'Simulation', fun: 'Fun' }],
    ['frameRate', 'Show frame rate'],
    ['energySaverTips', 'Chrome Energy Saver tips', null, 'Warn on the main screen about a possible 30 FPS limit.'],
    ['carplayEnabled', 'In-car apps and music'],
    ['diagnostics', 'Performance diagnostics'],
  ],
  Assists: [
    ['abs', 'Anti-lock brakes'],
    ['tc', 'Traction control'],
    ['steeringAssist', 'Countersteer assist'],
    ['drivingLine', 'Suggested driving line'],
    ['ghost', 'Personal best ghost', null, 'Show your best lap in time trials.'],
    ['showPace', 'Sector times and live gap', null, 'Compare your pace in time trials.'],
    ['practiceHints', 'Practice braking cues'],
    ['damageEnabled', 'Vehicle damage', null, 'Turning off repairs the car.'],
    ['crashSimulator', 'Crash simulator', null, 'Impacts damage individual parts. Use Pause to repair nearby.'],
  ],
  Controls: [
    ['lock', 'Full turn', { ...lockRange, unit: '°' }, 'Lower for quicker steering.'],
    ['dead', 'Ignore up to', { min: 1, max: 5, step: 1, unit: '°' }, 'Raise for a steadier center.'],
    ['phoneFeel', 'Phone feedback'],
  ],
  Audio: [
    ['audio', 'Sound mixer'],
    ['dramaticMode', 'Dramatic Mode', null, 'Play the score when the Batmobile jet fires. Adjust with Car stereo.'],
    ['master', 'Master', volume],
    ['engine', 'Engine', volume],
    ['tires', 'Tires & road', volume],
    ['weather', 'Rain & wind', volume],
    ['impacts', 'Impacts & scrapes', volume],
    ['stereo', 'Car stereo', volume],
    ['music', 'Lobby music', volume],
  ],
}

const options = new Map(Object.values(groups).flat().map(([name, , spec]) => [name, spec]))
export const isVolume = name => options.get(name) === volume

export function validSetting(change) {
  if (!Array.isArray(change) || change.length !== 3) return false
  const [pause, name, value] = change
  if (!Number.isSafeInteger(pause) || pause < 1 || !options.has(name)) return false
  const spec = options.get(name)
  if (!spec) return typeof value === 'boolean'
  if (spec.unit) return Number.isInteger(value) && value >= spec.min && value <= spec.max &&
    (spec === volume || (value - spec.min) % spec.step === 0)
  return typeof value === 'string' && Object.hasOwn(spec, value)
}

export function drivingSettings(pause, prefs, phone, game) {
  const values = {}
  for (const name of options.keys()) {
    if (name === 'lock' || name === 'dead') values[name] = phone[name]
    else if (name === 'phoneFeel') values[name] = prefs.phoneFeel && phone.feel !== false
    else values[name] = isVolume(name) ? prefs.volumes[name] : prefs[name]
  }
  // Send the active race rule without overwriting the solo preference.
  const locked = []
  const touring = !!game?.trial?.touring
  if (touring) locked.push(...guidanceKeys)
  if (game?.trial?.practice) values.drivingLine = prefs.practiceLine
  for (const [name] of groups.Presets) values[name] = currentPreset(name, values, { phone: true, touring })
  if (game?.duel) {
    values.crashSimulator = !!game.raceCrash
    locked.push('crashSimulator')
    if (game.multiplayer || game.raceCrash) {
      values.damageEnabled = true
      locked.push('damageEnabled')
    }
  }
  return { pause, values, locked, touring, arrows: phone.arrows === true }
}
