// Read one device at a time through the browser's Gamepad API. The simulator
// expects positive steering to the left and pedals in the range [0, 1].
const labels = {
  steer: 'Steering', throttle: 'Throttle', brake: 'Brake', handbrake: 'Handbrake',
  down: 'Shift down', up: 'Shift up', start: 'Drive / resume', pause: 'Pause',
  camera: 'Camera', lookBehind: 'Look behind', horn: 'City horn', cruise: 'City cruise', reset: 'Reset',
}
const analog = ['steer', 'throttle', 'brake', 'handbrake']
const commands = ['start', 'pause', 'camera', 'up', 'down', 'reset']
const buttonNames = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad up']
const leftStickClick = 10, rightStickClick = 11
const buttons = (...indices) => indices.map(button => ({ button, rest: 0, full: 1 }))
const clamp = x => Math.min(1, Math.max(0, x))
const idle = () => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, lookBehind: false })
const prefix = 'apex.controls.v1.'

function defaults(standard) {
  const steer = [{ axis: 0, rest: 0, full: -1, right: 1 }]
  // An unknown wheel may report an unpressed pedal as a fully pressed trigger.
  if (!standard) return { steer, deadzone: .02 }
  return {
    deadzone: .08, steer, throttle: buttons(7), brake: buttons(6), handbrake: buttons(1, 2),
    start: buttons(0), pause: buttons(9), camera: buttons(3), down: buttons(4),
    up: buttons(5), reset: buttons(8), lookBehind: buttons(rightStickClick), horn: buttons(leftStickClick), cruise: buttons(12),
  }
}

function read(key) {
  try { return JSON.parse(localStorage.getItem(prefix + key)) } catch { return null }
}

function save(key, value) {
  try { localStorage.setItem(prefix + key, JSON.stringify(value)) } catch { /* session only */ }
}

function buttonValue(button) {
  return button?.value ?? (button?.pressed ? 1 : 0)
}

function value(pad, binding, deadzone) {
  if (!Array.isArray(binding)) return 0
  let result = 0
  for (const b of binding) {
    const raw = b.axis !== undefined ? pad.axes[b.axis] : buttonValue(pad.buttons[b.button])
    if (!Number.isFinite(raw)) continue
    const travel = raw - b.rest
    const right = b.right !== undefined && travel * (b.full - b.rest) < 0
    const range = (right ? b.right : b.full) - b.rest
    if (!range) continue
    const amount = clamp((travel / range - deadzone) / (1 - deadzone))
    if (right && amount) return -amount
    result = Math.max(result, amount)
  }
  return result
}

// Capture neutral and both end stops instead of assuming +/-1. A single axis
// with throttle on one side and brake on the other works without a special mode.
function capture(record, pad) {
  const steering = record.key === 'steer'
  if (!record.binding) {
    let largest = .25
    const inspect = (kind, index, raw, rest) => {
      if (Math.abs(raw - rest) <= largest) return
      largest = Math.abs(raw - rest)
      record.binding = { [kind]: index, rest, full: raw }
    }
    pad.axes.forEach((v, i) => inspect('axis', i, v, record.axes[i]))
    if (!steering) pad.buttons.forEach((b, i) => inspect('button', i, buttonValue(b), record.buttons[i]))
  }
  const b = record.binding
  if (!b) return false
  const raw = b.axis !== undefined ? pad.axes[b.axis] : buttonValue(pad.buttons[b.button])
  const signed = (raw - b.rest) * Math.sign(b.full - b.rest)
  if (signed > Math.abs(b.full - b.rest)) b.full = raw
  if (steering && signed < -.25 && (!('right' in b) || -signed > Math.abs(b.right - b.rest))) {
    b.right = raw
  }
  return Math.abs(signed) < .085 && (!steering || 'right' in b)
}

export class Hardware {
  constructor(containerElement, onAction) {
    this.container = containerElement
    this.onAction = onAction
    this.name = ''
    this.preferred = read('device')
    this.held = {}
    this.nextPaint = 0
    this.available = typeof globalThis.navigator?.getGamepads === 'function'
    this.render([])
  }

  poll() {
    const input = idle()
    if (!this.available) return input
    let pads
    try {
      pads = Array.from(navigator.getGamepads()).filter(p => p && p.connected !== false)
    } catch {
      this.available = false
      this.name = ''
      this.render([])
      return input
    }
    const pad = pads.find(p => p.index === this.index && p.id === this.name)
      || pads.find(p => p.id === this.preferred) || pads[0]
    const roster = pads.map(p => p.index + '/' + p.id).join('|')
    if (pad?.index !== this.index || roster !== this.roster) {
      this.roster = roster
      this.select(pad, pads)
    }
    if (!pad) return input
    this.pad = pad
    if (this.recording) {
      if (this.container && !this.container.getClientRects().length) this.cancel()
      else if (capture(this.recording, pad)) this.commit()
      else this.instruct()
      return input
    }
    const mapping = this.mapping
    for (const key of analog) {
      input[key] = value(pad, mapping[key], key === 'steer' ? mapping.deadzone : .025)
    }
    if (mapping.directWheel === true) input.directWheel = true
    input.lookBehind = value(pad, mapping.lookBehind, 0) > .5
    if (value(pad, mapping.horn, 0) > .5) input.horn = true
    if (value(pad, mapping.cruise, 0) > .5) input.cruise = true
    for (const key of commands) {
      const pressed = value(pad, mapping[key], 0) > .5
      if (pressed && !this.held[key]) this.onAction(key)
      this.held[key] = pressed
    }
    if (this.container && performance.now() >= this.nextPaint) {
      this.nextPaint = performance.now() + 50
      if (this.container.getClientRects().length) this.meters(input)
    }
    return input
  }

  select(pad, pads) {
    this.pad = pad
    this.index = pad?.index
    this.name = pad?.id || ''
    this.held = {}
    this.recording = null
    if (pad) {
      this.standard = pad.mapping === 'standard'
      this.profile = 'pad.' + pad.mapping + '.' + pad.id
      const saved = read(this.profile)
      this.mapping = saved?.deadzone >= 0 && saved.deadzone <= .3 ? saved : defaults(this.standard)
      // Don't take buttons from custom bindings. An empty binding
      // means it was deliberately cleared.
      if (this.standard) for (const [key, index] of [['lookBehind', rightStickClick], ['horn', leftStickClick], ['cruise', 12]]) {
        if (key in this.mapping) continue
        const taken = Object.values(this.mapping).some(bindings =>
          Array.isArray(bindings) && bindings.some(b => b.button === index))
        this.mapping[key] = taken ? [] : buttons(index)
      }
    }
    this.render(pads)
  }

  bind(key) {
    this.recording = {
      key, axes: [...this.pad.axes], buttons: this.pad.buttons.map(buttonValue),
    }
    this.instruct()
  }

  setDirectWheel(enabled) {
    this.mapping.directWheel = enabled
    save(this.profile, this.mapping)
  }

  restoreDefaults() {
    this.mapping = defaults(this.standard)
    save(this.profile, this.mapping)
    this.cancel()
  }

  commit() {
    const { key, binding } = this.recording
    for (const other of Object.keys(labels)) {
      if (!this.mapping[other]) continue
      this.mapping[other] = this.mapping[other].filter(b => {
        if (binding.button !== undefined) return b.button !== binding.button
        if (binding.axis !== b.axis) return true
        return !('right' in b || 'right' in binding)
          && (binding.full - binding.rest) * (b.full - b.rest) < 0
      })
    }
    this.mapping[key] = [binding]
    save(this.profile, this.mapping)
    this.cancel()
  }

  cancel() {
    this.recording = null
    // Do not dispatch a held button as a new action when leaving calibration.
    for (const key of commands) this.held[key] = value(this.pad, this.mapping[key], 0) > .5
    this.refresh()
  }

  instruct() {
    if (!this.container) return
    const { key, binding } = this.recording
    const cue = key === 'steer'
      ? !binding ? 'Turn fully left.' : !('right' in binding) ? 'Now turn fully right.' : 'Return to center.'
      : binding ? 'Press fully, then release.' : 'Press the desired pedal or button fully and release.'
    const text = labels[key] + ' · ' + cue
    if (this.hint.textContent !== text) this.hint.textContent = text
    this.stop.hidden = false
    this.grid.hidden = true
  }

  refresh() {
    if (!this.container) return
    this.stop.hidden = true
    this.grid.hidden = false
    this.slider.value = Math.round(this.mapping.deadzone * 100)
    this.percent.textContent = this.slider.value + '%'
    this.directWheel.checked = this.mapping.directWheel === true
    this.hint.textContent = 'Center the wheel and release the pedals before selecting a control to bind.'
    for (const item of this.grid.querySelectorAll('[data-bind]')) {
      const choices = this.mapping[item.dataset.bind] || []
      item.querySelector('b').textContent = choices.map(b => {
        if (b.axis !== undefined) return this.standard && b.axis === 0 ? 'Left stick' : 'Axis ' + (b.axis + 1)
        return (this.standard && buttonNames[b.button]) || 'Button ' + (b.button + 1)
      }).join(' / ') || 'Bind'
    }
  }

  meters(input) {
    for (const key of analog) {
      const bar = this.bars[key]
      const v = input[key]
      bar.style.width = Math.abs(v) * (key === 'steer' ? 50 : 100) + '%'
      if (key === 'steer') bar.style.left = 50 - Math.max(v, 0) * 50 + '%'
    }
  }

  render(pads) {
    const el = this.container
    if (!el) return
    el.classList.add('hardware')
    el.innerHTML = `<div class="hw-top"><strong>Controller &amp; wheel</strong><span></span></div>`
    const status = el.querySelector('span')
    if (!this.pad || !this.available) {
      status.textContent = this.available ? 'Not connected' : 'Unavailable'
      const info = document.createElement('p')
      info.textContent = this.available
        ? 'Connect a gamepad or wheel and press a button to set it up. Wheels must be visible to the browser.'
        : 'This browser has no gamepad access. Use the keyboard or try a browser with gamepad support.'
      el.append(info)
      return
    }
    status.textContent = this.standard ? 'Gamepad connected' : 'Device connected'
    status.className = 'hw-live'
    el.insertAdjacentHTML('beforeend', `
      <select aria-label="Active driving controller"></select>
      <div class="hw-meters">${analog.map(key =>
        `<div>${labels[key]}<div><i data-bar="${key}"></i></div></div>`).join('')}</div>
      <details>
        <summary>Bindings &amp; calibration</summary>
        <p aria-live="polite"></p>
        <button type="button" class="hw-stop">Cancel</button>
        <div class="hw-grid">${Object.entries(labels).map(([key, name]) =>
          `<button type="button" data-bind="${key}">${name}<b></b></button>`).join('')}
          <label>Steering dead zone <output></output>
            <input type="range" min="0" max="30" step="1" aria-label="Steering dead zone">
          </label>
          <label class="hw-direct">
            <input type="checkbox" aria-describedby="directWheelHelp">
            Direct F1 wheel steering
          </label>
          <button type="button" class="hw-restore">Restore defaults</button>
          <p id="directWheelHelp">Your wheel controls the F1 car’s full steering range at any speed. You catch slides yourself.</p>
        </div>
      </details>`)
    const picker = el.querySelector('select')
    for (const pad of pads) picker.add(new Option(pad.id, String(pad.index), false, pad.index === this.index))
    picker.onchange = () => {
      this.select(pads.find(p => p.index === Number(picker.value)), pads)
      this.preferred = this.name
      save('device', this.name)
    }
    this.bars = Object.fromEntries(analog.map(key => [key, el.querySelector('[data-bar=' + key + ']')]))
    this.hint = el.querySelector('p')
    this.stop = el.querySelector('.hw-stop')
    this.stop.onclick = () => this.cancel()
    this.grid = el.querySelector('.hw-grid')
    for (const button of this.grid.querySelectorAll('[data-bind]')) {
      button.onclick = () => this.bind(button.dataset.bind)
    }
    this.slider = el.querySelector('input[type=range]')
    this.percent = el.querySelector('output')
    this.slider.oninput = () => {
      this.mapping.deadzone = Number(this.slider.value) / 100
      this.percent.textContent = this.slider.value + '%'
      save(this.profile, this.mapping)
    }
    this.directWheel = el.querySelector('.hw-direct input')
    this.directWheel.onchange = () => this.setDirectWheel(this.directWheel.checked)
    el.querySelector('.hw-restore').onclick = () => this.restoreDefaults()
    const details = el.querySelector('details')
    details.open = !this.standard && !this.mapping.throttle?.length
    details.ontoggle = () => { if (!details.open && this.recording) this.cancel() }
    this.refresh()
  }
}
