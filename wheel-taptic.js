// Real haptic ticks on an iPhone, where web pages cannot vibrate. The one
// tick WebKit plays is a switch changing over, and one way to change it is a
// finger that crosses its middle. So keep an invisible switch under each
// button and, when the driver should feel something, move its middle past the
// finger. WebKit notices on the finger's next small movement.
// The method comes from github.com/ilyassesalama/vibration, see CREDITS.md.

// So wide that a thumb never reaches the ends.
const width = 4000, sides = [width / 4, width * 3 / 4]
// WebKit follows a finger only after 200 ms.
const settled = 230
// iOS plays every tick at its lightest strength. More of them is the only way
// to feel more, so allow one for each movement, even on a 120 Hz screen.
export const spacing = 7

export class Taptic {
  // `turned` is how far the face is rotated from the page, in degrees.
  constructor(turned, device = globalThis) {
    this.turned = turned
    this.works = typeof device.navigator?.vibrate !== 'function' && 'switch' in (device.HTMLInputElement?.prototype ?? {})
    this.fingers = new Map()
    this.waiting = this.until = this.last = 0
  }
  attach(nodes) {
    if (!this.works) return
    for (const node of nodes) {
      const host = document.createElement('i'), toggle = document.createElement('input')
      host.className = 'taptic'
      host.ariaHidden = 'true'
      toggle.type = 'checkbox'
      toggle.setAttribute('switch', '')
      toggle.tabIndex = -1
      host.append(toggle)
      node.append(host)
    }
    const options = { capture: true, passive: true }
    addEventListener('touchstart', event => this.start(event), options)
    addEventListener('touchmove', event => this.move(event), options)
    for (const type of ['touchend', 'touchcancel']) addEventListener(type, event => this.end(event), options)
  }
  start(event) {
    for (const touch of event.changedTouches) {
      const toggle = touch.target
      if (!toggle.matches?.('.taptic input') || event.targetTouches.length !== 1) continue
      toggle.checked = false
      const finger = { toggle, side: 0, since: performance.now(), x: touch.clientX, y: touch.clientY }
      this.fingers.set(touch.identifier, finger)
      this.place(finger)
    }
  }
  move(event) {
    const now = performance.now(), due = this.due(now)
    let ticked = false
    // Both thumbs tick together.
    for (const touch of event.changedTouches) {
      const finger = this.fingers.get(touch.identifier)
      if (!finger) continue
      finger.x = touch.clientX
      finger.y = touch.clientY
      if (due && now - finger.since >= settled) {
        finger.side = 1 - finger.side
        ticked = true
      }
      this.place(finger)
    }
    if (!ticked) return
    this.waiting--
    this.last = now
  }
  // A quick tap still changes the switch, so WebKit ticks as it ends.
  end(event) {
    for (const touch of event.changedTouches) {
      const finger = this.fingers.get(touch.identifier)
      this.fingers.delete(touch.identifier)
      finger?.toggle.removeAttribute('style')
    }
  }
  due(now) { return this.waiting > 0 && now <= this.until && now - this.last >= spacing }
  // Ask for ticks soon. Late ones would no longer match what happened.
  ask(count, now, within) {
    this.waiting = now > this.until ? count : Math.max(this.waiting, count)
    this.until = Math.max(this.until, now + within)
  }
  clear() { this.waiting = 0 }
  // WebKit measures along the switch, which turns with the face.
  place({ toggle, side, x, y }) {
    const r = toggle.parentNode.getBoundingClientRect(), turned = this.turned()
    const along = turned === 90 ? y - r.top : turned === 180 ? r.right - x : turned === 270 ? r.bottom - y : x - r.left
    toggle.style.cssText = `left:${along - sides[side]}px;width:${width}px;height:8px;pointer-events:none`
    // It reads the layout as soon as these listeners return.
    void toggle.offsetWidth
  }
}
