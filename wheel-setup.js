// Both screens preview the same draft. Only Save applies it to the car.
import { lessons, showLesson } from './wheel-face.js'
import { Calibration, defaults } from './wheel-profile.js'
import { validTuning } from './wheel-protocol.js'
import { lockRange, practiceAngle, practiceTurns, steeringPreview, upright, uprightLimit, wrap } from './wheel-tilt.js'

const el = id => document.getElementById(id)
export class WheelSetup {
  constructor(done, tick, publish) {
    this.done = done
    this.tick = tick
    this.publish = publish
    this.root = el('training')
    this.face = el('jolt')
    this.root.append(el('tuningPanel').content)
    for (const field of ['lock', 'dead']) {
      const step = field === 'lock' ? lockRange.step : 1
      el(field + 'Down').onclick = () => this.adjust({ [field]: this.session.profile[field] - step })
      el(field + 'Up').onclick = () => this.adjust({ [field]: this.session.profile[field] + step })
    }
    el('phoneFeel').onclick = () => this.adjust({ feel: !this.session.profile.feel })
    el('phoneReset').onclick = () => this.adjust(defaults)
    el('phoneAgain').onclick = () => this.open(null)
    el('phoneSave').onclick = () => this.finish()
    el('showCar').onclick = () => {
      this.showCar = !this.showCar
      this.sync(performance.now(), true)
    }
  }
  practice(key) {
    if (this.session.stage !== 'pedals') return
    const index = lessons.findIndex((_, i) => !(this.pedals & (1 << i)))
    if (key !== lessons[index][0]) return
    this.pedals |= 1 << index
    this.tick()
    if (this.pedals === 7) this.session.stage = 'review'
    this.sync(performance.now(), true)
  }
  get active() { return !this.root.hidden }
  open(profile, edit = false) {
    this.root.hidden = false
    this.session = new Calibration(profile)
    if (edit) this.session.stage = 'review'
    this.turn = this.pitch = this.pedals = 0
    this.showCar = false
    this.face.classList.add('teaching')
    this.lastStage = null
    this.sync(performance.now(), true)
  }
  adjust(changes) {
    const { profile } = this.session
    const { lock, dead, feel } = { ...profile, ...changes }
    if (!validTuning({ lock, dead }) || typeof feel !== 'boolean') return
    Object.assign(profile, { lock, dead, feel })
    this.sync(performance.now(), true)
  }
  prompt(stage, turnIndex) {
    let title, hint, step
    if (stage === 'center') {
      step = 'Hold the phone sideways'
      if (!upright(this.pitch)) {
        title = this.pitch > 0 ? 'Tilt the top toward you' : 'Tilt the top away from you'
        hint = 'Within ' + uprightLimit + '° of upright is enough.'
      } else if (Math.abs(this.turn) > 25) {
        title = 'Level both hands'
        hint = 'Keep the screen facing you.'
      } else {
        title = 'Hold the wheel steady'
        hint = 'Finding center…'
      }
    } else {
      step = 'Turn ' + (turnIndex + 1) + ' of ' + practiceTurns.length
      title = stage === 'left' ? '← Turn left' : 'Turn right →'
      hint = 'Lower your ' + stage + ' hand. Follow each arrow without stopping in the middle.'
    }
    if (el('tTitle').textContent === title && el('tStep').textContent === step) return
    el('tStep').textContent = step
    el('tTitle').textContent = title
    el('tDetail').textContent = hint
  }
  renderSettings({ lock, dead, feel }) {
    for (const [field, value, min, max] of [
      ['lock', lock, lockRange.min, lockRange.max], ['dead', dead, 1, 5],
    ]) {
      el(field + 'Value').value = value + '°'
      el(field + 'Down').disabled = value <= min
      el(field + 'Up').disabled = value >= max
    }
    el('showCar').setAttribute('aria-pressed', String(this.showCar))
    el('showCar').textContent = this.showCar ? 'Hide car' : 'Show car'
    el('phoneFeel').setAttribute('aria-pressed', String(feel))
    el('phoneFeel').firstElementChild.textContent = feel ? 'On' : 'Off'
  }
  close() {
    this.face.classList.remove('teaching')
    this.root.hidden = true
  }
  finish() {
    this.close()
    this.done(this.session.profile)
  }
  update(angle, pitch, now) {
    const s = this.session, before = s.stage
    if (before !== 'pedals' && before !== 'review') s.step(angle, Math.abs(pitch), now)
    if (s.stage !== before) {
      this.tick()
      if (s.stage === 'ready') return this.finish()
    }
    this.turn = wrap(angle - (s.stage === 'center' ? 0 : s.profile.center))
    this.pitch = pitch
  }
  sync(now, force = false) {
    const s = this.session, { stage, profile } = s
    const change = this.lastStage !== stage
    if (!force && !change && now < this.next) return
    this.next = now + 32
    const progress = stage === 'center' ? (s.still.since === null ? 0 : (now - s.still.since) / 700)
      : (stage === 'left' ? this.turn : stage === 'right' ? -this.turn : 0) / practiceAngle
    if (change || force) {
      showLesson(this.face, stage === 'pedals' ? this.pedals : null)
      this.root.classList.toggle('review', stage === 'review')
      if (stage === 'review') this.renderSettings(profile)
    }
    if (stage !== 'review' && stage !== 'pedals') this.prompt(stage, s.turnIndex)
    if (stage === 'review') {
      const text = steeringPreview(this.turn, profile.lock, profile.dead)
      if (el('steerPreview').textContent !== text) el('steerPreview').textContent = text
    }
    this.lastStage = stage
    // Repeat the ordered snapshot for reconnects and link upgrades. The
    // intervening previews can be discarded when a newer reading arrives.
    const reliable = force || change || now >= this.repeat
    if (reliable) this.repeat = now + 1000
    this.publish({
      stage, showCar: this.showCar, turnIndex: s.turnIndex, pedals: this.pedals, pitch: Math.round(this.pitch), turn: Math.round(this.turn),
      progress: Math.round(100 * Math.max(0, Math.min(1, progress))),
      lock: profile.lock, dead: profile.dead, feel: profile.feel,
    }, reliable)
  }
}
