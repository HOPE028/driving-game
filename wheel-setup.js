import { Calibration, defaults } from './wheel-profile.js'
import { wheelSteer, wrap } from './wheel-tilt.js'

const el = id => document.getElementById(id)
const instructions = {
  center: ['Hold steady', 'Hold the phone sideways like a wheel. Face the screen toward you and keep both hands level.'],
  left: ['Turn left', 'Lower your left hand. Turn the phone at least 30°, as far as feels comfortable.'],
  right: ['Turn right', 'Lower your right hand. Turn the phone at least 30°, as far as feels comfortable.'],
  pedals: ['Try the pedals', 'Tap Brake and Drift on the left, then Gas on the right. Your car stays parked.'],
  review: ['Fine-tune steering', 'Turn the phone to try it. A smaller full turn makes steering faster. Increase “Ignore up to” if the car wanders when you hold still.'],
}

function label(id, text) {
  const node = el(id)
  if (node.textContent !== text) node.textContent = text
}

export class WheelSetup {
  constructor(done, tick) {
    this.done = done
    this.tick = tick
    this.root = el('training')
    for (const button of this.root.querySelectorAll('[data-test-pedal]')) {
      button.onclick = () => {
        button.setAttribute('aria-pressed', 'true')
        tick()
        if (!this.root.querySelector('[aria-pressed=false]')) this.show('review')
      }
    }
    for (const name of ['lock', 'dead']) {
      const slider = el('t' + name)
      slider.oninput = () => {
        this.session.profile[name] = Number(slider.value)
        slider.nextElementSibling.textContent = slider.value + '°'
        this.preview()
      }
    }
    el('tSave').onclick = () => {
      this.session.profile.feel = el('tFeel').checked
      this.finish()
    }
    el('tAgain').onclick = () => this.open(null)
    el('tReset').onclick = () => {
      this.session.profile = { ...defaults }
      this.show('review')
    }
  }
  get active() { return !this.root.hidden }
  open(profile, edit = false) {
    this.root.hidden = false
    this.session = new Calibration(profile)
    this.rawAngle = this.session.profile.center
    this.show(edit ? 'review' : 'center')
  }
  show(name) {
    this.session.stage = name
    const [title, detail] = instructions[name]
    if (name === 'center') {
      el('tArrow').dataset.direction = ''
      el('tGauge').style.transform = ''
      label('tAngle', 'Level both hands')
    }
    label('tTitle', title)
    el('tDetail').textContent = detail
    el('tStep').textContent = this.session.quick && name === 'center' ? 'Quick center' : 'Wheel setup  /  0' + (Object.keys(instructions).indexOf(name) + 1) + ' of 05'
    el('tMeter').hidden = ['pedals', 'review'].includes(name)
    el('tPedals').hidden = name !== 'pedals'
    el('tSettings').hidden = name !== 'review'
    if (name === 'pedals') for (const b of el('tPedals').children) b.setAttribute('aria-pressed', 'false')
    if (name === 'review') {
      const p = this.session.profile
      for (const key of ['lock', 'dead']) {
        const slider = el('t' + key)
        slider.value = p[key]
        slider.oninput()
      }
      el('tFeel').checked = p.feel
      if (this.session.quick) label('tStep', 'Wheel settings')
    }
  }
  finish() {
    this.root.hidden = true
    this.done(this.session.profile)
  }
  preview() {
    const { center, lock, dead } = this.session.profile
    const turn = wrap(this.rawAngle - center)
    const input = Math.round(100 * wheelSteer(turn, lock, dead))
    el('tPreview').style.transform = 'rotate(' + -Math.round(turn) + 'deg)'
    label('tResponse', input ? Math.abs(input) + '% ' + (input > 0 ? 'left' : 'right') : 'Centered')
  }
  update(angle, lean, now) {
    const s = this.session, before = s.stage
    this.rawAngle = angle
    if (before === 'pedals') return
    if (before === 'review') return this.preview()
    s.step(angle, lean, now)
    if (s.stage !== before) {
      this.tick()
      if (s.stage === 'ready') return this.finish()
      this.show(s.stage)
      if (s.stage === 'pedals') return
    }
    const center = s.stage === 'center'
    const turn = wrap(angle - (center ? 0 : s.profile.center))
    const degrees = Math.round(Math.abs(turn))
    const [title, detail] = instructions[s.stage]
    const amount = s.stage === 'left' ? turn : -turn
    let direction = s.stage, message = degrees + '° / 30°', progress = amount / 30
    const returning = !center && s[s.stage] >= 30 && lean <= 20
    el('tTrack').classList.toggle('complete', returning)
    label('tTitle', returning ? 'Return to center' : title)
    if (lean > 20) {
      label('tDetail', 'Lift the phone until the screen faces you like a mirror.')
      direction = ''
      progress = 0
      message = 'Tilt the screen upright'
    } else if (center) {
      direction = Math.abs(turn) > 25 ? (turn > 0 ? 'right' : 'left') : ''
      label('tDetail', detail)
      progress = s.still.since === null ? 0 : (now - s.still.since) / 700
      message = direction ? 'Level both hands' : 'Finding center…'
    } else if (returning) {
      label('tDetail', 'Bring both hands back to the same height.')
      direction = turn > 0 ? 'right' : 'left'
      message = degrees + '° to center'
      progress = 1
    } else {
      label('tDetail', detail)
      if (amount < -5) message = 'Other way — turn ' + direction
    }
    el('tGauge').style.transform = 'rotate(' + -Math.round(turn) + 'deg)'
    if (el('tArrow').dataset.direction !== direction) el('tArrow').dataset.direction = direction
    el('tTrack').firstElementChild.style.transform = 'scaleX(' + Math.max(0, Math.min(1, progress)) + ')'
    label('tAngle', message)
  }
}
