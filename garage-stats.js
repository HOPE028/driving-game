import { CARS } from './cars.js'

// Compare numeric game values, including the targets behind “900+” and “350+”.
// Dry tire limits describe grip before aero, load transfer and driver inputs.
export function garageStats(spec, fleet = CARS) {
  function stat(key, value) {
    const best = Math.max(...fleet.map(car => car[key]))
    const percent = spec[key] / best * 100
    return { value: value ?? Math.round(percent), percent }
  }
  return {
    power: stat('horsepower', spec.horsepower),
    torque: stat('torqueNm', spec.torqueLabel ?? spec.torqueNm),
    top: stat('topSpeedKph', spec.topSpeedLabel ?? spec.topSpeedKph),
    handling: stat('tireMu'),
    braking: stat('brakeMu'),
  }
}
