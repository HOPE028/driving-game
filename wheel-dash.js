// The steering graphic is a separate layer so it can follow the sensor
// between telemetry redraws.
import { gearLabel, rounded, text, tireColor } from './carplay-draw.js'
import { cityCourse, tourCourse } from './tracks.js'

const face = '"Helvetica Neue",Arial,sans-serif'
export const lights = { green: '#22e06b', red: '#ff323d', blue: '#2e7dff', yellow: '#ffd000', white: '#f2f4f7', quiet: '#a3a9b3', cell: '#15171bd9' }

// Fifteen lights, at the same engine speeds as the cockpit's: blue, then
// yellow, then red. All red at the limiter.
export function revLights(car) {
  if (!car.spec) return []
  const revs = car.rpm / car.spec.redline
  return Array.from({ length: 15 }, (_, i) => car.limiterCut ? lights.red
    : revs < .68 + i * .021 ? '' : i < 5 ? lights.blue : i < 10 ? lights.yellow : lights.red)
}

export function clock(ms) {
  if (!Number.isFinite(ms)) return '–:––.––'
  const s = Math.max(0, ms) / 1000
  return Math.floor(s / 60) + ':' + (Math.floor(s * 100) % 6000 / 100).toFixed(2).padStart(5, '0')
}
export function gapText(ms) {
  if (!Number.isFinite(ms)) return '–'
  const tenths = Math.round(Math.abs(ms) / 10)
  return (tenths ? ms < 0 ? '−' : '+' : '') + (tenths / 100).toFixed(2)
}

function say(c, value, x, y, size, color, align = 'left', weight = 900) {
  c.font = weight + ' ' + size + 'px ' + face
  c.textAlign = align
  c.textBaseline = 'alphabetic'
  c.fillStyle = color
  c.fillText(value, x, y)
  return c.measureText(value).width
}
function field(c, x, y, w, h, name, value, color = lights.white) {
  say(c, name, x, y + h * .34, Math.min(h * .27, w * .18), lights.quiet, 'left', 700)
  let size = h * .56
  c.font = '700 ' + size + 'px ' + face
  size *= Math.min(1, w / Math.max(1, c.measureText(value).width))
  say(c, value, x, y + h * .88, size, color, 'left', 700)
}

export function drawDash(c, { w, h }, car) {
  c.clearRect(0, 0, w, h)
  if (!car.spec) {
    text(c, 'Waiting for your computer', w / 2, h / 2, Math.min(18, w * .05), lights.quiet, 700)
    return
  }
  const pad = Math.max(8, w * .03), run = car.run
  const gearWidth = w * .32, gearHeight = h * .55
  rounded(c, pad, pad, gearWidth, gearHeight, 6, lights.cell)
  const gear = Math.min(gearHeight, gearWidth * 1.25)
  say(c, gearLabel(car), pad + gearWidth / 2, pad + gearHeight * .5 + gear * .35, gear, lights.yellow, 'center')
  const x = pad * 2 + gearWidth, room = w - x - pad
  const speed = String(Math.round(Math.abs(car.speed) * 3.6))
  const size = Math.min(h * .31, room * (speed.length > 2 ? .43 : .52))
  const baseline = pad + size * .8
  const width = say(c, speed, x, baseline, size, lights.white)
  say(c, 'km/h', x + width + 4, baseline, size * .21, lights.quiet, 'left', 700)

  // Gas and brake as the car receives them, so the driver can trust them.
  const bars = baseline + h * .05, bar = Math.max(5, h * .028)
  for (const [i, amount, color] of [[0, car.throttle, lights.green], [1, car.brake, lights.red]]) {
    const y = bars + i * (bar + 4)
    c.fillStyle = '#26303a'
    c.fillRect(x, y, room, bar)
    c.fillStyle = color
    c.fillRect(x, y, room * Math.min(1, Math.max(0, amount || 0)), bar)
  }
  const first = bars + 2 * bar + h * .035, cell = h * .2
  const touring = run?.trip !== undefined
  if (touring) {
    const distance = run.trip < 1000 ? run.trip + ' m' : (run.trip / 1000).toFixed(2) + ' km'
    field(c, x, first, room, cell, 'Trip', distance, lights.yellow)
  } else if (run?.chain !== undefined) {
    field(c, x, first, room * .46, cell, 'Chain', run.chain + ' m', lights.yellow)
    field(c, x + room * .54, first, room * .46, cell, 'Best', run.best + ' m')
  } else if (run?.wait) field(c, x, first, room, cell, 'Take control in', String(run.wait), lights.yellow)
  else if (!run) field(c, x, first, room, cell, 'In the garage', 'Ready to drive')
  else {
    field(c, x, first, room * .52, cell, 'Lap time', clock(run.time))
    // Racing for place, or against your own best lap.
    if (run.place) field(c, x + room * .6, first, room * .4, cell, 'Position', run.place + (run.field ? ' of ' + run.field : ''), lights.yellow)
    else field(c, x + room * .6, first, room * .4, cell, 'Gap to best', gapText(run.gap),
      run.gap < 0 ? lights.green : run.gap > 0 ? '#ff7e86' : lights.white)
  }

  // One line for the race, one for the car.
  const rows = first + cell + h * .025, row = (h - rows - pad) / 2
  const city = tourCourse(car.trackId) ?? cityCourse
  const cells = touring ? [[city.layout, city.name]] : run?.chain !== undefined
    ? [['Donuts', run.donuts]]
    : run ? [['Lap', run.lap], ['Best', clock(run.best)]]
    : []
  const state = [['Front tires', Math.round(car.frontTemp) + '°', tireColor(car.frontTemp)],
    ['Rear tires', Math.round(car.rearTemp) + '°', tireColor(car.rearTemp)],
    ['Damage', Math.round(100 * (car.damage || 0)) + '%', car.damage > .3 ? lights.red : lights.white]]
  for (const [i, line] of [cells, state].entries()) {
    const span = (w - 2 * pad) / 3
    line.forEach(([name, value, color], j) =>
      field(c, pad + j * span, rows + i * row, span - 8, row * .96, name, String(value), color))
  }
}
