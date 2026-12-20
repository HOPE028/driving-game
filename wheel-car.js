// The car on the phone's menu. A picture shows at once, then a small copy
// of the model takes its place. Everything here goes away while driving.
import { garageCars } from './cars.js'

const kept = 3, front = -2.36, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export class CarView {
  constructor() {
    this.node = document.createElement('div')
    this.node.className = 'pCarView'
    this.image = new Image()
    this.image.alt = ''
    this.image.draggable = false
    this.node.append(this.image)
    this.resize = new ResizeObserver(() => this.draw())
    this.cars = new Map()
    this.reset()
  }
  show(scene) {
    this.scene = scene
    if (!scene) return
    const { slot, car, slide } = scene
    if (this.node.parentNode !== slot) slot.append(this.node)
    this.resize.observe(this.node)
    if (this.id !== car.id) {
      this.id = car.id
      this.reset()
      this.image.src = car.preview ?? 'previews/phone/' + car.id + '.webp'
      if (slide && !calm())
        this.node.animate([{ transform: `translateX(${slide * 26}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,.8,.3,1)' })
    }
    this.ready()
    this.draw()
  }
  reset() {
    this.angle = front
    this.elevation = .146
    this.zoom = 1
    this.draw()
  }
  move(x, y, zoom) {
    const a = this.angle - x * .0085
    this.angle = Math.atan2(Math.sin(a), Math.cos(a))
    this.elevation = Math.max(.051, Math.min(.77, this.elevation + y * .005))
    this.zoom = Math.max(.8, Math.min(1.26, this.zoom + zoom))
    this.draw()
  }
  // Give the steering the whole phone back.
  close() {
    this.resize.disconnect()
    this.scene = null
    this.session = {}
    const { stage } = this
    this.stage = null
    for (const car of this.cars.values()) car.model?.dispose()
    this.cars.clear()
    this.node.classList.remove('live')
    if (!stage) return
    stage.renderer.domElement.remove()
    stage.dispose()
  }

  async ready() {
    const session = this.session ??= {}
    if (this.failed) return
    try {
      if (!session.stage) {
        session.stage = import('./wheel-stage.js').then(({ Stage }) => new Stage())
        const stage = await session.stage
        if (this.session !== session) return stage.dispose()
        this.stage = stage
        stage.renderer.domElement.addEventListener('webglcontextlost', () => { if (this.stage === stage) { this.close(); this.failed = true } })
        this.node.append(stage.renderer.domElement)
      }
      await session.stage
      if (this.session !== session) return
      // This one first, then its neighbors for the next swipe.
      const at = garageCars.findIndex(car => car.id === this.id)
      for (const offset of [0, 1, -1]) {
        const { id } = garageCars[(at + offset + garageCars.length) % garageCars.length]
        await this.fetch(id, session)
        if (this.session !== session || garageCars[at].id !== this.id) return
        if (!offset) this.draw()
      }
    } catch (error) {
      // The picture is enough to choose by.
      if (this.session === session) this.failed = true
      console.warn('The 3D cars are not available here', error)
    }
  }
  async fetch(id, session) {
    let car = this.cars.get(id)
    if (car) {
      this.cars.delete(id)
      this.cars.set(id, car)
    } else {
      car = { loading: this.stage.load(id) }
      this.cars.set(id, car)
      for (const [old, { model }] of this.cars) {
        if (this.cars.size <= kept) break
        if (old === this.id || old === id) continue
        this.cars.delete(old)
        model?.dispose()
      }
    }
    try {
      const model = await car.loading
      if (this.session !== session || this.cars.get(id) !== car) return model.dispose()
      car.model = model
    } catch (error) {
      if (this.cars.get(id) === car) this.cars.delete(id)
      if (id === this.id) console.warn('Could not load this car', error)
    }
  }
  // Only draws when something changed.
  draw() {
    if (this.frame || !this.stage) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      const { stage, scene, node } = this, model = this.cars.get(this.id)?.model
      const shown = !!(stage && scene && model)
      if (shown) stage.draw(model, { car: scene.car, color: scene.color, angle: this.angle, rise: this.elevation, zoom: this.zoom, width: node.offsetWidth, height: node.offsetHeight })
      node.classList.toggle('live', shown)
    })
  }
}
