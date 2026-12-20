// Main-screen calibration. Keep edits local until Save, so delayed sensor
// previews cannot move a slider while the driver is adjusting it.
import { buildFace, showLesson } from './wheel-face.js'
import { defaultDead, lockRange, wheelSteer } from './wheel-tilt.js'

const el = id => document.getElementById(id)
const stages = ['center', 'left', 'right', 'pedals', 'review']
function label(id, text) {
  const node = el(id)
  if (node.textContent !== text) node.textContent = text
}

export class WheelGuide {
  constructor(phone) {
    this.phone = phone
    this.face = el('jolt')
    buildFace(this.face)
    el('training').hidden = false
    el('tlock').oninput = el('tdead').oninput = () => this.preview()
    el('tReset').onclick = () => this.settings(lockRange.initial, defaultDead, true)
    el('tAgain').onclick = () => phone.send({ type: 'setup', action: 'again' })
    el('tSave').onclick = () => phone.send({
      type: 'setup', action: 'save', lock: el('tlock').valueAsNumber,
      dead: el('tdead').valueAsNumber, feel: el('tFeel').checked,
    })
  }
  settings(lock, dead, feel) {
    el('tlock').value = lock
    el('tdead').value = dead
    el('tFeel').checked = feel
    this.preview()
  }
  preview() {
    const input = Math.round(100 * wheelSteer(this.last.turn, el('tlock').valueAsNumber, el('tdead').valueAsNumber))
    for (const id of ['tlock', 'tdead']) {
      const slider = el(id)
      const text = slider.value + '°'
      if (slider.nextElementSibling.textContent !== text) slider.nextElementSibling.textContent = text
    }
    label('guideValue', input ? Math.abs(input) + '% ' + (input > 0 ? 'left' : 'right') : 'Centered')
  }
  update(g) {
    if (this.last === g) return
    const previous = this.last
    this.last = g
    if (!g) return
    const { stage, turn, pitch, returning } = g
    const center = stage === 'center', review = stage === 'review'
    if (stage !== previous?.stage) {
      el('guideBody').hidden = stage === 'pedals'
      el('practice').hidden = stage !== 'pedals'
      el('guideSettings').hidden = !review
      el('guideProgress').hidden = review
      label('guideStep', 'Wheel setup  /  ' + (stages.indexOf(stage) + 1) + ' of 5')
      if (review) this.settings(g.lock, g.dead, g.feel)
    }
    if (stage === 'pedals') {
      if (previous?.stage !== stage || previous.pedals !== g.pedals) showLesson(this.face, g.pedals)
      return
    }
    const tilted = !review && Math.abs(pitch) > 20
    el('guideTilt').hidden = !tilted
    el('guideWheel').hidden = tilted
    el('guideWheel').style.transform = 'rotate(' + -turn + 'deg)'
    let direction = ''
    if (tilted) {
      // Side view, with the driver on the left and the computer on the right.
      el('guideTilt').style.setProperty('--pitch', pitch + 'deg')
      label('guideTitle', pitch > 0 ? 'Tilt the top toward you' : 'Tilt the top away from you')
      label('guideHint', 'Hold the phone sideways. Line up the solid phone with the vertical guide.')
      label('guideValue', Math.abs(pitch) + '° from upright')
    } else if (review) {
      label('guideTitle', 'Fine-tune steering')
      label('guideHint', 'Turn the phone to try it. Lower Full turn for quicker steering. Raise Ignore up to for a steadier center.')
      this.preview()
    } else if (center) {
      if (Math.abs(turn) > 25) direction = turn > 0 ? 'right' : 'left'
      label('guideTitle', direction ? 'Level both hands' : 'Hold the wheel steady')
      label('guideHint', 'Hold your phone sideways with the screen upright, facing you. Keep both hands at the same height.')
      label('guideValue', direction ? Math.abs(turn) + '° from level' : 'Finding center…')
    } else if (returning) {
      direction = turn > 0 ? 'right' : 'left'
      label('guideTitle', 'Return to center')
      label('guideHint', 'Bring both hands back to the same height.')
      label('guideValue', Math.abs(turn) + '° to center')
    } else {
      direction = stage
      label('guideTitle', 'Turn ' + stage)
      label('guideHint', 'Lower your ' + stage + ' hand. Turn the phone until the bar fills.')
      const wrong = stage === 'left' ? turn < -5 : turn > 5
      label('guideValue', wrong ? 'Other way — turn ' + stage : Math.abs(turn) + '° / 30°')
    }
    el('guideArrow').dataset.direction = direction
    el('guideProgress').firstElementChild.style.transform = 'scaleX(' + (tilted ? 0 : g.progress / 100) + ')'
  }
}
