// The phone owns sensor calibration and physical pedal practice. The
// computer renders the guide and sends the driver's final choices back.
import { lessons, showLesson } from './wheel-face.js'
import { Calibration } from './wheel-profile.js'
import { validTuning } from './wheel-protocol.js'
import { wrap } from './wheel-tilt.js'

const el = id => document.getElementById(id)
const prompts = {
  center: 'Hold the phone sideways',
  left: 'Turn left',
  right: 'Turn right',
  pedals: 'Try each pedal',
  review: 'Try steering',
}

export class WheelSetup {
  constructor(done, tick, publish) {
    this.done = done
    this.tick = tick
    this.publish = publish
    this.root = el('training')
    this.face = el('jolt')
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
    this.face.classList.add('teaching')
    this.lastStage = null
    this.sync(performance.now(), true)
  }
  command(packet) {
    if (!this.active || this.session.stage !== 'review') return
    if (packet.action === 'again') return this.open(null)
    if (packet.action === 'save' && validTuning(packet) && typeof packet.feel === 'boolean') {
      const { lock, dead, feel } = packet
      Object.assign(this.session.profile, { lock, dead, feel })
      this.finish()
    }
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
    const returning = (stage === 'left' || stage === 'right') && s[stage] >= 30
    const progress = stage === 'center' ? (s.still.since === null ? 0 : (now - s.still.since) / 700)
      : returning ? 1 : (stage === 'left' ? this.turn : -this.turn) / 30
    if (change || force) showLesson(this.face, stage === 'pedals' ? this.pedals : null)
    if (stage !== 'pedals') {
      const title = returning ? 'Return to center' : prompts[stage]
      if (el('tTitle').textContent !== title || change) {
        el('tStep').textContent = 'Wheel setup'
        el('tTitle').textContent = title
        el('tDetail').textContent = stage === 'review' ? 'Adjust and save on your computer.' : 'Follow the guide on your computer.'
      }
    }
    this.lastStage = stage
    // Repeat the ordered snapshot for reconnects and link upgrades. The
    // intervening previews can be discarded when a newer reading arrives.
    const reliable = force || change || now >= this.repeat
    if (reliable) this.repeat = now + 1000
    this.publish({
      stage, returning, pedals: this.pedals, pitch: Math.round(this.pitch), turn: Math.round(this.turn),
      progress: Math.round(100 * Math.max(0, Math.min(1, progress))),
      lock: profile.lock, dead: profile.dead, feel: profile.feel,
    }, reliable)
  }
}
