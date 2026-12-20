import { Calibration, defaults } from './wheel-profile.js'

const el = id => document.getElementById(id)
const instructions = {
  center: ['Hold steady', 'Hold the phone sideways, screen upright like a wheel. Keep the top edge level.'],
  left: ['Turn left', 'Turn at least 30° to a comfortable limit, then return to center.'],
  right: ['Turn right', 'Find your comfortable right turn, then return to center.'],
  pedals: ['Try the pedals', 'Tap each control. These are practice inputs only.'],
  review: ['Wheel settings', 'Full lock sets the angle for maximum steering. The dead zone ignores small movements.'],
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
    this.show(edit ? 'review' : 'center')
  }
  show(name) {
    this.session.stage = name
    const [title, detail] = instructions[name]
    el('tTitle').textContent = title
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
      el('tCenter').textContent = 'Neutral ' + p.center.toFixed(1) + '°'
    }
  }
  finish() {
    this.root.hidden = true
    this.done(this.session.profile)
  }
  update(angle, lean, now) {
    const s = this.session, before = s.stage
    if (el('tMeter').hidden) return
    s.step(angle, lean, now)
    if (s.stage !== before) {
      this.tick()
      if (s.stage === 'ready') return this.finish()
      this.show(s.stage)
    }
    const turn = angle - (s.stage === 'center' ? 0 : s.profile.center)
    el('tGauge').style.transform = 'rotate(' + -turn + 'deg)'
    const peak = s[s.stage]
    const text = lean > 20 ? 'Lift the screen upright · ' + Math.round(lean) + '° off vertical'
      : peak >= 30 ? 'Return to center · ' + Math.round(peak) + '° reached'
      : Math.round(turn) + '°  /  ' + (s.stage === 'center' ? 'Level the wheel' : '30° minimum')
    if (el('tAngle').textContent !== text) el('tAngle').textContent = text
  }
}
