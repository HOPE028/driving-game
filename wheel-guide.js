// The computer shows how the current wheel settings affect the car.
// Keep prompts, adjustments and Save on the phone.
import { buildFace, showLesson } from './wheel-face.js'
import { lockRange, wheelSteer } from './wheel-tilt.js'

export class WheelGuide {
  constructor() {
    this.face = document.getElementById('jolt')
    this.body = document.getElementById('guideBody')
    this.practice = document.getElementById('practice')
    this.wheel = document.getElementById('guideWheel')
    this.car = document.getElementById('guideCar')
    buildFace(this.face)
    document.getElementById('training').hidden = false
  }
  update(g) {
    if (this.last === g) return
    const previous = this.last
    this.last = g
    if (!g) return
    const pedals = g.stage === 'pedals'
    if (previous?.stage !== g.stage) {
      this.body.hidden = pedals
      this.practice.hidden = !pedals
    }
    if (pedals) {
      if (previous?.stage !== g.stage || previous.pedals !== g.pedals) showLesson(this.face, g.pedals)
      return
    }
    // Practice tracks the hands. Fine-tuning previews the same response
    // curve as driving, including the dead zone and saturation at full lock.
    const review = g.stage === 'review'
    const steer = wheelSteer(g.turn, g.lock, g.dead)
    const angle = review ? steer * lockRange.max : g.turn
    this.wheel.style.transform = 'rotate(' + -angle + 'deg)'
    if (previous?.stage !== g.stage || previous?.showCar !== g.showCar) this.car.hidden = !review || !g.showCar
    if (!this.car.hidden) this.car.style.setProperty('--steer', -steer * 32 + 'deg')
  }
}
