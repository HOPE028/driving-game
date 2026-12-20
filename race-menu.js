import {trackInfo,formatLength} from './tracks.js'
import {layoutFor} from './layout.js'
import { CARS } from './cars.js'
import { finishes } from './vehicle-view.js'
import {defaultLaps,maxLaps,validLaps} from './session.js'
import { Lobby, driverLabel, inviteCode, inviteURL, roomServer } from './multiplayer.js'

const panelMarkup = `
  <div class="small"><i class="flag"></i> <span id="lobbyTrack"></span><span id="lobbyRoute"></span></div>
  <h2>Multiplayer</h2>
  <div class="race-format"><span id="lobbyCount">2–3 drivers</span> <i></i> <span id="raceDistance"></span></div>
  <div class="race-grid">
    <div id="lobbyYou"><span>You</span><i></i><strong></strong></div>
    <div id="lobbyRival" hidden><span>Rival</span><i></i><strong></strong></div>
    <div id="lobbyRival2" hidden><span>Rival</span><i></i><strong></strong></div>
    <div id="lobbyWeather"><span>Weather</span><b></b></div>
    <div id="lapSetting">
      <span id="lapLabel">Race laps</span>
      <div id="lapPicker">
        <button type="button" id="lapMinus" aria-label="Decrease laps">−</button>
        <input type="number" inputmode="numeric" min="1" max="${maxLaps}" step="1" id="lobbyLaps" aria-labelledby="lapLabel">
        <button type="button" id="lapPlus" aria-label="Increase laps">+</button>
      </div>
      <strong id="guestLaps" aria-live="polite" hidden></strong>
    </div>
    <div>
      <span id="contactLabel">Vehicle contact</span>
      <select id="lobbyContact" aria-labelledby="contactLabel">
        <option value="off">No contact</option>
        <option value="on">Cars collide</option>
      </select>
      <strong id="guestContact" aria-live="polite" hidden></strong>
    </div>
  </div>
  <div role="alert" id="lobbyError" hidden></div>
  <div id="lobbySetup">
    <button class="primary" id="lobbyHost">Create lobby <svg><use href="#go"/></svg></button>
    <form autocomplete="off">
      <label for="lobbyInput">Or join a friend</label>
      <div class="join-row">
        <input id="lobbyInput" type="text" inputmode="numeric" placeholder="6-digit code" aria-label="Six-digit lobby code"
          maxlength="6" pattern="[0-9]{6}" autocomplete="off" spellcheck="false" required>
        <button id="lobbyJoin" type="submit" disabled>Join</button>
      </div>
    </form>
  </div>
  <div id="lobbyShare" hidden>
    <label for="lobbyOutput">Lobby code</label>
    <input id="lobbyOutput" readonly spellcheck="false">
    <div class="invite-actions">
      <button id="lobbyCopyCode">Copy code</button>
      <button id="lobbyCopy">Copy link</button>
      <button id="lobbyShareLink" hidden>Share</button>
    </div>
    <small role="status"></small>
    <input id="lobbyLink" aria-label="Invitation link" readonly hidden>
  </div>
  <div id="lobbyStatus" role="status"></div>
  <button class="primary" id="lobbySubmit" hidden>Start race <svg><use href="#go"/></svg></button>
  <button id="lobbyReset" hidden>Leave lobby</button>
  <p id="lobbyNote"></p>
`

export class RaceMenu {
  constructor(events) {
    this.events = events
    this.menu = document.getElementById('menu')
    const panel = this.panel = document.createElement('section')
    panel.id = 'lobbyPanel'
    panel.classList.add('ph-no-capture')
    panel.hidden = true
    panel.innerHTML = panelMarkup
    this.menu.append(panel)
    const get = selector => panel.querySelector(selector)
    this.status = get('#lobbyStatus')
    this.setup = get('#lobbySetup')
    this.share = get('#lobbyShare')
    this.input = get('#lobbyInput')
    this.output = get('#lobbyOutput')
    this.link = get('#lobbyLink')
    this.submit = get('#lobbySubmit')
    this.reset = get('#lobbyReset')
    this.error = get('#lobbyError')
    this.note = get('#lobbyNote')
    this.join = get('#lobbyJoin')
    this.picker = get('#lapPicker')
    this.laps = get('#lobbyLaps')
    this.minus = get('#lapMinus')
    this.plus = get('#lapPlus')
    this.guestLaps = get('#guestLaps')
    this.contact = get('#lobbyContact')
    this.guestContact = get('#guestContact')
    this.distance = get('#raceDistance')
    this.minus.onclick = () => this.chooseLaps(this.info.laps - 1)
    this.plus.onclick = () => this.chooseLaps(this.info.laps + 1)
    this.laps.onfocus = () => this.laps.select()
    this.laps.oninput = () => {
      const n = this.laps.valueAsNumber
      if (validLaps(n)) this.chooseLaps(n)
    }
    this.laps.onblur = () => {
      const n = this.laps.valueAsNumber
      this.chooseLaps(Number.isInteger(n) ? Math.min(maxLaps,Math.max(1,n)) : this.info.laps)
    }
    this.laps.onkeydown = e => { if (e.key==='Enter') this.laps.blur() }
    this.contact.onchange = () => {
      this.chooseContact(this.contact.value === 'on')
    }
    get('#lobbyHost').onclick = () => this.enter(true)
    get('form').onsubmit = e => {
      e.preventDefault()
      if (this.input.validity.valid) this.enter(false, this.input.value)
    }
    this.input.oninput = () => {
      this.input.value = this.input.value.replace(/\D/g,'')
      this.join.disabled = !inviteCode(this.input.value)
      this.error.hidden = true
    }
    // Accept a whole invite in the numeric field without truncating its URL.
    this.input.onpaste = e => {
      const text = e.clipboardData.getData('text').trim()
      const code = inviteCode(text)
      if (!code && /^\d{1,5}$/.test(text)) return
      e.preventDefault()
      this.input.value = code
      this.input.oninput()
      if (!code) this.report('Enter a six-digit code or paste an invite link.')
    }
    this.output.onclick = () => this.output.select()
    get('#lobbyCopyCode').onclick = () => this.copy(this.output)
    get('#lobbyCopy').onclick = () => this.copy(this.link)
    const share = get('#lobbyShareLink')
    share.hidden = !navigator.share
    share.onclick = async () => {
      try { await navigator.share({title:document.title,url:this.link.value}) }
      catch (err) { if (err.name !== 'AbortError') this.copy(this.link) }
    }
    this.submit.onclick = () => {
      if (this.lobby.start()) this.setStep('pending','Synchronizing the start…')
    }
    this.reset.onclick = () => {
      this.lobby.close()
      this.prepare()
    }
    this.menu.addEventListener('close', () => {
      if (!this.menu.open && this.visible) this.close()
    })
    this.lobby = new Lobby({
      onTrack: events.onTrack,
      onStatus: (phase, message) => this.update(phase, message),
      validCar: info => CARS.some(car => car.id === info.car) && !!finishes[info.paint],
      onPeer: (info,seat) => events.onPeer(info,seat),
      onRemove: seat => events.onRemove(seat),
      onStart: (deadline,laps) => {
        this.code = this.output.value = this.link.value = ''
        this.visible = false
        this.racing = true
        events.onStart(deadline,laps)
      },
      onState: (state,seat) => events.onState(state,seat)
    })
  }

  driver(id, info, label) {
    const row = this.panel.querySelector('#'+id)
    const profile = driverLabel(info)
    row.querySelector('span').textContent = profile ? label+'\n'+profile : label
    row.querySelector('strong').textContent = CARS.find(car => car.id === info.car)?.name ?? 'Unknown car'
    row.querySelector('i').style.background = finishes[info.paint]?.[1] ?? 'transparent'
    row.hidden = false
  }

  weather(rain) {
    const text = this.panel.querySelector('#lobbyWeather b')
    text.textContent = rain == null ? 'Chosen by host' : rain ? 'Rain' : 'Clear'
  }

  open(info) {
    this.visible = true
    this.info = {...info, laps:defaultLaps, contact:false}
    this.prepare()
    this.events.openPanel('lobby')
    // A link opens directly into the room with the last selected car.
    // Consume the fragment once so a refresh won't rejoin a stale session.
    if (location.hash.startsWith('#race=')) {
      const code = inviteCode()
      history.replaceState(history.state,'',location.pathname+location.search)
      window.dispatchEvent(new Event('velocity:invite-consumed'))
      if (code) this.enter(false,code)
      else this.report('This invitation is invalid. Ask for a new six-digit code.')
    }
  }

  close() {
    this.visible = false
    this.lobby.close()
    this.racing = false
    this.code = this.input.value = this.output.value = this.link.value = ''
  }

  prepare() {
    this.code = ''
    this.weather(this.info.rain)
    this.input.value = ''
    this.join.disabled = true
    this.setStep('setup','')
  }

  chooseLaps(n) {
    if (this.picker.hidden || !this.visible) return
    const setup = !this.setup.hidden
    if (n !== this.info.laps && (setup || this.lobby.setLaps(n))) this.info.laps = n
    this.showRules(setup)
  }

  chooseContact(enabled) {
    if (this.contact.hidden || !this.visible) return
    const setup = !this.setup.hidden
    if (setup || this.lobby.setContact(enabled)) this.info.contact = enabled
    this.showRules(setup)
  }

  // What the phone's menu shows while this panel is open.
  get state() {
    if (!this.visible) return null
    const {lobby} = this, setup = !this.setup.hidden
    const {track,laps,contact} = setup ? this.info : lobby
    return {
      setup:+setup, host:+!!lobby.host, code:this.code ?? '', text:this.status.textContent,
      error:this.error.hidden ? '' : this.error.textContent,
      edit:+!this.picker.hidden, start:+!this.submit.hidden, me:lobby.seat ?? 0,
      track:track ?? null, laps:laps ?? null, contact:contact ?? null,
      rain:setup || lobby.host ? this.info.rain : lobby.players.get(0)?.rain ?? null,
      drivers:setup ? [] : [...lobby.players].sort(([a],[b])=>a-b).map(([seat,{car,paint}]) => [seat,car,paint])
    }
  }

  showRules(setup) {
    const {track,laps,contact} = setup ? this.info : this.lobby
    const {host,pending,epoch} = this.lobby
    const editable = setup || (host && !pending && !epoch)
    this.picker.hidden = !editable
    this.guestLaps.hidden = editable
    this.contact.hidden = !editable
    this.guestContact.hidden = editable
    this.contact.value = contact ? 'on' : 'off'
    if (editable) {
      if (this.laps.value !== String(laps)) this.laps.value = laps
      this.minus.disabled = laps <= 1
      this.plus.disabled = laps >= maxLaps
    } else {
      this.guestLaps.textContent = laps ? String(laps) : 'Chosen by host'
      this.guestContact.textContent = contact == null ? 'Chosen by host' : this.contact.selectedOptions[0].label
    }
    this.distance.textContent = track && laps ? formatLength(layoutFor(track).length * laps) : 'Joining…'
  }

  showDrivers(setup) {
    const {players,seat} = this.lobby
    const assigned = !setup && players.has(seat)
    const others = assigned ? [...players.keys()].filter(n=>n!==seat).sort((a,b)=>a-b) : []
    const circuit=trackInfo(assigned ? this.lobby.track : this.info.track)
    this.panel.querySelector('#lobbyTrack').textContent=circuit.name
    this.panel.querySelector('.flag').dataset.track=circuit.id
    this.panel.querySelector('#lobbyCount').textContent = assigned ? players.size+' / 3 drivers' : '2–3 drivers'
    this.driver('lobbyYou',this.info,assigned ? 'D'+(seat+1)+' · You' : 'You')
    for (const [i,id] of ['lobbyRival','lobbyRival2'].entries()) {
      const n = others[i]
      if (n===undefined) this.panel.querySelector('#'+id).hidden = true
      else this.driver(id,players.get(n),n===0 ? 'D1 · Host' : 'D'+(n+1))
    }
    if (assigned) this.weather(players.get(0).rain)
  }

  setStep(step, message) {
    this.showDrivers(step==='setup')
    this.showRules(step==='setup')
    this.error.hidden = true
    this.status.textContent = message
    this.status.dataset.phase = step
    this.panel.querySelector('#lobbyRoute').textContent = step==='ready'
      ? (roomServer ? 'LAN' : this.lobby.link.mode) : ''
    this.setup.hidden = step !== 'setup'
    this.reset.hidden = !this.setup.hidden
    // Keep the same invitation available while a two-driver grid is ready.
    const shareable = this.code && this.lobby.host && this.lobby.players.size<3 &&
      !this.lobby.pending && !this.lobby.epoch && step!=='setup'
    this.share.hidden = !shareable
    this.panel.classList.toggle('can-invite',!!shareable)
    this.share.querySelector('small').textContent = ''
    this.link.hidden = true
    this.output.value = shareable ? this.code : ''
    this.link.value = shareable ? inviteURL(this.code) : ''
    this.submit.hidden = step !== 'ready' || !this.lobby.host
    this.note.hidden = step !== 'setup' && step !== 'invite'
    this.note.textContent = roomServer ? 'Use the same LAN server as your friend.'
      : step === 'invite' ? 'Share the same code with up to two friends. Expires in 5 minutes.'
      : 'The host sets the track, weather, laps and contact. Only join friends you trust.'
  }

  report(message) {
    this.error.textContent = message
    this.error.hidden = false
  }

  async copy(field) {
    const feedback = this.share.querySelector('small')
    const value = field.value
    try {
      await navigator.clipboard.writeText(value)
      feedback.textContent = field === this.link ? 'Link copied' : 'Code copied'
    } catch {
      if (field.value !== value || this.share.hidden) return
      field.hidden = false
      field.focus()
      field.select()
      feedback.textContent = 'Selected. Use your device’s Copy command.'
    }
  }

  async enter(host, input) {
    if (!this.visible || this.setup.hidden) return
    if (!host) this.weather(null)
    try {
      if (!host) return await this.lobby.join(input,this.info)
      const code = await this.lobby.create(this.info)
      if (!code || !this.visible) return
      this.code = code
      this.setStep('invite','Waiting for friends…')
    } catch { /* Lobby.update already reported the failure. */ }
  }

  update(phase,message) {
    if (phase === 'connecting') this.setStep('pending',message)
    if (phase === 'waiting') this.setStep(this.lobby.host?'invite':'pending',message)
    if (phase === 'connected') this.setStep('ready',message)
    if (phase === 'closed' || phase === 'error' || phase === 'disconnected') {
      if (this.racing && phase !== 'closed') {
        this.racing = false
        this.events.onLeave(message)
      } else if (!this.racing) this.events.onCancel?.()
      if (phase !== 'closed' && this.visible) {
        this.prepare()
        this.report(message)
      }
    }
  }
}
