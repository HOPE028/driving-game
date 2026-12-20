// Shared by the game and the Worker. Never derive a ranking from a garage
// array index, a translated label, or an arbitrary client-provided key.
import { CARS } from './cars.js'
import { trackInfo } from './tracks.js'

export const switches = {
  rain: ['Weather', 'Clear', 'Rain'],
  tc: ['Traction control', 'Off', 'On'],
  abs: ['ABS', 'Off', 'On'],
  steeringAssist: ['Countersteer assist', 'Off', 'On'],
  manual: ['Transmission', 'Auto', 'Manual'],
  damageEnabled: ['Vehicle damage', 'Off', 'On'],
  drivingLine: ['Driving line', 'Off', 'On']
}
const keys = Object.keys(switches)

// Bump for incompatible physics, timing or track-limit changes.
export const rules = 1
export function boardKey(setup) {
  if (!setup || typeof setup !== 'object' || Array.isArray(setup) ||
      Object.keys(setup).length !== keys.length + 2 || !trackInfo(setup.track) ||
      !CARS.some(car => car.id === setup.car) ||
      keys.some(key => typeof setup[key] !== 'boolean')) return null
  return [rules, setup.track, setup.car, ...keys.map(key => +setup[key])].join('/')
}

export function garageSetup(track, car, prefs, phone) {
  return {
    track, car, rain: !!prefs.rain, tc: !!prefs.tc, abs: !!prefs.abs,
    steeringAssist: prefs.steeringAssist !== false, manual: !phone && prefs.transmission === 'manual',
    damageEnabled: prefs.damageEnabled !== false, drivingLine: !!prefs.drivingLine
  }
}

export function lapSetup(trial, drivingLine) {
  const c = trial.car
  return {
    track: trial.track.id, car: c.spec.id, rain: !!c.wetness, tc: !!c.tc, abs: !!c.abs,
    steeringAssist: !!c.steeringAssist, manual: !!c.manual,
    damageEnabled: trial.damageEnabled, drivingLine
  }
}
