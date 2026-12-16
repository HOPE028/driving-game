import { lapTimeMs } from './session.js'

const el = id => document.getElementById(id)
const strip = el('sectorStrip'), progress = el('sectorProgress').firstElementChild
const line = el('paceLine'), delta = el('paceDelta')

export function paceHud(trial, enabled, label) {
  const { pace, distance, elapsed } = trial
  const hide = !enabled || !pace || trial.invalid || trial.wrong
  if (strip.hidden !== hide) strip.hidden = hide
  if (hide) {
    if (!line.hidden) line.hidden = true
    return
  }
  label('sector', 'S' + (pace.current.length + 1))
  progress.style.transform = 'scaleX(' + Math.min(1, Math.max(0, distance / trial.track.length)) + ')'

  // Use the lap clock so pausing doesn't eat into the time to read a split.
  const split = pace.split && elapsed < pace.split.until ? pace.split : null
  const gap = split ? split.delta : pace.gap(distance, elapsed)
  const empty = !split && gap === null
  if (line.hidden !== empty) line.hidden = empty
  if (empty) return
  label('paceTitle', split ? 'S' + split.sector : 'VS BEST')
  label('sectorTime', split ? lapTimeMs(split.ms) : '')
  const units = Math.round(Math.abs(gap) * 100)
  const sign = !units ? '' : gap < 0 ? '−' : '+'
  label('paceDelta', gap === null ? '' : sign + (units / 100).toFixed(2))
  const state = !units ? '' : gap < 0 ? 'ahead' : 'behind'
  if (delta.className !== state) delta.className = state
}

export function showRunTimes(trial, condition) {
  const panel = el('runTimes'), pace = trial?.pace
  const weather = trial?.car.wetness ? 'wet' : 'dry'
  panel.hidden = !pace || !(pace.history.length || pace.current.length) ||
    (condition !== 'all' && condition !== weather)
  if (panel.hidden) return

  el('runTitle').textContent = 'This run · ' + (weather === 'wet' ? 'Rain' : 'Clear')
  const body = panel.querySelector('tbody')
  body.replaceChildren()
  function addRow(name, sectors, current = false) {
    const row = body.insertRow()
    const heading = document.createElement('th')
    heading.scope = 'row'
    heading.textContent = name
    row.append(heading)
    if (!sectors) {
      const cell = row.insertCell()
      cell.colSpan = 4
      cell.textContent = 'Invalid lap'
      return
    }
    for (let i = 0; i < 3; i++) {
      const cell = row.insertCell()
      cell.textContent = i < sectors.length ? lapTimeMs(sectors[i]) : '—'
      if (!current && sectors[i] === pace.optimal[i]) cell.className = 'fastest'
    }
    row.insertCell().textContent = current ? '—' : lapTimeMs(sectors.reduce((a,b) => a+b))
    return row
  }
  if (pace.current.length || trial.invalid) addRow('Now', trial.invalid ? null : pace.current, true)
  for (const {lap, sectors} of pace.history) addRow(lap, sectors)
  el('optimalHint').hidden = !pace.optimal.length
  if (pace.optimal.length) addRow('Optimal', pace.optimal).className = 'optimal'
}
