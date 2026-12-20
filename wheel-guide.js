// Coach on the computer. Fine-tuning controls and Save stay on the phone.
import { buildFace, showLesson } from './wheel-face.js'
import { lockRange, practiceAngle, practiceTurns, upright, uprightLimit, wheelSteer } from './wheel-tilt.js'

const el = id => document.getElementById(id)
function label(id, text) {
  const node = el(id)
  if (node.textContent !== text) node.textContent = text
}

export class WheelGuide {
  constructor() {
    this.face = el('jolt')
    this.wheel = el('guideWheel')
    this.car = el('guideCar')
    this.tilt = el('guideTilt')
    this.arrow = el('guideArrow')
    buildFace(this.face)
    el('training').hidden = false
  }
  update(g) {
    if (this.last === g) return
    const previous = this.last
    this.last = g
    if (!g) return
    const pedals = g.stage === 'pedals', review = g.stage === 'review'
    if (previous?.stage !== g.stage) {
      el('guideBody').hidden = pedals
      el('practice').hidden = !pedals
      el('guideCopy').hidden = review || pedals
      el('guideReview').hidden = !review
    }
    if (pedals) {
      if (previous?.stage !== g.stage || previous.pedals !== g.pedals) showLesson(this.face, g.pedals)
      return
    }
    if (previous?.stage !== g.stage || previous?.showCar !== g.showCar) this.car.hidden = !review || !g.showCar
    const tilted = g.stage === 'center' && !upright(g.pitch)
    if (this.wheel.hidden !== tilted) {
      this.wheel.hidden = tilted
      this.tilt.hidden = !tilted
    }
    if (review) {
      if (previous?.stage !== 'review' || previous.lock !== g.lock) label('reviewLock', g.lock + '°')
      if (previous?.stage !== 'review' || previous.dead !== g.dead) label('reviewDead', g.dead + '°')
      // Show the response curve used for driving, including the dead zone.
      if (this.arrow.dataset.direction) this.arrow.dataset.direction = ''
      const steer = wheelSteer(g.turn, g.lock, g.dead)
      this.wheel.style.transform = 'rotate(' + -steer * lockRange.max + 'deg)'
      if (!this.car.hidden) this.car.style.setProperty('--steer', -steer * 32 + 'deg')
      return
    }
    this.wheel.style.transform = 'rotate(' + -g.turn + 'deg)'
    this.prompt(g, tilted)
  }
  prompt({ stage, pitch, turn, turnIndex, progress }, tilted) {
    let direction = ''
    if (stage === 'center') {
      label('guideStep', 'Wheel setup  /  Center')
      if (tilted) {
        this.tilt.style.setProperty('--pitch', pitch + 'deg')
        label('guideTitle', pitch > 0 ? 'Tilt the top toward you' : 'Tilt the top away from you')
        label('guideHint', 'Hold your phone sideways with the screen facing you. Get within ' + uprightLimit + '° of upright.')
        label('guideValue', Math.abs(pitch) + '° from upright')
      } else {
        if (Math.abs(turn) > 25) direction = turn > 0 ? 'right' : 'left'
        label('guideTitle', direction ? 'Level both hands' : 'Hold the wheel steady')
        label('guideHint', 'Keep both hands at the same height and the screen facing you.')
        label('guideValue', direction ? Math.abs(turn) + '° from level' : 'Finding center…')
      }
    } else {
      direction = stage
      const toward = stage === 'right' ? -turn : turn
      label('guideStep', 'Wheel setup  /  Turn ' + (turnIndex + 1) + ' of ' + practiceTurns.length)
      label('guideTitle', 'Turn ' + stage)
      label('guideHint', 'Lower your ' + stage + ' hand. Follow the arrows without stopping in the middle.')
      label('guideValue', Math.max(0, toward) + '° / ' + practiceAngle + '°')
    }
    if (this.arrow.dataset.direction !== direction) this.arrow.dataset.direction = direction
    el('guideProgress').firstElementChild.style.transform = 'scaleX(' + (tilted ? 0 : progress / 100) + ')'
  }
}
