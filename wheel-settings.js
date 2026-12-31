import { groups, validSetting } from './wheel-options.js'
import { currentPreset, enablePresetDrag, presets, presetValues, presetInfo } from './settings-presets.js'

export const resetLabel = '<kbd>R</kbd> Reset car'

// Keep the list and its scroll position intact when the computer confirms
// a change. Only the active tab needs controls on the phone.
export class DrivingSettings {
  constructor(root, send, tick) {
    this.root = root
    this.send = send
    this.tick = tick
    root.innerHTML = `
      <header>
        <button data-back>‹ Back</button>
        <div><h2>Driving settings</h2><small id="resetCarHelp" role="status"></small></div>
        <div data-setting="resetCar" hidden>
          <button class="resetCar" aria-describedby="resetCarHelp">${resetLabel}</button>
        </div>
        <button class="primary" data-resume>Resume</button>
      </header>
      <nav aria-label="Driving settings categories">
        ${Object.keys(groups).map(name => `<button data-group="${name}">${name}</button>`).join('')}
      </nav>
      <div class="dsList"></div>
      <div class="dsScroll">
        <button data-page="-1" aria-label="Previous settings">⌃</button>
        <button data-page="1" aria-label="More settings">⌄</button>
      </div>`
    this.list = root.querySelector('.dsList')
    this.resetRow = root.querySelector('[data-setting=resetCar]')
    this.resetHint = root.querySelector('#resetCarHelp')
    const [up, down] = root.querySelectorAll('[data-page]')
    this.updateScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = this.list
      up.disabled = scrollTop < 1
      down.disabled = scrollTop + clientHeight >= scrollHeight - 1
    }
    this.list.onscroll = this.updateScroll
    new ResizeObserver(this.updateScroll).observe(this.list)
    root.onclick = event => {
      const button = event.target.closest('button')
      if (!button || button.disabled || root.hidden) return
      this.tick()
      const { group, back, resume } = button.dataset
      if (back !== undefined) return this.close()
      if (resume !== undefined) return this.send('resume')
      if (group) return this.select(group)
      if (button.dataset.page) {
        this.list.scrollBy({ top: Number(button.dataset.page) * this.list.clientHeight, behavior: 'smooth' })
        return
      }
      const name = button.closest('[data-setting]').dataset.setting
      if (name === 'resetCar') {
        if (this.settings.resetCar) this.send('repair', this.settings.pause)
        return
      }
      const { spec } = this.rows.get(name)
      const before = this.settings.values[name]
      const value = !spec ? !before : spec.unit
        ? Math.min(spec.max, Math.max(spec.min, before + Number(button.dataset.delta) * spec.step))
        : button.dataset.choice
      const edit = [this.settings.pause, name, value]
      if (value === before || !validSetting(edit)) return
      this.settings.values[name] = value
      // Keep both views in sync until the desktop confirms the edit.
      const context = { phone: true, touring: this.settings.touring }
      if (Object.hasOwn(presets, name)) Object.assign(this.settings.values, presetValues(name, value, context))
      for (const [key] of groups.Presets) {
        if (key in this.settings.values) this.settings.values[key] = currentPreset(key, this.settings.values, context)
      }
      if (name === 'crashSimulator' && value) this.settings.values.damageEnabled = true
      if (name === 'damageEnabled' && !value) this.settings.values.crashSimulator = false
      this.render()
      this.send('setting', edit)
    }
  }
  close() {
    this.root.hidden = true
  }
  open(online, quickMatch) {
    this.online = online
    this.quickMatch = quickMatch
    this.root.querySelector('h2').textContent = online ? 'Settings · Race live' : 'Driving settings'
    this.root.querySelector('[data-resume]').textContent = online ? 'Keep driving' : 'Resume'
    this.root.hidden = false
    const quick = 'graphicsPreset' in this.settings.values
    this.root.querySelector('[data-group=Presets]').hidden = !quick
    this.select(quick ? 'Presets' : 'Assists')
  }
  receive(settings) {
    this.settings = settings
    if (!settings) this.close()
    else if (!this.root.hidden) this.render()
  }
  select(group) {
    for (const b of this.root.querySelectorAll('[data-group]')) b.setAttribute('aria-pressed', b.dataset.group === group)
    this.rows = new Map()
    this.list.replaceChildren()
    for (const [name, title, spec, help] of groups[group]) {
      if (this.settings.values[name] === undefined) continue
      const row = document.createElement('div')
      row.dataset.setting = name
      if (group === 'Presets') row.className = 'dsPreset'
      const rotation = name === 'lock' || name === 'dead'
      const hint = this.online && name === 'damageEnabled' ? 'Always on in multiplayer.'
        : this.settings.locked?.includes(name) ? this.settings.touring ? 'Unavailable in the city.'
          : name === 'damageEnabled' ? 'Required by Crash simulator.'
          : this.quickMatch ? 'Off in Quick match.' : this.online ? 'Chosen by the host.' : 'Chosen in AI race setup.'
        : rotation && this.settings.arrows ? 'Enable rotation in the menu to adjust.' : help
      row.innerHTML = `<span>${title}${hint ? '<small>' + hint + '</small>' : ''}</span>`
      if (!spec) {
        row.insertAdjacentHTML('beforeend', `<button role="switch" aria-label="${title}"></button>`)
      } else if (spec.unit) {
        row.insertAdjacentHTML('beforeend', `<div class="dsValue">
          <button data-delta="-1" aria-label="Decrease ${title}">−</button>
          <output></output><button data-delta="1" aria-label="Increase ${title}">+</button>
        </div>`)
      } else {
        const choices = Object.entries(spec)
          .filter(([id]) => !(name === 'assistPreset' && this.settings.touring && id === 'normal'))
          .map(([id, text]) => `<button data-choice="${id}">${text}</button>`)
        row.insertAdjacentHTML('beforeend', `<div class="dsOptions" role="group" aria-label="${title}">${choices.join('')}</div>`)
        if (group === 'Presets') {
          enablePresetDrag(row.querySelector('.dsOptions'))
          row.querySelector('span').insertAdjacentHTML('afterbegin', '<b hidden>Custom</b>')
          row.querySelector('span').insertAdjacentHTML('beforeend', '<small aria-live="polite"></small>')
        }
      }
      this.list.append(row)
      this.rows.set(name, { spec, rotation, buttons: row.querySelectorAll('button'), output: row.querySelector('output'), custom: row.querySelector('b') })
    }
    this.list.scrollTop = 0
    this.render()
  }
  render() {
    if (!this.settings) return
    const { pause, values, resetCar = '' } = this.settings
    this.resetRow.hidden = !resetCar
    if (this.resetHint.textContent !== resetCar) this.resetHint.textContent = resetCar
    for (const [name, { spec, rotation, buttons, output, custom }] of this.rows) {
      const forced = this.online && name === 'damageEnabled'
      const value = forced || values[name]
      const valid = (custom && value === 'custom') || validSetting([pause, name, value])
      for (const b of buttons) b.disabled = forced || !valid || !!this.settings.locked?.includes(name)
      if (!valid) continue
      if (custom) {
        custom.hidden = value !== 'custom'
        const info = custom.nextElementSibling
        const text = presetInfo(name, value, values, { phone:true, touring:this.settings.touring })
        if (info.textContent !== text) info.textContent = text
      }
      if (!spec) {
        buttons[0].setAttribute('aria-checked', String(value))
        buttons[0].textContent = value ? 'On' : 'Off'
      } else if (spec.unit) {
        output.value = value + spec.unit
        const inactive = rotation && this.settings.arrows
        buttons[0].disabled = inactive || value <= spec.min
        buttons[1].disabled = inactive || value >= spec.max
      } else {
        for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.choice === value)
      }
    }
    this.updateScroll()
  }
}
