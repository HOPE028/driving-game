// The car uses positive steering for left. Project world up onto the screen's
// right edge: a left turn lifts that edge. Use the device's natural axes so
// landscape-native tablets and both ways of holding a phone work alike.
const rad = Math.PI / 180
export function tiltAngle({ beta, gamma }, angle) {
  if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return null
  switch ((angle + 360) % 360) {
    case 90: return Math.asin(-Math.sin(beta * rad)) / rad
    case 270: return Math.asin(Math.sin(beta * rad)) / rad
    case 180: return Math.asin(Math.cos(beta * rad) * Math.sin(gamma * rad)) / rad
    default: return Math.asin(-Math.cos(beta * rad) * Math.sin(gamma * rad)) / rad
  }
}

export function steering(angle, center) {
  if (angle == null || center == null) return 0
  const delta = angle - center
  // Ignore a small tremor, then ease into the existing speed-sensitive rack.
  const travel = Math.min(1, (Math.abs(delta) - 2) / 26)
  return travel <= 0 ? 0 : Math.sign(delta) * travel * (.65 + .35 * travel)
}

const el = id => document.getElementById(id)
const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 90

export function mobileControls(onRotate) {
  // iPadOS can present as a Mac with a trackpad attached.
  if (!matchMedia('(pointer: coarse)').matches &&
      !(navigator.maxTouchPoints > 1 && /Macintosh|iPad|iPhone|Android/.test(navigator.userAgent))) return null
  document.body.classList.add('mobile')

  const rotate = el('rotateDevice'), lock = el('landscapeButton')
  const set = el('setCenter'), hint = el('tiltHint'), wheel = el('steeringWheel')
  const touches = new Map()
  let center = null, angle = null, direction = screenAngle(), ready = false
  let complete, timer, request

  function clear() {
    for (const button of touches.values()) button.classList.remove('held')
    touches.clear()
  }

  for (const button of document.querySelectorAll('.touch button')) {
    button.onpointerdown = event => {
      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      touches.set(event.pointerId, button)
      button.classList.add('held')
    }
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = event => {
      touches.delete(event.pointerId)
      if (![...touches.values()].includes(button)) button.classList.remove('held')
    }
    button.oncontextmenu = event => event.preventDefault()
  }

  function layout() {
    const portrait = innerHeight > innerWidth
    if (direction === screenAngle() && portrait === rotate.open) return
    direction = screenAngle()
    angle = null
    clear()
    if (request) {
      cancelRequest()
      hint.textContent = 'Hold your device steady, then set center again.'
    }
    if (portrait && !rotate.open) rotate.showModal()
    if (!portrait && rotate.open) rotate.close()
    onRotate()
  }
  rotate.oncancel = event => event.preventDefault()
  lock.hidden = !screen.orientation?.lock
  lock.onclick = async () => {
    try {
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
      }
      await screen.orientation.lock('landscape')
    } catch {
      lock.hidden = true
      el('rotateHint').textContent = 'Turn on auto-rotate, then turn your device sideways.'
    }
  }
  window.addEventListener('resize', layout)
  window.addEventListener('orientationchange', layout)
  screen.orientation?.addEventListener?.('change', layout)
  layout()

  function cancelRequest() {
    request = null
    clearTimeout(timer)
    set.disabled = false
    if (center == null) window.removeEventListener('deviceorientation', read)
  }

  function finish(value) {
    center = value
    ready = true
    cancelRequest()
    document.body.classList.toggle('tilting', center != null)
    wheel.style.transform = ''
    complete()
  }

  function read(event) {
    if (rotate.open || screenAngle() !== direction) return
    const sample = tiltAngle(event, direction)
    if (sample == null) return
    angle = sample
    if (request) finish(angle)
  }

  function failed(message) {
    cancelRequest()
    hint.textContent = message
    set.textContent = 'Try again'
  }

  set.onclick = async () => {
    // The existing listener already has permission. Stationary devices
    // may not send another reading until the next turn.
    if (angle != null && center != null) return finish(angle)
    // Permission must start directly inside the tap on browsers that ask.
    const token = request = {}
    set.disabled = true
    hint.textContent = 'Hold steady while we read your position…'
    try {
      const sensor = window.DeviceOrientationEvent
      if (sensor.requestPermission && await sensor.requestPermission() !== 'granted') {
        if (request === token) failed('Motion access is off. Allow it in site settings or use arrows.')
        return
      }
    } catch {
      if (request === token) failed('Motion access is blocked. Check site settings or use arrows.')
      return
    }
    if (request !== token) return
    window.addEventListener('deviceorientation', read)
    timer = setTimeout(() => failed('No motion detected. Try again or use arrows.'), 2500)
  }
  el('useArrows').onclick = () => finish(null)

  return {
    get ready() { return ready },
    get portrait() { return rotate.open },
    clear,
    setup(done) {
      complete = done
      set.textContent = center == null ? 'Set center' : 'Recenter'
      set.hidden = !window.isSecureContext || !window.DeviceOrientationEvent
      hint.textContent = !window.isSecureContext ? 'Tilt needs HTTPS. Use arrows to steer on this connection.'
        : set.hidden ? 'Motion is unavailable on this device. Use arrows to steer.'
        : 'Hold your device steady and tap ' + set.textContent + '. Tilt left or right to steer.'
    },
    cancel() {
      cancelRequest()
      complete = null
    },
    apply(input) {
      if (rotate.open) return
      let left = false, right = false
      for (const button of touches.values()) {
        const control = button.dataset.control
        if (control === 'left') left = true
        else if (control === 'right') right = true
        else input[control] = 1
      }
      if (left || right) {
        input.steer = Number(left) - Number(right)
        input.directWheel = input.analogSteer = false
        input.steerResponse = 1
      }
      if (center != null) {
        const steer = steering(angle, center)
        if (!input.steer && steer) {
          input.steer = steer
          input.analogSteer = true
          input.directWheel = false
        }
        wheel.style.transform = 'rotate(' + Math.round(-steer * 90) + 'deg)'
      }
    },
  }
}
