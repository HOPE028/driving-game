// The phone owns the draft. Only forward deliberate edits from the computer.
import { buildFace, showLesson } from './wheel-face.js'
import { defaultDead, lockRange, practiceAngle, practiceTurns, steeringPreview, upright, uprightLimit } from './wheel-tilt.js'

const el = id => document.getElementById(id)
const stages = ['center', ...practiceTurns, 'pedals', 'review']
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
    const adjust = () => phone.send({
      type: 'setup', action: 'adjust', lock: el('tlock').valueAsNumber,
      dead: el('tdead').valueAsNumber, feel: el('tFeel').checked,
    })
    el('tlock').onchange = el('tdead').onchange = el('tFeel').onchange = adjust
    el('tReset').onclick = () => {
      this.settings(lockRange.initial, defaultDead, true)
      adjust()
    }
    el('tAgain').onclick = () => phone.send({ type: 'setup', action: 'again' })
    el('tSave').onclick = () => phone.send({ type: 'setup', action: 'save' })
  }
  settings(lock, dead, feel) {
    el('tlock').value = lock
    el('tdead').value = dead
    el('tFeel').checked = feel
    this.preview()
  }
  preview() {
    const input = steeringPreview(this.last.turn, el('tlock').valueAsNumber, el('tdead').valueAsNumber)
    for (const id of ['tlock', 'tdead']) {
      const slider = el(id)
      const text = slider.value + '°'
      if (slider.nextElementSibling.textContent !== text) slider.nextElementSibling.textContent = text
    }
    label('guideValue', input)
  }
  update(g) {
    if (this.last === g) return
    const previous = this.last
    this.last = g
    if (!g) return
    const { stage, turn, pitch, turnIndex } = g
    const center = stage === 'center', review = stage === 'review'
    if (stage !== previous?.stage || turnIndex !== previous?.turnIndex) {
      el('guideBody').hidden = stage === 'pedals'
      el('practice').hidden = stage !== 'pedals'
      el('guideSettings').hidden = !review
      el('guideProgress').hidden = review
      const index = stage === 'left' || stage === 'right' ? turnIndex + 1 : stages.indexOf(stage)
      label('guideStep', 'Wheel setup  /  ' + (index + 1) + ' of ' + stages.length)
    }
    if (review && (previous?.stage !== stage || previous.lock !== g.lock || previous.dead !== g.dead || previous.feel !== g.feel)) {
      this.settings(g.lock, g.dead, g.feel)
    }
    if (stage === 'pedals') {
      if (previous?.stage !== stage || previous.pedals !== g.pedals) showLesson(this.face, g.pedals)
      return
    }
    const tilted = center && !upright(pitch)
    el('guideTilt').hidden = !tilted
    el('guideWheel').hidden = tilted
    el('guideWheel').style.transform = 'rotate(' + -turn + 'deg)'
    let direction = ''
    if (tilted) {
      // Side view, with the driver on the left and the computer on the right.
      el('guideTilt').style.setProperty('--pitch', pitch + 'deg')
      label('guideTitle', pitch > 0 ? 'Tilt the top toward you' : 'Tilt the top away from you')
      label('guideHint', 'Hold the phone sideways. Within ' + uprightLimit + '° of upright is enough.')
      label('guideValue', Math.abs(pitch) + '° from upright')
    } else if (review) {
      label('guideTitle', 'Fine-tune steering')
      label('guideHint', 'Use the buttons on your phone, then tap Save settings. Lower Full turn for quicker steering or raise Ignore up to for a steadier center.')
      this.preview()
    } else if (center) {
      if (Math.abs(turn) > 25) direction = turn > 0 ? 'right' : 'left'
      label('guideTitle', direction ? 'Level both hands' : 'Hold the wheel steady')
      label('guideHint', 'Hold your phone sideways with the screen upright, facing you. Keep both hands at the same height.')
      label('guideValue', direction ? Math.abs(turn) + '° from level' : 'Finding center…')
    } else {
      direction = stage
      const toward = stage === 'right' ? -turn : turn
      label('guideTitle', 'Turn ' + stage)
      label('guideHint', 'Lower your ' + stage + ' hand. Follow each arrow without stopping in the middle.')
      label('guideValue', 'Turn ' + (turnIndex + 1) + ' of ' + practiceTurns.length + '  ·  ' +
        Math.max(0, toward) + '° / ' + practiceAngle + '°')
    }
    el('guideArrow').dataset.direction = direction
    el('guideProgress').firstElementChild.style.transform = 'scaleX(' + (tilted ? 0 : g.progress / 100) + ')'
  }
}
